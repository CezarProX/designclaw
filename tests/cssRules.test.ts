import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCss, selectDesignCss, selectorClasses } from '../server/utils/cssRules.js';
import { filterRelevantCSS } from '../server/utils/cssFilter.js';

const MINIFIED = ':root{--brand:#635bff;--bg:#fff;--radius:8px}@font-face{font-family:Sohne;src:url(data:font/woff2;base64,AAAA) format("woff2"),url(/f/sohne.woff2) format("woff2")}'
  + '.btn{background:var(--brand);border-radius:var(--radius)}.btn:hover{transform:translateY(-1px)}'
  + '.unused-utility{margin:0}@media (min-width:768px){.btn{padding:12px 24px}.nope{color:red}}'
  + '@keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1}}.card{animation:fadeUp .4s}'
  + '/* a comment with { braces } */a[href="x{y}"]{color:var(--brand)}';

test('parses minified CSS into rules, nesting @media and ignoring braces in comments/strings', () => {
  const blocks = parseCss(MINIFIED);
  const preludes = blocks.map((b) => b.prelude);
  assert.ok(preludes.includes(':root'));
  assert.ok(preludes.includes('.btn:hover'));
  assert.ok(preludes.includes('a[href="x{y}"]'));
  const media = blocks.find((b) => b.prelude.startsWith('@media'));
  assert.equal(media?.children?.length, 2);
});

test('keeps tokens, fonts, keyframes and DOM-matched rules; drops unused classes and data URIs', () => {
  const out = selectDesignCss([MINIFIED], { usedClasses: ['btn', 'card'] });
  assert.match(out, /--brand:#635bff/);
  assert.match(out, /@font-face/);
  assert.doesNotMatch(out, /base64,AAAA/);
  assert.match(out, /@keyframes fadeUp/);
  assert.match(out, /\.btn:hover/);
  assert.match(out, /@media \(min-width:768px\) \{\n {2}\.btn/);
  assert.doesNotMatch(out, /unused-utility/);
  assert.doesNotMatch(out, /\.nope/);
});

test('respects the character budget even for one huge minified line', () => {
  const rules = Array.from({ length: 5000 }, (_, i) => `.btn-${i}{color:red;padding:${i}px}`).join('');
  const used = Array.from({ length: 5000 }, (_, i) => `btn-${i}`);
  const out = selectDesignCss([rules], { usedClasses: used, maxLength: 20_000 });
  assert.ok(out.length <= 20_500, `got ${out.length}`);
  assert.ok(out.length > 10_000);
});

test('deduplicates identical rules across sheets', () => {
  const out = selectDesignCss(['.btn{color:red}', '.btn{color:red}'], { usedClasses: ['btn'] });
  assert.equal(out.match(/\.btn \{/g)?.length, 1);
});

test('unescapes Tailwind-style class selectors', () => {
  assert.deepEqual(selectorClasses('.md\\:p-4:hover .bg-\\[\\#123\\]'), ['md:p-4', 'bg-[#123]']);
});

test('filterRelevantCSS keeps its old signature and stays under budget', () => {
  const out = filterRelevantCSS([MINIFIED], { classNames: ['btn card'], maxLength: 5000 });
  assert.match(out, /\.btn/);
  assert.ok(out.length <= 5000);
});

test('a :root block larger than the token share is clipped, not dropped', () => {
  const vars = Array.from({ length: 3000 }, (_, i) => `--color-${i}:#${(i % 4096).toString(16).padStart(3, '0')}`).join(';');
  const out = selectDesignCss([`:root{${vars}}.btn{color:var(--color-1)}`], { usedClasses: ['btn'], maxLength: 20_000 });
  assert.match(out, /--color-0:/);
  assert.match(out, /\.btn/);
  assert.ok(out.length <= 20_500);
});
