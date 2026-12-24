import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankSave, dayString, streak, starsFor, record, newRun, adapt } from './progress.js';

const today = new Date(2026, 11, 23);
const result = { levelId: 'sprout', mode: 'run', seed: 'abc', seconds: 90, hints: 0, slips: 0 };

test('an old save keeps its data and gains the new fields', () => {
  const save = blankSave({ days: ['2026-12-22'], current: { a: 1 } });
  assert.deepEqual(save.days, ['2026-12-22']);
  assert.equal(save.stats.solved, 0);
  assert.equal(save.settings.sound, true);
});

test('streak survives until a whole day is missed', () => {
  assert.equal(dayString(-1, today), '2026-12-22');
  assert.equal(streak(['2026-12-21', '2026-12-22'], today), 2);
  assert.equal(streak(['2026-12-21', '2026-12-22', '2026-12-23'], today), 3);
  assert.equal(streak(['2026-12-21'], today), 0);
});

test('stars drop with hints and slips', () => {
  assert.deepEqual([starsFor(0, 0), starsFor(1, 2), starsFor(2, 2)], [3, 2, 1]);
});

test('solving adds stars, keeps the best time and awards badges once', () => {
  const save = blankSave();
  assert.deepEqual(record(save, result).map((b) => b.id), ['first', 'perfect']);
  assert.deepEqual(record(save, { ...result, slips: 5, seconds: 200 }), []);
  assert.equal(save.stats.stars, 4);
  assert.equal(save.stats.best.sprout, 90);
});

test('old journey stars carry over', () => {
  const save = blankSave({ stars: { sprout: { 1: 3, 2: 2 } } });
  assert.equal(save.stats.stars, 5);
  assert.equal(save.stars, undefined);
});

test('a run gets harder after two clean solves and easier after two weak ones', () => {
  const run = newRun();
  assert.equal(adapt(run, 3), null);
  assert.equal(adapt(run, 3), 'up');
  assert.deepEqual([run.stage, run.level], [3, 1]);
  adapt(run, 3);
  adapt(run, 2); // a middling solve breaks the streak
  assert.equal(adapt(run, 3), null);
  adapt(run, 1);
  assert.equal(adapt(run, 0), 'down');
  assert.deepEqual([run.stage, run.level], [7, 0]); // no stars: the stage isn't passed
});

test('a run stays within the easiest and hardest levels', () => {
  const run = newRun();
  for (let i = 0; i < 4; i++) adapt(run, 1);
  assert.equal(run.level, 0);
  for (let i = 0; i < 12; i++) adapt(run, 3);
  assert.equal(run.level, 3);
});
