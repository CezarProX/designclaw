import type { SectionBlueprint } from './utils/blueprint.js';
import type { FontSubstitute } from './utils/fontMatch.js';
// Server-side type definitions
// Re-exports shared types and adds server-only types

export type ModelChoice = 'sonnet' | 'opus';

export interface GenerationInput {
  readonly screenshots: {
    readonly desktopHero: string;
    readonly desktop: string;
    readonly mobile?: string;
    /** JPEG bands of the desktop page sized for the vision model (live extractions only). */
    readonly desktopTiles?: readonly string[];
    /** JPEG crops of the blueprint sections; `number` is the blueprint's 1-based position. */
    readonly sectionCrops?: ReadonlyArray<{ readonly number: number; readonly data: string }>;
    /** JPEG of the top of the mobile page (live extractions only). */
    readonly mobileTop?: string;
  };
  readonly sourceCSS: readonly string[];
  readonly sourceCSSIsFiltered?: boolean;
  readonly extractedData: ExtractedDesignData;
  readonly detectedPatterns: DetectedPatterns;
  readonly htmlStructure: HtmlStructure;
  readonly model: ModelChoice;
}

export interface HtmlStructure {
  readonly skeleton: string;
  readonly classMap: Readonly<Record<string, readonly string[]>>;
  readonly inlineStyles: readonly string[];
  readonly dataAttributes: readonly string[];
  readonly svgSummary: { readonly count: number; readonly samples: readonly string[] };
  readonly landmarks: readonly string[];
  readonly sectionOutline: readonly SectionOutlineEntry[];
}

export interface SectionOutlineEntry {
  readonly tag: string;
  readonly classes: string;
  readonly heading: string;
  readonly childCount: number;
  readonly depth: number;
}

export interface RegenerationInput {
  readonly section: string;
  readonly userContext?: string;
  readonly extractedData: ExtractedDesignData;
  readonly sourceCSS: string;
  readonly detectedPatterns: DetectedPatterns;
  readonly model: ModelChoice;
}

// ── Extraction Pipeline Types (server-side copies) ──

export interface ExtractedDesignData {
  /** Layout blueprints of real sections (absent on extractions made before this existed). */
  readonly composition?: { readonly sections: readonly SectionBlueprint[] };
  readonly colors: {
    readonly backgrounds: readonly string[];
    readonly textColors: readonly string[];
    readonly borders: readonly string[];
    readonly accents: readonly string[];
    readonly gradients: readonly string[];
  };
  readonly typography: {
    readonly fontFamilies: readonly string[];
    readonly fontSources: readonly string[];
    readonly scale: readonly TypeScaleEntry[];
    /** Loadable stand-ins for the site's fonts (absent on older extractions). */
    readonly substitutes?: readonly FontSubstitute[];
  };
  readonly spacing: {
    readonly containerMaxWidth: string;
    readonly containerPadding: string;
    readonly sectionPaddings: readonly string[];
    readonly cardPaddings: readonly string[];
    readonly gaps: readonly string[];
  };
  readonly radii: {
    readonly unique: readonly string[];
    readonly cardRadius: string;
    readonly buttonRadius: string;
    readonly inputRadius: string;
  };
  readonly shadows: {
    readonly unique: readonly string[];
    readonly cardShadow: string;
    readonly buttonShadow: string;
    readonly elevatedShadow: string;
  };
  readonly components: {
    readonly cards: readonly CardComponent[];
    readonly buttons: readonly ButtonComponent[];
    readonly inputs: readonly InputComponent[];
    readonly navigation: NavigationComponent;
    readonly badges: readonly BadgeComponent[];
  };
  readonly animations: {
    readonly transitions: readonly TransitionEntry[];
    readonly keyframes: readonly KeyframeEntry[];
    readonly scrollBehavior: string;
    readonly hasIntersectionObserver: boolean;
    readonly hasParallax: boolean;
    readonly entrancePattern: string;
    /** JS animation/scroll libraries detected on the page */
    readonly jsLibraries: readonly DetectedJsLibrary[];
    /** Smooth scroll implementation details */
    readonly smoothScroll: {
      readonly detected: boolean;
      readonly library: string;
      readonly cssScrollBehavior: string;
    };
    /** Scroll-snap CSS usage */
    readonly scrollSnap: {
      readonly detected: boolean;
      readonly snapType: string;
      readonly snapAlign: string;
    };
    /** Custom cursor effects */
    readonly customCursor: {
      readonly detected: boolean;
      readonly cursorValues: readonly string[];
      readonly hasFollower: boolean;
    };
    /** Text splitting / character animation patterns */
    readonly textAnimations: {
      readonly detected: boolean;
      readonly patterns: readonly string[];
    };
    /** Preloader / loading screen */
    readonly preloader: {
      readonly detected: boolean;
      readonly selector: string;
    };
    /** Hover micro-interactions beyond color (tilt, magnetic, 3D, scale) */
    readonly hoverEffects: readonly HoverEffectEntry[];
    /** Elements with will-change hints */
    readonly willChangeHints: readonly string[];
    /** CSS scroll-timeline / view-timeline usage */
    readonly scrollTimeline: {
      readonly detected: boolean;
      readonly properties: readonly string[];
    };
    /** Page transition library detected */
    readonly pageTransitions: {
      readonly detected: boolean;
      readonly library: string;
    };
  };
  readonly layout: {
    readonly gridPatterns: readonly GridPattern[];
    readonly heroLayout: string;
    readonly sectionCount: number;
    readonly hasCarousel: boolean;
    readonly hasFloatingElements: boolean;
    readonly hasStickyElements: boolean;
  };
  readonly meta: {
    readonly pageTitle: string;
    readonly metaDescription: string;
    readonly favicon: string;
    readonly ogImage: string;
    readonly darkMode: boolean;
    readonly hasCustomScrollbar: boolean;
  };
}

