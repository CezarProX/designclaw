// ── Extraction Pipeline Types ──

export interface CrawlConfig {
  readonly url: string;
  readonly viewports: readonly ViewportConfig[];
  readonly fullPage: boolean;
  readonly waitForSelectors: readonly string[];
  readonly scrollBehavior: 'smooth' | 'auto';
}

export interface ViewportConfig {
  readonly width: number;
  readonly height: number;
  readonly label: 'desktop' | 'tablet' | 'mobile';
}

export interface ExtractedDesignData {
  /** Layout blueprints of real sections (absent on older extractions). */
  readonly composition?: {
    readonly sections: ReadonlyArray<{
      readonly index: number; readonly top: number; readonly height: number;
      readonly isHero: boolean; readonly blueprint: string;
    }>;
  };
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
    /** A free, loadable stand-in for each of the site's fonts (absent on older extractions). */
    readonly substitutes?: ReadonlyArray<{ readonly original: string; readonly family: string; readonly onGoogleFonts: boolean }>;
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
    /* The rest is absent on older extractions */
    readonly hoverEffects?: ReadonlyArray<{ readonly selector: string; readonly effect: string; readonly css?: string }>;
    readonly jsLibraries?: ReadonlyArray<{ readonly name: string; readonly category?: string }>;
    readonly textAnimations?: { readonly detected: boolean; readonly patterns: readonly string[] };
    readonly scrollSnap?: { readonly detected: boolean };
    readonly smoothScroll?: { readonly detected: boolean };
    readonly customCursor?: { readonly detected: boolean; readonly hasFollower?: boolean };
    readonly scrollTimeline?: { readonly detected: boolean };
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
  /** Rendered size in px, when the extractor measured it. */
  readonly height?: number;
  readonly width?: number;
  /** Space between the label and its icon (column-gap), when measured. */
  readonly gap?: string;
  /** Space from the button's edge to its first glyph ("<top>px <side>px"): includes inner wrappers and the border. */
  readonly visualPadding?: string;
  readonly hasIcon: boolean;
  readonly backgroundImage: string;
  readonly display: string;
  readonly variant: string;
  readonly hoverStyles: Readonly<Record<string, string>>;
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

// ── Pattern Detection Types ──

export type CardSystem = 'gradient-border-wrapper' | 'shadow-float' | 'border-card' | 'flat-surface' | 'nested-frame';
export type ButtonStyle = 'metallic-pill' | 'gradient-shift' | 'solid-pill' | 'ghost' | 'outlined';
export type ColorStrategy = 'monochrome-plus-accent' | 'dual-accent' | 'gradient-heavy' | 'muted-palette';
export type TypographyStrategy = 'single-family' | 'display-plus-body' | 'mono-accent';
export type MotionStrategy = 'blur-entrance' | 'fade-only' | 'slide-up' | 'no-entrance' | 'scroll-triggered';
export type SpacingStrategy = 'generous-luxury' | 'standard-saas' | 'dense-dashboard';
export type ModeDetected = 'void' | 'canvas' | 'other';

export interface DetectedPatterns {
  readonly cardSystem: CardSystem;
  readonly buttonStyle: ButtonStyle;
  readonly colorStrategy: ColorStrategy;
  readonly typographyStrategy: TypographyStrategy;
  readonly motionStrategy: MotionStrategy;
  readonly spacingStrategy: SpacingStrategy;
  readonly modeDetected: ModeDetected;
}

// ── SSE Event Types ──

export type ExtractionStepName = 'screenshots' | 'source' | 'computed' | 'patterns' | 'generation';
export type StepStatus = 'pending' | 'started' | 'done' | 'error';

export interface SSEProgressEvent {
  readonly step: ExtractionStepName;
  readonly status: StepStatus;
  readonly viewport?: string;
  readonly screenshotData?: string;
}

export interface SSEChunkEvent {
  readonly step: 'chunk';
  readonly text: string;
}

export interface SSEErrorEvent {
  readonly step: 'error';
  readonly message: string;
}

export type SSEEvent = SSEProgressEvent | SSEChunkEvent | SSEErrorEvent;

// ── Frontend State Types ──

export type ExtractionStatus = 'idle' | 'extracting' | 'generating' | 'done' | 'error';
export type ModelChoice = 'sonnet' | 'opus';

export interface StepState {
  readonly status: StepStatus;
  readonly startedAt?: number;
  readonly completedAt?: number;
}

export interface ExtractionState {
  readonly status: ExtractionStatus;
  readonly url: string;
  readonly model: ModelChoice;
  readonly currentStep: ExtractionStepName | null;
  readonly steps: Readonly<Record<ExtractionStepName, StepState>>;
  readonly screenshots: {
    readonly desktopHero: string | null;
    readonly desktop: string | null;
    readonly tablet: string | null;
    readonly mobile: string | null;
  };
  readonly extractedData: ExtractedDesignData | null;
  readonly detectedPatterns: DetectedPatterns | null;
  readonly skillMd: string;
  readonly extractionId: string | null;
  readonly error: string | null;
}

/** The folder an AI builds from: SKILL.md, kit.css, components.html, sections/<name>.html. */
export interface DesignKit {
  readonly files: Readonly<Record<string, string>>;
  /** components.html made self-contained and sanitized for a sandboxed iframe. */
  readonly componentsPreview: string | null;
}

// ── Database Model Types ──

export interface Extraction {
  readonly id: string;
  readonly url: string;
  readonly domain: string;
  readonly model: ModelChoice;
  readonly status: string;
  readonly skill_md: string | null;
  readonly extracted_data: ExtractedDesignData | null;
  readonly detected_patterns: DetectedPatterns | null;
  readonly source_css: string | null;
  readonly design_tagline: string | null;
  readonly design_description: string | null;
  readonly enriched_palette: EnrichedPalette | null;
  /** Proof sample built from the SKILL.md (absent until the user builds one). */
  readonly sample_html?: string | null;
  /** The design kit; absent on extractions made before kits existed. */
  readonly kit?: DesignKit | null;
  readonly error: string | null;
  readonly created_at: string;
  readonly updated_at: string;
  readonly completed_at: string | null;
}

export interface Screenshot {
  readonly id: string;
  readonly extraction_id: string;
  readonly viewport: 'desktopHero' | 'desktop' | 'tablet' | 'mobile';
  readonly storage_path: string;
  readonly width: number;
  readonly height: number;
  readonly created_at: string;
}

export interface Regeneration {
  readonly id: string;
  readonly extraction_id: string;
  readonly section: string;
  readonly user_context: string | null;
  readonly result: string;
  readonly model: string;
  readonly created_at: string;
}
