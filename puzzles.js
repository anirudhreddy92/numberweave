// Puzzle generators for Speed Sprint, Sum Pyramid, Make Ten, Pattern Path, Cage Grid and
// Fraction Match. No DOM code, so it all runs in Node too.
import { seededRandom, apply, isSolvable } from './generator.js';

const tools = (rand) => {
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const pick = (list) => list[int(0, list.length - 1)];
  const shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = int(0, i);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  return { int, pick, shuffle };
};

const level = (name, about, extra) => ({ name, about, ...extra });

/* ---------- Speed Sprint ---------- */

export const SPRINT_SECONDS = 60;
export const SPRINT_LEVELS = {
  sprout:   level('Sprout', '+ and − up to 20', { ops: ['+', '−'], max: 20, goals: [20, 14, 8] }),
  explorer: level('Explorer', '+ and − up to 100', { ops: ['+', '−'], max: 100, goals: [16, 11, 6] }),
  builder:  level('Builder', 'times tables to 10×10', { ops: ['×'], table: 10, goals: [22, 15, 8] }),
  master:   level('Master', '× and ÷ to 12×12', { ops: ['×', '÷'], table: 12, goals: [20, 13, 7] }),
};

export function sprintQuestion(levelId, rand) {
  const { ops, max, table } = SPRINT_LEVELS[levelId];
  const { int, pick } = tools(rand);
  const op = pick(ops);
  let a;
  let b;
  if (table) {
    a = int(2, table);
    b = int(2, table);
    if (op === '÷') a *= b;
  } else {
    a = int(2, max - 2);
    b = int(2, max - a);
    if (op === '−') a += b;
  }
  return { text: `${a} ${op} ${b}`, answer: apply(a, op, b) };
}

export const sprintStars = (levelId, score) => {
  const [three, two, one] = SPRINT_LEVELS[levelId].goals;
  return score >= three ? 3 : score >= two ? 2 : score >= one ? 1 : 0;
};

/* ---------- Sum Pyramid ---------- */

export const PYRAMID_LEVELS = {
  sprout:   level('Sprout', '3 rows, small numbers', { rows: 3, base: [1, 9], blanks: 3 }),
  explorer: level('Explorer', '4 rows', { rows: 4, base: [2, 12], blanks: 5 }),
  builder:  level('Builder', '5 rows', { rows: 5, base: [2, 15], blanks: 8 }),
  master:   level('Master', '5 rows, big numbers', { rows: 5, base: [10, 40], blanks: 10 }),
};

// Bricks are listed bottom row first. Each sum is { numbers: [left, right, above] }.
export function generatePyramid(levelId, seed) {
  const { rows, base, blanks: wanted } = PYRAMID_LEVELS[levelId];
  const rand = seededRandom(`pyramid:${levelId}:${seed}`);
  const { int, shuffle } = tools(rand);

  for (;;) {
    const values = Array.from({ length: rows }, () => int(...base));
    const sums = [];
    let start = 0;
    for (let size = rows; size > 1; size--) {
      for (let i = 0; i < size - 1; i++) {
        sums.push({ numbers: [start + i, start + i + 1, values.length] });
        values.push(values[start + i] + values[start + i + 1]);
      }
      start += size;
    }
    const blanks = [];
    for (const i of shuffle([...values.keys()])) {
      if (blanks.length < wanted && isSolvable(sums, [...blanks, i])) blanks.push(i);
    }
    if (blanks.length === wanted) return { rows, values, sums, blanks };
  }
}

/* ---------- Make Ten ---------- */

export const GROUP_LIMIT = 4;
export const CLEAR_LEVELS = {
  sprout:   level('Sprout', 'pairs that make 10', { target: 10, cols: 4, rows: 4, sizes: [2] }),
  explorer: level('Explorer', 'groups that make 10', { target: 10, cols: 5, rows: 5, sizes: [2, 2, 3] }),
  builder:  level('Builder', 'groups that make 20', { target: 20, cols: 5, rows: 6, sizes: [2, 3] }),
  master:   level('Master', 'groups that make 30', { target: 30, cols: 6, rows: 6, sizes: [3, 3, 4] }),
};

export function neighbours(i, cols, rows) {
  const list = [];
  if (i % cols > 0) list.push(i - 1);
  if (i % cols < cols - 1) list.push(i + 1);
  if (i >= cols) list.push(i - cols);
  if (i < cols * (rows - 1)) list.push(i + cols);
  return list;
}

// True when the squares form one connected group (or there are none).
export function isTouching(cells, cols, rows) {
  const reached = new Set(cells.slice(0, 1));
  for (const cell of reached) {
    for (const next of neighbours(cell, cols, rows)) if (cells.includes(next)) reached.add(next);
  }
  return reached.size === cells.length;
}

