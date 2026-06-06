import { useNavigate, type NavigateOptions } from 'react-router-dom';
import { useCallback } from 'react';

/**
 * Drop-in replacement for useNavigate that uses the View Transitions API
 * for a smooth cross-fade between pages. Falls back to instant navigation
 * if the browser doesn't support it.
 */
export function useAnimatedNavigate() {
  const navigate = useNavigate();

  return useCallback(
    (to: string, options?: NavigateOptions) => {
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => void;
      };

      if (doc.startViewTransition) {
        doc.startViewTransition(() => {
          navigate(to, options);
        });
      } else {
        navigate(to, options);
      }
    },
    [navigate],
  );
}
