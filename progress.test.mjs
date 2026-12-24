import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankSave, dayString, streak, starsFor, nextStage, record, totalStars } from './progress.js';

const today = new Date(2026, 11, 23);
const result = { levelId: 'sprout', mode: 'stage', seed: 'stage-1', stage: 1, seconds: 90, hints: 0, slips: 0 };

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

test('solving a stage unlocks the next, keeps best stars and awards badges once', () => {
  const save = blankSave();
  assert.deepEqual(record(save, result).map((b) => b.id), ['first', 'perfect']);
  assert.equal(nextStage(save, 'sprout'), 2);
  assert.deepEqual(record(save, { ...result, slips: 5, seconds: 200 }), []);
  assert.equal(totalStars(save), 3);
  assert.equal(save.stats.best.sprout, 90);
});
