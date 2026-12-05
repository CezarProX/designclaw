import puppeteer, { type Browser, type Page, type HTTPRequest } from 'puppeteer';
import { validateUrlSafety } from '../middleware/security.js';

let browser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (browser && browser.connected) {
    return browser;
  }
  // Kill any leftover browser before launching a new one
  if (browser) {
    try { await browser.close(); } catch { /* already dead */ }
    browser = null;
  }
  browser = await puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--no-first-run',
      '--no-zygote',
    ],
  });
  return browser;
}

export async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
}

const VIEWPORTS = [
  { width: 1440, height: 900, label: 'desktop' as const },
  { width: 768, height: 1024, label: 'tablet' as const },
  { width: 390, height: 844, label: 'mobile' as const },
];

const MAX_SCREENSHOT_HEIGHT = 10000;
const NAVIGATION_TIMEOUT = 60000;

/** Domains whose requests we abort to speed up page load */
const BLOCKED_DOMAINS = [
  'google-analytics.com',
  'googletagmanager.com',
  'facebook.net',
  'doubleclick.net',
  'hotjar.com',
  'intercom.io',
  'segment.com',
  'mixpanel.com',
  'sentry.io',
  'fullstory.com',
  'hubspot.com',
  'clarity.ms',
];

const COOKIE_SELECTORS = [
  '[class*="cookie"] button',
  '[class*="Cookie"] button',
  '[id*="cookie"] button',
  '#accept-cookies',
  '#accept-all',
  '[aria-label*="accept" i]',
  '[aria-label*="Accept" i]',
  'button[data-testid*="cookie"]',
  '.cookie-consent button',
  '.cookie-banner button:first-child',
  '[class*="consent"] button:first-child',
  '[class*="gdpr"] button',
];

async function dismissCookieBanner(page: Page): Promise<void> {
  for (const selector of COOKIE_SELECTORS) {
    try {
      const button = await page.$(selector);
      if (button) {
        await button.click();
        await page.evaluate(() => new Promise((r) => setTimeout(r, 1000)));
        return;
      }
    } catch {
      // Continue trying other selectors
    }
  }
}

async function scrollFullPage(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const scrollHeight = document.body.scrollHeight;
    const viewportHeight = window.innerHeight;
    let currentPosition = 0;

    // Scroll in half-viewport increments with enough time for
    // scroll-triggered animations (GSAP ScrollTrigger, AOS, etc.) to fire.
    const step = Math.floor(viewportHeight * 0.5);
    while (currentPosition < scrollHeight) {
      currentPosition += step;
      window.scrollTo({ top: currentPosition, behavior: 'smooth' });
      await new Promise((r) => setTimeout(r, 800));
    }

    // Longer pause at the bottom for late-firing scroll animations
    await new Promise((r) => setTimeout(r, 1500));

    // Scroll back to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await new Promise((r) => setTimeout(r, 1000));
  });
}

/**
 * Wait for preloader/loading overlay to disappear.
 * Many sites show a full-screen loader on initial paint — we need to
 * wait for it to go away before capturing the hero screenshot.
 */
async function waitForPreloader(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const PRELOADER_SELECTORS = [
      '[class*="preload" i]',
      '[class*="loader" i]:not([class*="lazy"]):not(button)',
      '[id*="preload" i]',
      '[id*="loader" i]:not([class*="lazy"])',
      '[class*="loading-screen" i]',
      '[class*="loading-overlay" i]',
      '[class*="page-loader" i]',
      '[class*="site-loader" i]',
      '[data-preloader]',
      '[class*="splash" i]',
      '.pace',
      '.nprogress',
    ];

    const el = document.querySelector(PRELOADER_SELECTORS.join(', '));
    if (!el) return;

    const htmlEl = el as HTMLElement;
    const st = getComputedStyle(htmlEl);

    // Only wait if the preloader is actually visible
    const isVisible =
      st.display !== 'none' &&
      st.visibility !== 'hidden' &&
      parseFloat(st.opacity) > 0 &&
      htmlEl.offsetHeight > 50;

    if (!isVisible) return;

    // Poll until the preloader is hidden or removed (max 8 seconds)
    const start = Date.now();
    const MAX_WAIT = 8000;

    while (Date.now() - start < MAX_WAIT) {
      await new Promise((r) => setTimeout(r, 300));

      // Check if removed from DOM
      if (!document.contains(htmlEl)) return;

      const current = getComputedStyle(htmlEl);
      const gone =
        current.display === 'none' ||
        current.visibility === 'hidden' ||
        parseFloat(current.opacity) < 0.1 ||
        htmlEl.offsetHeight === 0;

      if (gone) return;
    }
  });
}

