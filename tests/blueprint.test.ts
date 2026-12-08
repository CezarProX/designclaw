import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrangement, renderBlueprint, selectBands, simplify, type RawBand, type RawBox } from '../server/utils/blueprint.js';

const text = (tag: string, x: number, y: number, w: number, h: number, size: number, t: string): RawBox => ({ tag, kind: 'text', x, y, w, h, fontSize: size, fontWeight: '500', text: t });
const box = (x: number, y: number, w: number, h: number, children: RawBox[], extra: Partial<RawBox> = {}): RawBox => ({ tag: 'div', kind: 'box', x, y, w, h, children, ...extra });
const media = (x: number, y: number, w: number, h: number): RawBox => ({ tag: 'img', kind: 'media', x, y, w, h, radius: 12 });

const card = (x: number): RawBox => box(x, 300, 400, 300, [media(x + 24, 324, 352, 198), text('h3', x + 24, 540, 352, 24, 20, 'Fast'), text('p', x + 24, 570, 352, 20, 15, 'Body copy')], { bg: 'rgb(15,16,17)', radius: 9, border: true, pad: [24, 24, 24, 24] });

const splitBand: RawBand = {
  index: 2, tag: 'section', top: 1800, height: 700, width: 1440, bg: 'rgb(8,9,10)',
  tree: box(0, 0, 1440, 700, [
    box(48, 128, 1344, 444, [
      box(48, 128, 560, 300, [text('h2', 48, 128, 560, 110, 48, 'Purpose-built for modern product teams and agents'), text('p', 48, 260, 480, 60, 17, 'Short lead paragraph')]),
      media(656, 128, 736, 414),
    ], { maxWidth: 1344 }),
  ], { pad: [128, 48, 128, 48] }),
};

const gridBand: RawBand = {
  index: 3, tag: 'section', top: 2600, height: 760, width: 1440,
  tree: box(0, 0, 1440, 760, [text('h2', 96, 96, 700, 60, 40, 'Everything you need'), card(96), card(520), card(944)]),
};

test('single-child wrappers collapse and keep their max-width and padding', () => {
  const s = simplify(splitBand.tree)!;
  assert.equal(s.maxWidth, 1344);
  assert.equal(s.children?.length, 2);
  assert.deepEqual(s.pad, [128, 48, 128, 48]);
});

test('side-by-side children become a row with proportional widths', () => {
  const s = simplify(splitBand.tree)!;
  const a = arrangement(s);
  assert.equal(a.type, 'row');
  if (a.type === 'row') {
    assert.deepEqual(a.widths, [42, 55]);
    assert.equal(a.gap, 48);
  }
});

test('blueprint is short, proportional and names real pieces', () => {
  const bp = renderBlueprint(splitBand);
  assert.match(bp, /^1440x700px, bg rgb\(8,9,10\)/);
  assert.match(bp, /row \[42% \| 55%\] gap 48px, max 1344px, pad 128\/48px/);
  assert.match(bp, /h2 48px\/500 39% wide "Purpose-built for modern product teams a…"/);
  assert.match(bp, /media 51% wide 16:9 r12/);
  assert.ok(bp.split('\n').length <= 27);
});

test('repeated cards are described once with a count', () => {
  const bp = renderBlueprint(gridBand);
  assert.match(bp, /×3 repeated items, each:/);
  assert.equal(bp.match(/surface\(bg rgb\(15,16,17\) r9 border\)/g)?.length, 1);
  assert.match(bp, /h3 20px/);
});

test('selection keeps the hero, drops header/footer and near-duplicate layouts last', () => {
  const hero: RawBand = { index: 0, tag: 'section', top: 0, height: 800, width: 1440, tree: box(0, 0, 1440, 800, [text('h1', 96, 200, 800, 140, 64, 'The headline'), media(96, 400, 1248, 380)]) };
  const footer: RawBand = { ...gridBand, index: 9, tag: 'footer', top: 9000 };
  const dupe: RawBand = { ...gridBand, index: 4, top: 3400 };
  const tiny: RawBand = { ...splitBand, index: 5, top: 4200, height: 120 };
  const picked = selectBands([hero, splitBand, gridBand, dupe, tiny, footer]);
  assert.deepEqual(picked.map((b) => b.index), [0, 2, 3, 4]);
  assert.deepEqual(selectBands([hero, footer]).map((b) => b.index), [0]);
});

test('a busy panel of small text becomes one "product-UI mockup" line', () => {
  const rows = Array.from({ length: 8 }, (_, i) => box(700, 150 + i * 30, 600, 24, [text('span', 710, 152 + i * 30, 200, 16, 13, `ENG-${i} Issue title`), text('span', 1100, 152 + i * 30, 80, 16, 12, 'Todo')]));
  const band: RawBand = { index: 1, tag: 'section', top: 900, height: 600, width: 1440, tree: box(0, 0, 1440, 600, [text('h2', 48, 100, 500, 60, 48, 'Plan'), box(680, 100, 680, 420, rows, { bg: 'rgb(15,16,17)', radius: 12, border: true })]) };
  const bp = renderBlueprint(band);
  assert.match(bp, /product-UI mockup \(built in HTML\) 47% wide/);
  assert.doesNotMatch(bp, /ENG-/);
});

test('cloned nodes and tiny specks do not add noise', () => {
  const band: RawBand = { index: 0, tag: 'section', top: 0, height: 500, width: 1440, tree: box(0, 0, 1440, 500, [
    text('h1', 48, 80, 900, 100, 48, 'Financial infrastructure'), text('h1', 48, 80, 900, 100, 48, 'Financial infrastructure'),
    box(48, 300, 12, 12, [box(50, 302, 8, 8, [], { bg: 'rgb(0,0,0)' })], { radius: 6 }),
    text('p', 48, 340, 600, 40, 18, 'Lead copy'),
  ]) };
  const bp = renderBlueprint(band);
  assert.equal(bp.match(/h1 48px/g)?.length, 1);
  assert.equal(bp.split('\n').length, 4);
});

test('a tall <header> counts as the hero; a short one is chrome', () => {
  const tree = box(0, 0, 1440, 900, [text('h1', 96, 200, 800, 140, 64, 'Headline'), media(96, 400, 1248, 380)]);
  const tall: RawBand = { index: 0, tag: 'header', top: 100, height: 900, width: 1440, tree };
  const short: RawBand = { index: 1, tag: 'header', top: 0, height: 300, width: 1440, tree };
  assert.deepEqual(selectBands([short, tall]).map((b) => b.index), [0]);
});
