import { useRef, useState, type KeyboardEvent } from 'react';
import { motion, type Transition, type Variants } from 'framer-motion';
import type { ModelChoice } from '@/types/extraction';
import type { ModeState } from '@/hooks/use-mode-state';

/* Fast / Detailed toggle for the extraction card.
   Selecting Detailed plays one moment: a soft violet band crosses the card twice and the
   card border lights violet, then settles faint while Detailed stays on. Hovering (or
   keyboard-focusing) an option shows what it actually means: which model, how long it takes. */

const OPTIONS = [
  { value: 'sonnet', label: 'Fast', model: 'Fast model', gain: 'about 5 minutes' },
  { value: 'opus', label: 'Detailed', model: 'Strongest model', gain: '10 to 12 minutes, richer kit' },
] as const satisfies ReadonlyArray<{ value: ModelChoice; label: string; model: string; gain: string }>;

const EASE: [number, number, number, number] = [0.3, 0, 0, 1];
const SLIDE: Transition = { type: 'tween', duration: 0.22, ease: EASE };
const PASS_SECONDS = 0.8;

/* ── Card layers: the two scan passes and the violet border ── */
const BAND: Variants = {
  fast: { opacity: 0, transition: { duration: 0.3 } },
  rest: { opacity: 0 },
  scan: {
    // A full transform string (not `x`) so it runs as a compositor animation
    transform: ['translateX(-100%)', 'translateX(230%)'],
    opacity: [0, 1, 1, 0],
    transition: { duration: PASS_SECONDS, ease: [0.45, 0, 0.55, 1], times: [0, 0.18, 0.82, 1], repeat: 1, repeatDelay: 0.08 },
  },
};
const BORDER: Variants = {
  fast: { opacity: 0, transition: { duration: 0.5, ease: 'easeOut' } },
  rest: { opacity: 0.32, transition: { duration: 0.2 } },
  scan: { opacity: [0, 1, 1, 0.32], transition: { duration: 3.1, times: [0, 0.06, 0.64, 1], ease: ['easeOut', 'linear', 'easeInOut'] } },
};
const BORDER_GLOW: Variants = {
  fast: { opacity: 0, transition: { duration: 0.4 } },
  rest: { opacity: 0 },
  scan: { opacity: [0, 0.8, 0.8, 0], transition: { duration: 3.1, times: [0, 0.06, 0.64, 1], ease: ['easeOut', 'linear', 'easeInOut'] } },
};

/** Layers inside the composer card (it clips them). Pointer-transparent and hidden from AT. */
export function CardScan({ state }: { readonly state: ModeState }) {
  return (
    <span className="lp-scan" aria-hidden="true">
      <motion.span className="lp-scan-band" initial={false} animate={state.phase} variants={BAND} />
      <motion.span className="lp-scan-border" initial={false} animate={state.phase} variants={BORDER} />
      <motion.span className="lp-scan-glow" initial={false} animate={state.phase} variants={BORDER_GLOW} />
    </span>
  );
}

export function ModeToggle({ value, onChange, disabled, state }: {
  readonly value: ModelChoice;
  readonly onChange: (v: ModelChoice) => void;
  readonly disabled: boolean;
  readonly state: ModeState;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [peek, setPeek] = useState<ModelChoice | null>(null);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const next = value === 'opus' ? 0 : 1;
    onChange(OPTIONS[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div className="lp-seg-wrap">
      <div role="radiogroup" aria-label="Extraction mode" className="lp-seg" data-mode={value} onKeyDown={onKeyDown} onPointerLeave={() => setPeek(null)}>
        {OPTIONS.map((o, i) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              ref={(el) => { refs.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={active}
              aria-description={`${o.model}, ${o.gain}`}
              tabIndex={active ? 0 : -1}
              disabled={disabled}
              className="lp-seg-option"
              data-active={active || undefined}
              onClick={() => { if (!active) onChange(o.value); }}
              data-value={o.value}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPeek(o.value); }}
              onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setPeek(o.value); }}
              onBlur={() => setPeek(null)}
            >
              {active && <motion.span layoutId="lp-seg-thumb" className="lp-seg-thumb" transition={SLIDE} />}
              <span className="lp-seg-label">{o.label}</span>
            </button>
          );
        })}
      </div>
      {/* Both hints are always rendered and only their opacity changes: no mounting,
          no movement, so the text never shimmers on sub-pixel positions. */}
      <span className="lp-seg-hint" data-peek={peek ?? undefined} aria-hidden="true">
        {OPTIONS.map((o) => (
          <span key={o.value} data-value={o.value}>
            {o.model}<span className="lp-seg-hint-gain"> · {o.gain}</span>
          </span>
        ))}
      </span>
    </div>
  );
}