/**
 * Fast-forward all animations to their end state so every element
 * is fully visible for the screenshot.
 *
 * CRITICAL: Never set `transform: none` globally — it destroys layouts
 * that use transforms for positioning (centering, parallax, offsets).
 * Instead, use the Web Animations API to finish animations properly
 * and only touch opacity/visibility on elements that are still hidden.
 */
async function forceAllVisible(page: Page): Promise<void> {
  await page.evaluate(() => {
    // Remember every inline attribute we touch so removeForceVisible() can put the
    // DOM back the way the site authored it before styles and markup are extracted.
    const w0 = window as unknown as { __dcRestore?: Array<{ el: Element; attr: string; value: string | null }> };
    const restore = w0.__dcRestore || (w0.__dcRestore = []);
    const remember = (el: Element, attr: string) => {
      if (!restore.some((r) => r.el === el && r.attr === attr)) {
        restore.push({ el, attr, value: el.getAttribute(attr) });
      }
    };

    // 1. Fast-forward every running CSS / Web Animation to its end state
    document.getAnimations().forEach((anim) => {
      try { anim.finish(); } catch { /* already finished or idle */ }
    });

    // 2. GSAP — if present, kill all tweens and force final state
    const w = window as unknown as Record<string, unknown>;
    const gsap = w.gsap as {
      globalTimeline?: { getChildren: (deep: boolean) => Array<{ progress: (n: number) => void }> };
      killTweensOf?: (target: string) => void;
      set?: (target: string, props: Record<string, unknown>) => void;
    } | undefined;

    if (gsap?.globalTimeline) {
      try {
        const children = gsap.globalTimeline.getChildren(true);
        for (const tween of children) {
          try { tween.progress(1); } catch { /* skip dead tweens */ }
        }
      } catch { /* GSAP version mismatch */ }
    }

    // 3. AOS library — mark all elements as animated
    document.querySelectorAll('[data-aos]').forEach((el) => {
      remember(el, 'class');
      el.classList.add('aos-animate');
    });

    // 4. Common reveal-library classes — trigger their "visible" state
    const revealMappings: Array<{ selector: string; addClass?: string; removeClass?: string }> = [
      { selector: '.wow', addClass: 'animated' },
      { selector: '[data-scroll]', addClass: 'is-inview' },
      { selector: '.sr-only-anim, .gsap-hidden, .is-hidden', removeClass: 'sr-only-anim gsap-hidden is-hidden' },
      { selector: '[data-scroll-section]', addClass: 'is-inview' },
      { selector: '.reveal, .fade-in, .slide-up, .slide-in', addClass: 'active visible revealed' },
    ];
    for (const { selector, addClass, removeClass } of revealMappings) {
      document.querySelectorAll(selector).forEach((el) => {
        remember(el, 'class');
        if (addClass) el.classList.add(...addClass.split(' '));
        if (removeClass) el.classList.remove(...removeClass.split(' '));
      });
    }

    // 5. Walk visible-area elements and fix those still stuck at opacity: 0
    //    or hidden via transform (translateY off-screen, scale(0), etc.)
    //    ONLY touch opacity, visibility, and clip-path — be careful with transform.
    const all = document.querySelectorAll('body *');
    for (const el of all) {
      const st = getComputedStyle(el);
      const htmlEl = el as HTMLElement;

      if (st.opacity === '0' && htmlEl.offsetParent !== null) {
        remember(el, 'style');
        htmlEl.style.opacity = '1';
      }
      if (st.visibility === 'hidden' && htmlEl.offsetWidth > 0) {
        remember(el, 'style');
        htmlEl.style.visibility = 'visible';
      }

      // Fix elements hidden via clip-path (e.g. clip-path: inset(100%))
      if (st.clipPath && st.clipPath !== 'none' && st.clipPath.includes('100%')) {
        remember(el, 'style');
        htmlEl.style.clipPath = 'none';
      }
    }

    // 6. Kill remaining transition delays so any state change above paints immediately
    const style = document.createElement('style');
    if (document.getElementById('__designclaw_settle')) return;
    style.id = '__designclaw_settle';
    style.textContent = `*, *::before, *::after {
      transition-duration: 0s !important;
      transition-delay: 0s !important;
      animation-duration: 0s !important;
      animation-delay: 0s !important;
    }`;
    document.head.appendChild(style);
  });

  // Let the browser paint the settled state
  await page.evaluate(() => new Promise((r) => setTimeout(r, 600)));
}

