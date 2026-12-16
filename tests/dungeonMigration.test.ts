/**
 * Dungeons live in their own localStorage key and were never versioned, so their
 * legacy session counts are converted on every read. These tests pin the part
 * that silently loses data if it is wrong: a task with `completedSessions` but
 * no `totalFocusTime` must not start reporting progress from zero the moment it
 * gains one new session.
 */
import test from 'node:test';
import assert from 'node:assert';

import { normalizeStoredDungeons } from '../src/lib/migrations';

test('a legacy session count becomes minutes', () => {
  const [d] = normalizeStoredDungeons([{ id: 'a', completedSessions: 3, totalSessions: 10 }]);
  assert.strictEqual(d.totalFocusTime, 75);
  assert.strictEqual(d.targetMinutes, 250);
  // legacy keys stay put so an older build can still read its own data
  assert.strictEqual(d.completedSessions, 3);
  assert.strictEqual(d.totalSessions, 10);
});

test('existing minutes are never overwritten', () => {
  const [d] = normalizeStoredDungeons([{ id: 'a', totalFocusTime: 40, targetMinutes: 100, completedSessions: 9, totalSessions: 9 }]);
  assert.strictEqual(d.totalFocusTime, 40);
  assert.strictEqual(d.targetMinutes, 100);
});

test('open-ended tasks get progress but no target', () => {
  const [d] = normalizeStoredDungeons([{ id: 'a', isOpenEnded: true, completedSessions: 2, totalSessions: 4 }]);
  assert.strictEqual(d.totalFocusTime, 50);
  assert.strictEqual(d.targetMinutes, undefined);
});

test('a task with no legacy data starts at zero and keeps no target', () => {
  const [d] = normalizeStoredDungeons([{ id: 'a' }]);
  assert.strictEqual(d.totalFocusTime, 0);
  assert.strictEqual(d.targetMinutes, undefined);
});

test('a zero focus time is treated as real, not as missing', () => {
  // A routine reset legitimately zeroes progress; do not resurrect it.
  const [d] = normalizeStoredDungeons([{ id: 'a', totalFocusTime: 0, completedSessions: 4 }]);
  assert.strictEqual(d.totalFocusTime, 0);
});

test('garbage input does not produce NaN or throw', () => {
  const [d] = normalizeStoredDungeons([{ id: 'a', completedSessions: 'abc', totalSessions: null }]);
  assert.strictEqual(d.totalFocusTime, 0);
  assert.ok(!('targetMinutes' in d));
  assert.deepStrictEqual(normalizeStoredDungeons(null), []);
  assert.deepStrictEqual(normalizeStoredDungeons(undefined), []);
  assert.deepStrictEqual(normalizeStoredDungeons('nope' as any), []);
});

test('the whole list is preserved, order included', () => {
  const input = [{ id: 'a', completedSessions: 1 }, { id: 'b', totalFocusTime: 5 }, { id: 'c' }];
  const out = normalizeStoredDungeons(input);
  assert.deepStrictEqual(out.map((d: any) => d.id), ['a', 'b', 'c']);
  assert.strictEqual(out.length, 3);
});

test('the conversion unit is 25 minutes, matching LEGACY_MINUTES_PER_SESSION', () => {
  const out = normalizeStoredDungeons([{ completedSessions: 4 }], 25);
  assert.strictEqual(out[0].totalFocusTime, 100);
});
