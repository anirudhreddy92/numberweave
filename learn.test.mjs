import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as l from './learn.js';

const each = (levels, check) => {
  for (const id of Object.keys(levels)) for (let seed = 0; seed < 200; seed++) check(id, String(seed), levels[id]);
};

test('a fact goes from weak to known, and slow answers do not count as known', () => {
  const facts = {};
  const key = l.factKey('×', 8, 7);
  assert.equal(key, '×:7:8');
  assert.equal(l.factStatus(facts, key), 'new');
  l.recordFact(facts, key, false, 2000, 100);
  assert.equal(l.factStatus(facts, key), 'weak');
  for (let i = 0; i < 4; i++) l.recordFact(facts, key, true, 9000, 100);
  assert.equal(l.factStatus(facts, key), 'learning');
  l.recordFact(facts, key, true, 1500, 100);
  assert.equal(l.factStatus(facts, key), 'known');
  assert.ok(facts[key].due > 100);
});

test('mistakes are asked first and resting facts last', () => {
  const facts = {};
  l.recordFact(facts, '×:7:8', false, 1000, 100);
  for (let i = 0; i < 4; i++) l.recordFact(facts, '×:2:2', true, 1000, 100);
  const asked = l.pickFacts(facts, 'builder', () => 0.5, 100);
  assert.equal(asked.length, l.FACT_COUNT);
  assert.deepEqual([asked[0].a, asked[0].b], [7, 8]);
  assert.ok(!asked.some((f) => f.a === 2 && f.b === 2));
  assert.equal(new Set(asked.map((f) => l.factKey(f.op, f.a, f.b))).size, asked.length);
});

test('a family lists each sum once', () => {
  assert.deepEqual(l.family('×', 7, 8), ['7 × 8 = 56', '8 × 7 = 56', '56 ÷ 7 = 8', '56 ÷ 8 = 7']);
  assert.equal(l.family('+', 4, 4).length, 2);
});

test('every fact has a trick without nonsense in it', () => {
  for (const op of ['+', '×']) {
    for (let a = 1; a <= 12; a++) for (let b = a; b <= 12; b++) assert.doesNotMatch(l.trick(op, a, b), /undefined|NaN|-\d/, `${a}${op}${b}`);
  }
});

test('estimates score by closeness', () => {
  assert.deepEqual([100, 108, 118, 140].map((g) => l.estimatePoints(g, 100)), [3, 2, 1, 0]);
  each(l.ESTIMATE_LEVELS, (id, seed) => {
    for (const q of l.generateEstimates(id, seed).questions) assert.ok(q.exact > 0 && Number.isInteger(q.exact));
  });
});

test('rounding answers are the nearer end', () => {
  each(l.ROUND_LEVELS, (id, seed) => {
    for (const q of l.generateRounding(id, seed).questions) assert.equal(q.answer, Math.round(q.n / q.unit) * q.unit);
  });
});

test('sense check has one right answer and the clues rule out the others', () => {
  each(l.SENSE_LEVELS, (id, seed) => {
    for (const q of l.generateSense(id, seed).questions) {
      assert.equal(new Set(q.choices).size, 3, q.text);
      assert.ok(q.choices.every((c) => Number.isInteger(c) && c > 0), `${q.text} ${q.choices}`);
      const last = Number(q.why.match(/end in (\d)/)[1]);
      assert.equal(q.answer % 10, last);
    }
  });
});

test('trick steps end at the right answer', () => {
  each(l.TRICK_LEVELS, (id, seed) => {
    for (const q of l.generateTricks(id, seed).questions) {
      const [a, op, b] = q.text.split(' ');
      assert.equal(q.steps.at(-1)[1], op === '+' ? +a + +b : a * b, q.text);
    }
  });
});
