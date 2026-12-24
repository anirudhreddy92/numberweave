// "Knot the Number": combine six numbers to reach a target. No DOM code, so it runs in Node too.
import { seededRandom } from './generator.js';

export const TARGET_LEVELS = {
  sprout:   { name: 'Sprout',   about: '+ and − · small targets', ops: ['+', '−'], small: [1, 2, 3, 4, 5, 6, 7, 8, 9], big: [10, 12], steps: 2, range: [12, 30] },
  explorer: { name: 'Explorer', about: 'adds × · targets to 100', ops: ['+', '−', '×'], small: [2, 3, 4, 5, 6, 7, 8, 9], big: [10, 12, 15, 20], steps: 2, range: [30, 100] },
  builder:  { name: 'Builder',  about: '+ − × ÷ · targets to 250', ops: ['+', '−', '×', '÷'], small: [2, 3, 4, 5, 6, 7, 8, 9], big: [10, 15, 20, 25], steps: 3, range: [60, 250] },
  master:   { name: 'Master',   about: '+ − × ÷ · targets to 500', ops: ['+', '−', '×', '÷'], small: [2, 3, 4, 5, 6, 7, 8, 9, 11], big: [13, 15, 20, 25], steps: 4, range: [150, 500] },
};

// The result of a op b, or null when the move isn't allowed (only positive whole numbers).
export function combine(a, op, b) {
  if (op === '+') return a + b;
  if (op === '×') return a * b;
  if (op === '−') return a > b ? a - b : null;
  return a % b === 0 ? a / b : null;
}

// Replays steps [i, op, j, to]: number i op number j, with the result put in place `to`
// (j if not given). Used-up places are null.
export function replay(numbers, steps) {
  const now = [...numbers];
  for (const [i, op, j, to = j] of steps) {
    const result = combine(now[i], op, now[j]);
    now[i] = now[j] = null;
    now[to] = result;
  }
  return now;
}

// Shortest list of steps, at most maxSteps long, that makes the target; null if there is none.
export function solve(values, target, ops, maxSteps = 5) {
  const now = [...values];
  const path = [];
  const search = (depth) => {
    for (let i = 0; i < now.length; i++) {
      for (let j = 0; j < now.length; j++) {
        const a = now[i];
        const b = now[j];
        if (i === j || a === null || b === null) continue;
        for (const op of ops) {
          // a + b and b + a are the same move; − and ÷ only work with the larger number first.
          if ((op === '+' || op === '×') && i > j) continue;
          const result = combine(a, op, b);
          if (result === null) continue;
          if (depth === 1) {
            if (result === target) { path.push([i, op, j]); return true; }
            continue;
          }
          now[i] = null;
          now[j] = result;
          path.push([i, op, j]);
          if (search(depth - 1)) return true;
          path.pop();
          now[i] = a;
          now[j] = b;
        }
      }
    }
    return false;
  };
  for (let depth = 1; depth <= maxSteps; depth++) if (search(depth)) return path;
  return null;
}

export function generateTarget(levelId, seed) {
  const level = TARGET_LEVELS[levelId];
  const rand = seededRandom(`target:${levelId}:${seed}`);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const [low, high] = level.range;

  for (;;) {
    const numbers = [];
    while (numbers.length < 6) {
      const n = pick(numbers.length < 4 ? level.small : level.big);
      if (!numbers.includes(n)) numbers.push(n);
    }
    numbers.sort((a, b) => a - b);

    // Build a target by making random moves, so there is always a way to reach it.
    const now = [...numbers];
    let target = null;
    for (let step = 0; step < level.steps; step++) {
      const free = now.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0 && i !== target);
      const i = target ?? free.splice(Math.floor(rand() * free.length), 1)[0];
      const j = pick(free);
      const op = pick(level.ops);
      const [x, y] = now[i] >= now[j] ? [i, j] : [j, i];
      const result = combine(now[x], op, now[y]);
      if (result === null || result > high * 2) break;
      now[x] = result;
      now[y] = null;
      target = x;
    }

    const value = target === null ? 0 : now[target];
    if (value < low || value > high || numbers.includes(value)) continue;
    const solution = solve(numbers, value, level.ops, level.steps);
    if (solution && solution.length >= 2) return { numbers, target: value, par: solution.length };
  }
}

// Stars for stopping at `value`: exact is 3, within 3 is 2, within 10 is 1.
export function targetStars(value, target, hints) {
  const off = Math.abs(value - target);
  const stars = off === 0 ? 3 : off <= 3 ? 2 : off <= 10 ? 1 : 0;
  return hints ? Math.min(stars, 2) : stars;
}
