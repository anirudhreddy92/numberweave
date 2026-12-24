// Fact memory (spaced practice), fact families, memory tricks and the estimating puzzles.
// No DOM code, so it runs in Node too.
import { seededRandom } from './generator.js';

const level = (name, about, extra) => ({ name, about, ...extra });
const fmt = (n) => n.toLocaleString('en-US');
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
const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

/* ---------- fact memory ---------- */

export const FACT_COUNT = 15;
export const FACT_LEVELS = {
  sprout:   level('Sprout', 'adding facts to 9 + 9', { op: '+', first: range(2, 9), second: range(2, 9) }),
  explorer: level('Explorer', '2, 3, 4, 5 and 10 times tables', { op: '×', first: [2, 3, 4, 5, 10], second: range(2, 10) }),
  builder:  level('Builder', 'times tables to 9×9', { op: '×', first: range(2, 9), second: range(2, 9) }),
  master:   level('Master', 'times tables to 12×12', { op: '×', first: range(2, 12), second: range(2, 12) }),
};

const WAIT_DAYS = [0, 1, 2, 4, 8, 16]; // how long a fact rests after each step up
export const today = (now = Date.now()) => Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / 86400000);

export const factKey = (op, a, b) => `${op}:${Math.min(a, b)}:${Math.max(a, b)}`;

// Records one answer. A wrong one comes back at once; a slow one can't count as known.
export function recordFact(facts, key, correct, ms, day = today()) {
  const was = facts[key] ?? { box: 0 };
  let box = correct ? Math.min(was.box + 1, 5) : 0;
  if (correct && ms > 6000) box = Math.min(box, 2);
  facts[key] = { box, weak: !correct, due: day + WAIT_DAYS[box] };
}

export function factStatus(facts, key) {
  const fact = facts[key];
  if (!fact) return 'new';
  if (fact.weak) return 'weak';
  return fact.box >= 3 ? 'known' : 'learning';
}

// The facts to ask now: mistakes first, then ones due again, then new ones, then the rest.
export function pickFacts(facts, levelId, rand = Math.random, day = today(), count = FACT_COUNT) {
  const { op, first, second } = FACT_LEVELS[levelId];
  const all = new Map(first.flatMap((a) => second.map((b) => [factKey(op, a, b), [Math.min(a, b), Math.max(a, b)]])));
  const rank = (key) => {
    const fact = facts[key];
    if (fact?.weak) return 0;
    if (fact && fact.due <= day) return 1;
    return fact ? 3 + fact.box / 10 : 2;
  };
  return [...all]
    .map(([key, [a, b]]) => ({ a, b, order: rank(key) + rand() / 100 }))
    .sort((x, y) => x.order - y.order)
    .slice(0, count)
    .map(({ a, b }) => ({ op, a, b }));
}

// All the sums one fact answers.
export function family(op, a, b) {
  const c = op === '+' ? a + b : a * b;
  const back = op === '+' ? '−' : '÷';
  const list = [`${a} ${op} ${b} = ${c}`, `${b} ${op} ${a} = ${c}`, `${c} ${back} ${a} = ${b}`, `${c} ${back} ${b} = ${a}`];
  return [...new Set(list)];
}

// One way to work out or remember a fact.
export function trick(op, a, b) {
  const has = (n) => a === n || b === n;
  const other = (n) => (a === n ? b : a);
  if (op === '+') {
    if (a === b) return `A double: ${a} + ${a} = ${2 * a}.`;
    if (Math.abs(a - b) === 1) return `Near double: ${Math.min(a, b)} + ${Math.min(a, b)} + 1.`;
    const big = Math.max(a, b);
    const small = Math.min(a, b);
    if (big + small > 10 && big < 10) return `Make 10 first: ${big} + ${10 - big} = 10, then add ${small - (10 - big)}.`;
    return `Start at ${big} and count on ${small}.`;
  }
  if (has(1)) return 'Times 1 leaves a number as it is.';
  if (has(10)) return `Times 10: write ${other(10)} and add a 0.`;
  if (has(2)) return `Times 2 is a double: ${other(2)} + ${other(2)}.`;
  if (has(5)) return `Times 5: do ${other(5)} × 10 = ${other(5) * 10}, then halve it.`;
  if (has(9)) return `Times 9: do ${other(9)} × 10 = ${other(9) * 10}, then take away ${other(9)}.`;
  if (has(11)) return `Times 11: ${other(11)} × 10 + ${other(11)}.`;
  if (has(4)) return `Times 4: double ${other(4)}, then double again.`;
  if (has(12)) return `Times 12: ${other(12)} × 10 + ${other(12)} × 2.`;
  if (has(3)) return `Times 3: double ${other(3)}, then add ${other(3)} once more.`;
  if (has(6)) return `Times 6: ${other(6)} × 5 + ${other(6)}.`;
  if (a === b) return `A square number: picture a ${a} by ${a} block.`;
  return `Split it: ${a} × 5 + ${a} × ${b - 5}.`;
}