export interface TypeScaleEntry {
  readonly element: string;
  readonly fontSize: string;
  readonly fontWeight: string;
  readonly lineHeight: string;
  readonly letterSpacing: string;
  readonly color: string;
  /** First real family in the stack ('' when only generic fallbacks resolved). */
  readonly fontFamily?: string;
  readonly sampleText: string;
}

export interface CardComponent {
  readonly selector: string;
  readonly background: string;
  readonly borderRadius: string;
  readonly boxShadow: string;
  readonly padding: string;
  readonly border: string;
  readonly hasInnerCard: boolean;
  readonly innerBackground: string;
  readonly innerRadius: string;
}

export interface ButtonComponent {
  readonly selector: string;
  readonly background: string;
  readonly color: string;
  readonly borderRadius: string;
  readonly padding: string;
  readonly fontSize: string;
  readonly fontWeight: string;
  readonly fontFamily: string;
  readonly letterSpacing: string;
  readonly transition: string;
  readonly border: string;
  readonly boxShadow: string;
  readonly textContent: string;
  readonly hasIcon: boolean;
  readonly backgroundImage: string;
  readonly display: string;
  readonly variant: string;
  readonly hoverStyles: Readonly<Record<string, string>>;
  /** Rendered size in px (many buttons are sized by height with no vertical padding). Absent on older extractions. */
  readonly height?: number;
  readonly width?: number;
  /** Gap between the label and an icon, e.g. "8px". */
  readonly gap?: string;
  /** Space actually seen around the label ("<top>px <side>px"), measured from geometry. */
  readonly visualPadding?: string;
}

export interface InputComponent {
  readonly selector: string;
  readonly background: string;
  readonly border: string;
  readonly borderRadius: string;
  readonly padding: string;
  readonly focusStyles: Readonly<Record<string, string>>;
}

export interface NavigationComponent {
  readonly position: string;
  readonly background: string;
  readonly backdropFilter: string;
  readonly height: string;
  readonly layout: string;
}

export interface BadgeComponent {
  readonly selector: string;
  readonly background: string;
  readonly color: string;
  readonly borderRadius: string;
  readonly padding: string;
  readonly fontSize: string;
}

export interface TransitionEntry {
  readonly selector: string;
  readonly property: string;
  readonly duration: string;
  readonly timingFunction: string;
}

export interface KeyframeEntry {
  readonly name: string;
  readonly css: string;
}

export interface GridPattern {
  readonly selector: string;
  readonly columns: string;
  readonly rows: string;
  readonly gap: string;
}

export interface DetectedJsLibrary {
  readonly name: string;
  readonly category: 'scroll' | 'animation' | 'transition' | 'interaction';
  readonly evidence: string;
}

export interface HoverEffectEntry {
  readonly selector: string;
  readonly effect: string;
  readonly css: string;
}

// ── Enriched Color Palette (AI-generated) ──

export interface EnrichedColor {
  readonly hex: string;
  readonly name: string;
  readonly description: string;
}

export interface EnrichedPalette {
  readonly brand: readonly EnrichedColor[];
  readonly accent: readonly EnrichedColor[];
  readonly neutrals: readonly EnrichedColor[];
}

export type CardSystem = 'gradient-border-wrapper' | 'shadow-float' | 'border-card' | 'flat-surface' | 'nested-frame';
export type ButtonStyleType = 'metallic-pill' | 'gradient-shift' | 'solid-pill' | 'ghost' | 'outlined';
export type ColorStrategy = 'monochrome-plus-accent' | 'dual-accent' | 'gradient-heavy' | 'muted-palette';
export type TypographyStrategy = 'single-family' | 'display-plus-body' | 'mono-accent';
export type MotionStrategy = 'blur-entrance' | 'fade-only' | 'slide-up' | 'no-entrance' | 'scroll-triggered';
export type SpacingStrategy = 'generous-luxury' | 'standard-saas' | 'dense-dashboard';
export type ModeDetected = 'void' | 'canvas' | 'other';

export interface DetectedPatterns {
  readonly cardSystem: CardSystem;
  readonly buttonStyle: ButtonStyleType;
  readonly colorStrategy: ColorStrategy;
  readonly typographyStrategy: TypographyStrategy;
  readonly motionStrategy: MotionStrategy;
  readonly spacingStrategy: SpacingStrategy;
  readonly modeDetected: ModeDetected;
}

/**
 * The design kit: the folder an AI builds from. `files` maps whitelisted names
 * (SKILL.md, kit.css, components.html, sections/<name>.html) to their text.
 */
export interface DesignKit {
  readonly files: Readonly<Record<string, string>>;
  /** components.html with kit.css inlined, sanitized for a sandboxed iframe. */
  readonly componentsPreview: string | null;
}
