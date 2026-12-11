import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import {
  EXPECTED_TIME,
  PHASE_LABEL,
  effectivePhase,
  fileLabel,
  fileProgress,
  formatElapsed,
  generationFraction,
  type KitPhase,
} from '@/lib/generationProgress';
import type { ModelChoice } from '@/types/extraction';

/** Longest a run is expected to take, in minutes, per mode (for the "longer than usual" note). */
const USUAL_MAX_MINUTES: Record<ModelChoice, number> = { sonnet: 5, opus: 13 };

/**
 * The real state of the last step: which part is being written, which files are done,
 * how long it has been, and a bar driven by files finished (never by a timer).
 */
export function GenerationStatus({ model, startedAt, text, phase }: {
  readonly model: ModelChoice;
  readonly startedAt: number | undefined;
  readonly text: string;
  readonly phase: KitPhase | null;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const current = effectivePhase(text, phase);
  const { finished, current: writing } = fileProgress(text, phase);
  const fraction = generationFraction(text, phase);
  const elapsed = startedAt ? now - startedAt : 0;
  const slow = elapsed > USUAL_MAX_MINUTES[model] * 60_000;

  return (
    <div className="space-y-3 rounded-lg border border-border p-4" style={{ animation: 'stagger-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}>
      <p className="text-sm font-medium tracking-tight text-foreground">{PHASE_LABEL[current]}</p>

      <div
        role="progressbar"
        aria-label="Design kit progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fraction * 100)}
        className="h-1.5 overflow-hidden rounded-full bg-foreground/10"
      >
        <div className="h-full rounded-full bg-foreground/70 transition-[width] duration-700 ease-out" style={{ width: `${Math.max(2, fraction * 100)}%` }} />
      </div>

      <p className="text-xs font-normal tracking-tight text-muted-foreground">
        {startedAt ? `${formatElapsed(elapsed)} so far. ` : ''}
        {model === 'opus' ? 'Detailed mode' : 'Fast mode'}: {EXPECTED_TIME[model]}.
        {slow ? ' This one is taking longer than usual, but it is still working.' : ''}
      </p>

      {(finished.length > 0 || writing) && (
        <ul className="space-y-1.5">
          {finished.map((name) => (
            <li key={name} className="flex items-center gap-2 text-xs font-normal tracking-tight text-muted-foreground">
              <Check className="h-3.5 w-3.5 text-green-500" aria-hidden="true" />
              {fileLabel(name)}
            </li>
          ))}
          {writing && (
            <li className="flex items-center gap-2 text-xs font-medium tracking-tight text-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              {fileLabel(writing)}
            </li>
          )}
        </ul>
      )}

      <p className="text-xs font-normal tracking-tight text-muted-foreground/70">
        You can leave this page. The work keeps running while DesignClaw stays open, and the home page links back to it.
      </p>
    </div>
  );
}