/* ---------- Close Enough (estimating) ---------- */

export const ESTIMATE_COUNT = 6;
export const ESTIMATE_LEVELS = {
  sprout:   level('Sprout', 'adding two-digit numbers', { kinds: ['add2'] }),
  explorer: level('Explorer', 'adding and taking away hundreds', { kinds: ['add3', 'sub3'] }),
  builder:  level('Builder', 'multiplying', { kinds: ['mul21', 'mul22'] }),
  master:   level('Master', 'bigger × and ÷', { kinds: ['mul22', 'mul32', 'div'] }),
};

const roundTo = (n) => {
  const unit = 10 ** Math.max(0, String(n).length - 1);
  return Math.round(n / unit) * unit;
};

export function generateEstimates(levelId, seed) {
  const rand = seededRandom(`estimate:${levelId}:${seed}`);
  const { int, pick } = tools(rand);
  const make = {
    add2: () => [int(12, 98), '+', int(12, 98)],
    add3: () => [int(120, 980), '+', int(120, 980)],
    sub3: () => { const b = int(120, 480); return [b + int(110, 500), '−', b]; },
    mul21: () => [int(13, 98), '×', int(3, 9)],
    mul22: () => [int(13, 98), '×', int(13, 98)],
    mul32: () => [int(120, 980), '×', int(13, 98)],
    div: () => { const b = int(6, 29); return [b * int(21, 98) + int(0, b - 1), '÷', b]; },
  };
  const questions = Array.from({ length: ESTIMATE_COUNT }, () => {
    const [a, op, b] = make[pick(ESTIMATE_LEVELS[levelId].kinds)]();
    const exact = op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b;
    const ra = roundTo(a);
    const rb = roundTo(b);
    const rough = op === '+' ? ra + rb : op === '−' ? ra - rb : op === '×' ? ra * rb : Math.round(ra / rb);
    return { text: `${fmt(a)} ${op} ${fmt(b)}`, exact: Math.round(exact), how: `Round first: ${fmt(ra)} ${op} ${fmt(rb)} ≈ ${fmt(rough)}` };
  });
  return { questions };
}

// 3 points within 5%, 2 within 10%, 1 within 20%.
export function estimatePoints(guess, exact) {
  const off = Math.abs(guess - exact) / exact;
  return off <= 0.05 ? 3 : off <= 0.1 ? 2 : off <= 0.2 ? 1 : 0;
}

export const estimateStars = (points) => {
  const share = points / (ESTIMATE_COUNT * 3);
  return share >= 0.75 ? 3 : share >= 0.55 ? 2 : share >= 0.33 ? 1 : 0;
};

/* ---------- Round It ---------- */

export const QUIZ_COUNT = 8;
export const ROUND_LEVELS = {
  sprout:   level('Sprout', 'to the nearest 10', { units: [10], max: 99 }),
  explorer: level('Explorer', 'nearest 10 and 100', { units: [10, 100], max: 999 }),
  builder:  level('Builder', 'nearest 100 and 1,000', { units: [100, 1000], max: 9999 }),
  master:   level('Master', 'up to the nearest 10,000', { units: [100, 1000, 10000], max: 99999 }),
};

export function generateRounding(levelId, seed) {
  const { units, max } = ROUND_LEVELS[levelId];
  const rand = seededRandom(`round:${levelId}:${seed}`);
  const { int, pick } = tools(rand);
  const questions = Array.from({ length: QUIZ_COUNT }, () => {
    const unit = pick(units);
    let n;
    do n = int(unit + 1, max); while (n % unit === 0);
    const low = Math.floor(n / unit) * unit;
    const high = low + unit;
    const answer = n - low >= unit / 2 ? high : low;
    const half = low + unit / 2;
    return {
      n, unit, low, high, answer,
      why: n === half ? 'Exactly halfway rounds up.' : `${fmt(n)} is ${n > half ? 'past' : 'before'} the halfway point, ${fmt(half)}.`,
    };
  });
  return { questions };
}

/* ---------- Sense Check ---------- */

