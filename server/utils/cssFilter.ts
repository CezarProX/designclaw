import { selectDesignCss } from './cssRules.js';

const DEFAULT_MAX_CSS_LENGTH = 60_000;

export interface CssFilterOptions {
  readonly selectors?: readonly string[];
  readonly classNames?: readonly string[];
  readonly maxLength?: number;
}

function classTokens(values: readonly string[]): string[] {
  return values
    .flatMap((value) => value.split(/[\s.]+/))
    .map((token) => token.trim())
    .filter(Boolean);
}

/**
 * Filter CSS to keep design-relevant authored styles under a prompt-friendly
 * budget. Parses real rules (minified CSS included) and prefers tokens, fonts,
 * keyframes and rules whose classes appear in the crawled DOM.
 */
export function filterRelevantCSS(
  sheets: readonly string[],
  options?: CssFilterOptions,
): string {
  const usedClasses = classTokens([...(options?.classNames ?? []), ...(options?.selectors ?? [])]);
  return selectDesignCss(sheets, {
    usedClasses,
    maxLength: options?.maxLength ?? DEFAULT_MAX_CSS_LENGTH,
  });
}
