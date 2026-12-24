import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parts, breakdown } from './tables.js';

test('a number splits into place values', () => {
  assert.deepEqual(parts(4078), [4000, 70, 8]);
});

test('the digits written in each step rebuild the answer', () => {
  const written = (steps, pattern) => Number(steps.map((s) => s.match(pattern)?.[1]).filter((d) => d !== undefined).reverse().join(''));
  for (let i = 0; i < 2000; i++) {
    const a = (i * 7919) % 999983;
    const b = (i * 104729) % 9973;
    const sum = breakdown(a, '+', b);
    const carried = sum.steps.at(-1).startsWith('Write the last') ? 10 ** Math.max(String(a).length, String(b).length) : 0;
    assert.equal(written(sum.steps, /write (\d)/) + carried, a + b, `${a} + ${b}`);
    const [big, small] = a > b ? [a, b] : [b, a];
    assert.equal(written(breakdown(big, '−', small).steps, /− \d = (\d),/), big - small, `${big} − ${small}`);
  }
});

test('multiplying and dividing reverse each other', () => {
  const product = breakdown(478, '×', 36);
  assert.equal(product.answer, 17208);
  assert.match(product.steps.at(-1), /= 17,208$/);
  const back = breakdown(17209, '÷', 36);
  assert.deepEqual([back.answer, back.remainder], [478, 1]);
  assert.equal(breakdown(5, '÷', 0).answer, null);
  assert.equal(breakdown(3, '−', 10).answer, -7);
});