/**
 * Remove the injected settle styles so CSS extraction
 * captures the site's original authored styles.
 */
async function removeForceVisible(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.getElementById('__designclaw_settle')?.remove();
    const w = window as unknown as { __dcRestore?: Array<{ el: Element; attr: string; value: string | null }> };
    for (const { el, attr, value } of (w.__dcRestore || []).reverse()) {
      if (value === null) el.removeAttribute(attr);
      else el.setAttribute(attr, value);
    }
    w.__dcRestore = [];
  });
}

interface CaptureResult {
  readonly screenshots: {
    readonly desktopHero: string;
    readonly desktop: string;
    readonly tablet: string;
    readonly mobile: string;
  };
  /** JPEG crops sized for the vision model (see captureAiTiles). */
  readonly aiImages: AiImages;
}

export interface AiImages {
  /** Desktop page below the hero, as 1440px-wide bands. */
  readonly desktopTiles: readonly string[];
  /** Top of the mobile page (two viewports). */
  readonly mobileTop: string | null;
}

export interface CrawlResult extends CaptureResult {
  /** The prepared page, left open at the desktop viewport for style extraction. */
  readonly page: Page;
  /** Stylesheet bodies captured from network responses, keyed by URL. */
  readonly stylesheets: ReadonlyMap<string, string>;
}

/**
 * The vision model downsizes any image whose long edge exceeds ~1568px, so a
 * 1440x10000 full-page capture arrives ~225px wide and unreadable. We send the
 * page as bands instead, each close to the model's native resolution.
 */
const AI_TILE_HEIGHT = 1800;
const AI_MAX_TILES = 4;
const AI_JPEG_QUALITY = 80;
const MOBILE_TOP_HEIGHT = 1688;

/** Evenly spaced band offsets covering [start, pageHeight). Exported for tests. */
export function planTileOffsets(pageHeight: number, start = 900, tileHeight = AI_TILE_HEIGHT, maxTiles = AI_MAX_TILES): number[] {
  if (pageHeight <= start) return [];
  const span = pageHeight - start;
  if (span <= tileHeight) return [start];
  const count = Math.min(maxTiles, Math.ceil(span / tileHeight));
  const last = pageHeight - tileHeight;
  if (count === 1) return [start];
  return Array.from({ length: count }, (_, i) => Math.round(start + ((last - start) * i) / (count - 1)));
}

async function captureAiTiles(page: Page, width: number, pageHeight: number): Promise<string[]> {
  const tiles: string[] = [];
  for (const y of planTileOffsets(pageHeight)) {
    const height = Math.min(AI_TILE_HEIGHT, pageHeight - y);
    if (height < 200) continue;
    const tile = await page.screenshot({
      type: 'jpeg',
      quality: AI_JPEG_QUALITY,
      clip: { x: 0, y, width, height },
      encoding: 'base64',
    });
    tiles.push(tile as string);
  }
  return tiles;
}

// ── Subresource SSRF guard ──
// The entry URL is validated by the route, but the page itself can request
// anything (iframes, images, fetch) — including cloud metadata endpoints that
// would then show up in our screenshots. Check every host once and cache it.
const hostSafetyCache = new Map<string, Promise<boolean>>();

function isHostAllowed(rawUrl: string): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return Promise.resolve(false);
  }
  if (parsed.protocol === 'data:' || parsed.protocol === 'blob:' || parsed.protocol === 'about:') {
    return Promise.resolve(true);
  }
  const key = `${parsed.protocol}//${parsed.host}`;
  let verdict = hostSafetyCache.get(key);
  if (!verdict) {
    verdict = validateUrlSafety(`${key}/`).then((r) => r.valid).catch(() => false);
    hostSafetyCache.set(key, verdict);
    if (hostSafetyCache.size > 2000) hostSafetyCache.clear();
  }
  return verdict;
}

