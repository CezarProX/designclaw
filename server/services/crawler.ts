import puppeteer, { type Browser, type Page } from 'puppeteer';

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
      el.classList.add('aos-animate');
      el.removeAttribute('data-aos');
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
        htmlEl.style.opacity = '1';
      }
      if (st.visibility === 'hidden' && htmlEl.offsetWidth > 0) {
        htmlEl.style.visibility = 'visible';
      }

      // Fix elements hidden via clip-path (e.g. clip-path: inset(100%))
      if (st.clipPath && st.clipPath !== 'none' && st.clipPath.includes('100%')) {
        htmlEl.style.clipPath = 'none';
      }
    }

    // 6. Kill remaining transition delays so any state change above paints immediately
    const style = document.createElement('style');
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
  });
}

interface CaptureResult {
  readonly screenshots: {
    readonly desktopHero: string;
    readonly desktop: string;
    readonly tablet: string;
    readonly mobile: string;
  };
}

async function configurePage(page: Page): Promise<void> {
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  // Polyfill esbuild's __name helper so page.evaluate() closures don't crash
  await page.evaluateOnNewDocument('window.__name = (fn) => fn;');

  // Set realistic user agent
  await page.setUserAgent(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  );

  // Block analytics/tracking requests that keep the network busy
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const reqUrl = req.url();
    if (BLOCKED_DOMAINS.some((d) => reqUrl.includes(d))) {
      req.abort();
    } else {
      req.continue();
    }
  });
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

async function openPreparedPage(url: string): Promise<Page> {
  const b = await getBrowser();
  const page = await b.newPage();
  await configurePage(page);
  await navigateAndPreparePage(page, url);
  return page;
}

export async function captureScreenshots(url: string): Promise<CaptureResult> {
  const page = await openPreparedPage(url);
  const screenshots: Record<string, string> = {};
  try {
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
    }
  } finally {
    try {
      await removeForceVisible(page);
    } catch {
      // ignore cleanup failures
    }
    await page.close().catch(() => undefined);
  }

  return {
    screenshots: {
      desktopHero: screenshots.desktopHero,
      desktop: screenshots.desktop,
      tablet: screenshots.tablet,
      mobile: screenshots.mobile,
    },
  };
}

export async function createAnalysisPage(url: string): Promise<Page> {
  return openPreparedPage(url);
}
