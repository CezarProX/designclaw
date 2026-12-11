import { useEffect, useState, type CSSProperties } from 'react';
import { RotateCcw } from 'lucide-react';
import type { ExtractedDesignData } from '@/types/extraction';

/* How the site moves, in plain words and shown moving: how fast it reacts, what happens
   when you point at something, and how sections arrive. The CSS values are kept for
   developers behind a disclosure. Nothing loops on its own. */

const SAFE_TIMING = /^(linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end|cubic-bezier\(\s*-?[\d.]+\s*,\s*-?[\d.]+\s*,\s*-?[\d.]+\s*,\s*-?[\d.]+\s*\)|steps\(\s*\d+\s*(,\s*[\w-]+\s*)?\))$/;
const HOVER_PROPS: Record<string, keyof CSSProperties> = {
  transform: 'transform',
  opacity: 'opacity',
  filter: 'filter',
  'background-color': 'backgroundColor',
  color: 'color',
  'box-shadow': 'boxShadow',
  'border-color': 'borderColor',
};

const seconds = (value: string): number => {
  const first = value.split(',')[0].trim();
  const n = parseFloat(first);
  if (!Number.isFinite(n)) return 0;
  return first.endsWith('ms') ? n / 1000 : n;
};

const pretty = (s: number): string => (s < 1 ? `${Math.round(s * 1000)}ms` : `${Number(s.toFixed(2))}s`);

interface Recipe {
  readonly duration: number;
  readonly timing: string;
  readonly properties: readonly string[];
  readonly count: number;
}

/** The site's distinct "duration + curve" pairs, most used first. */
function recipesOf(data: ExtractedDesignData): Recipe[] {
  const groups = new Map<string, { duration: number; timing: string; properties: Set<string>; count: number }>();
  for (const t of data.animations.transitions) {
    const duration = seconds(t.duration);
    const timing = t.timingFunction.split(/,(?![^(]*\))/)[0].trim();
    if (duration <= 0 || duration > 5 || !SAFE_TIMING.test(timing)) continue;
    const key = `${duration}|${timing}`;
    const group = groups.get(key) ?? { duration, timing, properties: new Set<string>(), count: 0 };
    for (const prop of t.property.split(',')) if (prop.trim() && prop.trim() !== 'all') group.properties.add(prop.trim());
    group.count += 1;
    groups.set(key, group);
  }
  // Most used first, skipping near-twins: the same curve within 40% of a duration already shown
  const picked: Array<{ duration: number; timing: string; properties: Set<string>; count: number }> = [];
  for (const group of [...groups.values()].sort((a, b) => b.count - a.count)) {
    const twin = picked.some((p) => p.timing === group.timing && Math.abs(p.duration - group.duration) / Math.max(p.duration, group.duration) < 0.4);
    if (!twin) picked.push(group);
    if (picked.length === 4) break;
  }
  return picked.map((g) => ({ duration: g.duration, timing: g.timing, properties: [...g.properties].slice(0, 3), count: g.count }));
}

interface HoverDemo {
  readonly plain: string;
  readonly css: string;
  readonly style: CSSProperties;
}

