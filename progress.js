// Saved progress, stars, streaks and badges. No DOM code, so it runs in Node too.

export const STAGES = 30;

export function blankSave(stored = {}) {
  return {
    days: [],
    current: {},
    stars: {}, // level id -> { stage number: best stars }
    ...stored,
    stats: { solved: 0, perfect: 0, hintFree: 0, seconds: 0, best: {}, ...stored?.stats },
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

// The first stage not yet solved (stays on the last one once all are done).
export function nextStage(save, levelId) {
  const done = save.stars[levelId] ?? {};
  let n = 1;
  while (n < STAGES && done[n]) n++;
  return n;
}

export const totalStars = (save) =>
  Object.values(save.stars).reduce((sum, level) => sum + Object.values(level).reduce((a, b) => a + b, 0), 0);

// Records a solved puzzle and returns the badges it newly earned.
export function record(save, { levelId, mode, seed, stage, seconds, hints, slips }, today = dayString()) {
  const before = new Set(earned(save).map((b) => b.id));
  const stars = starsFor(hints, slips);
  const { stats } = save;

  stats.solved++;
  stats.seconds += seconds;
  if (stars === 3) stats.perfect++;
  if (hints === 0) stats.hintFree++;
  if (!stats.best[levelId] || seconds < stats.best[levelId]) stats.best[levelId] = seconds;
  if (mode === 'daily' && seed === today && !save.days.includes(seed)) save.days.push(seed);
  if (mode === 'stage') {
    const level = (save.stars[levelId] ??= {});
    level[stage] = Math.max(level[stage] ?? 0, stars);
  }

  return earned(save).filter((b) => !before.has(b.id));
}

export const BADGES = [
  { id: 'first', icon: '🌱', name: 'First weave', about: 'Solve a puzzle', done: (s) => s.stats.solved >= 1 },
  { id: 'ten', icon: '🧵', name: 'Busy loom', about: 'Solve 10 puzzles', done: (s) => s.stats.solved >= 10 },
  { id: 'fifty', icon: '🏆', name: 'Master weaver', about: 'Solve 50 puzzles', done: (s) => s.stats.solved >= 50 },
  { id: 'perfect', icon: '💎', name: 'Flawless', about: 'Earn 3 stars', done: (s) => s.stats.perfect >= 1 },
  { id: 'solo', icon: '🧠', name: 'On my own', about: '10 puzzles without hints', done: (s) => s.stats.hintFree >= 10 },
  { id: 'week', icon: '🔥', name: 'Week of sums', about: '7 daily puzzles', done: (s) => s.days.length >= 7 },
  { id: 'stars', icon: '🌟', name: 'Star catcher', about: 'Collect 30 journey stars', done: (s) => totalStars(s) >= 30 },
  { id: 'quick', icon: '⚡', name: 'Quick thinker', about: 'Solve one in under a minute', done: (s) => Object.values(s.stats.best).some((t) => t < 60) },
];

export const earned = (save) => BADGES.filter((b) => b.done(save));
