import type { Page } from 'puppeteer';
import type { RawBand } from '../utils/blueprint.js';

/**
 * Find the page's full-width bands (hero, feature sections, …) and return a raw
 * box tree for each. The band elements are kept in `window.__dcBands` so the
 * crawler can crop the same sections for the vision model later.
 *
 * Geometry only — the interpretation lives in utils/blueprint.ts.
 */
export async function collectBands(page: Page): Promise<RawBand[]> {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const pageHeight = document.documentElement.scrollHeight;
    const h = {
      visible(el: Element) {
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) return false;
        const check = (el as Element & { checkVisibility?: (o: object) => boolean }).checkVisibility;
        return typeof check === 'function' ? check.call(el, { visibilityProperty: true }) : true;
      },
      solid(c: string) {
        const m = c.match(/rgba?\(([^)]+)\)/);
        if (!m) return false;
        const p = m[1].split(/[\s,/]+/).filter(Boolean);
        return p.length < 4 || parseFloat(p[3]) > 0.04;
      },
      ownText(el: Element) {
        let t = '';
        for (const n of el.childNodes) if (n.nodeType === 3) t += n.textContent || '';
        return t.replace(/\s+/g, ' ').trim();
      },
      /** Element children, looking through `display: contents` wrappers (they have no box). */
      kids(el: Element): Element[] {
        const out: Element[] = [];
        for (const c of el.children) {
          if (getComputedStyle(c).display === 'contents') out.push(...h.kids(c));
          else out.push(c);
        }
        return out;
      },
      /** Children that are full-width, in-flow bands of the page. */
      bandsOf(el: Element) {
        return h.kids(el).filter((c) => {
          if (!h.visible(c)) return false;
          const st = getComputedStyle(c);
          if (st.position === 'fixed' || st.position === 'absolute') return false;
          const r = c.getBoundingClientRect();
          return r.width >= vw * 0.9 && r.height >= 120;
        });
      },
    };

    // Descend while one child holds most of the page (wrappers like #__next > main).
    let container: Element = document.body;
    for (let depth = 0; depth < 8; depth++) {
      const bands = h.bandsOf(container);
      const dominant = bands.find((b) => b.getBoundingClientRect().height > pageHeight * 0.7);
      if (!dominant) break;
      container = dominant;
    }
    // Bands several screens tall are wrappers (e.g. <main>): look inside them,
    // through any single dominant child, for the real sections.
    const split = (el: Element, depth: number): Element[] => {
      const height = el.getBoundingClientRect().height;
      if (height <= 1800 || depth >= 4) return [el];
      let cur = el;
      for (let i = 0; i < 6; i++) {
        const dominant = h.bandsOf(cur).find((b) => b.getBoundingClientRect().height > height * 0.7);
        if (!dominant) break;
        cur = dominant;
      }
      const inner = h.bandsOf(cur);
      return inner.length >= 2 ? inner.flatMap((b) => split(b, depth + 1)) : [el];
    };
    const bandEls: Element[] = h.bandsOf(container).flatMap((b) => split(b, 0));

    const INLINE = /^(SPAN|A|B|I|EM|STRONG|BR|SMALL|SUP|SUB|CODE|MARK|U|S|WBR|ABBR|TIME)$/;
    const TEXT_TAGS = /^(H[1-6]|P|LI|BLOCKQUOTE|LABEL|FIGCAPTION|DT|DD)$/;
    let budget = 0;

    type Box = RawBandTree;
    interface RawBandTree {
      tag: string; kind: string; x: number; y: number; w: number; h: number;
      text?: string; fontSize?: number; fontWeight?: string; fontFamily?: string;
      pad?: [number, number, number, number]; bg?: string; radius?: number; border?: boolean; shadow?: boolean;
      maxWidth?: number; textAlign?: string; overlay?: boolean; children?: Box[];
    }

    const build = (el: Element, ox: number, oy: number, depth: number, parentBg: string): Box | null => {
      if (budget > 260 || !h.visible(el)) return null;
      const tagName = el.tagName.toUpperCase();
      if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(tagName)) return null;
      budget++;
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      const base: Box = {
        tag: el.tagName.toLowerCase(), kind: 'box',
        x: Math.round(r.left - ox), y: Math.round(r.top - oy), w: Math.round(r.width), h: Math.round(r.height),
      };
      const radius = parseFloat(st.borderTopLeftRadius) || 0;
      const hasBorder = st.borderTopWidth !== '0px' && st.borderTopStyle !== 'none' && h.solid(st.borderTopColor);
      if (radius) base.radius = radius;
      if (hasBorder) base.border = true;
      if (st.boxShadow !== 'none') base.shadow = true;
      if (st.position === 'absolute' || st.position === 'fixed') base.overlay = true;

      const isSvg = tagName === 'SVG';
      if (isSvg || /^(IMG|VIDEO|CANVAS|PICTURE|IFRAME)$/.test(tagName)) {
        base.kind = Math.max(r.width, r.height) < 48 ? 'icon' : 'media';
        return base;
      }
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tagName)) {
        base.kind = 'input';
        return base;
      }
      const elementKids = h.kids(el);
      const allInline = elementKids.every((c) => INLINE.test(c.tagName.toUpperCase()) || c.tagName.toUpperCase() === 'SVG');
      const label = (el.textContent || '').replace(/\s+/g, ' ').trim();
      const filled = h.solid(st.backgroundColor) || st.backgroundImage.includes('gradient');
      if (/^(A|BUTTON)$/.test(tagName) && allInline && label.length <= 40 && r.height >= 24 && r.height <= 72 && (filled || hasBorder)) {
        base.kind = 'button';
        base.text = label;
        return base;
      }
      if ((TEXT_TAGS.test(tagName) && allInline) || (h.ownText(el).length >= 2 && allInline)) {
        if (!label) return null;
        base.kind = 'text';
        base.text = label.slice(0, 60);
        base.fontSize = parseFloat(st.fontSize);
        base.fontWeight = st.fontWeight;
        base.fontFamily = st.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
        if (st.textAlign === 'center') base.textAlign = 'center';
        delete base.radius; delete base.border; delete base.shadow;
        return base;
      }
      if (elementKids.length === 0) {
        // Leaf with a background image or fill = decorative media / surface
        if (st.backgroundImage.includes('url(') && r.width >= 48) { base.kind = 'media'; return base; }
        if (!filled && !hasBorder) return null;
      }
      const bg = st.backgroundImage.includes('gradient') ? 'gradient' : h.solid(st.backgroundColor) ? st.backgroundColor.replace(/\s+/g, '') : '';
      if (bg && bg !== parentBg) base.bg = bg;
      const pad: [number, number, number, number] = [parseFloat(st.paddingTop) || 0, parseFloat(st.paddingRight) || 0, parseFloat(st.paddingBottom) || 0, parseFloat(st.paddingLeft) || 0];
      if (pad.some((p) => p >= 4)) base.pad = pad;
      const mw = parseFloat(st.maxWidth);
      if (mw && !st.maxWidth.endsWith('%') && mw < vw) base.maxWidth = mw;
      if (st.textAlign === 'center') base.textAlign = 'center';
      if (depth < 9) {
        const kids: Box[] = [];
        for (const c of elementKids.slice(0, 16)) {
          const k = build(c, ox, oy, depth + 1, bg || parentBg);
          if (k) kids.push(k);
        }
        base.children = kids;
      } else base.children = [];
      return base;
    };

    const pageBg = getComputedStyle(document.body).backgroundColor.replace(/\s+/g, '');
    const out: Array<{ index: number; tag: string; top: number; height: number; width: number; bg?: string; tree: Box }> = [];
    const kept: Element[] = [];
    for (const el of bandEls.slice(0, 18)) {
      const r = el.getBoundingClientRect();
      budget = 0;
      const tree = build(el, r.left, r.top, 0, pageBg);
      if (!tree) continue;
      out.push({ index: kept.length, tag: el.tagName.toLowerCase(), top: Math.round(r.top + window.scrollY), height: Math.round(r.height), width: vw, bg: tree.bg, tree });
      kept.push(el);
    }
    (window as unknown as { __dcBands?: Element[] }).__dcBands = kept;
    return out;
  }) as Promise<RawBand[]>;
}

/** Current document-space rectangles of the bands recorded by collectBands. */
export async function bandRects(page: Page, indexes: readonly number[]): Promise<Array<{ index: number; top: number; height: number }>> {
  return page.evaluate((wanted: number[]) => {
    const bands = (window as unknown as { __dcBands?: Element[] }).__dcBands || [];
    return wanted
      .filter((i) => bands[i] && document.contains(bands[i]))
      .map((i) => {
        const r = bands[i].getBoundingClientRect();
        return { index: i, top: Math.round(r.top + window.scrollY), height: Math.round(r.height) };
      });
  }, [...indexes]);
}
