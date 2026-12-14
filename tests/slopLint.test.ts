import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSlopHue, lintSlop } from '../server/utils/slopLint.js';

const page = (css: string, body = '<h1>Invoices that chase themselves</h1>') => `<!doctype html><html><head><style>${css}</style></head><body>${body}</body></html>`;
const rules = (html: string, allowed?: string[]) => lintSlop(html, { allowedColors: allowed }).map((f) => f.rule);

test('the indigo/violet/purple family is recognised in every notation', () => {
  for (const c of ['#6366f1', '#8b5cf6', '#a855f7', '#ec4899', 'rgb(124, 58, 237)', 'hsl(262 83% 58%)']) {
    assert.deepEqual(rules(page(`.panel{background:${c}}`)), ['violet'], c);
  }
  assert.equal(isSlopHue([20, 110, 245]), false, 'a plain blue is not slop');
  assert.deepEqual(rules(page('.a{color:#0f172a;background:#16a34a;border-color:rgba(255,255,255,.1)}')), []);
});

test('the classic hero panel is caught twice: violet and a hue-to-hue gradient', () => {
  const found = rules(page('.hero-panel{background:linear-gradient(135deg,#6366f1 0%,#a855f7 55%,#ec4899 100%)}'));
  assert.ok(found.includes('violet') && found.includes('hue-gradient'));
});

test('a gradient inside one hue, or between neutrals, is fine', () => {
  assert.deepEqual(rules(page('.a{background:linear-gradient(#ffffff,rgba(255,255,255,.6))} .b{background:linear-gradient(#0f5132,#198754)}')), []);
});

test('colours the design system defines are never flagged', () => {
  assert.deepEqual(rules(page('.btn{background:#533afd}'), ['--brand:#533afd']), []);
  assert.deepEqual(rules(page('.btn{background:#533afd}')), ['violet']);
});

test('gradient text, emoji icons, hype copy and idle animation are reported', () => {
  const html = page('.t{background:linear-gradient(90deg,#f59e0b,#ef4444);-webkit-background-clip:text;background-clip:text} @keyframes float{to{transform:none}}',
    '<h1 class="t">Supercharge your workflow 🚀</h1><p>Seamless and AI-powered.</p>');
  assert.deepEqual(rules(html).sort(), ['emoji', 'gradient-text', 'hue-gradient', 'hype-copy', 'idle-motion'].sort());
});

test('white-to-grey clipped headings (a lit-from-above treatment) are not gradient-text slop', () => {
  assert.deepEqual(rules(page('.lit{background:linear-gradient(#fff,rgba(255,255,255,.6));background-clip:text}')), []);
});

test('copy tells: stock lines, placeholders, exclamation marks', () => {
  const html = page('', '<h1>Unlock the power of invoicing!</h1><p>Trusted by teams worldwide. Join thousands of freelancers. Lorem ipsum for [Company Name].</p>');
  const found = rules(html);
  for (const r of ['hype-copy', 'stock-phrase', 'placeholder', 'exclamation']) assert.ok(found.includes(r), r);
});

test('motion and type defaults: transition all, hover scale, layout animation, heavy headings, shouted labels', () => {
  const css = `h1{font-weight:900} .card{transition:all .3s} .card:hover{transform:scale(1.05)}
  @keyframes grow{from{width:0}to{width:100%}}
  .a{text-transform:uppercase;letter-spacing:.12em}.b{letter-spacing:.1em;text-transform:uppercase}.c{text-transform:uppercase;letter-spacing:3px}`;
  const found = rules(page(css));
  for (const r of ['transition-all', 'hover-scale', 'layout-animation', 'heavy-heading', 'shouted-labels']) assert.ok(found.includes(r), r);
});

test('a coloured glow is reported; neutral shadows and the system\'s own colours are not', () => {
  assert.ok(rules(page('.pill{box-shadow:0 0 24px rgba(34,197,94,.6)}')).includes('colored-glow'));
  assert.deepEqual(rules(page('.card{box-shadow:0 12px 40px rgba(0,0,0,.4)} .press:active{transform:scale(.98)} .x{transition:opacity .2s}')), []);
  assert.deepEqual(rules(page('.pill{box-shadow:0 0 24px rgba(34,197,94,.6)}'), ['--glow: rgb(34,197,94)']), []);
});

test('a careful page passes', () => {
  const html = page('h1{font-weight:600} .btn{transition:background-color .15s,transform .15s} .btn:hover{background:#e5e5e5} .btn:active{transform:scale(.98)} .screen{background:#0b0b0c;color:#f5f5f5} .accent{color:#d99a2b}',
    '<h1>Send the invoice, get paid in nine days</h1><p>Northwind reminds the client on day 3, 7 and 14.</p><a class="btn">Start a free month</a>');
  assert.deepEqual(rules(html), []);
});

const hero = (layer: string) => `<section class="hero">${layer}<div class="hero__inner"><h1>Berth booking for marinas</h1></div></section>`;

test('a filled art field inside a decorative layer behind the heading is flagged', () => {
  assert.ok(rules(hero('<div class="ribbon" aria-hidden="true"><div class="art-field art-field--ribbon"><svg></svg></div></div>')).includes('art-behind-text'));
});

test('bare decorative shapes behind the heading are fine', () => {
  assert.ok(!rules(hero('<div class="ribbon" aria-hidden="true"><svg><path d="M0 0"/></svg></div>')).includes('art-behind-text'));
});

test('an art field inside a media frame next to the text is fine', () => {
  assert.ok(!rules('<section class="split"><div class="media"><div class="art-field"><svg></svg></div></div><h2>Every rule in one place</h2></section>').includes('art-behind-text'));
});
