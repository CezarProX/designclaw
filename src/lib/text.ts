/** Numeric part of a CSS length ("24px 32px" → 24); 0 when there is none. */
export function px(value: string | undefined): number {
  return parseFloat(value ?? '') || 0;
}

/** Shorten on a word boundary. Older extractions stored sample text cut mid-word at ~40 characters. */
export function clipWords(text: string, max: number): string {
  const looksCut = text.length >= 38 && !/[.!?…"”)]$/.test(text);
  if (text.length <= max && !looksCut) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 12 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:]+$/, '')}${text.length > max ? '…' : ''}`;
}
