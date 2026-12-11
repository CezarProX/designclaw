import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseKitFiles, isKitFileName, sortKitFileNames, inlineKitCss, kitAsPrompt, sanitizeKitFiles, revealWithoutScripts } from '../server/utils/kitFiles.ts';
import { stripActiveContent } from '../server/utils/sampleHtml.ts';

test('parses delimited files and strips code fences', () => {
  const files = parseKitFiles('intro\n=== FILE: kit.css ===\n```css\n:root { --a: #000; }\n```\n=== FILE: sections/hero.html ===\n<section class="hero"></section>\n');
  assert.deepEqual(Object.keys(files), ['kit.css', 'sections/hero.html']);
  assert.equal(files['kit.css'], ':root { --a: #000; }\n');
  assert.equal(files['sections/hero.html'], '<section class="hero"></section>\n');
});

test('drops any file name that is not part of the kit', () => {
  const raw = ['../../etc/passwd', '/abs.css', 'sections/../kit.css', 'sections/a/b.html', 'sections/Hero.html', 'kit.css.bak', 'index.html', '.env', 'sections/.html']
    .map((n) => `=== FILE: ${n} ===\nx\n`).join('');
  assert.deepEqual(parseKitFiles(raw), {});
  for (const bad of ['../kit.css', 'sections/..%2Fx.html', 'SKILL.md/', 'sections\\hero.html']) assert.equal(isKitFileName(bad), false);
  for (const ok of ['SKILL.md', 'kit.css', 'components.html', 'sections/feature-rail.html']) assert.equal(isKitFileName(ok), true);
});

test('ignores empty and oversized files, and caps the count', () => {
  assert.deepEqual(parseKitFiles('=== FILE: kit.css ===\n\n=== FILE: SKILL.md ===\n' + 'x'.repeat(200_001)), {});
  const many = Array.from({ length: 40 }, (_, i) => `=== FILE: sections/s${i}.html ===\n<p></p>\n`).join('');
  assert.equal(Object.keys(parseKitFiles(many)).length, 16);
});

test('orders files for reading', () => {
  assert.deepEqual(
    sortKitFileNames(['sections/footer.html', 'sections/proof.html', 'components.html', 'sections/hero.html', 'kit.css', 'sections/nav.html', 'SKILL.md']),
    ['SKILL.md', 'kit.css', 'components.html', 'sections/nav.html', 'sections/hero.html', 'sections/proof.html', 'sections/footer.html'],
  );
});

test('inlines the stylesheet in place of the link', () => {
  const html = inlineKitCss('<html><head><link rel="stylesheet" href="kit.css"></head><body></body></html>', 'a{color:red}');
  assert.match(html, /<head><style>a\{color:red\}<\/style><\/head>/);
  assert.doesNotMatch(html, /<link/);
});

test('inlined css cannot close the style tag, and a missing link still gets the styles', () => {
  const html = inlineKitCss('<html><head></head><body></body></html>', 'a{}</style><script>alert(1)</script>');
  assert.equal(html.match(/<\/style>/g)?.length, 1);
  assert.match(inlineKitCss('<div>x</div>', 'a{}'), /^<!doctype html><html><head><style>a\{\}<\/style>/);
});

test('css with $ sequences is inserted literally', () => {
  assert.match(inlineKitCss('<head><link href="kit.css" rel="stylesheet"></head>', "a::after{content:'$&$1'}"), /content:'\$&\$1'/);
});

test('prompt form leaves the gallery out', () => {
  const text = kitAsPrompt({ 'components.html': '<p></p>\n', 'SKILL.md': '# s\n', 'kit.css': 'a{}\n' });
  assert.ok(text.startsWith('=== FILE: SKILL.md ==='));
  assert.doesNotMatch(text, /components\.html/);
});

test('kit html files lose scripts and handlers; css and markdown are left alone', () => {
  const out = sanitizeKitFiles({
    'sections/hero.html': '<section onclick="steal()"><script>fetch("//evil")</script><a href="javascript:alert(1)">x</a><iframe src="//evil"></iframe><h1>{{headline}}</h1></section>\n',
    'components.html': '<html><head><link rel="stylesheet" href="kit.css"></head><body onload="x()"><img src=x onerror=alert(1)></body></html>\n',
    'kit.css': '.a::after { content: "<script>"; }\n',
    'SKILL.md': 'Use `onclick=` never. <script> is not allowed.\n',
  }, stripActiveContent);
  assert.doesNotMatch(out['sections/hero.html'], /<script|onclick|javascript:|<iframe/i);
  assert.match(out['sections/hero.html'], /<h1>\{\{headline\}\}<\/h1>/);
  assert.doesNotMatch(out['components.html'], /onload|onerror/i);
  assert.match(out['components.html'], /href="kit\.css"/);
  assert.equal(out['kit.css'], '.a::after { content: "<script>"; }\n');
  assert.equal(out['SKILL.md'], 'Use `onclick=` never. <script> is not allowed.\n');
});

test('content hidden until a script reveals it is shown in script-less previews', () => {
  const css = '.fade-up { opacity: 0; transform: translateY(24px); }\n.fade-up.is-visible { opacity: 1; transform: none; }\n.ghost { opacity: 0; }\n@keyframes k { 0% { opacity: 0; } }';
  const html = '<h1 class="t-lit fade-up">A</h1><p class="fade-up is-visible">B</p><i class="ghost">C</i><b class="other">D</b>';
  assert.equal(
    revealWithoutScripts(html, css),
    '<h1 class="t-lit fade-up is-visible">A</h1><p class="fade-up is-visible">B</p><i class="ghost">C</i><b class="other">D</b>',
  );
  assert.equal(revealWithoutScripts(html, '.a { color: red; }'), html);
});
