import { useNavigate, type NavigateOptions } from 'react-router-dom';
import { useCallback } from 'react';
import { flushSync } from 'react-dom';

type ViewTransitionDocument = Document & { startViewTransition?: (cb: () => void) => unknown };

/**
 * Marks that the app has navigated at least once. Page entrance animations only play on a
 * fresh load; after this, the route cross-fade is the only motion, so nothing replays.
 */
export function markInAppNavigation(): void {
  document.documentElement.dataset.nav = 'in-app';
}

/** True once the user has moved between pages inside the app (not on a fresh load). */
export function isInAppNavigation(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.nav === 'in-app';
}

/**
 * Drop-in replacement for useNavigate that cross-fades routes with the View Transitions
 * API. `flushSync` makes React paint the new page inside the transition callback, so the
 * browser captures the real new page (without it, the fade starts from a stale frame and
 * the page jumps when React commits). Falls back to an instant change without support or
 * with reduced motion.
 */
export function useAnimatedNavigate() {
  const navigate = useNavigate();

  return useCallback(
    (to: string, options?: NavigateOptions) => {
      markInAppNavigation();
      const doc = document as ViewTransitionDocument;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (!doc.startViewTransition || reduce) {
        navigate(to, options);
        return;
      }
      doc.startViewTransition(() => {
        flushSync(() => navigate(to, options));
      });
    },
    [navigate],
  );
}
