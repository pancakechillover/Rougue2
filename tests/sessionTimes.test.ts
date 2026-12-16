import test from 'node:test';
import assert from 'node:assert';

import {
  getSessionEffectiveMinutes,
  getSessionEndTime,
  getSessionSettlementDate,
  getSessionStartTime,
  inferSessionStartTime,
  normalizeSessionTimes,
} from '../src/lib/utils';
import type { StudySession } from '../src/types';

test('inferSessionStartTime subtracts focusDuration from endTime', () => {
  const end = '2026-11-29T06:35:00.000Z';
  assert.strictEqual(inferSessionStartTime(end, 25, 30), '2026-11-29T06:10:00.000Z');
  // Falls back to duration when focusDuration is absent
  assert.strictEqual(inferSessionStartTime(end, undefined, 45), '2026-11-29T05:50:00.000Z');
  // Zero duration keeps endTime unchanged
  assert.strictEqual(inferSessionStartTime(end, 0, 0), end);
});

test('normalizeSessionTimes backfills legacy sessions and is idempotent on v3 sessions', () => {
  const legacy = {
    id: 'legacy-1',
    dungeonId: 'd1',
    duration: 30,
    focusDuration: 25,
    restDuration: 5,
    timestamp: '2026-11-29T06:35:00.000Z',
    coinsEarned: 10,
    xpEarned: 100,
  } as StudySession;

  const migrated = normalizeSessionTimes(legacy);
  assert.strictEqual(migrated.endTime, '2026-11-29T06:35:00.000Z');
  assert.strictEqual(migrated.startTime, '2026-11-29T06:10:00.000Z');

  // Running migration again returns the exact same reference
  assert.strictEqual(normalizeSessionTimes(migrated), migrated);
});

test('paused sessions keep explicit startTime/endTime while focus duration stays configured', () => {
  // User started at 14:00, paused 20 minutes, finished 25m focus at 14:45
  const paused: StudySession = {
    id: 'paused-1',
    dungeonId: 'd1',
    duration: 25,
    focusDuration: 25,
    restDuration: 0,
    timestamp: '2026-11-29T06:45:00.000Z',
    startTime: '2026-11-29T06:00:00.000Z',
    endTime: '2026-11-29T06:45:00.000Z',
    coinsEarned: 10,
    xpEarned: 100,
  };

  assert.strictEqual(getSessionStartTime(paused), '2026-11-29T06:00:00.000Z');
  assert.strictEqual(getSessionEndTime(paused), '2026-11-29T06:45:00.000Z');
  assert.strictEqual(getSessionEffectiveMinutes(paused), 25);
  assert.strictEqual(normalizeSessionTimes(paused), paused);
});

test('getSessionStartTime and getSessionSettlementDate work without legacy timestamp', () => {
  const modernOnly = {
    id: 'm1',
    dungeonId: 'd1',
    duration: 25,
    focusDuration: 25,
    timestamp: '',
    startTime: '2026-11-29T06:10:00.000Z',
    endTime: '2026-11-29T06:35:00.000Z',
    coinsEarned: 0,
    xpEarned: 0,
  } as StudySession;

  assert.strictEqual(getSessionStartTime(modernOnly), '2026-11-29T06:10:00.000Z');
  assert.strictEqual(getSessionEndTime(modernOnly), '2026-11-29T06:35:00.000Z');
  assert.strictEqual(getSessionSettlementDate(modernOnly), '2026-11-29');
});
