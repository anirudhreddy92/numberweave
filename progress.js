// Saved progress, stars, streaks and badges. No DOM code, so it runs in Node too.

export const TOP_LEVEL = 3; // levels are numbered 0 (easiest) to 3

export function blankSave(stored = {}) {
  // Stars used to be kept per journey stage; carry their total over.
  const { stars = {}, ...rest } = stored ?? {};
  const oldStars = Object.values(stars).flatMap((level) => Object.values(level)).reduce((a, b) => a + b, 0);
  return {
    days: [],
    current: {},
    run: {}, // game id -> { stage, level, up, down, seed }
    facts: {}, // fact -> { box, weak, due }
    ...rest,
    stats: { solved: 0, perfect: 0, hintFree: 0, seconds: 0, best: {}, stars: oldStars, ...stored?.stats },
    settings: { theme: 'night', sound: true, buzz: true, timer: true, ...stored?.settings },
  };
}

export function dayString(offset = 0, from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Consecutive days with a daily puzzle solved; today not being done yet doesn't break it.
export function streak(days, from = new Date()) {
  const done = new Set(days);
  let count = 0;
  for (let i = done.has(dayString(0, from)) ? 0 : -1; done.has(dayString(i, from)); i--) count++;
  return count;
}

export function starsFor(hints, slips) {
  const misses = hints + slips;
  return misses === 0 ? 3 : misses <= 3 ? 2 : 1;
}

export const newRun = () => ({ stage: 1, level: 0, up: 0, down: 0, seed: null });

// Moves a run on after a puzzle. Two 3-star solves in a row make it harder; two weak ones
// (1 star, or none) make it easier. No stars means the stage isn't passed.
// Returns 'up', 'down' or null to say whether the level changed.
export function adapt(run, stars) {
  if (stars > 0) {
    run.stage++;
    run.seed = null;
  }
  run.up = stars === 3 ? run.up + 1 : 0;
  run.down = stars <= 1 ? run.down + 1 : 0;
  const change = run.up >= 2 && run.level < TOP_LEVEL ? 'up' : run.down >= 2 && run.level > 0 ? 'down' : null;
  if (change) {
    run.level += change === 'up' ? 1 : -1;
    run.up = run.down = 0;
  }
  return change;
}

// Records a solved puzzle and returns the badges it newly earned.
export function record(save, { levelId, mode, seed, seconds, hints, slips, stars = starsFor(hints, slips) }, today = dayString()) {
  const before = new Set(earned(save).map((b) => b.id));
  const { stats } = save;

  stats.solved++;
  stats.seconds += seconds;
  stats.stars += stars;
  if (stars === 3) stats.perfect++;
  if (hints === 0) stats.hintFree++;
  if (!stats.best[levelId] || seconds < stats.best[levelId]) stats.best[levelId] = seconds;
  if (mode === 'daily' && seed === today && !save.days.includes(seed)) save.days.push(seed);

  return earned(save).filter((b) => !before.has(b.id));
}

export const BADGES = [
  { id: 'first', icon: '🌱', name: 'First weave', about: 'Solve a puzzle', done: (s) => s.stats.solved >= 1 },
  { id: 'ten', icon: '🧵', name: 'Busy loom', about: 'Solve 10 puzzles', done: (s) => s.stats.solved >= 10 },
  { id: 'fifty', icon: '🏆', name: 'Master weaver', about: 'Solve 50 puzzles', done: (s) => s.stats.solved >= 50 },
  { id: 'perfect', icon: '💎', name: 'Flawless', about: 'Earn 3 stars', done: (s) => s.stats.perfect >= 1 },
  { id: 'solo', icon: '🧠', name: 'On my own', about: '10 puzzles without hints', done: (s) => s.stats.hintFree >= 10 },
  { id: 'week', icon: '🔥', name: 'Week of sums', about: '7 daily puzzles', done: (s) => s.days.length >= 7 },
  { id: 'stars', icon: '🌟', name: 'Star catcher', about: 'Collect 30 stars', done: (s) => s.stats.stars >= 30 },
  { id: 'quick', icon: '⚡', name: 'Quick thinker', about: 'Solve one in under a minute', done: (s) => Object.values(s.stats.best).some((t) => t < 60) },
];

export const earned = (save) => BADGES.filter((b) => b.done(save));