export const SENSE_LEVELS = {
  sprout:   level('Sprout', 'adding and taking away', { ops: ['+', '−'], a: [21, 89], b: [12, 19] }),
  explorer: level('Explorer', 'hundreds', { ops: ['+', '−'], a: [310, 890], b: [110, 290] }),
  builder:  level('Builder', 'multiplying', { ops: ['×'], a: [23, 89], b: [4, 9] }),
  master:   level('Master', 'big multiplying', { ops: ['×'], a: [112, 489], b: [13, 48] }),
};

export function generateSense(levelId, seed) {
  const { ops, a: as, b: bs } = SENSE_LEVELS[levelId];
  const rand = seededRandom(`sense:${levelId}:${seed}`);
  const { int, pick, shuffle } = tools(rand);
  const questions = Array.from({ length: QUIZ_COUNT }, () => {
    const op = pick(ops);
    const a = int(...as);
    const b = int(...bs);
    const answer = op === '+' ? a + b : op === '−' ? a - b : a * b;
    // One impostor is far too big or small; the other is close but ends in the wrong digit.
    const size = answer > 100 && rand() < 0.5 ? Math.floor(answer / 100) * 10 + (answer % 10) : answer * 10 + (answer % 10);
    const near = answer + pick([-3, -2, -1, 1, 2, 3]);
    const last = (op === '+' ? (a % 10) + (b % 10) : op === '−' ? (a % 10) - (b % 10) + 10 : (a % 10) * (b % 10)) % 10;
    return {
      text: `${fmt(a)} ${op} ${fmt(b)}`,
      answer,
      choices: shuffle([answer, size, near]),
      why: `${fmt(size)} is the wrong size, and the answer must end in ${last}.`,
    };
  });
  return { questions };
}

/* ---------- Trick Lab (mental maths) ---------- */

export const TRICK_COUNT = 5;
export const TRICK_LEVELS = {
  sprout:   level('Sprout', 'adding 9, times 5', { kinds: ['add9', 'five'], n: [12, 48] }),
  explorer: level('Explorer', 'adding 99, times 9 and 4', { kinds: ['add99', 'nine', 'four'], n: [13, 60] }),
  builder:  level('Builder', 'times 11, 5 and 99', { kinds: ['eleven', 'five', 'near100'], n: [14, 90] }),
  master:   level('Master', 'times 25, 99 and 101', { kinds: ['quarter', 'near100', 'over100'], n: [24, 99] }),
};

const TRICKS = {
  add9: (n) => ({ title: 'Adding 9: add 10, take 1', text: `${n} + 9`, steps: [[`${n} + 10`, n + 10], [`${n + 10} − 1`, n + 9]] }),
  add99: (n) => ({ title: 'Adding 99: add 100, take 1', text: `${n} + 99`, steps: [[`${n} + 100`, n + 100], [`${n + 100} − 1`, n + 99]] }),
  five: (n) => ({ title: 'Times 5: times 10, then halve', text: `${n} × 5`, steps: [[`${n} × 10`, n * 10], [`half of ${n * 10}`, n * 5]] }),
  nine: (n) => ({ title: 'Times 9: times 10, take one lot away', text: `${n} × 9`, steps: [[`${n} × 10`, n * 10], [`${n * 10} − ${n}`, n * 9]] }),
  four: (n) => ({ title: 'Times 4: double, double again', text: `${n} × 4`, steps: [[`double ${n}`, n * 2], [`double ${n * 2}`, n * 4]] }),
  eleven: (n) => ({ title: 'Times 11: times 10, add one more lot', text: `${n} × 11`, steps: [[`${n} × 10`, n * 10], [`${n * 10} + ${n}`, n * 11]] }),
  near100: (n) => ({ title: 'Times 99: times 100, take one lot away', text: `${n} × 99`, steps: [[`${n} × 100`, n * 100], [`${n * 100} − ${n}`, n * 99]] }),
  over100: (n) => ({ title: 'Times 101: times 100, add one more lot', text: `${n} × 101`, steps: [[`${n} × 100`, n * 100], [`${n * 100} + ${n}`, n * 101]] }),
  quarter: (n) => ({ title: 'Times 25: times 100, then quarter', text: `${n * 4} × 25`, steps: [[`${n * 4} × 100`, n * 400], [`${n * 400} ÷ 4`, n * 100]] }),
};

export function generateTricks(levelId, seed) {
  const { kinds, n } = TRICK_LEVELS[levelId];
  const rand = seededRandom(`trick:${levelId}:${seed}`);
  const { int, pick } = tools(rand);
  return { questions: Array.from({ length: TRICK_COUNT }, () => TRICKS[pick(kinds)](int(...n))) };
}