/** What a hover rule does, said the way you would describe it to someone watching. */
function plainHover(prop: string, value: string): { kind: string; text: string } | null {
  const num = (re: RegExp) => { const m = value.match(re); return m ? parseFloat(m[1]) : null; };
  if (prop === 'filter') {
    const b = num(/brightness\(\s*([\d.]+%?)/);
    if (b !== null) { const pct = Math.round((/%/.test(value) ? b : b * 100) - 100); return { kind: 'bright', text: pct >= 0 ? `Gets ${pct}% brighter` : `Gets ${-pct}% darker` }; }
    return null;
  }
  if (prop === 'transform') {
    const scale = num(/scale\(\s*([\d.]+)/);
    // Beyond about 15% it is not a button reacting, it is some other element being zoomed
    if (scale !== null) { const pct = Math.round((scale - 1) * 100); return pct === 0 || Math.abs(pct) > 15 ? null : { kind: 'scale', text: pct > 0 ? `Grows ${pct}%` : `Shrinks ${-pct}%` }; }
    const y = num(/translateY\(\s*(-?[\d.]+)px/);
    if (y !== null) return y === 0 || Math.abs(y) > 12 ? null : { kind: 'lift', text: y < 0 ? `Lifts ${-y}px` : `Drops ${y}px` };
    const x = num(/translateX\(\s*(-?[\d.]+)px/);
    if (x !== null) return x === 0 || Math.abs(x) > 12 ? null : { kind: 'slide', text: `Slides ${Math.abs(x)}px sideways` };
    return null;
  }
  if (prop === 'opacity') { const o = parseFloat(value); return Number.isFinite(o) ? { kind: 'fade', text: `Fades to ${Math.round(o * 100)}%` } : null; }
  if (prop === 'box-shadow') return { kind: 'shadow', text: 'Its shadow changes' };
  return { kind: 'colour', text: 'Changes colour' };
}

/** One demo per kind of hover the site uses (three "brighter" rules are one thing to a viewer). */
function hoversOf(data: ExtractedDesignData): HoverDemo[] {
  const out: HoverDemo[] = [];
  const kinds = new Set<string>();
  for (const h of data.animations.hoverEffects ?? []) {
    const [rawProp, ...rest] = (h.effect ?? '').split(':');
    const name = rawProp.trim().toLowerCase();
    const prop = HOVER_PROPS[name];
    const value = rest.join(':').trim().replace(/;$/, '');
    if (!prop || !value || /var\(|url\(|expression/i.test(value)) continue;
    // Not something you can see on its own: a no-op or vanishing opacity, a translate that only positions the element
    if ((prop === 'opacity' && (parseFloat(value) === 1 || parseFloat(value) < 0.2)) || (prop === 'transform' && /translate[XY3d]*\([^)]*%/.test(value))) continue;
    const plain = plainHover(name, value);
    if (!plain || kinds.has(plain.kind)) continue;
    kinds.add(plain.kind);
    out.push({ plain: plain.text, css: `${name}: ${value}`, style: { [prop]: value } as CSSProperties });
    if (out.length === 3) break;
  }
  return out;
}

const ENTRANCES: Record<string, { text: string; from: CSSProperties }> = {
  fade: { text: 'Sections fade in as you scroll down.', from: { opacity: 0 } },
  'fade-only': { text: 'Sections fade in as you scroll down.', from: { opacity: 0 } },
  'slide-up': { text: 'Sections slide up into place as you scroll down.', from: { opacity: 0, transform: 'translateY(18px)' } },
  'blur-entrance': { text: 'Sections come into focus from a blur as you scroll down.', from: { opacity: 0, filter: 'blur(10px)' } },
  blur: { text: 'Sections come into focus from a blur as you scroll down.', from: { opacity: 0, filter: 'blur(10px)' } },
  'scroll-triggered': { text: 'Sections rise into place as you scroll down.', from: { opacity: 0, transform: 'translateY(18px)' } },
};

const EXTRAS: Record<string, string> = {
  marquee: 'A band of text that scrolls by itself',
  counter: 'Numbers that count up',
  typewriter: 'Text that types itself',
};

/** Other moving things on the site, in words a visitor would use. */
function extrasOf(data: ExtractedDesignData): string[] {
  const a = data.animations;
  const out: string[] = [];
  for (const p of a.textAnimations?.detected ? a.textAnimations.patterns : []) out.push(EXTRAS[p] ?? `Animated text (${p})`);
  if (a.scrollSnap?.detected) out.push('Sliders that snap into place');
  if (a.smoothScroll?.detected) out.push('Extra-smooth scrolling');
  if (a.customCursor?.hasFollower) out.push('A custom mouse cursor');
  if (a.hasParallax) out.push('Layers that move at different speeds');
  if (a.scrollTimeline?.detected) out.push('Animations that follow your scrolling');
  const libs = (a.jsLibraries ?? []).map((l) => l.name);
  if (libs.length) out.push(`Built with ${libs.slice(0, 2).join(' and ')}`);
  return [...new Set(out)].slice(0, 6);
}

/** A duration as a person feels it. */
function feelOf(duration: number): { word: string; sentence: string } {
  if (duration <= 0.15) return { word: 'Instant', sentence: 'Things react the moment you touch them.' };
  if (duration <= 0.3) return { word: 'Quick', sentence: 'Things react fast, with a short, soft change.' };
  if (duration <= 0.6) return { word: 'Smooth', sentence: 'Changes take their time and feel relaxed.' };
  return { word: 'Slow and cinematic', sentence: 'Changes are long and deliberate, like a film.' };
}

/** An easing curve as a person sees it. */
function curveOf(timing: string): string {
  if (timing === 'linear') return 'at a steady pace';
  if (timing === 'ease-in') return 'starting slowly, then speeding up';
  if (timing === 'ease-in-out') return 'with a soft start and a soft stop';
  const m = timing.match(/cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)/);
  if (m) {
    const [x1, y1, , y2] = m.slice(1).map(Number);
    if (y1 > 1 || y2 > 1) return 'with a small bounce at the end';
    if (x1 >= 0.5 && y1 <= 0.2) return 'starting slowly, then snapping into place';
  }
  return 'starting fast and settling gently';
}

/** How much slower "slow motion" plays the site's real timings. */
const SLOW_FACTOR = 10;

const plainSeconds = (s: number): string => (s < 1 ? `${Number(s.toFixed(2))} s` : `${Number(s.toFixed(1))} s`);

export function MotionSection({ data }: { readonly data: ExtractedDesignData }) {
  const recipes = recipesOf(data);
  const hovers = hoversOf(data);
  const entrance = ENTRANCES[data.animations.entrancePattern];
  const extras = extrasOf(data);
  // `at` flips on every play: the dot travels across and the entrance bars replay
  const [at, setAt] = useState(false);
  const [entered, setEntered] = useState(true);
  // Real site timings are often a tenth of a second: too fast to study, so they can be slowed down
  const [slow, setSlow] = useState(false);
  const factor = slow ? SLOW_FACTOR : 1;

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => setAt(true), 700);
    return () => clearTimeout(timer);
  }, []);

  if (recipes.length === 0 && hovers.length === 0 && !entrance && extras.length === 0) return null;

  const replay = () => {
    setAt((v) => !v);
    if (!entrance) return;
    setEntered(false);
    requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
  };

  const main = recipes[0];
  const base = main ?? { duration: 0.3, timing: 'ease' };
  const feel = feelOf(base.duration);
  const accent = data.components.buttons[0];
  const hasFill = accent?.background && accent.background !== 'rgba(0, 0, 0, 0)' && accent.background !== 'transparent';

  return (
    <div className="rs-motion">
      <div className="rs-speed-switch">
        <p>{slow ? `Slow motion: everything plays ${SLOW_FACTOR} times slower, so you can see how it moves.` : 'Real speed. Too fast to see? Switch to slow motion.'}</p>
        <div role="group" aria-label="Playback speed">
          <button type="button" data-active={!slow || undefined} aria-pressed={!slow} onClick={() => setSlow(false)}>Real speed</button>
          <button type="button" data-active={slow || undefined} aria-pressed={slow} onClick={() => setSlow(true)}>Slow motion</button>
        </div>
      </div>

      <div className="rs-motion-cards">
        {main && (
          <div className="rs-mcard">
            <p className="rs-label">Speed</p>
            <p className="rs-mcard-big">{feel.word}</p>
            <p className="rs-mcard-text">{feel.sentence} A change takes about {plainSeconds(main.duration)}, {curveOf(main.timing)}.</p>
            <div className="rs-mcard-demo">
              <div className="rs-track-rail">
                <i style={{ left: at ? 'calc(100% - 16px)' : 0, transitionProperty: 'left', transitionDuration: `${main.duration * factor}s`, transitionTimingFunction: main.timing }} />
              </div>
              <button type="button" onClick={replay} className="rs-replay"><RotateCcw size={13} aria-hidden="true" /> Play it</button>
            </div>
          </div>
        )}

        <div className="rs-mcard">
          <p className="rs-label">When you point at a button</p>
          {hovers.length > 0 ? (
            <>
              <p className="rs-mcard-big">{hovers[0].plain}</p>
              <p className="rs-mcard-text">Try it: move your mouse over {hovers.length > 1 ? 'each button' : 'the button'}.</p>
              <div className="rs-mcard-demo rs-mcard-demo--stage" style={{ backgroundColor: data.colors.backgrounds[0] ?? '#111' }}>
                {hovers.map((h) => (
                  <HoverButton key={h.css} demo={h} duration={Math.max(base.duration, 0.12) * factor} timing={base.timing} bg={hasFill ? accent?.background : undefined} color={hasFill ? accent?.color : undefined} radius={accent?.borderRadius} />
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="rs-mcard-big">Stays calm</p>
              <p className="rs-mcard-text">Buttons do not grow, glow or jump when you point at them. At most the colour shifts a little.</p>
            </>
          )}
        </div>

        <div className="rs-mcard">
          <p className="rs-label">When you scroll</p>
          {entrance ? (
            <>
              <p className="rs-mcard-big">Things arrive</p>
              <p className="rs-mcard-text">{entrance.text}</p>
              <div className="rs-mcard-demo rs-mcard-demo--entrance">
                <div className="rs-entrance">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      style={entered
                        ? { opacity: 1, transform: 'none', filter: 'none', transition: ['opacity', 'transform', 'filter'].map((prop) => `${prop} ${slow ? 1.8 : 0.6}s ${base.timing} ${i * (slow ? 270 : 90)}ms`).join(', ') }
                        : { ...entrance.from, transition: 'none' }}
                    />
                  ))}
                </div>
                <button type="button" onClick={replay} className="rs-replay"><RotateCcw size={13} aria-hidden="true" /> Play it</button>
              </div>
            </>
          ) : (
            <>
              <p className="rs-mcard-big">Already there</p>
              <p className="rs-mcard-text">Sections do not animate in. The page is simply there as you scroll.</p>
            </>
          )}
        </div>
      </div>

      {extras.length > 0 && (
        <div>
          <p className="rs-label">Also moving on the site</p>
          <ul className="rs-extras">
            {extras.map((e) => <li key={e}>{e}</li>)}
          </ul>
        </div>
      )}

      {(recipes.length > 0 || hovers.length > 0) && (
        <details className="rs-dev">
          <summary>Exact values, for developers</summary>
          <dl>
            {recipes.map((r) => (
              <div key={`${r.duration}-${r.timing}`}>
                <dt>{r.properties.length ? r.properties.join(', ') : 'transition'}</dt>
                <dd>{pretty(r.duration)} {r.timing}</dd>
              </div>
            ))}
            {hovers.map((h) => (
              <div key={h.css}>
                <dt>hover</dt>
                <dd>{h.css}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}

function HoverButton({ demo, duration, timing, bg, color, radius }: {
  readonly demo: HoverDemo;
  readonly duration: number;
  readonly timing: string;
  readonly bg?: string;
  readonly color?: string;
  readonly radius?: string;
}) {
  const [on, setOn] = useState(false);
  return (
    <span className="rs-hover-item">
      <span
        className="rs-hover-pill"
        tabIndex={0}
        onMouseEnter={() => setOn(true)}
        onMouseLeave={() => setOn(false)}
        onFocus={() => setOn(true)}
        onBlur={() => setOn(false)}
        style={{ backgroundColor: bg, color, borderRadius: radius, transition: `all ${duration}s ${timing}`, ...(on ? demo.style : {}) }}
      >
        Hover me
      </span>
      <span className="rs-hover-plain">{demo.plain}</span>
    </span>
  );
}
