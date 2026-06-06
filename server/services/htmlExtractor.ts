import type { Page } from 'puppeteer';

export interface HtmlStructure {
  /** Semantic HTML skeleton — tag hierarchy with classes, data attrs, aria roles */
  readonly skeleton: string;
  /** All unique CSS class names grouped by component type */
  readonly classMap: Readonly<Record<string, readonly string[]>>;
  /** Inline style patterns (style="" attributes with design-relevant values) */
  readonly inlineStyles: readonly string[];
  /** Data attributes used for animations/state (data-aos, data-scroll, etc.) */
  readonly dataAttributes: readonly string[];
  /** SVG icon inventory */
  readonly svgSummary: { readonly count: number; readonly samples: readonly string[] };
  /** Semantic landmark structure */
  readonly landmarks: readonly string[];
  /** Section hierarchy with headings */
  readonly sectionOutline: readonly SectionOutlineEntry[];
}

export interface SectionOutlineEntry {
  readonly tag: string;
  readonly classes: string;
  readonly heading: string;
  readonly childCount: number;
  readonly depth: number;
}

/**
 * Extract a structured representation of the page's HTML.
 * This gives the AI understanding of the DOM hierarchy, component structure,
 * class naming conventions, and semantic organization — not just CSS values.
 *
 * NOTE: All helper functions are wrapped in an object to prevent esbuild
 * from injecting __name() which doesn't exist in the browser context.
 */
