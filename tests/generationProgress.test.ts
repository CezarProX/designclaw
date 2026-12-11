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

test('many sections keep the bar under 1', () => {
  let t = f('kit.css') + f('components.html') + f('SKILL.md');
  for (let i = 0; i < 40; i++) t += f(`sections/s${i}.html`);
  const v = generationFraction(t, 'guide');
  assert.ok(v < 1 && v > 0.8);
  assert.equal(generationFraction(t, 'guide', true), 1);
});

test('labels and clock are readable', () => {
  assert.equal(fileLabel('sections/hero-split.html'), 'Section: hero split');
  assert.equal(fileLabel('kit.css'), 'Stylesheet (kit.css)');
  assert.equal(formatElapsed(125_000), '2:05');
  assert.equal(formatElapsed(-5), '0:00');
});
