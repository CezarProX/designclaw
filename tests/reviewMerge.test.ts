import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyReviewEdits } from '../server/services/reviewMerge.js';

const DRAFT = `---
name: demo-design-dna
---

# Demo

## 1. ACTIVE BASELINE CONFIGURATION
* DESIGN_VARIANCE: 4

## 2. DEFAULT ARCHITECTURE & CONVENTIONS
:root {
  --accent: #635bff;
}
Line two of architecture.
Line three of architecture.

## 3. DESIGN ENGINEERING DIRECTIVES (Site-Specific Bias Correction)
Rule 1: never use position: sticky.
Rule 2: keep radius 8px.
`;


test('review edits replace exact unique snippets and leave everything else intact', () => {
  const review = `EDIT: 3. DESIGN ENGINEERING DIRECTIVES
<<<FIND
Rule 1: never use position: sticky.
===
Rule 1: use position: sticky for the nav.
>>>

EDIT: 2. DEFAULT ARCHITECTURE & CONVENTIONS
<<<FIND
  --accent: #635bff;
===
  --accent: #635bff;
  --bg-page: #ffffff;
>>>`;
  const merged = applyReviewEdits(DRAFT, review);
  assert.match(merged, /Rule 1: use position: sticky for the nav\./);
  assert.match(merged, /Rule 2: keep radius 8px\./);
  assert.match(merged, /--bg-page: #ffffff;/);
  assert.match(merged, /Line three of architecture\./);
});

test('review edits whose FIND text is missing or ambiguous are skipped', () => {
  const review = `EDIT: x
<<<FIND
text that does not exist
===
garbage
>>>
EDIT: y
<<<FIND
architecture.
===
REPLACED
>>>`;
  assert.equal(applyReviewEdits(DRAFT, review), DRAFT);
});

test('"No corrections needed." leaves the draft unchanged for edits too', () => {
  assert.equal(applyReviewEdits(DRAFT, 'No corrections needed.'), DRAFT);
});