// Any touching group (up to four squares) that adds to the target; null if there is none.
export function findGroup(values, cols, rows, target) {
  const grow = (group, sum) => {
    if (sum === target && group.length > 1) return group;
    if (group.length === GROUP_LIMIT) return null;
    for (const cell of group) {
      for (const next of neighbours(cell, cols, rows)) {
        if (values[next] === null || group.includes(next) || sum + values[next] > target) continue;
        const found = grow([...group, next], sum + values[next]);
        if (found) return found;
      }
    }
    return null;
  };
  for (let i = 0; i < values.length; i++) {
    if (values[i] === null) continue;
    const found = grow([i], values[i]);
    if (found) return found;
  }
  return null;
}

export function generateClear(levelId, seed) {
  const { target, cols, rows, sizes } = CLEAR_LEVELS[levelId];
  const rand = seededRandom(`clear:${levelId}:${seed}`);
  const { int, pick, shuffle } = tools(rand);

  // Cut the whole grid into touching groups, then give each group numbers that add to the target.
  for (;;) {
    const owner = Array(cols * rows).fill(null);
    const groups = [];
    for (let i = 0; i < owner.length; i++) {
      if (owner[i] !== null) continue;
      const size = pick(sizes);
      const group = [i];
      owner[i] = groups.length;
      while (group.length < size) {
        const free = group.flatMap((c) => neighbours(c, cols, rows)).filter((c) => owner[c] === null);
        if (!free.length) break;
        const next = pick(free);
        owner[next] = groups.length;
        group.push(next);
      }
      groups.push(group);
    }
    if (groups.some((g) => g.length < 2)) continue;

    const values = Array(cols * rows);
    for (const group of groups) {
      // Cut points along 0..target give numbers of at least 1 that add up exactly.
      const cuts = shuffle(Array.from({ length: target - 1 }, (_, i) => i + 1)).slice(0, group.length - 1);
      const edges = [0, ...cuts.sort((a, b) => a - b), target];
      group.forEach((cell, i) => { values[cell] = edges[i + 1] - edges[i]; });
    }
    return { target, cols, rows, values, groups, id: int(0, 1e9) };
  }
}

/* ---------- Pattern Path ---------- */

export const PATTERN_COUNT = 8;
export const PATTERN_LEVELS = {
  sprout:   level('Sprout', 'counting on and back', { kinds: ['up', 'down'], step: [1, 5] }),
  explorer: level('Explorer', 'bigger jumps and doubling', { kinds: ['up', 'down', 'double'], step: [3, 12] }),
  builder:  level('Builder', 'growing and alternating', { kinds: ['up', 'times', 'grow', 'alternate'], step: [2, 9] }),
  master:   level('Master', 'trickier rules', { kinds: ['times', 'grow', 'alternate', 'sum', 'square'], step: [3, 9] }),
};

function sequence(kind, step, { int, pick }) {
  const terms = (first, next) => {
    const list = [first];
    while (list.length < 5) list.push(next(list, list.length - 1));
    return list;
  };
  const d = int(...step);
  if (kind === 'up') return [terms(int(1, 20), (l, i) => l[i] + d), `Add ${d} each time.`];
  if (kind === 'down') return [terms(d * 4 + int(1, 20), (l, i) => l[i] - d), `Take away ${d} each time.`];
  if (kind === 'double') return [terms(int(1, 6), (l, i) => l[i] * 2), 'Double each time.'];
  if (kind === 'times') {
    const k = pick([2, 3]);
    return [terms(int(1, 5), (l, i) => l[i] * k), `Multiply by ${k} each time.`];
  }
  if (kind === 'grow') return [terms(int(1, 10), (l, i) => l[i] + d + i), `The jump grows by 1: +${d}, +${d + 1}, +${d + 2}…`];
  if (kind === 'alternate') {
    const back = int(1, d - 1);
    return [terms(int(5, 20), (l, i) => (i % 2 === 0 ? l[i] + d : l[i] - back)), `Take turns: add ${d}, then take away ${back}.`];
  }
  if (kind === 'sum') {
    const second = int(2, 7);
    return [terms(int(1, 5), (l, i) => (i === 0 ? second : l[i] + l[i - 1])), 'Each number is the two before it added together.'];
  }
  const from = int(1, 6);
  return [terms(from * from, (l) => (from + l.length) ** 2), 'These are square numbers: a number times itself.'];
}

export function generatePatterns(levelId, seed) {
  const { kinds, step } = PATTERN_LEVELS[levelId];
  const rand = seededRandom(`pattern:${levelId}:${seed}`);
  const helpers = tools(rand);
  const questions = Array.from({ length: PATTERN_COUNT }, () => {
    const [all, rule] = sequence(helpers.pick(kinds), step, helpers);
    const answer = all[4];
    const wrong = new Set();
    while (wrong.size < 3) {
      const guess = answer + helpers.pick([-1, 1]) * helpers.int(1, Math.max(3, Math.round(answer / 5)));
      if (guess >= 0 && guess !== answer) wrong.add(guess);
    }
    return { terms: all.slice(0, 4), answer, rule, choices: helpers.shuffle([answer, ...wrong]) };
  });
  return { questions };
}

/* ---------- Cage Grid ---------- */

