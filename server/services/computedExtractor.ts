import type { Page } from 'puppeteer';
import type { ExtractedDesignData } from '../types.js';

/**
 * Extract computed styles from all elements on the page using getComputedStyle().
 * Runs inside the browser context via page.evaluate().
 */
export async function extractComputedStyles(page: Page): Promise<ExtractedDesignData> {
  return page.evaluate(() => {
    // Helpers wrapped in object to prevent tsx/esbuild __name injection in browser context
    const h = {
      unique(arr: string[]) { return [...new Set(arr)].filter((v) => v && v !== 'none' && v !== 'normal' && v !== '0px'); },
      /** False for `transparent` and any rgba()/rgb(/ a) colour with zero alpha. */
      notTransparent(c: string) {
        if (!c || c === 'transparent') return false;
        const parts = h.rgba(c);
        return parts ? parts[3] > 0 : true;
      },
      rgba(c: string): [number, number, number, number] | null {
        const m = c.match(/rgba?\(([^)]+)\)/);
        if (!m) return null;
        const nums = m[1].split(/[\s,/]+/).filter(Boolean).map((v) => parseFloat(v));
        if (nums.length < 3 || nums.slice(0, 3).some((n) => Number.isNaN(n))) return null;
        return [nums[0], nums[1], nums[2], nums.length >= 4 && !Number.isNaN(nums[3]) ? nums[3] : 1];
      },
      luminance(c: string) {
        const p = h.rgba(c);
        return p ? 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2] : 255;
      },
      /** HSL saturation and lightness, 0-1. */
      satLight(c: string): [number, number] {
        const p = h.rgba(c);
        if (!p) return [0, 0.5];
        const max = Math.max(p[0], p[1], p[2]) / 255;
        const min = Math.min(p[0], p[1], p[2]) / 255;
        const l = (max + min) / 2;
        const d = max - min;
        return [d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), l];
      },
      isVisible(el: Element) {
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return false;
        const check = (el as Element & { checkVisibility?: (o: object) => boolean }).checkVisibility;
        if (typeof check === 'function') return check.call(el, { visibilityProperty: true });
        const st = getComputedStyle(el);
        return st.display !== 'none' && st.visibility !== 'hidden';
      },
      ownText(el: Element) {
        let t = '';
        for (const n of el.childNodes) if (n.nodeType === 3) t += n.textContent || '';
        return t.replace(/\s+/g, ' ').trim();
      },
      /** Every rule in a sheet, descending into @media / @supports / @layer / @container. */
      flatRules(sheet: CSSStyleSheet): CSSRule[] {
        const out: CSSRule[] = [];
        const walk = (list: CSSRuleList) => {
          for (const r of list) {
            if (r instanceof CSSGroupingRule && !(r instanceof CSSStyleRule)) walk(r.cssRules);
            else out.push(r);
          }
        };
        walk(sheet.cssRules);
        return out;
      },
      bump(map: Map<string, number>, key: string, w: number) {
        map.set(key, (map.get(key) || 0) + w);
      },
      ranked(map: Map<string, number>) {
        return [...map.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
      },
      selector(el: Element, maxClasses = 3) {
        const classes = el.className && typeof el.className === 'string'
          ? el.className.split(' ').filter(Boolean).slice(0, maxClasses)
          : [];
        return classes.length > 0 ? `.${classes.join('.')}` : el.tagName.toLowerCase();
      },
      hasNonZeroTransition(duration: string) {
        return duration.split(',').some((value) => (parseFloat(value) || 0) > 0);
      },
    };

    // Readable stylesheets plus cross-origin sheets re-parsed by collectStylesheets()
    const allSheets: CSSStyleSheet[] = [
      ...Array.from(document.styleSheets),
      ...((window as unknown as { __dcExtraSheets?: CSSStyleSheet[] }).__dcExtraSheets || []),
    ];
    const viewportArea = window.innerWidth * window.innerHeight;

    // ── 1. Collect computed styles from visible elements, weighted by how much
    //       of the page each colour actually covers ──
    const allElements = document.querySelectorAll('body, body *');
    const bgWeight = new Map<string, number>();
    const textWeight = new Map<string, number>();
    const borderWeight = new Map<string, number>();
    const gradients: string[] = [];
    const fontFamilies = new Set<string>();
    const radiusValues: string[] = [];
    const shadowValues: string[] = [];
    const transitionEntries: Array<{ selector: string; property: string; duration: string; timingFunction: string }> = [];
    const gapValues: string[] = [];

    const backdropFilters: string[] = [];

    for (const el of allElements) {
      if (!h.isVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      const area = Math.min(rect.width * rect.height, viewportArea * 2) / 1000;
      const text = h.ownText(el);
      for (const pseudo of [null, '::before', '::after']) {
        const style = getComputedStyle(el, pseudo);
        if (pseudo && style.content === 'none') continue;
        const scale = pseudo ? 0.3 : 1;

        if (h.notTransparent(style.backgroundColor)) {
          h.bump(bgWeight, style.backgroundColor, Math.max(area * scale, 0.1));
        }
        if (h.notTransparent(style.color) && (text || pseudo)) {
          h.bump(textWeight, style.color, Math.max(text.length, 1) * scale);
        }
        if (h.notTransparent(style.borderColor) && style.borderWidth !== '0px' && style.borderStyle !== 'none') {
          h.bump(borderWeight, style.borderColor, (rect.width + rect.height) / 100);
        }

        const bgImage = style.backgroundImage;
        if (bgImage && bgImage !== 'none' && bgImage.includes('gradient')) {
          gradients.push(bgImage);
        }

        if (!pseudo) {
          // Skip generic fallback fonts — they mean the real font didn't load
          const rawFamily = style.fontFamily;
          const firstFont = rawFamily.split(',')[0].replace(/['"]/g, '').trim().toLowerCase();
          const isGeneric = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui',
            'times', 'times new roman', 'arial', 'helvetica', 'courier', 'courier new'].includes(firstFont);
          if (!isGeneric) fontFamilies.add(rawFamily);
        }

        if (style.borderRadius !== '0px') radiusValues.push(style.borderRadius);
        if (style.boxShadow !== 'none') shadowValues.push(style.boxShadow);
        if (style.backdropFilter && style.backdropFilter !== 'none') backdropFilters.push(style.backdropFilter);

        if (!pseudo && style.transitionProperty !== 'none' && h.hasNonZeroTransition(style.transitionDuration)) {
          transitionEntries.push({
            selector: h.selector(el, 2),
            property: style.transitionProperty,
            duration: style.transitionDuration,
            timingFunction: style.transitionTimingFunction,
          });
        }

        if (!pseudo && style.gap && style.gap !== 'normal') gapValues.push(style.gap);
      }
    }

    // ── 2. Extract type scale ──
    // Group visible text by style, rank by how much text uses it, keep every
    // heading style, then order largest → smallest.
    type TypeEntry = {
      element: string; fontSize: string; fontWeight: string;
      lineHeight: string; letterSpacing: string; color: string; fontFamily: string; sampleText: string;
    };
    const typeGroups = new Map<string, { entry: TypeEntry; chars: number; heading: boolean }>();
    const textEls = document.querySelectorAll('h1, h2, h3, h4, h5, h6, p, a, button, span, label, li, blockquote, small, strong, em, div');
    const genericFonts = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui',
      'times', 'times new roman', 'arial', 'helvetica', 'courier', 'courier new'];

    for (const el of textEls) {
      // Headings often wrap their words in spans, so use the full text for them
      const own = /^H[1-6]$/.test(el.tagName)
        ? (el.textContent || '').replace(/\s+/g, ' ').trim()
        : h.ownText(el);
      if (own.length < 2 || !h.isVisible(el)) continue;
      const style = getComputedStyle(el);
      const tag = el.tagName.toLowerCase();
      const key = [tag, style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight, style.letterSpacing].join('|');
      const group = typeGroups.get(key);
      if (group) {
        group.chars += own.length;
        continue;
      }
      const first = style.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
      let family = genericFonts.includes(first.toLowerCase()) ? '' : first;
      if (!family && style.fontFamily.includes(',')) {
        const second = style.fontFamily.split(',')[1]?.replace(/['"]/g, '').trim();
        if (second && !['serif', 'sans-serif', 'monospace'].includes(second.toLowerCase())) family = second;
      }
      typeGroups.set(key, {
        chars: own.length,
        heading: /^h[1-6]$/.test(tag),
        entry: {
          element: tag,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          lineHeight: style.lineHeight,
          letterSpacing: style.letterSpacing,
          color: style.color,
          fontFamily: family,
          sampleText: own.slice(0, 50),
        },
      });
    }
    const typeRanked = [...typeGroups.values()].sort((a, b) => b.chars - a.chars);
    const typeScale: TypeEntry[] = [
      ...typeRanked.filter((g) => g.heading).slice(0, 12),
      ...typeRanked.filter((g) => !g.heading).slice(0, 16),
    ]
      .map((g) => g.entry)
      .sort((a, b) => parseFloat(b.fontSize) - parseFloat(a.fontSize));

    // ── 3. Spacing ──
    // Content container = the most common max-width among wide, centred blocks.
    const maxWidthVotes = new Map<string, { count: number; el: Element }>();
    for (const el of document.querySelectorAll('body *')) {
      const st = getComputedStyle(el);
      const mw = parseFloat(st.maxWidth);
      if (!mw || mw < 600 || mw > 2400 || st.maxWidth.endsWith('%')) continue;
      if (!h.isVisible(el)) continue;
      const vote = maxWidthVotes.get(st.maxWidth);
      if (vote) vote.count++;
      else maxWidthVotes.set(st.maxWidth, { count: 1, el });
    }
    const containerVote = [...maxWidthVotes.values()].sort((a, b) => b.count - a.count)[0];
    const container = containerVote?.el
      ?? document.querySelector('main [class*="container" i], [class*="container" i], [class*="wrapper" i], main');
    const containerStyle = container ? getComputedStyle(container) : null;

    const sections = document.querySelectorAll('section, [class*="section"], main > div');
    const sectionPaddings: string[] = [];
    const cardPaddings: string[] = [];

    sections.forEach((s) => {
      if (!h.isVisible(s)) return;
      const st = getComputedStyle(s);
      if (st.paddingTop !== '0px') sectionPaddings.push(`${st.paddingTop} ${st.paddingBottom}`);
    });

    // ── 4. Card detection ──
    const cards: Array<{
      selector: string; background: string; borderRadius: string; boxShadow: string;
      padding: string; border: string; hasInnerCard: boolean; innerBackground: string; innerRadius: string;
    }> = [];
    const cardCandidates = document.querySelectorAll(
      '[class*="card" i], [class*="Card"], [class*="panel" i], [class*="tile" i], ' +
      'article, [class*="feature" i], [class*="pricing" i], [class*="testimonial" i]'
    );

    const rankedCards = Array.from(cardCandidates)
      .filter((el) => {
        if (!h.isVisible(el)) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 120 && r.height >= 80 && r.width < window.innerWidth * 0.95;
      })
      .map((el) => {
        const st = getComputedStyle(el);
        let score = 0;
        if (h.notTransparent(st.backgroundColor)) score += 2;
        if (st.backgroundImage !== 'none') score += 2;
        if (st.boxShadow !== 'none') score += 2;
        if (st.borderWidth !== '0px' && st.borderStyle !== 'none') score += 1;
        if (parseFloat(st.borderTopLeftRadius) > 0) score += 2;
        return { el, score };
      })
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((c) => c.el);

    for (const el of rankedCards) {
      const st = getComputedStyle(el);
      cardPaddings.push(st.padding);

      // A nested frame is an inner surface with its own fill and rounded corners
      const inner = Array.from(el.querySelectorAll(':scope > *, :scope > * > *')).find((child) => {
        const cs = getComputedStyle(child);
        const r = child.getBoundingClientRect();
        return r.width > 60 && r.height > 40 && h.notTransparent(cs.backgroundColor)
          && cs.backgroundColor !== st.backgroundColor && parseFloat(cs.borderTopLeftRadius) > 0;
      }) || null;
      const innerSt = inner ? getComputedStyle(inner) : null;

      cards.push({
        selector: h.selector(el, 3),
        background: st.backgroundColor,
        borderRadius: st.borderRadius,
        boxShadow: st.boxShadow,
        padding: st.padding,
        border: st.border,
        hasInnerCard: !!inner,
        innerBackground: innerSt?.backgroundColor || '',
        innerRadius: innerSt?.borderRadius || '',
      });
    }

    // ── 5. Button detection ──
    const buttons: Array<{
      selector: string; background: string; color: string; borderRadius: string;
      padding: string; fontSize: string; fontWeight: string; fontFamily: string;
      letterSpacing: string; transition: string; border: string;
      boxShadow: string; textContent: string; hasIcon: boolean;
      backgroundImage: string; display: string; variant: string;
      hoverStyles: Record<string, string>;
    }> = [];

    // First pass: explicit button selectors
    const btnElements = document.querySelectorAll(
      'button, a[class*="btn" i], a[class*="button" i], [role="button"], ' +
      'a[class*="cta" i], a[class*="CTA"], [class*="btn" i]'
    );

    // Second pass: detect <a> tags styled as buttons (has padding + visual treatment)
    // FIX A: Don't blanket-skip nav/header — smart-filter instead to catch CTA buttons
    const linkElements = document.querySelectorAll('a[href]');
    const buttonLikeLinks: Element[] = [];
    for (const el of linkElements) {
      const st = getComputedStyle(el);
      const padTop = parseFloat(st.paddingTop) || 0;
      const padLeft = parseFloat(st.paddingLeft) || 0;
      const hasPadding = padTop > 0 && padLeft > 0;
      const hasRadius = st.borderRadius !== '0px';
      const hasBg = h.notTransparent(st.backgroundColor);
      const hasGradient = st.backgroundImage !== 'none' && st.backgroundImage.includes('gradient');
      const hasBorder = st.borderWidth !== '0px' && h.notTransparent(st.borderColor);
      const isInline = st.display === 'inline-flex' || st.display === 'flex' || st.display === 'inline-block';

      // Skip country/language/locale selectors and utility links
      const href = el.getAttribute('href') || '';
      const cls = (el.className && typeof el.className === 'string') ? el.className.toLowerCase() : '';
      const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
      const isUtilityLink = /country|language|locale|region|chooser|selector|footer/i.test(cls + ' ' + ariaLabel)
        || href.includes('/shop/go/') || href.includes('/choose-country')
        || href.includes('/locale') || href.includes('/language');
      if (isUtilityLink) continue;

      // In nav/header: only include if it clearly looks like a CTA button (significant padding + visual treatment)
      if ((el as HTMLElement).closest('nav, header')) {
        const isCTA = padTop > 8 && padLeft > 16 && (hasBg || hasGradient || (hasRadius && parseFloat(st.borderRadius) > 4));
        if (!isCTA) continue;
      }

      if (hasPadding && (hasBg || hasBorder || hasRadius || hasGradient) && isInline) {
        const alreadyFound = Array.from(btnElements).some((b) => b === el);
        if (!alreadyFound) buttonLikeLinks.push(el);
      }
    }

    // FIX B: Third pass — find <a> tags with button-like styling via visual heuristics
    // Catches CSS-module hashed classes that don't match name-based selectors
    const allLinks = document.querySelectorAll('a[href]');
    const visualButtons: Element[] = [];
    const alreadyFound = new Set([...Array.from(btnElements), ...buttonLikeLinks]);
    for (const el of allLinks) {
      if (alreadyFound.has(el)) continue;
      const st = getComputedStyle(el);
      const hasGradient = st.backgroundImage !== 'none' && st.backgroundImage.includes('gradient');
      const hasSolidBg = h.notTransparent(st.backgroundColor);
      const hasPillRadius = parseFloat(st.borderRadius) >= 20;
      const hasPadding = parseFloat(st.paddingTop) >= 10;

      // Fixed-height buttons (height set, no vertical padding) with hashed class names:
      // an opaque fill, button-like size and a short label is enough.
      const box = el.getBoundingClientRect();
      const fill = h.rgba(st.backgroundColor);
      const label = (el.textContent || '').trim();
      const buttonSized = box.height >= 28 && box.height <= 64 && box.width >= 40 && box.width <= 400;
      const opaqueButton = !!fill && fill[3] >= 0.8 && buttonSized && label.length >= 2 && label.length <= 30;

      if (((hasGradient || (hasSolidBg && hasPillRadius)) && hasPadding) || opaqueButton) {
        visualButtons.push(el);
      }
    }

    // Rank by prominence so buttons[0] is the primary CTA, not the first icon toggle
    const allBtnCandidates = [...new Set([...Array.from(btnElements), ...buttonLikeLinks, ...visualButtons])]
      .filter((el) => {
        if (!h.isVisible(el)) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 40 && r.height >= 24 && r.height <= 120;
      })
      .map((el) => {
        const st = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const label = (el.textContent || '').trim();
        let score = 0;
        const bg = h.rgba(st.backgroundColor);
        if (bg && bg[3] >= 0.8) score += 4;
        else if (h.notTransparent(st.backgroundColor)) score += 1;
        // A saturated fill is the strongest CTA signal (brand-coloured primary button)
        if (bg && bg[3] >= 0.8 && h.satLight(st.backgroundColor)[0] >= 0.3) score += 3;
        if (st.backgroundImage.includes('gradient')) score += 4;
        if (st.borderWidth !== '0px' && h.notTransparent(st.borderColor)) score += 2;
        if (label.length >= 2 && label.length <= 40) score += 3;
        if (r.top + window.scrollY < window.innerHeight) score += 2;
        score += Math.min((r.width * r.height) / 4000, 3);
        return { el, score };
      })
      .sort((a, b) => b.score - a.score)
      .map((c) => c.el);
    const seenBtnTexts = new Set<string>();
    const seenBtnLooks = new Set<string>();

    for (const el of allBtnCandidates) {
      if (buttons.length >= 12) break;
      const st = getComputedStyle(el);
      // Floating widgets ("Made in Webflow", chat launchers) are not part of the button system
      let floating = false;
      for (let a: Element | null = el, i = 0; a && i < 4; a = a.parentElement, i++) {
        if (getComputedStyle(a).position === 'fixed' && !a.closest('header, nav')) { floating = true; break; }
      }
      if (floating) continue;
      // Accessibility skip links are styled like buttons but only shown on focus
      if (/^skip to\b/i.test((el.textContent || '').trim()) || /^#(main|content)/i.test(el.getAttribute('href') || '')) continue;
      const look = [st.backgroundColor, st.backgroundImage, st.color, st.borderRadius, st.border, st.padding, st.fontSize].join('|');
      if (seenBtnLooks.has(look)) continue;

      // Skip floating bars and elements with too much text
      if (st.position === 'fixed' && parseFloat(st.width) > 300) continue;
      const text = el.textContent?.trim().slice(0, 60) || '';
      if (text.length > 50) continue; // real buttons rarely have 50+ chars

      // Skip country/language selector buttons that slipped through
      const btnHref = el.getAttribute('href') || '';
      const btnCls = (el.className && typeof el.className === 'string') ? el.className.toLowerCase() : '';
      const btnAria = (el.getAttribute('aria-label') || '').toLowerCase();
      if (/country|language|locale|region|chooser|selector/i.test(btnCls + ' ' + btnAria + ' ' + btnHref)) continue;

      // Skip locale-like labels that are visually buttonized but not actual CTAs
      const normalizedText = text.toLowerCase();
      const looksLikeLocaleLabel =
        /^[A-ZÀ-ÿ][A-Za-zÀ-ÿ'’.\- ]+$/.test(text) &&
        text.split(/\s+/).length <= 2 &&
        !/(learn|buy|shop|discover|explore|get|start|try|watch|book|download|join|subscribe|contact|more)/i.test(text);
      if (looksLikeLocaleLabel && (btnHref.includes('/locale') || btnHref.includes('/country') || btnHref.includes('/region') || normalizedText.length <= 20)) {
        continue;
      }

      // Deduplicate buttons with same text
      if (seenBtnTexts.has(text) && text) continue;
      if (text) seenBtnTexts.add(text);
      seenBtnLooks.add(look);

      const hasSvg = !!el.querySelector('svg');

      // FIX D: Check both backgroundImage and background shorthand for gradients
      const bgImage = st.backgroundImage;
      const bgShorthand = st.background;
      const gradient = (bgImage !== 'none' && bgImage.includes('gradient'))
        ? bgImage
        : (bgShorthand.includes('gradient') ? bgShorthand : '');

      // Classify variant based on computed styles
      const hasBg = h.notTransparent(st.backgroundColor);
      const hasBorder = st.borderWidth !== '0px' && h.notTransparent(st.borderColor);
      const isTransparentBg = !hasBg || st.backgroundColor === 'rgba(0, 0, 0, 0)';
      let variant = 'solid';
      if (gradient) variant = 'gradient';
      else if (isTransparentBg && hasBorder) variant = 'outlined';
      else if (isTransparentBg && !hasBorder) variant = 'ghost';

      // Extract hover/active rules from stylesheets
      // FIX E: Also extract backgroundImage and active/focus states
      const hoverStyles: Record<string, string> = {};
      try {
        for (const sheet of allSheets) {
          try {
            for (const rule of h.flatRules(sheet)) {
              if (!(rule instanceof CSSStyleRule)) continue;
              const sel = rule.selectorText;
              const isHover = sel.includes(':hover');
              const isActive = sel.includes(':active');
              if (!isHover && !isActive) continue;

              const baseSelector = sel.replace(/:hover|:active/g, '').trim();
              if (!baseSelector) continue;

              try {
                if (el.matches(baseSelector)) {
                  const prefix = isActive ? 'active_' : '';
                  if (rule.style.backgroundColor) hoverStyles[prefix + 'backgroundColor'] = rule.style.backgroundColor;
                  if (rule.style.color) hoverStyles[prefix + 'color'] = rule.style.color;
                  if (rule.style.transform) hoverStyles[prefix + 'transform'] = rule.style.transform;
                  if (rule.style.boxShadow) hoverStyles[prefix + 'boxShadow'] = rule.style.boxShadow;
                  if (rule.style.borderColor) hoverStyles[prefix + 'borderColor'] = rule.style.borderColor;
                  if (rule.style.backgroundImage) hoverStyles[prefix + 'backgroundImage'] = rule.style.backgroundImage;
                }
              } catch { /* el.matches may throw on complex selectors */ }
            }
          } catch {
            // cross-origin sheet
          }
        }
      } catch {
        // safety net for stylesheet inspection
      }

      buttons.push({
        selector: h.selector(el, 3),
        background: st.backgroundColor,
        color: st.color,
        borderRadius: st.borderRadius,
        padding: st.padding,
        fontSize: st.fontSize,
        fontWeight: st.fontWeight,
        fontFamily: st.fontFamily,
        letterSpacing: st.letterSpacing,
        transition: st.transition,
        border: st.border,
        boxShadow: st.boxShadow,
        textContent: text,
        hasIcon: hasSvg,
        backgroundImage: gradient || (bgImage !== 'none' ? bgImage : ''),
        display: st.display,
        variant,
        hoverStyles,
      });
    }

    // ── 6. Input detection ──
    const inputs: Array<{
      selector: string; background: string; border: string;
      borderRadius: string; padding: string; focusStyles: Record<string, string>;
    }> = [];
    const inputEls = document.querySelectorAll('input, textarea, select, [class*="input" i]');

    for (const el of Array.from(inputEls).filter((e) => h.isVisible(e)).slice(0, 10)) {
      const st = getComputedStyle(el);
      const focusStyles: Record<string, string> = {};
      try {
        for (const sheet of allSheets) {
          try {
            for (const rule of h.flatRules(sheet)) {
              if (!(rule instanceof CSSStyleRule)) continue;
              const sel = rule.selectorText;
              if (!/:focus\b|:focus-visible\b|:focus-within\b/.test(sel)) continue;

              const baseSelector = sel
                .replace(/:focus-visible/g, '')
                .replace(/:focus-within/g, '')
                .replace(/:focus/g, '')
                .trim();
              if (!baseSelector) continue;

              try {
                if (el.matches(baseSelector)) {
                  if (rule.style.borderColor) focusStyles.borderColor = rule.style.borderColor;
                  if (rule.style.boxShadow) focusStyles.boxShadow = rule.style.boxShadow;
                  if (rule.style.outline) focusStyles.outline = rule.style.outline;
                  if (rule.style.backgroundColor) focusStyles.backgroundColor = rule.style.backgroundColor;
                  if (rule.style.color) focusStyles.color = rule.style.color;
                }
              } catch {
                // complex selector
              }
            }
          } catch {
            // cross-origin sheet
          }
        }
      } catch {
        // safety net for stylesheet inspection
      }

      inputs.push({
        selector: h.selector(el, 2),
        background: st.backgroundColor,
        border: st.border,
        borderRadius: st.borderRadius,
        padding: st.padding,
        focusStyles,
      });
    }

    // ── 7. Navigation ──
    const nav = document.querySelector('nav, header, [class*="nav" i], [class*="header" i]');
    const navStyle = nav ? getComputedStyle(nav) : null;

    // ── 8. Badge detection ──
    const badges: Array<{
      selector: string; background: string; color: string;
      borderRadius: string; padding: string; fontSize: string;
    }> = [];
    const badgeEls = document.querySelectorAll(
      '[class*="badge" i], [class*="tag" i], [class*="chip" i], [class*="label" i]:not(label)'
    );

    const visibleBadges = Array.from(badgeEls).filter((e) => {
      if (!h.isVisible(e)) return false;
      const r = e.getBoundingClientRect();
      return r.height <= 48 && (e.textContent || '').trim().length > 0 && (e.textContent || '').trim().length <= 40;
    });
    for (const el of visibleBadges.slice(0, 10)) {
      const st = getComputedStyle(el);
      badges.push({
        selector: el.className && typeof el.className === 'string'
          ? '.' + el.className.split(' ').filter(Boolean).slice(0, 2).join('.')
          : el.tagName.toLowerCase(),
        background: st.backgroundColor,
        color: st.color,
        borderRadius: st.borderRadius,
        padding: st.padding,
        fontSize: st.fontSize,
      });
    }

    // ── 9. Keyframes ──
    const keyframes: Array<{ name: string; css: string }> = [];
    for (const sheet of allSheets) {
      try {
        for (const rule of h.flatRules(sheet)) {
          if (rule instanceof CSSKeyframesRule) {
            keyframes.push({ name: rule.name, css: rule.cssText });
          }
        }
      } catch {
        // Cross-origin, skip
      }
    }

    // ── 9b. JS Animation/Scroll Library Detection ──
    type LibCategory = 'scroll' | 'animation' | 'transition' | 'interaction';
    const jsLibraries: Array<{ name: string; category: LibCategory; evidence: string }> = [];

    // Check script src attributes for known libraries
    const scriptSrcs = Array.from(document.querySelectorAll('script[src]'))
      .map((s) => (s as HTMLScriptElement).src.toLowerCase());
    const scriptInline = Array.from(document.querySelectorAll('script:not([src])'))
      .map((s) => s.textContent?.slice(0, 2000) || '')
      .join(' ')
      .toLowerCase();
    const allScriptText = scriptSrcs.join(' ') + ' ' + scriptInline;

    const librarySignatures: Array<{ name: string; category: LibCategory; checks: Array<() => boolean> }> = [
      {
        name: 'Lenis',
        category: 'scroll',
        checks: [
          () => 'Lenis' in window,
          () => allScriptText.includes('lenis'),
          () => !!document.querySelector('[data-lenis-prevent]'),
          () => !!document.querySelector('html.lenis'),
        ],
      },
      {
        name: 'Locomotive Scroll',
        category: 'scroll',
        checks: [
          () => 'LocomotiveScroll' in window,
          () => allScriptText.includes('locomotive'),
          () => !!document.querySelector('[data-scroll-container]'),
          () => !!document.querySelector('[data-scroll-section]'),
        ],
      },
      {
        name: 'GSAP',
        category: 'animation',
        checks: [
          () => 'gsap' in window,
          () => allScriptText.includes('gsap'),
          () => allScriptText.includes('greensock'),
          () => !!document.querySelector('.gsap-marker-start, .gsap-marker-end'),
        ],
      },
      {
        name: 'GSAP ScrollTrigger',
        category: 'scroll',
        checks: [
          () => !!(window as unknown as Record<string, unknown>).ScrollTrigger,
          () => allScriptText.includes('scrolltrigger'),
          () => !!document.querySelector('[data-scroll-trigger]'),
        ],
      },
      {
        name: 'Framer Motion',
        category: 'animation',
        checks: [
          () => !!document.querySelector('[data-framer-appear-id]'),
          () => !!document.querySelector('[data-projection-id]'),
          () => allScriptText.includes('framer-motion'),
        ],
      },
      {
        name: 'anime.js',
        category: 'animation',
        checks: [
          () => 'anime' in window,
          () => allScriptText.includes('animejs') || allScriptText.includes('anime.min'),
        ],
      },
      {
        name: 'AOS (Animate On Scroll)',
        category: 'animation',
        checks: [
          () => 'AOS' in window,
          () => !!document.querySelector('[data-aos]'),
          () => allScriptText.includes('aos'),
        ],
      },
      {
        name: 'Barba.js',
        category: 'transition',
        checks: [
          () => 'barba' in window,
          () => !!document.querySelector('[data-barba]'),
          () => allScriptText.includes('barba'),
        ],
      },
      {
        name: 'Swup',
        category: 'transition',
        checks: [
          () => 'swup' in window,
          () => allScriptText.includes('swup'),
        ],
      },
      {
        name: 'SplitType / SplitText',
        category: 'animation',
        checks: [
          () => 'SplitType' in window,
          () => allScriptText.includes('splittype') || allScriptText.includes('splittext'),
          () => !!document.querySelector('.char, .word, .line, [data-splitting]'),
        ],
      },
      {
        name: 'ScrollMagic',
        category: 'scroll',
        checks: [
          () => 'ScrollMagic' in window,
          () => allScriptText.includes('scrollmagic'),
        ],
      },
      {
        name: 'Motion One',
        category: 'animation',
        checks: [
          () => allScriptText.includes('motion.dev') || allScriptText.includes('@motionone'),
        ],
      },
      {
        name: 'Lottie',
        category: 'animation',
        checks: [
          () => 'lottie' in window || 'bodymovin' in window,
          () => !!document.querySelector('lottie-player, [data-lottie]'),
          () => allScriptText.includes('lottie'),
        ],
      },
      {
        name: 'Three.js / WebGL',
        category: 'animation',
        checks: [
          () => 'THREE' in window,
          () => !!document.querySelector('canvas.webgl, canvas[data-engine]'),
          () => allScriptText.includes('three.js') || allScriptText.includes('three.min'),
        ],
      },
      {
        name: 'Typed.js / Typewriter',
        category: 'animation',
        checks: [
          () => 'Typed' in window,
          () => !!document.querySelector('.typed-cursor, .typewriter'),
          () => allScriptText.includes('typed.js') || allScriptText.includes('typewriter'),
        ],
      },
    ];

    for (const lib of librarySignatures) {
      for (const check of lib.checks) {
        try {
          if (check()) {
            jsLibraries.push({ name: lib.name, category: lib.category, evidence: check.toString().slice(0, 100) });
            break;
          }
        } catch { /* safety net */ }
      }
    }

    // ── 9c. Smooth Scroll Detection ──
    const cssScrollBehavior = getComputedStyle(document.documentElement).scrollBehavior;
    const hasLenis = jsLibraries.some((l) => l.name === 'Lenis');
    const hasLocomotive = jsLibraries.some((l) => l.name === 'Locomotive Scroll');
    const smoothScrollLib = hasLenis ? 'Lenis' : hasLocomotive ? 'Locomotive Scroll' : '';
    const smoothScrollDetected = cssScrollBehavior === 'smooth' || !!smoothScrollLib;

    // ── 9d. Scroll Snap Detection ──
    let scrollSnapType = '';
    let scrollSnapAlign = '';
    for (const el of allElements) {
      const st = getComputedStyle(el);
      if (st.scrollSnapType && st.scrollSnapType !== 'none') {
        scrollSnapType = st.scrollSnapType;
        break;
      }
    }
    if (scrollSnapType) {
      for (const el of allElements) {
        const st = getComputedStyle(el);
        if (st.scrollSnapAlign && st.scrollSnapAlign !== 'none') {
          scrollSnapAlign = st.scrollSnapAlign;
          break;
        }
      }
    }

    // ── 9e. Custom Cursor Detection ──
    const cursorValues = new Set<string>();
    let hasFollower = false;
    for (const el of allElements) {
      const cur = getComputedStyle(el).cursor;
      if (cur && cur !== 'auto' && cur !== 'default' && cur !== 'pointer' && cur !== 'text' && cur !== 'not-allowed' && cur !== 'grab' && cur !== 'grabbing') {
        cursorValues.add(cur);
      }
    }
    // Detect cursor follower elements
    const followerEl = document.querySelector(
      '[class*="cursor" i]:not(body), [class*="follower" i], [id*="cursor" i]:not(body), [data-cursor]'
    );
    if (followerEl) hasFollower = true;
    const customCursorDetected = cursorValues.size > 0 || hasFollower || !!document.querySelector('[style*="cursor: url"]');

    // ── 9f. Text Animation Patterns ──
    const textAnimPatterns: string[] = [];
    if (document.querySelector('.char, [data-splitting="chars"], .split-char')) textAnimPatterns.push('character-split');
    if (document.querySelector('.word, [data-splitting="words"], .split-word')) textAnimPatterns.push('word-split');
    if (document.querySelector('.line, [data-splitting="lines"], .split-line')) textAnimPatterns.push('line-split');
    if (document.querySelector('.typed-cursor, [data-typed], .typewriter')) textAnimPatterns.push('typewriter');
    if (document.querySelector('[class*="marquee" i], [class*="ticker" i]')) textAnimPatterns.push('marquee');
    if (document.querySelector('[class*="counter" i], [class*="count-up" i]')) textAnimPatterns.push('counter');

    // ── 9g. Preloader Detection ──
    const preloaderEl = document.querySelector(
      '[class*="preload" i], [class*="loader" i]:not([class*="lazy"]), [id*="preload" i], [id*="loader" i], [class*="loading-screen" i], [data-preloader]'
    );
    const preloaderSelector = preloaderEl
      ? (preloaderEl.className && typeof preloaderEl.className === 'string'
          ? '.' + preloaderEl.className.split(' ').filter(Boolean).slice(0, 2).join('.')
          : preloaderEl.tagName.toLowerCase())
      : '';

    // ── 9h. Hover Effects (beyond color changes — transforms, 3D, magnetic, scale) ──
    const hoverEffects: Array<{ selector: string; effect: string; css: string }> = [];
    try {
      for (const sheet of allSheets) {
        try {
          for (const rule of h.flatRules(sheet)) {
            if (rule instanceof CSSStyleRule && rule.selectorText.includes(':hover')) {
              const st = rule.style;
              const effects: string[] = [];
              if (st.transform && st.transform !== 'none') effects.push(`transform: ${st.transform}`);
              if (st.scale) effects.push(`scale: ${st.scale}`);
              if (st.filter && st.filter !== 'none') effects.push(`filter: ${st.filter}`);
              if (st.boxShadow) effects.push(`box-shadow change`);
              if (st.opacity) effects.push(`opacity: ${st.opacity}`);
              if (st.backgroundSize) effects.push(`background-size: ${st.backgroundSize}`);
              if (st.letterSpacing) effects.push(`letter-spacing: ${st.letterSpacing}`);
              if (effects.length > 0) {
                hoverEffects.push({
                  selector: rule.selectorText.replace(/:hover/g, ''),
                  effect: effects.join(', '),
                  css: rule.cssText.slice(0, 300),
                });
              }
            }
          }
        } catch { /* cross-origin */ }
      }
    } catch { /* safety */ }

    // ── 9i. Will-change Hints ──
    const willChangeHints: string[] = [];
    for (const el of Array.from(allElements).slice(0, 500)) {
      const wc = getComputedStyle(el).willChange;
      if (wc && wc !== 'auto') {
        const tag = el.tagName.toLowerCase();
        const cls = el.className && typeof el.className === 'string'
          ? '.' + el.className.split(' ').filter(Boolean).slice(0, 2).join('.')
          : '';
        willChangeHints.push(`${tag}${cls}: ${wc}`);
      }
    }

    // ── 9j. CSS Scroll-Timeline Detection ──
    const scrollTimelineProps: string[] = [];
    try {
      for (const sheet of allSheets) {
        try {
          for (const rule of h.flatRules(sheet)) {
            if (rule instanceof CSSStyleRule) {
              const text = rule.cssText;
              if (text.includes('scroll-timeline') || text.includes('view-timeline') || text.includes('animation-timeline')) {
                scrollTimelineProps.push(rule.cssText.slice(0, 200));
              }
            }
          }
        } catch { /* cross-origin */ }
      }
    } catch { /* safety */ }

    // ── 9k. Page Transition Detection ──
    const hasBarba = jsLibraries.some((l) => l.name === 'Barba.js');
    const hasSwup = jsLibraries.some((l) => l.name === 'Swup');
    const hasViewTransition = !!document.querySelector('meta[name="view-transition"]') ||
      allScriptText.includes('document.startviewtransition');
    const pageTransitionLib = hasBarba ? 'Barba.js' : hasSwup ? 'Swup' : hasViewTransition ? 'View Transitions API' : '';

    // ── 10. Font sources ──
    const fontSources: string[] = [];
    for (const sheet of allSheets) {
      try {
        for (const rule of h.flatRules(sheet)) {
          if (rule instanceof CSSFontFaceRule) {
            fontSources.push(rule.cssText);
          }
        }
      } catch {
        // Cross-origin
      }
    }
    const googleFontsLinks = Array.from(document.querySelectorAll('link[href*="fonts.googleapis"]'))
      .map((el) => (el as HTMLLinkElement).href);
    fontSources.push(...googleFontsLinks);

    // ── 11. Layout ──
    const gridElements = document.querySelectorAll('[style*="grid"], [class*="grid" i]');
    const gridPatterns: Array<{ selector: string; columns: string; rows: string; gap: string }> = [];
    for (const el of Array.from(gridElements).slice(0, 10)) {
      const st = getComputedStyle(el);
      if (st.display === 'grid' || st.display === 'inline-grid') {
        gridPatterns.push({
          selector: h.selector(el, 2),
          columns: st.gridTemplateColumns,
          rows: st.gridTemplateRows,
          gap: st.gap,
        });
      }
    }

    const hero = document.querySelector('[class*="hero" i], main > section:first-child, main > div:first-child');
    const heroStyle = hero ? getComputedStyle(hero) : null;
    const heroLayout = heroStyle
      ? heroStyle.display === 'grid' || heroStyle.display === 'flex'
        ? heroStyle.justifyContent === 'center' ? 'centered' : 'split-left'
        : 'full-bleed'
      : 'centered';

    // Page background: body/html if painted, else whatever paints the first screen.
    const bgColor = (() => {
      for (const el of [document.body, document.documentElement]) {
        const c = getComputedStyle(el).backgroundColor;
        if (h.notTransparent(c)) return c;
      }
      for (const el of document.elementsFromPoint(window.innerWidth / 2, window.innerHeight * 0.75)) {
        const c = getComputedStyle(el).backgroundColor;
        if (h.notTransparent(c)) return c;
      }
      return 'rgb(255, 255, 255)';
    })();
    const luminance = h.luminance(bgColor);

    // Accents: saturated, mid-lightness colours, ranked by visible coverage
    // (buttons and links weigh extra), near-duplicates merged.
    const accentWeight = new Map<string, number>();
    for (const [c, w] of bgWeight) h.bump(accentWeight, c, w);
    for (const [c, w] of textWeight) h.bump(accentWeight, c, w * 2);
    for (const [c, w] of borderWeight) h.bump(accentWeight, c, w);
    for (const b of buttons) if (h.notTransparent(b.background)) h.bump(accentWeight, b.background, 500);
    const accents: string[] = [];
    for (const c of h.ranked(accentWeight)) {
      const p = h.rgba(c);
      if (!p || p[3] < 0.5 || c === bgColor) continue;
      const [sat, light] = h.satLight(c);
      if (sat < 0.3 || light < 0.18 || light > 0.92) continue;
      const close = accents.some((a) => {
        const q = h.rgba(a)!;
        return Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 40;
      });
      if (!close) accents.push(c);
      if (accents.length >= 5) break;
    }

    return {
      colors: {
        backgrounds: h.unique([bgColor, ...h.ranked(bgWeight)]).slice(0, 20),
        textColors: h.unique(h.ranked(textWeight)).slice(0, 15),
        borders: h.unique(h.ranked(borderWeight)).slice(0, 10),
        accents,
        gradients: h.unique(gradients).slice(0, 10),
      },
      typography: {
        fontFamilies: [...fontFamilies].slice(0, 10),
        fontSources: fontSources.slice(0, 20),
        scale: typeScale,
      },
      spacing: {
        containerMaxWidth: containerStyle?.maxWidth || 'none',
        containerPadding: containerStyle?.padding || '0px',
        sectionPaddings: h.unique(sectionPaddings).slice(0, 10),
        cardPaddings: h.unique(cardPaddings).slice(0, 10),
        gaps: h.unique(gapValues).slice(0, 10),
      },
      radii: {
        unique: h.unique(radiusValues).slice(0, 15),
        cardRadius: cards[0]?.borderRadius || '0px',
        buttonRadius: buttons[0]?.borderRadius || '0px',
        inputRadius: inputs[0]?.borderRadius || '0px',
      },
      shadows: {
        unique: h.unique(shadowValues).slice(0, 10),
        cardShadow: cards.find((c) => c.boxShadow !== 'none')?.boxShadow || 'none',
        buttonShadow: buttons.find((b) => b.boxShadow !== 'none')?.boxShadow || 'none',
        elevatedShadow: h.unique(shadowValues).sort((a, b) => b.length - a.length)[0] || 'none',
      },
      components: {
        cards,
        buttons,
        inputs,
        navigation: {
          position: navStyle?.position || 'relative',
          background: navStyle?.backgroundColor || 'transparent',
          backdropFilter: navStyle?.backdropFilter || 'none',
          height: navStyle?.height || 'auto',
          layout: navStyle?.display || 'block',
        },
        badges,
      },
      animations: {
        transitions: transitionEntries.slice(0, 20),
        keyframes: keyframes.slice(0, 20),
        scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
        // Instances counted by the crawler's constructor hook — the API always exists
        // Lazy-loading and prefetch also create observers, so require several
        // observed content elements (not images/iframes/videos) before calling it scroll reveals.
        hasIntersectionObserver: ((window as unknown as { __dcIoTargets?: number }).__dcIoTargets || 0) >= 5,
        hasParallax: !!document.querySelector('[class*="parallax" i], [data-parallax]'),
        entrancePattern: keyframes.some((k) => k.name.includes('fade'))
          ? 'fade'
          : keyframes.some((k) => k.name.includes('slide'))
            ? 'slide'
            : keyframes.some((k) => k.name.includes('blur'))
              ? 'blur-slide'
              : 'none',
        jsLibraries: jsLibraries.slice(0, 15),
        smoothScroll: {
          detected: smoothScrollDetected,
          library: smoothScrollLib,
          cssScrollBehavior,
        },
        scrollSnap: {
          detected: !!scrollSnapType,
          snapType: scrollSnapType,
          snapAlign: scrollSnapAlign,
        },
        customCursor: {
          detected: customCursorDetected,
          cursorValues: [...cursorValues].slice(0, 5),
          hasFollower,
        },
        textAnimations: {
          detected: textAnimPatterns.length > 0,
          patterns: textAnimPatterns,
        },
        preloader: {
          detected: !!preloaderEl,
          selector: preloaderSelector,
        },
        hoverEffects: hoverEffects.slice(0, 15),
        willChangeHints: [...new Set(willChangeHints)].slice(0, 10),
        scrollTimeline: {
          detected: scrollTimelineProps.length > 0,
          properties: scrollTimelineProps.slice(0, 5),
        },
        pageTransitions: {
          detected: !!pageTransitionLib,
          library: pageTransitionLib,
        },
      },
      layout: {
        gridPatterns,
        heroLayout,
        sectionCount: sections.length,
        hasCarousel: !!document.querySelector('[class*="carousel" i], [class*="slider" i], [class*="swiper" i]'),
        hasFloatingElements: !!document.querySelector('[class*="float" i], [style*="position: fixed"]'),
        hasStickyElements: !!document.querySelector('[class*="sticky" i]') ||
          [...allElements].some((el) => getComputedStyle(el).position === 'sticky'),
      },
      meta: {
        pageTitle: document.title,
        metaDescription: document.querySelector('meta[name="description"]')?.getAttribute('content') || '',
        favicon: (document.querySelector('link[rel*="icon"]') as HTMLLinkElement)?.href || '',
        ogImage: document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '',
        darkMode: luminance < 128,
        hasCustomScrollbar: !!document.querySelector('[class*="scrollbar" i]') ||
          getComputedStyle(document.documentElement).scrollbarWidth !== 'auto',
      },
    };
  });
}
