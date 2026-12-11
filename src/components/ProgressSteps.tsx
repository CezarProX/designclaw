import { useEffect, useState, useRef } from 'react';
import { Check, Circle, Loader2, AlertCircle } from 'lucide-react';
import { ThinkingOrb } from 'thinking-orbs';
import type { ExtractionStepName, StepState } from '@/types/extraction';

interface ProgressStepsProps {
  readonly steps: Readonly<Record<ExtractionStepName, StepState>>;
  readonly currentStep: ExtractionStepName | null;
}

const STEP_LABELS: Record<ExtractionStepName, string> = {
  screenshots: 'Snapping all sizes',
  source: 'Grabbing the colors',
  computed: 'Finding the vibe',
  patterns: 'Absorbing the style',
  generation: 'Building your system with Claude',
};

const STEP_ORDER: ExtractionStepName[] = ['screenshots', 'source', 'computed', 'patterns', 'generation'];

function StepIcon({ status }: { readonly status: StepState['status'] }) {
  switch (status) {
    case 'done':
      return (
        <div className="animate-scale-check">
          <Check className="h-5 w-5 text-green-500" />
        </div>
      );
    case 'started':
      return <ThinkingOrb state="working" size={20} aria-hidden="true" />;
    case 'error':
      return <AlertCircle className="h-5 w-5 text-destructive" />;
    default:
      return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground/40" />;
  }
}

/**
 * Steps reveal one at a time. A step becomes visible when:
 * - It's the first step (immediately), OR
 * - The previous step has started (status !== 'pending')
 */
function useVisibleSteps(steps: Readonly<Record<ExtractionStepName, StepState>>): Set<ExtractionStepName> {
  const [visible, setVisible] = useState<Set<ExtractionStepName>>(() => {
    // First step is immediately visible
    return new Set(['screenshots']);
  });

  useEffect(() => {
    const timeouts: NodeJS.Timeout[] = [];

    for (let i = 1; i < STEP_ORDER.length; i++) {
      const name = STEP_ORDER[i];
      const prev = STEP_ORDER[i - 1];

      // Step becomes visible when the previous step is not pending
      if (steps[prev].status !== 'pending' && !visible.has(name)) {
        // Stagger reveals: delay by 120ms between each step
        const timeout = setTimeout(() => {
          setVisible((prev) => new Set([...prev, name]));
        }, 120);
        timeouts.push(timeout);
      }
    }

    return () => {
      timeouts.forEach((t) => clearTimeout(t));
    };
  }, [steps, visible]);

  return visible;
}

/**
 * Stagger the visual display of completed steps.
 * When source/computed/patterns all complete near-simultaneously,
 * show their checkmarks one at a time with a 2s gap.
 *
 * Timeouts live in a ref so state updates don't cancel pending animations.
 */
function useStaggeredCompletion(
  steps: Readonly<Record<ExtractionStepName, StepState>>
): Readonly<Record<ExtractionStepName, StepState['status']>> {
  const [displayedStatuses, setDisplayedStatuses] = useState<Record<ExtractionStepName, StepState['status']>>({
    screenshots: 'pending',
    source: 'pending',
    computed: 'pending',
    patterns: 'pending',
    generation: 'pending',
  });
  const scheduledRef = useRef<Set<ExtractionStepName>>(new Set());
  const timeoutsRef = useRef<NodeJS.Timeout[]>([]);
  const nextDelayRef = useRef(0);

  useEffect(() => {
    STEP_ORDER.forEach((stepName) => {
      const step = steps[stepName];

      if (step.status === 'done' && !scheduledRef.current.has(stepName)) {
        scheduledRef.current.add(stepName);

        const delay = nextDelayRef.current;
        nextDelayRef.current += 2000;

        const timeout = setTimeout(() => {
          setDisplayedStatuses((prev) => ({
            ...prev,
            [stepName]: 'done',
          }));
        }, delay);
        timeoutsRef.current.push(timeout);
      }

      // Pass through 'started' immediately (shows spinner)
      if (step.status === 'started' && !scheduledRef.current.has(stepName)) {
        setDisplayedStatuses((prev) =>
          prev[stepName] === 'started' ? prev : { ...prev, [stepName]: 'started' },
        );
      }
    });
  }, [steps]);

  // Cleanup only on unmount
  useEffect(() => {
    return () => {
      timeoutsRef.current.forEach((t) => clearTimeout(t));
    };
  }, []);

  return displayedStatuses;
}

export function ProgressSteps({ steps, currentStep }: ProgressStepsProps) {
  const visible = useVisibleSteps(steps);
  const displayedStatuses = useStaggeredCompletion(steps);

  return (
    <div className="space-y-3">
      {STEP_ORDER.map((name) => {
        const step = steps[name];
        const displayedStatus = displayedStatuses[name];
        const isActive = name === currentStep;
        const isVisible = visible.has(name);

        return (
          <div
            key={name}
            className={`flex items-center gap-3 rounded-lg px-4 py-3 transition-all duration-500 ease-out ${
              isActive ? 'bg-primary/5' : ''
            } ${displayedStatus === 'done' ? 'opacity-60' : ''} ${
              isVisible
                ? 'translate-y-0 opacity-100'
                : 'pointer-events-none translate-y-3 !opacity-0'
            }`}
          >
            <StepIcon status={displayedStatus} />
            <span className={`flex-1 text-sm ${isActive ? 'font-medium' : ''}`}>
              {STEP_LABELS[name]}
            </span>
          </div>
        );
      })}
    </div>
  );
}