export async function extractHtmlStructure(page: Page): Promise<HtmlStructure> {
  return page.evaluate(() => {
    // Wrap helpers in object to avoid esbuild __name injection in browser context
    const h = {
      skipTags: new Set(['script', 'style', 'noscript', 'svg', 'path', 'link', 'meta']),
      textTags: new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'a', 'button', 'span', 'label']),

      getClasses(el: Element, max: number): string {
        return el.className && typeof el.className === 'string'
          ? el.className.split(' ').filter(Boolean).slice(0, max).join(' ')
          : '';
      },

      // ── 1. Build a compact DOM skeleton ──
      buildSkeleton(el: Element, depth: number, maxDepth: number): string {
        if (depth > maxDepth) return '';
        const tag = el.tagName.toLowerCase();
        if (h.skipTags.has(tag)) return '';

        const cls = h.getClasses(el, 4);
        const role = el.getAttribute('role') || '';
        const dataAttrs = Array.from(el.attributes)
          .filter((a) => a.name.startsWith('data-'))
          .map((a) => `${a.name}="${a.value}"`)
          .slice(0, 3)
          .join(' ');

        const indent = '  '.repeat(depth);
        let line = `${indent}<${tag}`;
        if (cls) line += ` class="${cls}"`;
        if (role) line += ` role="${role}"`;
        if (dataAttrs) line += ` ${dataAttrs}`;
        line += '>';

        if (h.textTags.has(tag)) {
          const text = el.textContent?.trim().slice(0, 60) || '';
          if (text) line += ` "${text}"`;
        }

        const children = Array.from(el.children);
        const maxChildren = depth < 3 ? 20 : depth < 5 ? 10 : 5;
        const childLines = children
          .slice(0, maxChildren)
          .map((child) => h.buildSkeleton(child, depth + 1, maxDepth))
          .filter(Boolean);

        if (children.length > maxChildren) {
          childLines.push(`${indent}  <!-- +${children.length - maxChildren} more -->`);
        }

        return childLines.length > 0
          ? [line, ...childLines].join('\n')
          : line;
      },

      // ── 7. Walk sections recursively ──
      walkSections(
        parent: Element,
        depth: number,
        out: Array<{ tag: string; classes: string; heading: string; childCount: number; depth: number }>,
      ) {
        const sections = parent.querySelectorAll(':scope > section, :scope > div[class*="section" i], :scope > article');
        for (const sec of sections) {
          const heading = sec.querySelector('h1, h2, h3, h4')?.textContent?.trim().slice(0, 80) || '';
          const cls = h.getClasses(sec, 4);
          out.push({
            tag: sec.tagName.toLowerCase(),
            classes: cls,
            heading,
            childCount: sec.children.length,
            depth,
          });
          if (depth < 2) h.walkSections(sec, depth + 1, out);
        }
      },
    };

    const skeleton = h.buildSkeleton(document.body, 0, 6);

    // ── 2. Collect all CSS classes grouped by component context ──
    const classMap: Record<string, string[]> = {
      layout: [],
      card: [],
      button: [],
      nav: [],
      hero: [],
      text: [],
      animation: [],
      utility: [],
    };

    const seenClasses = new Set<string>();
    document.querySelectorAll('*').forEach((el) => {
      if (!el.className || typeof el.className !== 'string') return;
      const classes = el.className.split(' ').filter(Boolean);
      for (const cls of classes) {
        if (seenClasses.has(cls)) continue;
        seenClasses.add(cls);

        const lower = cls.toLowerCase();
        if (/grid|col|row|flex|container|wrapper|layout|section/i.test(lower)) classMap.layout.push(cls);
        else if (/card|tile|panel|feature|pricing|testimonial/i.test(lower)) classMap.card.push(cls);
        else if (/btn|button|cta/i.test(lower)) classMap.button.push(cls);
        else if (/nav|header|menu|sidebar|footer/i.test(lower)) classMap.nav.push(cls);
        else if (/hero|banner|splash|above-fold/i.test(lower)) classMap.hero.push(cls);
        else if (/heading|title|subtitle|desc|text|paragraph/i.test(lower)) classMap.text.push(cls);
        else if (/animate|fade|slide|reveal|motion|scroll|parallax|aos|wow|gsap/i.test(lower)) classMap.animation.push(cls);
      }
    });

    for (const key of Object.keys(classMap)) {
      classMap[key] = classMap[key].slice(0, 30);
    }

    // ── 3. Inline style patterns ──
    const inlineStyles: string[] = [];
    document.querySelectorAll('[style]').forEach((el) => {
      const style = el.getAttribute('style') || '';
      if (/gradient|transform|--[a-z]|background|border|shadow|filter|clip-path|mask/i.test(style)) {
        const tag = el.tagName.toLowerCase();
        const cls = h.getClasses(el, 2).replace(/ /g, '.');
        inlineStyles.push(`<${tag}${cls ? '.' + cls : ''}> style="${style.trim().slice(0, 200)}"`);
      }
    });

    // ── 4. Data attributes (animation libraries, state) ──
    const dataAttributes: string[] = [];
    const dataAttrSeen = new Set<string>();
    document.querySelectorAll('*').forEach((el) => {
      for (const attr of el.attributes) {
        if (!attr.name.startsWith('data-')) continue;
        if (['data-reactroot', 'data-reactid', 'data-testid'].includes(attr.name)) continue;
        const key = `${attr.name}="${attr.value}"`;
        if (!dataAttrSeen.has(key) && dataAttrSeen.size < 50) {
          dataAttrSeen.add(key);
          dataAttributes.push(key);
        }
      }
    });

    // ── 5. SVG inventory ──
    const svgs = document.querySelectorAll('svg');
    const svgSamples: string[] = [];
    for (const svg of Array.from(svgs).slice(0, 5)) {
      const viewBox = svg.getAttribute('viewBox') || '';
      const cls = svg.className?.baseVal || '';
      const paths = svg.querySelectorAll('path').length;
      svgSamples.push(`<svg viewBox="${viewBox}" class="${cls}" paths=${paths}>`);
    }

    // ── 6. Semantic landmarks ──
    const landmarks: string[] = [];
    const landmarkEls = document.querySelectorAll(
      'header, nav, main, aside, footer, section, article, [role="banner"], [role="navigation"], [role="main"], [role="complementary"], [role="contentinfo"]'
    );
    for (const el of landmarkEls) {
      const tag = el.tagName.toLowerCase();
      const role = el.getAttribute('role') || '';
      const cls = h.getClasses(el, 3);
      landmarks.push(`<${tag}${role ? ` role="${role}"` : ''}${cls ? ` class="${cls}"` : ''}>`);
    }

    // ── 7. Section outline with headings ──
    const sectionOutline: Array<{
      tag: string; classes: string; heading: string; childCount: number; depth: number;
    }> = [];

    h.walkSections(document.body, 0, sectionOutline);
    const main = document.querySelector('main');
    if (main && sectionOutline.length === 0) h.walkSections(main, 0, sectionOutline);

    return {
      skeleton: skeleton.slice(0, 15000),
      classMap,
      inlineStyles: inlineStyles.slice(0, 30),
      dataAttributes: dataAttributes.slice(0, 50),
      svgSummary: { count: svgs.length, samples: svgSamples },
      landmarks: landmarks.slice(0, 30),
      sectionOutline: sectionOutline.slice(0, 30),
    };
  });
}