async function handleRequest(req: HTTPRequest): Promise<void> {
  if (req.isInterceptResolutionHandled()) return;
  const reqUrl = req.url();
  try {
    if (BLOCKED_DOMAINS.some((d) => reqUrl.includes(d)) || !(await isHostAllowed(reqUrl))) {
      await req.abort();
    } else {
      await req.continue();
    }
  } catch {
    // Request already handled or page closed
  }
}

const MAX_CAPTURED_SHEETS = 60;
const MAX_SHEET_BYTES = 1_500_000;

/** Record every stylesheet the page downloads, including cross-origin ones. */
function captureStylesheets(page: Page): Map<string, string> {
  const sheets = new Map<string, string>();
  page.on('response', (res) => {
    if (res.request().resourceType() !== 'stylesheet' || !res.ok()) return;
    if (sheets.size >= MAX_CAPTURED_SHEETS) return;
    res.text()
      .then((text) => {
        if (text.length <= MAX_SHEET_BYTES) sheets.set(res.url(), text);
      })
      .catch(() => undefined);
  });
  return sheets;
}

async function configurePage(page: Page): Promise<void> {
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  // Polyfill esbuild's __name helper so page.evaluate() closures don't crash
  await page.evaluateOnNewDocument('window.__name = (fn) => fn;');

  // Set realistic user agent
  await page.setUserAgent(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  );

  // Count IntersectionObserver instances and observed content elements so we can
  // tell whether the site actually uses scroll-triggered reveals (the API always exists).
  await page.evaluateOnNewDocument(`(() => {
    const Native = window.IntersectionObserver;
    if (!Native) return;
    window.__dcIoCount = 0;
    window.__dcIoTargets = 0;
    window.IntersectionObserver = class extends Native {
      constructor(cb, opts) { super(cb, opts); window.__dcIoCount++; }
      observe(target) {
        if (target && !/^(IMG|IFRAME|VIDEO|PICTURE|SOURCE|SCRIPT|LINK)$/.test(target.tagName)) window.__dcIoTargets++;
        return super.observe(target);
      }
    };
  })();`);

  // Block analytics/tracking requests and internal network targets
  await page.setRequestInterception(true);
  page.on('request', (req) => { void handleRequest(req); });
}

async function navigateAndPreparePage(page: Page, url: string): Promise<void> {
  // Try networkidle2 first (allows 2 pending connections),
  // fall back to domcontentloaded if the site is too chatty
  try {
    await page.goto(url, {
      waitUntil: 'networkidle2',
      timeout: NAVIGATION_TIMEOUT,
    });
  } catch (navError: unknown) {
    const msg = navError instanceof Error ? navError.message : '';
    if (msg.includes('timeout') || msg.includes('Timeout')) {
      await page.goto(url, {
        waitUntil: 'domcontentloaded',
        timeout: NAVIGATION_TIMEOUT,
      });
      // Give extra time for rendering after DOM is ready
      await page.evaluate(() => new Promise((r) => setTimeout(r, 3000)));
    } else {
      throw navError;
    }
  }

  await dismissCookieBanner(page);
  await waitForPreloader(page);
  // Wait for web fonts and images to actually settle before we analyze or screenshot.
  await page.evaluate(async () => {
    await Promise.race([
      document.fonts.ready,
      new Promise((r) => setTimeout(r, 8000)),
    ]);

    const imagePromises = Array.from(document.images)
      .filter((img) => img.currentSrc || img.src)
      .slice(0, 80)
      .map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise((resolve) => {
          const done = () => resolve(undefined);
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 3000);
        });
      });

    await Promise.race([
      Promise.all(imagePromises),
      new Promise((r) => setTimeout(r, 5000)),
    ]);

    // Extra wait for late-loading fonts (JS-injected, font-display: swap)
    await new Promise((r) => setTimeout(r, 1500));
  });
}

async function openPreparedPage(url: string): Promise<{ page: Page; stylesheets: Map<string, string> }> {
  const b = await getBrowser();
  const page = await b.newPage();
  try {
    await configurePage(page);
    const stylesheets = captureStylesheets(page);
    await navigateAndPreparePage(page, url);
    return { page, stylesheets };
  } catch (err) {
    await page.close().catch(() => undefined);
    throw err;
  }
}

