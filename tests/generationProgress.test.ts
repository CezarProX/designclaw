import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fileMarkers, fileProgress, generationFraction, effectivePhase, fileLabel, formatElapsed,
} from '../src/lib/generationProgress.ts';

const f = (name: string, body = 'x\n') => `=== FILE: ${name} ===\n${body}`;

test('finds markers in order, once each', () => {
  const t = f('kit.css') + f('components.html') + f('kit.css');
  assert.deepEqual(fileMarkers(t), ['kit.css', 'components.html']);
  assert.deepEqual(fileMarkers('no files yet'), []);
});

test('ignores marker-looking text inside a line', () => {
  assert.deepEqual(fileMarkers('see "=== FILE: kit.css ===" in the text'), []);
});

test('a file is finished when the next marker appears', () => {
  const p = fileProgress(f('kit.css') + f('components.html'), 'foundation');
  assert.deepEqual(p, { finished: ['kit.css'], current: 'components.html' });
});

test('the last stylesheet-call file finishes when the guide call starts', () => {
  const t = f('kit.css') + f('components.html') + '\n\n';
  assert.deepEqual(fileProgress(t, 'guide'), { finished: ['kit.css', 'components.html'], current: null });
  assert.equal(fileProgress(t, 'foundation').current, 'components.html');
});

test('everything is finished when generation is done', () => {
  const t = f('kit.css') + f('SKILL.md');
  assert.equal(fileProgress(t, 'guide', true).current, null);
  assert.deepEqual(fileProgress(t, 'guide', true).finished, ['kit.css', 'SKILL.md']);
});

test('phase falls back to the files when the server sent none', () => {
  assert.equal(effectivePhase(f('kit.css'), null), 'foundation');
  assert.equal(effectivePhase(f('kit.css') + f('SKILL.md'), null), 'guide');
  assert.equal(effectivePhase('', 'guide'), 'guide');
});

test('fraction never goes down as the text grows, and never reaches 1 before the end', () => {
  const steps: Array<[string, 'foundation' | 'guide' | null]> = [
    ['', 'foundation'],
    [f('kit.css'), 'foundation'],
    [f('kit.css') + f('components.html'), 'foundation'],
    [f('kit.css') + f('components.html'), 'guide'],
    [f('kit.css') + f('components.html') + f('SKILL.md'), 'guide'],
    [f('kit.css') + f('components.html') + f('SKILL.md') + f('sections/nav.html'), 'guide'],
  ];
  let last = -1;
  for (const [t, ph] of steps) {
    const v = generationFraction(t, ph);
    assert.ok(v >= last, `${v} >= ${last}`);
    assert.ok(v < 1);
    last = v;
  }
  assert.equal(generationFraction('', 'foundation'), 0);
});

test('a very long run keeps the bar under 1', () => {
  const t = f('kit.css') + 'x'.repeat(200_000) + '\n' + f('SKILL.md') + 'y'.repeat(400_000);
  const v = generationFraction(t, 'guide');
  assert.ok(v < 1 && v > 0.9, String(v));
  assert.equal(generationFraction(t, 'guide', true), 1);
});

test('the bar keeps moving while one long file is being written', () => {
  // The guide is the last and longest file: counting files alone froze the bar here
  const before = f('kit.css') + 'x'.repeat(40_000) + '\n' + f('sections/hero.html') + 'h'.repeat(8_000) + '\n' + f('SKILL.md');
  const values = [0, 8_000, 16_000, 24_000].map((n) => generationFraction(before + 'y'.repeat(n), 'guide'));
  for (let i = 1; i < values.length; i++) assert.ok(values[i] > values[i - 1] + 0.03, values.join(', '));
  // and the first call moves the same way before any second file exists
  const early = [5_000, 20_000, 35_000].map((n) => generationFraction(f('kit.css') + 'x'.repeat(n), 'foundation'));
  assert.ok(early[0] < early[1] && early[1] < early[2] && early[2] < 0.5, early.join(', '));
});

test('labels and clock are readable', () => {
  assert.equal(fileLabel('sections/hero-split.html'), 'Section: hero split');
  assert.equal(fileLabel('kit.css'), 'Stylesheet (kit.css)');
  assert.equal(formatElapsed(125_000), '2:05');
  assert.equal(formatElapsed(-5), '0:00');
});
