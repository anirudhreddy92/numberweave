import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TARGET_LEVELS, generateTarget, solve, replay, combine, targetStars } from './target.js';

for (const [id, level] of Object.entries(TARGET_LEVELS)) {
  test(`${level.name}: 100 target puzzles can all be solved`, () => {
    for (let seed = 0; seed < 100; seed++) {
      const p = generateTarget(id, String(seed));
      assert.equal(p.numbers.length, 6);
      assert.ok(p.target >= level.range[0] && p.target <= level.range[1], `seed ${seed}: target ${p.target}`);
      const steps = solve(p.numbers, p.target, level.ops, level.steps);
      assert.ok(steps && steps.length === p.par, `seed ${seed}`);
      assert.ok(replay(p.numbers, steps).includes(p.target), `seed ${seed}: replay reaches ${p.target}`);
    }
  });
}

test('only positive whole results are allowed', () => {
  assert.equal(combine(3, '−', 3), null);
  assert.equal(combine(7, '÷', 2), null);
  assert.equal(combine(8, '÷', 2), 4);
});

test('closer answers earn more stars, and hints cap them at two', () => {
  assert.deepEqual([0, 3, 10, 11].map((off) => targetStars(50 + off, 50, 0)), [3, 2, 1, 0]);
  assert.equal(targetStars(50, 50, 1), 2);
});
