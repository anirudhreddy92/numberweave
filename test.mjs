import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, generate, apply, isSolvable } from './generator.js';

for (const [id, level] of Object.entries(LEVELS)) {
  test(`${level.name}: 500 puzzles are correct and solvable`, () => {
    for (let seed = 0; seed < 500; seed++) {
      const p = generate(id, String(seed));
      const byId = new Map(p.cells.map((c) => [c.id, c]));

      assert.equal(p.equations.length, level.equations, `seed ${seed}: equation count`);
      assert.ok(p.cols <= 9 && p.rows <= 11, `seed ${seed}: fits a phone`);
      for (const eq of p.equations) {
        const [a, b, c] = eq.numbers.map((k) => byId.get(k).value);
        assert.equal(apply(a, eq.op, b), c, `seed ${seed}: ${a} ${eq.op} ${b} = ${c}`);
        for (const n of [a, b, c]) assert.ok(Number.isInteger(n) && n >= 2 && n <= level.max, `seed ${seed}: ${n} in range`);
      }
      const blanks = p.cells.filter((c) => c.blank).map((c) => c.id);
      assert.ok(blanks.length >= 3, `seed ${seed}: has blanks`);
      assert.equal(p.tiles.length, blanks.length);
      assert.ok(isSolvable(p.equations, blanks), `seed ${seed}: solvable`);
    }
  });
}

test('same seed gives the same puzzle', () => {
  assert.deepEqual(generate('builder', '2026-12-23'), generate('builder', '2026-12-23'));
});
