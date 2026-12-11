import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { ModelChoice } from '@/types/extraction';

export type ModePhase = 'fast' | 'scan' | 'rest';

export interface ModeState {
  readonly phase: ModePhase;
  /** Bumps on every Fast → Detailed change, so the one-off effects restart from zero. */
  readonly scanId: number;
}

/** Fast → Detailed scans; Detailed on first render or with reduced motion goes straight to rest. */
export function useModeState(value: ModelChoice): ModeState {
  const reduceMotion = useReducedMotion();
  const previous = useRef(value);
  const [state, setState] = useState<ModeState>({ phase: value === 'opus' ? 'rest' : 'fast', scanId: 0 });
  useEffect(() => {
    const from = previous.current;
    previous.current = value;
    if (from === value) return;
    setState((s) => {
      if (value !== 'opus') return { ...s, phase: 'fast' };
      return reduceMotion ? { ...s, phase: 'rest' } : { phase: 'scan', scanId: s.scanId + 1 };
    });
  }, [value, reduceMotion]);
  return state;
}