export const CAGE_LEVELS = {
  sprout:   level('Sprout', '3×3, adding only', { n: 3, ops: ['+'], max: 3 }),
  explorer: level('Explorer', '4×4 with + and −', { n: 4, ops: ['+', '−'], max: 3 }),
  builder:  level('Builder', '4×4 with + − ×', { n: 4, ops: ['+', '−', '×'], max: 3 }),
  master:   level('Master', '5×5 with + − × ÷', { n: 5, ops: ['+', '−', '×', '÷'], max: 3 }),
};

export function cageValue(op, values) {
  if (op === '+') return values.reduce((a, b) => a + b, 0);
  if (op === '×') return values.reduce((a, b) => a * b, 1);
  if (op === '−') return Math.abs(values[0] - values[1]);
  if (op === '÷') return Math.max(...values) / Math.min(...values);
  return values[0];
}

// How many ways the grid can be filled, counting no further than `limit`.
export function countSolutions(n, cages, limit = 2) {
  const cageOf = [];
  cages.forEach((cage) => cage.cells.forEach((c) => { cageOf[c] = cage; }));
  const grid = Array(n * n).fill(0);
  let found = 0;
  const fits = (i, v) => {
    for (let k = 0; k < n; k++) {
      if (grid[Math.floor(i / n) * n + k] === v || grid[k * n + (i % n)] === v) return false;
    }
    const { cells, op, target } = cageOf[i];
    const filled = cells.map((c) => (c === i ? v : grid[c])).filter(Boolean);
    if (filled.length === cells.length) return cageValue(op, filled) === target;
    if (op === '+') return cageValue(op, filled) < target;
    if (op === '×') return target % cageValue(op, filled) === 0;
    return true;
  };
  const fill = (i) => {
    if (i === grid.length) { found++; return; }
    for (let v = 1; v <= n && found < limit; v++) {
      if (!fits(i, v)) continue;
      grid[i] = v;
      fill(i + 1);
      grid[i] = 0;
    }
  };
  fill(0);
  return found;
}

export function generateCages(levelId, seed) {
  const { n, ops, max } = CAGE_LEVELS[levelId];
  const rand = seededRandom(`cage:${levelId}:${seed}`);
  const { int, pick, shuffle } = tools(rand);
  const order = () => shuffle(Array.from({ length: n }, (_, i) => i));

  for (;;) {
    const [rows, cols, digits] = [order(), order(), order()];
    const solution = Array.from({ length: n * n }, (_, i) => digits[(rows[Math.floor(i / n)] + cols[i % n]) % n] + 1);

    const used = new Set();
    const cages = [];
    for (const start of shuffle([...solution.keys()])) {
      if (used.has(start)) continue;
      const cells = [start];
      used.add(start);
      const size = int(2, max);
      while (cells.length < size) {
        const free = cells.flatMap((c) => neighbours(c, n, n)).filter((c) => !used.has(c));
        if (!free.length) break;
        const next = pick(free);
        used.add(next);
        cells.push(next);
      }
      const values = cells.map((c) => solution[c]);
      const big = Math.max(...values);
      const small = Math.min(...values);
      const allowed = cells.length === 1 ? ['']
        : ops.filter((op) => (op === '−' ? cells.length === 2 : op === '÷' ? cells.length === 2 && big % small === 0 : true));
      const op = pick(allowed);
      cages.push({ cells: cells.sort((a, b) => a - b), op, target: cageValue(op, values) });
    }
    if (countSolutions(n, cages) === 1) return { n, cages, solution };
  }
}

/* ---------- Fraction Match ---------- */

export const MATCH_LEVELS = {
  sprout:   level('Sprout', 'equal fractions', { forms: ['same'], bottoms: [2, 3, 4, 5], pairs: 6 }),
  explorer: level('Explorer', 'fractions and percentages', { forms: ['percent'], bottoms: [2, 4, 5, 10], pairs: 7 }),
  builder:  level('Builder', 'fractions, decimals, percentages', { forms: ['percent', 'decimal'], bottoms: [2, 4, 5, 10, 20], pairs: 8 }),
  master:   level('Master', 'eighths and twenty-fifths too', { forms: ['same', 'percent', 'decimal'], bottoms: [4, 5, 8, 20, 25], pairs: 10 }),
};

export function generateMatch(levelId, seed) {
  const { forms, bottoms, pairs } = MATCH_LEVELS[levelId];
  const rand = seededRandom(`match:${levelId}:${seed}`);
  const { pick, shuffle } = tools(rand);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  const fractions = bottoms.flatMap((b) => Array.from({ length: b - 1 }, (_, i) => [i + 1, b]))
    .filter(([a, b]) => gcd(a, b) === 1);
  const cards = shuffle(fractions).slice(0, pairs).flatMap(([a, b], pair) => {
    const form = pick(forms);
    const times = pick([2, 3, 4]);
    const other = form === 'percent' ? `${+((a * 100) / b).toFixed(1)}%`
      : form === 'decimal' ? `${+(a / b).toFixed(3)}`
        : `${a * times}/${b * times}`;
    return [{ pair, text: `${a}/${b}`, value: a / b }, { pair, text: other, value: a / b }];
  });
  return { cards: shuffle(cards) };
}
