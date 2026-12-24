import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seededRandom, isSolvable } from './generator.js';
import * as p from './puzzles.js';

const each = (levels, runs, check) => {
  for (const id of Object.keys(levels)) {
    for (let seed = 0; seed < runs; seed++) check(id, String(seed), levels[id]);
  }
};

test('sprint questions have positive whole answers', () => {
  const rand = seededRandom('sprint');
  each(p.SPRINT_LEVELS, 500, (id) => {
    const { answer } = p.sprintQuestion(id, rand);
    assert.ok(Number.isInteger(answer) && answer > 0);
  });
});

test('pyramids add up and can be solved', () => {
  each(p.PYRAMID_LEVELS, 100, (id, seed, level) => {
    const { values, sums, blanks } = p.generatePyramid(id, seed);
    for (const { numbers: [a, b, c] } of sums) assert.equal(values[a] + values[b], values[c]);
    assert.equal(blanks.length, level.blanks);
    assert.ok(isSolvable(sums, blanks));
  });
});

test('make-ten grids can be cleared completely', () => {
  each(p.CLEAR_LEVELS, 100, (id, seed) => {
    const { values, groups, target, cols, rows } = p.generateClear(id, seed);
    assert.equal(groups.flat().length, cols * rows);
    for (const g of groups) {
      assert.ok(g.length >= 2 && g.length <= p.GROUP_LIMIT);
      assert.equal(g.reduce((sum, i) => sum + values[i], 0), target);
    }
    assert.ok(p.findGroup(values, cols, rows, target));
  });
});

test('patterns offer four different choices including the answer', () => {
  each(p.PATTERN_LEVELS, 100, (id, seed) => {
    for (const q of p.generatePatterns(id, seed).questions) {
      assert.equal(new Set(q.choices).size, 4);
      assert.ok(q.choices.includes(q.answer));
      for (const n of [...q.terms, q.answer]) assert.ok(Number.isInteger(n) && n >= 0, `${q.terms} ${q.answer}`);
    }
  });
});

test('cage grids have exactly one solution', () => {
  each(p.CAGE_LEVELS, 30, (id, seed) => {
    const { n, cages, solution } = p.generateCages(id, seed);
    assert.equal(p.countSolutions(n, cages), 1);
    for (const c of cages) assert.equal(p.cageValue(c.op, c.cells.map((i) => solution[i])), c.target);
  });
});

test('fraction cards pair up, and no two pairs are worth the same', () => {
  each(p.MATCH_LEVELS, 100, (id, seed, level) => {
    const { cards } = p.generateMatch(id, seed);
    assert.equal(cards.length, level.pairs * 2);
    assert.equal(new Set(cards.map((c) => c.value)).size, level.pairs);
  });
});

test('a group split by removing its middle square is not touching', () => {
  assert.ok(p.isTouching([0, 1, 2], 3, 3));
  assert.ok(!p.isTouching([0, 2], 3, 3));
  assert.ok(p.isTouching([], 3, 3));
});
