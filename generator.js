// Builds interlocking equation puzzles. No DOM code here, so it runs in Node too.

export const LEVELS = {
  sprout:   { name: 'Sprout',   about: '+ and − up to 20', ops: ['+', '−'], max: 20,  table: 0,  equations: 5, blanks: 0.35 },
  explorer: { name: 'Explorer', about: '+ and − up to 50', ops: ['+', '−'], max: 50,  table: 0,  equations: 7, blanks: 0.45 },
  builder:  { name: 'Builder',  about: 'adds × up to 10×10', ops: ['+', '−', '×'], max: 100, table: 10, equations: 8, blanks: 0.5 },
  master:   { name: 'Master',   about: '+ − × ÷ up to 12×12', ops: ['+', '−', '×', '÷'], max: 200, table: 12, equations: 9, blanks: 0.55 },
};

const MAX_COLS = 9;
const MAX_ROWS = 11;

export function seededRandom(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function apply(a, op, b) {
  if (op === '+') return a + b;
  if (op === '−') return a - b;
  if (op === '×') return a * b;
  return a / b;
}

const int = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = (rand, list) => list[Math.floor(rand() * list.length)];

function shuffle(rand, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Returns [a, b, c] with a op b = c. If slot (0, 1, 2) is given, that number equals v.
export function makeNumbers(rand, level, op, slot = -1, v = 0) {
  const { max, table } = level;
  const inTable = (n) => Number.isInteger(n) && n >= 2 && n <= table;
  const has = slot >= 0;

  if (op === '+') {
    // Numbers start at 2: sums with 1 are too easy to teach anything.
    if (slot === 2) {
      if (v < 4 || v > max) return null;
      const a = int(rand, 2, v - 2);
      return [a, v - a, v];
    }
    if (has && (v < 2 || v > max - 2)) return null;
    const x = has ? v : int(rand, 2, max - 2);
    const y = int(rand, 2, max - x);
    return slot === 1 ? [y, x, x + y] : [x, y, x + y];
  }

  if (op === '−') {
    const sum = makeNumbers(rand, level, '+', slot === 0 ? 2 : slot === 2 ? 0 : slot, v);
    // x + y = s, read backwards as s − x = y
    return sum && [sum[2], sum[1], sum[0]];
  }

  if (op === '×') {
    if (slot === 2) {
      const pairs = [];
      for (let a = 2; a <= table; a++) if (inTable(v / a)) pairs.push([a, v / a, v]);
      return pairs.length ? pick(rand, pairs) : null;
    }
    if (has && !inTable(v)) return null;
    const x = has ? v : int(rand, 2, table);
    const y = int(rand, 2, table);
    return slot === 1 ? [y, x, x * y] : [x, y, x * y];
  }

  const product = makeNumbers(rand, level, '×', slot === 0 ? 2 : slot === 2 ? 0 : slot, v);
  return product && [product[2], product[1], product[0]];
}

const key = (r, c) => `${r},${c}`;

function tryPlace(rand, level, cells, equations, cellKey) {
  const cross = cells.get(cellKey);
  const dir = cross.dirs[0] === 'h' ? 'v' : 'h';
  const [dr, dc] = dir === 'h' ? [0, 1] : [1, 0];

  for (const pos of shuffle(rand, [0, 2, 4])) {
    const r0 = cross.r - dr * pos;
    const c0 = cross.c - dc * pos;
    const spots = [0, 1, 2, 3, 4].map((i) => [r0 + dr * i, c0 + dc * i]);

    if (cells.has(key(r0 - dr, c0 - dc)) || cells.has(key(r0 + dr * 5, c0 + dc * 5))) continue;
    const clear = spots.every(([r, c], i) =>
      i === pos ||
      (!cells.has(key(r, c)) && !cells.has(key(r + dc, c + dr)) && !cells.has(key(r - dc, c - dr))));
    if (!clear) continue;

    const all = [...cells.values()].map((x) => [x.r, x.c]).concat(spots);
    const rows = all.map((p) => p[0]);
    const cols = all.map((p) => p[1]);
    if (Math.max(...rows) - Math.min(...rows) >= MAX_ROWS) continue;
    if (Math.max(...cols) - Math.min(...cols) >= MAX_COLS) continue;

    for (const op of shuffle(rand, [...level.ops])) {
      const nums = makeNumbers(rand, level, op, pos / 2, cross.value);
      if (nums) return addEquation(cells, equations, spots, dir, op, nums);
    }
  }
  return false;
}

function addEquation(cells, equations, spots, dir, op, nums) {
  const symbols = [nums[0], op, nums[1], '=', nums[2]];
  const keys = spots.map(([r, c], i) => {
    const k = key(r, c);
    const isNumber = i % 2 === 0;
    if (!cells.has(k)) cells.set(k, { r, c, value: symbols[i], isNumber, dirs: [] });
    cells.get(k).dirs.push(dir);
    return k;
  });
  equations.push({ op, numbers: [keys[0], keys[2], keys[4]], cells: keys });
  return true;
}

function layout(rand, level) {
  const cells = new Map();
  const equations = [];
  const op = pick(rand, level.ops);
  addEquation(cells, equations, [0, 1, 2, 3, 4].map((c) => [0, c]), 'h', op, makeNumbers(rand, level, op));

  for (let tries = 0; tries < 300 && equations.length < level.equations; tries++) {
    const open = [...cells.keys()].filter((k) => cells.get(k).isNumber && cells.get(k).dirs.length === 1);
    tryPlace(rand, level, cells, equations, pick(rand, open));
  }
  return { cells, equations };
}

// True when every blank can be worked out one step at a time, so there is exactly one answer.
export function isSolvable(equations, blanks) {
  const unknown = new Set(blanks);
  let progressed = true;
  while (unknown.size && progressed) {
    progressed = false;
    for (const eq of equations) {
      const missing = eq.numbers.filter((k) => unknown.has(k));
      if (missing.length === 1) {
        unknown.delete(missing[0]);
        progressed = true;
      }
    }
  }
  return unknown.size === 0;
}

function chooseBlanks(rand, level, cells, equations) {
  const numbers = [...cells.keys()].filter((k) => cells.get(k).isNumber);
  const target = Math.round(numbers.length * level.blanks);
  const blanks = [];
  for (const k of shuffle(rand, numbers)) {
    if (blanks.length >= target) break;
    if (isSolvable(equations, [...blanks, k])) blanks.push(k);
  }
  return blanks;
}

export function generate(levelId, seed) {
  const level = LEVELS[levelId];
  const rand = seededRandom(`${levelId}:${seed}`);
  let best;
  for (let attempt = 0; attempt < 50; attempt++) {
    const next = layout(rand, level);
    if (!best || next.equations.length > best.equations.length) best = next;
    if (best.equations.length >= level.equations) break;
  }

  const { cells, equations } = best;
  const blanks = chooseBlanks(rand, level, cells, equations);

  const minR = Math.min(...[...cells.values()].map((x) => x.r));
  const minC = Math.min(...[...cells.values()].map((x) => x.c));
  const list = [...cells].map(([id, x]) => ({
    id, r: x.r - minR, c: x.c - minC, value: x.value, blank: blanks.includes(id),
  }));

  return {
    cells: list,
    equations,
    rows: Math.max(...list.map((x) => x.r)) + 1,
    cols: Math.max(...list.map((x) => x.c)) + 1,
    tiles: blanks.map((k) => cells.get(k).value).sort((a, b) => a - b),
  };
}
