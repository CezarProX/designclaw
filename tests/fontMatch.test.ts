import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleFontsHref, mapWeights, pickSubstitute, shapeDistance, type FontProfile, type GlyphMetrics } from '../server/utils/fontMatch.js';

const m = (weight: number, ink: number, o: Partial<GlyphMetrics> = {}): GlyphMetrics => ({ weight, xHeight: 0.52, capHeight: 0.72, advance: 0.5, iWidth: 0.1, ink, mono: false, ...o });
const site: FontProfile = { family: 'sohne-var', metrics: [m(300, 0.16), m(400, 0.19), m(500, 0.22)] };
const inter: FontProfile = { family: 'Inter', metrics: [m(300, 0.13, { xHeight: 0.54 }), m(400, 0.16, { xHeight: 0.54 }), m(500, 0.19, { xHeight: 0.54 }), m(600, 0.22, { xHeight: 0.54 })] };
const serif: FontProfile = { family: 'Lora', metrics: [m(400, 0.19, { iWidth: 0.3 })] };
const mono: FontProfile = { family: 'JetBrains Mono', metrics: [m(400, 0.19, { mono: true, advance: 0.6 })] };

test('a sans is matched to the closest sans, never to a serif or mono', () => {
  const pick = pickSubstitute(site, [serif, mono, inter])!;
  assert.equal(pick.family, 'Inter');
  assert.ok(shapeDistance(site, serif) > shapeDistance(site, inter));
  assert.ok(shapeDistance(site, mono) >= 10);
});

test('weights are mapped by how heavy they look, not by number', () => {
  // The original looks heavier at every weight, so each one moves up a step on the stand-in
  assert.deepEqual(mapWeights(site, inter), { '300': 400, '400': 500, '500': 600 });
});

test('the stylesheet URL lists the mapped weights once, sorted', () => {
  assert.equal(googleFontsHref('DM Sans', [500, 400, 500]), 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500&display=swap');
  assert.match(pickSubstitute(site, [inter])!.href, /family=Inter:wght@400;500;600/);
});

test('no measurements means no substitute', () => {
  assert.equal(pickSubstitute({ family: 'x', metrics: [] }, [inter]), null);
  assert.equal(pickSubstitute(site, []), null);
});
