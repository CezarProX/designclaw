/**
 * Merges the Opus review pass back into the assembled SKILL.md draft as exact,
 * unique find/replace edits (see applyReviewEdits).
 */
function slog(level: 'info' | 'warn' | 'error', msg: string) {
  console[level](`[${new Date().toISOString()}] [review] [${level}] ${msg}`);
}

export function normalizeSectionName(value: string): string {
  return value
    .trim()
    .replace(/^##\s+/, '')
    .replace(/^\d+\.\s*/, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}
interface ReviewEdit {
  readonly section: string;
  readonly find: string;
  readonly replace: string;
}

/**
 * Parse targeted review edits:
 *   EDIT: <section>
 *   <<<FIND
 *   exact text from the draft
 *   ===
 *   replacement text
 *   >>>
 */
export function parseReviewEdits(reviewOutput: string): ReviewEdit[] {
  const edits: ReviewEdit[] = [];
  const re = /^EDIT:\s*(.*)\n<<<FIND\n([\s\S]*?)\n===\n([\s\S]*?)\n>>>[ \t]*$/gm;
  for (const m of reviewOutput.matchAll(re)) {
    if (m[2].trim()) edits.push({ section: m[1].trim(), find: m[2], replace: m[3] });
  }
  return edits;
}

/**
 * Apply review edits as exact string replacements. An edit is applied only when
 * its FIND text occurs exactly once in the draft, so a misquoted or ambiguous
 * edit can never damage unrelated content. Much cheaper than having the review
 * rewrite whole sections.
 */
export function applyReviewEdits(doc: string, reviewOutput: string): string {
  const review = reviewOutput.trim();
  if (!review || /^no corrections needed\.?$/i.test(review)) return doc;

  const edits = parseReviewEdits(review);
  let merged = doc;
  let applied = 0;
  for (const edit of edits) {
    const first = merged.indexOf(edit.find);
    if (first === -1 || merged.indexOf(edit.find, first + 1) !== -1) {
      slog('warn', `Skipped review edit in "${edit.section}": FIND text ${first === -1 ? 'not found' : 'is ambiguous'}`);
      continue;
    }
    merged = merged.slice(0, first) + edit.replace + merged.slice(first + edit.find.length);
    applied++;
  }
  if (edits.length === 0) slog('warn', `Review output had no EDIT blocks: ${review.slice(0, 200)}`);
  else slog('info', `Applied ${applied}/${edits.length} review edit(s)`);
  return merged;
}
