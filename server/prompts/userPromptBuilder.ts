import type { ExtractedDesignData, DetectedPatterns, HtmlStructure } from '../types.js';

const DATA_URI = /url\(\s*(['"]?)data:[^)]*\)/gi;
const MAX_FONT_SOURCE_CHARS = 600;

/**
 * Compact JSON for the prompt. Pretty-printing costs ~25% more tokens and adds
 * nothing for the model.
 */
function json(value: unknown): string {
  return JSON.stringify(value);
}

/**
 * Font sources can hold base64-embedded font files (captured for the live
 * preview, hundreds of KB each). They are useless to the model and can blow the
 * context window, so strip data URIs and cap each entry.
 */
export function promptSafeData(data: ExtractedDesignData): ExtractedDesignData {
  return { ...data, typography: promptSafeTypography(data) };
}

function promptSafeTypography(data: ExtractedDesignData): ExtractedDesignData['typography'] {
  const fontSources = [...new Set(
    data.typography.fontSources.map((src) => src.replace(DATA_URI, 'url(data:…)').slice(0, MAX_FONT_SOURCE_CHARS)),
  )];
  return { ...data.typography, fontSources };
}

function foundationData(data: ExtractedDesignData) {
  return {
    colors: data.colors,
    typography: promptSafeTypography(data),
    spacing: data.spacing,
    radii: data.radii,
    shadows: data.shadows,
  };
}

/** The classifier says "solid-pill" for any solid button; don't tell the model "pill" for 4px corners. */
function describeButtonStyle(patterns: DetectedPatterns, data: ExtractedDesignData): string {
  const radius = parseFloat(data.components.buttons[0]?.borderRadius ?? '');
  if (patterns.buttonStyle === 'solid-pill' && Number.isFinite(radius) && radius < 16) {
    return `solid (rectangular, ${radius}px radius — not a pill)`;
  }
  return patterns.buttonStyle;
}

/**
 * Tells the model which loadable font to write the skill for. Whoever builds
 * from the skill cannot load a proprietary family, and a weight that is right
 * for the original looks wrong on a fallback.
 */
export function fontPlanBlock(data: ExtractedDesignData): string {
  const plans = data.typography.substitutes ?? [];
  if (plans.length === 0) return '';
  const lines = plans.map((p) => {
    if (p.onGoogleFonts) {
      return `- "${p.original}" is available on Google Fonts as "${p.family}". Load it with: <link rel="stylesheet" href="${p.href}">`;
    }
    const map = Object.entries(p.weights).map(([from, to]) => `${from} → ${to}`).join(', ');
    return `- "${p.original}" is a proprietary font nobody building from the skill can load. Closest free match, measured glyph by glyph: "${p.family}". It looks as heavy as the original at these weights (site weight → ${p.family} weight): ${map}. Load it with: <link rel="stylesheet" href="${p.href}">`;
  });
  return `## FONT PLAN (measured, use it as written)
${lines.join('\n')}

Write the skill for the loadable fonts: the font tokens, the type scale and every recipe use the loadable family first in the stack and its mapped weights (so a heading the site sets at 300 in its own font is written with the mapped weight). Put the <link> tag(s) in Section 2 with a one-line note naming the original font, for teams that own a licence. Never tell the reader to load the proprietary family.
`;
}

/** Measured layouts of real sections, numbered to match the section screenshots. */
export function blueprintBlock(data: ExtractedDesignData): string {
  const sections = data.composition?.sections ?? [];
  if (sections.length === 0) return '';
  const body = sections
    .map((s, i) => `### Section ${i + 1}${s.isHero ? ' (hero — Visual Reference 1)' : ''} — starts ${s.top}px down the page, ${s.height}px tall\n${s.blueprint}`)
    .join('\n\n');
  return `## SECTION BLUEPRINTS [CRITICAL — source for Section 9]
Measured layout of real sections, top to bottom. Indentation = nesting. "row [40% | 50%]" = side-by-side children with widths relative to their parent; "stack" = vertical; "×N repeated items" = N siblings with the same structure; "% wide" is relative to the 1440px page; "overlay" = absolutely positioned; "product-UI mockup" = an app screenshot built in HTML. Text in quotes is the site's own copy, shown only so you can tell slots apart.

${body}
`;
}

const DATA_NOTES = `Notes on the data: colour lists are ordered by visible coverage (most-used first) and only include visible elements; colors.backgrounds[0] is the page background; colors.accents are the saturated colours ranked by coverage (buttons weighted up); components.buttons is ranked by visual prominence (filled, labelled, above the fold first), so buttons[0] is usually — not always — the primary CTA; typography.scale is grouped by style and sorted largest to smallest.`;

function hasHtmlContext(html: HtmlStructure): boolean {
  return Boolean(
    html.skeleton.trim() ||
    html.sectionOutline.length ||
    html.inlineStyles.length ||
    html.dataAttributes.length ||
    html.landmarks.length ||
    html.svgSummary.count ||
    Object.values(html.classMap).some((classes) => classes.length > 0),
  );
}

function buildHtmlContextSections(html: HtmlStructure): string {
  if (!hasHtmlContext(html)) {
    return `## HTML CONTEXT
HTML structure was not captured for this extraction. Do not invent class names, section hierarchy, or DOM patterns beyond what the screenshot, CSS, and computed data support.`;
  }

  return `## HTML DOM SKELETON
\`\`\`html
${html.skeleton}
\`\`\`

## SECTION OUTLINE
${html.sectionOutline.map((s) => `${'  '.repeat(s.depth)}- <${s.tag}> ${s.classes ? `class="${s.classes}"` : ''} heading: "${s.heading}" children: ${s.childCount}`).join('\n')}

## CSS CLASS NAMING CONVENTIONS
${Object.entries(html.classMap)
    .filter(([, v]) => v.length > 0)
    .map(([group, classes]) => `### ${group}\n${(classes as readonly string[]).join(', ')}`)
    .join('\n\n')}

## INLINE STYLE PATTERNS (design-relevant style="" attributes)
${html.inlineStyles.slice(0, 20).join('\n')}

## DATA ATTRIBUTES (animation libraries, state hooks)
${html.dataAttributes.join('\n')}

## SEMANTIC LANDMARKS
${html.landmarks.join('\n')}

## SVG INVENTORY
Count: ${html.svgSummary.count}
${html.svgSummary.samples.join('\n')}`;
}

/**
 * Build the user prompt that accompanies the screenshots for full SKILL.md generation.
 */
export function buildUserPrompt(
  sourceCSS: string,
  data: ExtractedDesignData,
  patterns: DetectedPatterns,
  html: HtmlStructure,
  canonicalTokens?: string,
): string {
  return `Analyze this website and generate a high-agency SKILL.md in the 10-section format.

## AUTHORED SOURCE CSS EXCERPT (design-relevant rules from the site's actual stylesheets)
\`\`\`css
${sourceCSS}
\`\`\`

${canonicalTokens ? `## CANONICAL TOKEN BLOCK (reuse this exact namespace everywhere)
\`\`\`css
${canonicalTokens}
\`\`\`
` : ''}

## COMPUTED STYLE DATA (browser-resolved values)
${DATA_NOTES}
\`\`\`json
${json(foundationData(data))}
\`\`\`

## DETECTED COMPONENTS
\`\`\`json
${json(data.components)}
\`\`\`

## ANIMATIONS & INTERACTIONS [CRITICAL — analyze thoroughly for Section 5]
**CSS Transitions:** ${data.animations.transitions.length} rules found
\`\`\`json
${json(data.animations.transitions.slice(0, 10))}
\`\`\`
**CSS Keyframes:** ${data.animations.keyframes.length} found
\`\`\`json
${json(data.animations.keyframes)}
\`\`\`
**Scroll behavior:** ${data.animations.scrollBehavior}
**Entrance pattern:** ${data.animations.entrancePattern}
**Uses IntersectionObserver (scroll-triggered reveals):** ${data.animations.hasIntersectionObserver}
**Has parallax:** ${data.animations.hasParallax}

### JS Libraries Detected
${data.animations.jsLibraries.length > 0
    ? data.animations.jsLibraries.map((l) => `- **${l.name}** (${l.category})`).join('\n')
    : '- None detected — CSS-only animations'}
${data.animations.smoothScroll.detected ? `\n**Smooth Scroll:** ${data.animations.smoothScroll.library || 'CSS scroll-behavior: smooth'}` : ''}
${data.animations.customCursor.detected ? `\n**Custom Cursor:** follower=${data.animations.customCursor.hasFollower}, values=${data.animations.customCursor.cursorValues.join(', ')}` : ''}
${data.animations.textAnimations.detected ? `\n**Text Animations:** ${data.animations.textAnimations.patterns.join(', ')}` : ''}
${data.animations.pageTransitions.detected ? `\n**Page Transitions:** ${data.animations.pageTransitions.library}` : ''}
${data.animations.preloader.detected ? `\n**Preloader:** ${data.animations.preloader.selector}` : ''}
${data.animations.scrollSnap.detected ? `\n**Scroll Snap:** type=${data.animations.scrollSnap.snapType}, align=${data.animations.scrollSnap.snapAlign}` : ''}
${data.animations.scrollTimeline.detected ? `\n**CSS Scroll Timeline:** detected` : ''}
${data.animations.hoverEffects.length > 0 ? `\n**Hover Transform Effects:**\n${data.animations.hoverEffects.slice(0, 8).map((h) => `  - \`${h.selector}\`: ${h.effect}`).join('\n')}` : ''}
${data.animations.willChangeHints.length > 0 ? `\n**Will-change hints:** ${data.animations.willChangeHints.slice(0, 5).join(', ')}` : ''}

## LAYOUT STRUCTURE
\`\`\`json
${json(data.layout)}
\`\`\`

${fontPlanBlock(data)}
${blueprintBlock(data)}
## PATTERN CLASSIFICATION (use to calibrate dials in Section 1)
- Card system: ${patterns.cardSystem}
- Button style: ${describeButtonStyle(patterns, data)}
- Color strategy: ${patterns.colorStrategy}
- Typography: ${patterns.typographyStrategy}
- Motion: ${patterns.motionStrategy} (use to set MOTION_INTENSITY dial)
- Spacing: ${patterns.spacingStrategy} (use to set VISUAL_DENSITY dial)
- Mode: ${patterns.modeDetected}

${buildHtmlContextSections(html)}

## META
- Page title: ${data.meta.pageTitle}
- Dark mode: ${data.meta.darkMode}
- Custom scrollbar: ${data.meta.hasCustomScrollbar}
- Sections: ${data.layout.sectionCount}
- Has carousel: ${data.layout.hasCarousel}
- Has floating elements: ${data.layout.hasFloatingElements}
- JS libraries count: ${data.animations.jsLibraries.length}
- Smooth scroll: ${data.animations.smoothScroll.detected ? data.animations.smoothScroll.library || 'CSS' : 'none'}
- Custom cursor: ${data.animations.customCursor.detected}
- Text animations: ${data.animations.textAnimations.patterns.join(', ') || 'none'}
- Will-change hints: ${data.animations.willChangeHints.length} elements

## DIAL CALIBRATION HINTS
Use these to set Section 1 baseline values:
- DESIGN_VARIANCE: Look at the screenshot — symmetric grids = low (1-3), offset/overlapping = mid (4-7), masonry/extreme asymmetry = high (8-10)
- MOTION_INTENSITY: "${patterns.motionStrategy}" — no-entrance/fade-only = low (1-3), blur-entrance/slide-up = mid (4-7), scroll-triggered/complex = high (8-10)
- VISUAL_DENSITY: "${patterns.spacingStrategy}" — generous-luxury = low (1-3), standard-saas = mid (4-7), dense-dashboard = high (8-10)

Now generate the complete SKILL.md in the 10-section format.

DATA SOURCES — USE ALL OF THEM:
1. SCREENSHOT — the visual feel, mood, density, asymmetry
2. SOURCE CSS — exact :root variables, gradients, keyframes, authored selectors
3. COMPUTED DATA — browser-resolved colors, fonts, spacing, shadows, component measurements
4. SECTION BLUEPRINTS — measured composition of real sections; the basis for Section 9
5. HTML SKELETON — DOM hierarchy, class naming conventions, semantic structure, nesting depth
6. INLINE STYLES — gradient borders, clip-paths, custom properties used in markup
7. DATA ATTRIBUTES — animation library configuration (AOS, GSAP, Locomotive)
8. SECTION OUTLINE — page flow, heading hierarchy, content organization

Every section of the SKILL.md must be grounded in ACTUAL extracted values — px values, font names, class patterns, transition timings, and colours via their :root variables (raw hex appears only in the :root block and the Section 10 checklist). Never use generic advice.`;
}

/**
 * Build the user prompt for narrative STYLE.md generation.
 * Uses the same extracted data but asks for the 9-section narrative format.
 */
export function buildNarrativeUserPrompt(
  sourceCSS: string,
  data: ExtractedDesignData,
  patterns: DetectedPatterns,
  html: HtmlStructure,
): string {
  return `Analyze this website and generate a comprehensive STYLE.md in the 9-section narrative design system format.

## AUTHORED SOURCE CSS EXCERPT (design-relevant rules from the site's actual stylesheets)
\`\`\`css
${sourceCSS}
\`\`\`

## COMPUTED STYLE DATA (browser-resolved values)
${DATA_NOTES}
\`\`\`json
${json(foundationData(data))}
\`\`\`

## DETECTED COMPONENTS
\`\`\`json
${json(data.components)}
\`\`\`

## ANIMATIONS & INTERACTIONS
**CSS Transitions:** ${data.animations.transitions.length} rules found
\`\`\`json
${json(data.animations.transitions.slice(0, 10))}
\`\`\`
**CSS Keyframes:** ${data.animations.keyframes.length} found
\`\`\`json
${json(data.animations.keyframes)}
\`\`\`
**Scroll behavior:** ${data.animations.scrollBehavior}
**Entrance pattern:** ${data.animations.entrancePattern}
**Uses IntersectionObserver (scroll-triggered reveals):** ${data.animations.hasIntersectionObserver}
**Has parallax:** ${data.animations.hasParallax}

### JS Libraries Detected
${data.animations.jsLibraries.length > 0
    ? data.animations.jsLibraries.map((l) => `- **${l.name}** (${l.category})`).join('\n')
    : '- None detected — CSS-only animations'}
${data.animations.smoothScroll.detected ? `\n**Smooth Scroll:** ${data.animations.smoothScroll.library || 'CSS scroll-behavior: smooth'}` : ''}
${data.animations.customCursor.detected ? `\n**Custom Cursor:** follower=${data.animations.customCursor.hasFollower}` : ''}
${data.animations.textAnimations.detected ? `\n**Text Animations:** ${data.animations.textAnimations.patterns.join(', ')}` : ''}
${data.animations.hoverEffects.length > 0 ? `\n**Hover Effects:**\n${data.animations.hoverEffects.slice(0, 8).map((h) => `  - \`${h.selector}\`: ${h.effect}`).join('\n')}` : ''}

## LAYOUT STRUCTURE
\`\`\`json
${json(data.layout)}
\`\`\`

${blueprintBlock(data)}
## PATTERN CLASSIFICATION
- Card system: ${patterns.cardSystem}
- Button style: ${describeButtonStyle(patterns, data)}
- Color strategy: ${patterns.colorStrategy}
- Typography: ${patterns.typographyStrategy}
- Motion: ${patterns.motionStrategy}
- Spacing: ${patterns.spacingStrategy}
- Mode: ${patterns.modeDetected}

${buildHtmlContextSections(html)}

## META
- Page title: ${data.meta.pageTitle}
- Dark mode: ${data.meta.darkMode}
- Custom scrollbar: ${data.meta.hasCustomScrollbar}
- Sections: ${data.layout.sectionCount}

Now generate the complete STYLE.md in the 9-section narrative format. Write it like a senior designer's handoff document — explain the WHY alongside the WHAT. Use tables for structured data, narrative prose for philosophy, and exact values throughout. Only mention DOM/class naming patterns when the provided extraction data explicitly includes them.`;
}

/**
 * Build a focused prompt for regenerating a single section.
 */
export function buildRegenerationPrompt(
  section: string,
  userContext: string | undefined,
  sourceCSS: string,
  data: ExtractedDesignData,
  patterns: DetectedPatterns,
  canonicalTokens?: string,
): string {
  return `Regenerate the "${section}" section of a SKILL.md for this website.

${userContext ? `USER FEEDBACK: ${userContext}\n` : ''}
## SOURCE CSS
\`\`\`css
${sourceCSS}
\`\`\`

${canonicalTokens ? `## CANONICAL TOKEN BLOCK
\`\`\`css
${canonicalTokens}
\`\`\`
` : ''}

${fontPlanBlock(data)}
## COMPUTED DATA
\`\`\`json
${JSON.stringify(
    {
      colors: data.colors,
      typography: promptSafeTypography(data),
      spacing: data.spacing,
      components: data.components,
      animations: {
        transitions: data.animations.transitions,
        keyframes: data.animations.keyframes,
        scrollBehavior: data.animations.scrollBehavior,
        entrancePattern: data.animations.entrancePattern,
        jsLibraries: data.animations.jsLibraries,
        smoothScroll: data.animations.smoothScroll,
        customCursor: data.animations.customCursor,
        textAnimations: data.animations.textAnimations,
        pageTransitions: data.animations.pageTransitions,
        scrollSnap: data.animations.scrollSnap,
      },
    },
  )}
\`\`\`

${blueprintBlock(data)}
## PATTERNS
- Card: ${patterns.cardSystem}, Button: ${patterns.buttonStyle}, Color: ${patterns.colorStrategy}
- Typography: ${patterns.typographyStrategy}, Motion: ${patterns.motionStrategy}, Mode: ${patterns.modeDetected}

Generate ONLY the "${section}" section with its heading. Use exact CSS values from the source.`;
}