async function captureAllViewports(page: Page): Promise<CaptureResult> {
  const screenshots: Record<string, string> = {};
  let desktopTiles: string[] = [];
  let mobileTop: string | null = null;

  for (const viewport of VIEWPORTS) {
    await page.setViewport({
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
    });

    if (viewport.label === 'desktop') {
      // Capture desktop hero before scrolling (pristine viewport)
      const heroBuffer = await page.screenshot({
        type: 'png',
        fullPage: false,
        clip: { x: 0, y: 0, width: 1440, height: 900 },
        encoding: 'base64',
      });
      screenshots['desktopHero'] = heroBuffer as string;

      // Scroll to trigger lazy loads and scroll-based animations
      await scrollFullPage(page);

      // Force all elements visible (kills fade-in animations)
      await forceAllVisible(page);
    } else {
      // Wait for layout to settle after viewport change
      await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));
      await forceAllVisible(page);
    }

    // Take screenshot with height cap
    const bodyHeight = await page.evaluate(() => document.body.scrollHeight);
    const clippedHeight = Math.min(bodyHeight, MAX_SCREENSHOT_HEIGHT);

    const screenshotBuffer = await page.screenshot({
      type: 'png',
      fullPage: false,
      clip: {
        x: 0,
        y: 0,
        width: viewport.width,
        height: clippedHeight,
      },
      encoding: 'base64',
    });

    screenshots[viewport.label] = screenshotBuffer as string;

    if (viewport.label === 'desktop') {
      desktopTiles = await captureAiTiles(page, viewport.width, clippedHeight);
    } else if (viewport.label === 'mobile') {
      mobileTop = (await page.screenshot({
        type: 'jpeg',
        quality: AI_JPEG_QUALITY,
        clip: { x: 0, y: 0, width: viewport.width, height: Math.min(clippedHeight, MOBILE_TOP_HEIGHT) },
        encoding: 'base64',
      })) as string;
    }
  }

  return {
    screenshots: {
      desktopHero: screenshots.desktopHero,
      desktop: screenshots.desktop,
      tablet: screenshots.tablet,
      mobile: screenshots.mobile,
    },
    aiImages: { desktopTiles, mobileTop },
  };
}

/** Put the page back to an authored, desktop-sized state for style extraction. */
async function resetForAnalysis(page: Page): Promise<void> {
  await removeForceVisible(page).catch(() => undefined);
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.evaluate(async () => {
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 600));
  });
}

/**
 * Load the URL once, capture every viewport, then hand the same page back for
 * CSS / computed-style / DOM extraction. The caller must close `page`.
 */
export async function crawlSite(url: string): Promise<CrawlResult> {
  const { page, stylesheets } = await openPreparedPage(url);
  try {
    const capture = await captureAllViewports(page);
    await resetForAnalysis(page);
    return { ...capture, page, stylesheets };
  } catch (err) {
    await page.close().catch(() => undefined);
    throw err;
  }
}

/** Screenshots only (closes its page). Kept for scripts that don't need extraction. */
export async function captureScreenshots(url: string): Promise<CaptureResult> {
  const { page } = await openPreparedPage(url);
  try {
    return await captureAllViewports(page);
  } finally {
    await page.close().catch(() => undefined);
  }
}

export async function createAnalysisPage(url: string): Promise<Page> {
  return (await openPreparedPage(url)).page;
}

/**
 * Cut AI bands out of an already-stored full-page PNG (history / narrative,
 * where the live JPEG tiles no longer exist). Renders the PNG in a blank page
 * and screenshots the same band offsets as a live crawl.
 */
export async function tilesFromStoredScreenshot(pngBase64: string, width: number, height: number): Promise<string[]> {
  const b = await getBrowser();
  const page = await b.newPage();
  try {
    await page.setViewport({ width, height: 900, deviceScaleFactor: 1 });
    await page.setContent(
      `<html><body style="margin:0"><img id="shot" style="display:block" src="data:image/png;base64,${pngBase64}"></body></html>`,
      { waitUntil: 'load' },
    );
    return await captureAiTiles(page, width, height);
  } finally {
    await page.close().catch(() => undefined);
  }
}
