import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rootTokens, tokensCss, tailwindTheme, slugToken } from '../src/lib/tokens.ts';

const CSS = `
/* fonts: <link ...> */
:root {
  /* surfaces */
  --bg-page: #08090a;
  --text-2: var(--bg-page);   /* points at another token */
  --font-sans: "Inter", system-ui, sans-serif;
  --w-regular: 400; --w-medium: 500;
  --r-lg: 12px;
  --shadow-card: 0 1px 2px rgba(0, 0, 0, 0.4), 0 8px 24px rgba(0,0,0,.2);
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --space-4: 16px;
}
.btn { --bg-page: red; color: var(--text-2); }
@media (max-width: 390px) { :root { --r-lg: 10px; } }
`;

test('reads every :root variable, ignoring comments and rules outside :root', () => {
  const tokens = rootTokens(CSS);
  assert.deepEqual(tokens.map((t) => t.name), ['--bg-page', '--text-2', '--font-sans', '--w-regular', '--w-medium', '--shadow-card', '--ease-out', '--space-4', '--r-lg']);
  assert.equal(tokens.find((t) => t.name === '--bg-page')?.value, '#08090a');
  assert.equal(tokens.find((t) => t.name === '--r-lg')?.value, '10px');
  assert.equal(tokens.find((t) => t.name === '--shadow-card')?.value, '0 1px 2px rgba(0, 0, 0, 0.4), 0 8px 24px rgba(0,0,0,.2)');
});

test('css export is one :root block with every token', () => {
  const out = tokensCss(rootTokens(CSS), 'linear.app');
  assert.match(out, /^\/\* linear\.app: design tokens/);
  assert.equal(out.match(/:root \{/g)?.length, 1);
  assert.match(out, / {2}--w-medium: 500;\n/);
});

test('tailwind theme maps colours, fonts, radii, shadows and easings, and keeps the originals', () => {
  const out = tailwindTheme(rootTokens(CSS), 'linear.app');
  assert.match(out, /--color-bg-page: var\(--bg-page\);/);
  assert.match(out, /--color-text-2: var\(--text-2\);/, 'a token pointing at a colour is a colour');
  assert.match(out, /--font-sans: var\(--font-sans\);/);
  assert.match(out, /--radius-lg: var\(--r-lg\);/);
  assert.match(out, /--shadow-card: var\(--shadow-card\);/);
  assert.match(out, /--ease-out: var\(--ease-out\);/);
  assert.doesNotMatch(out.split('@theme inline')[1], /space-4|w-regular/, 'uncategorised tokens are not invented as utilities');
  assert.match(out.split('@theme inline')[0], /--space-4: 16px;/, 'but they stay available in :root');
});

test('no tokens gives empty but valid blocks, and labels become safe names', () => {
  assert.deepEqual(rootTokens('.a { color: red; }'), []);
  assert.match(tailwindTheme([], 'x'), /@theme inline \{\n\n\}/);
  assert.equal(slugToken('Linear Indigo!'), 'linear-indigo');
  assert.equal(slugToken('  '), 'token');
});
