/**
 * Guards the period arithmetic behind "a routine's counter only counts its own
 * period".
 *
 * Redating a session used to leave the routine reading as done on the new day's
 * period as well, because the counter is a number with no date on it. Deciding
 * whether a session belongs to the period the counter is counting means asking
 * the same question the reset sweep asks, with the same boundary hour — these
 * tests pin that: the hour used, the "a reset before the boundary belongs to the
 * day that is ending" shift, and the weekly/monthly anchors.
 */
import test from 'node:test';
import assert from 'node:assert';

import {
  getRoutinePeriodStart,
  isInCurrentRoutinePeriod,
  getRoutineResetHour,
  getNextRoutineResetDate,
  shouldRoutineReset,
  getEffectiveRoutineSchedule,
  isDungeonRoutinePaused,
} from '../src/lib/utils';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const reset = (date: Date) => date.toISOString();

const daily = (lastReset: Date) => ({
  isRoutine: true,
  routineType: 'daily' as const,
  lastRoutineReset: reset(lastReset),
});

test('a daily period starts at the boundary of the day the last reset fell in', () => {
  const schedule = daily(at(2026, 11, 28, 4, 10)); // reset just after the 04:00 boundary
  assert.strictEqual(getRoutinePeriodStart(schedule, 4), at(2026, 11, 28, 4).getTime());

  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 28, 10), 4), true);
  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 27, 22), 4), false);
});

test('a reset recorded before the boundary counts for the day that is ending', () => {
  // 02:00 is still yesterday when the day turns over at 04:00.
  const schedule = daily(at(2026, 11, 28, 2, 0));
  assert.strictEqual(getRoutinePeriodStart(schedule, 4), at(2026, 11, 27, 4).getTime());

  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 27, 20), 4), true);
  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 27, 2), 4), false);
});

test('a weekly period keeps the weekday of its reset', () => {
  const schedule = {
    isRoutine: true,
    routineType: 'weekly' as const,
    lastRoutineReset: reset(at(2026, 11, 28, 10)), // Saturday
  };
  assert.strictEqual(getRoutinePeriodStart(schedule, 4), at(2026, 11, 28, 4).getTime());

  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 28, 5), 4), true);
  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 24, 12), 4), false);
});

test('a monthly period starts on the first of the month, not on the reset date', () => {
  const schedule = {
    isRoutine: true,
    routineType: 'monthly' as const,
    lastRoutineReset: reset(at(2026, 11, 3, 10)),
  };
  assert.strictEqual(getRoutinePeriodStart(schedule, 4), at(2026, 11, 1, 4).getTime());

  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 2, 9), 4), true);
  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 10, 31, 22), 4), false);
});

test('the boundary hour is honoured, not assumed to be midnight', () => {
  const schedule = daily(at(2026, 11, 28, 4, 10));
  // 02:00 on the 28th is still the 27th when the day opens at 04:00.
  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 28, 2), 4), false);
  // With a midnight boundary the same moment belongs to the 28th.
  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 28, 2), 0), true);
});

test('a lifetime task has no period at all', () => {
  const task = { isRoutine: false, lastRoutineReset: reset(at(2026, 11, 28, 4)) };
  assert.strictEqual(getRoutinePeriodStart(task, 4), null);
  assert.strictEqual(isInCurrentRoutinePeriod(task, at(2020, 1, 1), 4), true);
});

test('a routine without a reset stamp is treated as unbounded', () => {
  const schedule = { isRoutine: true, routineType: 'daily' as const };
  assert.strictEqual(getRoutinePeriodStart(schedule, 4), null);
  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2020, 1, 1), 4), true);
});

test('redating today to yesterday takes the session out of the counted period', () => {
  const schedule = daily(at(2026, 11, 28, 4, 10));
  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 28, 10), 4), true);
  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 27, 10), 4), false);

  // ... and moving an older session onto today puts it back in.
  assert.strictEqual(isInCurrentRoutinePeriod(schedule, at(2026, 11, 28, 9), 4), true);
});

test('getRoutineResetHour normalizes midnight (24) and pre-midnight bedtimes to 0 while keeping overnight hours', () => {
  assert.strictEqual(getRoutineResetHour(undefined), 0);
  assert.strictEqual(getRoutineResetHour({ night: { start: 20, end: 24 } }), 0);
  assert.strictEqual(getRoutineResetHour({ night: { start: 19, end: 23 } }), 0);
  assert.strictEqual(getRoutineResetHour({ night: { start: 20, end: 0 } }), 0);
  assert.strictEqual(getRoutineResetHour({ night: { start: 20, end: 4 } }), 4);
  assert.strictEqual(getRoutineResetHour({ night: { start: 22, end: 2 } }), 2);
});

test('getNextRoutineResetDate handles Jan 31 monthly routines without overflowing into March', () => {
  const jan31Monthly = {
    isRoutine: true,
    routineType: 'monthly' as const,
    lastRoutineReset: reset(at(2026, 1, 31, 10)),
  };
  const next = getNextRoutineResetDate(jan31Monthly, { night: { start: 20, end: 24 } });
  assert.ok(next);
  assert.strictEqual(next.getFullYear(), 2026);
  assert.strictEqual(next.getMonth(), 1); // February (0-indexed)
  assert.strictEqual(next.getDate(), 1);
  assert.strictEqual(next.getHours(), 0);
});

test('shouldRoutineReset respects normalized resetHour for daily, weekly, and monthly routines', () => {
  const defaultTs = { night: { start: 20, end: 24 } };
  const owlTs = { night: { start: 20, end: 4 } };

  const d = daily(at(2026, 11, 28, 10));
  // With midnight reset: same day 23:59 does NOT reset; next day 00:00 DOES reset.
  assert.strictEqual(shouldRoutineReset(d, at(2026, 11, 28, 23, 59), defaultTs), false);
  assert.strictEqual(shouldRoutineReset(d, at(2026, 11, 29, 0, 0), defaultTs), true);

  // With 04:00 reset: next day 03:59 does NOT reset; next day 04:00 DOES reset.
  assert.strictEqual(shouldRoutineReset(d, at(2026, 11, 29, 3, 59), owlTs), false);
  assert.strictEqual(shouldRoutineReset(d, at(2026, 11, 29, 4, 0), owlTs), true);

  // Weekly: resets 7 days after period start
  const w = { isRoutine: true, routineType: 'weekly' as const, lastRoutineReset: reset(at(2026, 11, 23, 9)) };
  assert.strictEqual(shouldRoutineReset(w, at(2026, 11, 29, 23, 59), defaultTs), false);
  assert.strictEqual(shouldRoutineReset(w, at(2026, 11, 30, 0, 0), defaultTs), true);
});

test('getEffectiveRoutineSchedule inherits routine schedule from parent sub-dungeon or major dungeon', () => {
  const major = { id: 'm1', isRoutine: true, routineType: 'daily' as const, lastRoutineReset: reset(at(2026, 11, 28, 8)) };
  const tier1 = { id: 'd1', parentId: 'm1', isRoutine: false };
  const tier2 = { id: 'd2', parentId: 'd1', isRoutine: false };
  const independent = { id: 'd3', parentId: 'm2', isRoutine: false };

  assert.strictEqual(getEffectiveRoutineSchedule(tier2, [tier1, tier2, independent], [major]), major);
  assert.strictEqual(getEffectiveRoutineSchedule(independent, [tier1, tier2, independent], [major]), null);
});

test('isDungeonRoutinePaused detects direct pause, paused ancestor routines, and suppresses shouldRoutineReset', () => {
  const defaultTs = { night: { start: 20, end: 24 } };
  const pausedDaily = {
    ...daily(at(2026, 11, 28, 10)),
    isRoutinePaused: true,
  };
  assert.strictEqual(shouldRoutineReset(pausedDaily, at(2026, 11, 29, 9, 0), defaultTs), false);
  assert.strictEqual(shouldRoutineReset({ ...pausedDaily, isRoutinePaused: false }, at(2026, 11, 29, 9, 0), defaultTs), true);

  const majors = [
    { id: 'm_paused', isRoutine: true, isRoutinePaused: true },
    { id: 'm_active', isRoutine: true, isRoutinePaused: false },
  ];
  const subs = [
    { id: 's_under_paused_major', parentId: 'm_paused', isRoutine: false },
    { id: 's_paused_sub', parentId: 'm_active', isRoutine: true, isRoutinePaused: true },
    { id: 's_deep_child', parentId: 's_paused_sub', isRoutine: false },
    { id: 's_active_child', parentId: 'm_active', isRoutine: false },
    { id: 's_non_routine_flag', parentId: 'm_active', isRoutine: false, isRoutinePaused: true },
  ];

  assert.strictEqual(isDungeonRoutinePaused('m_paused', subs, majors), true);
  assert.strictEqual(isDungeonRoutinePaused('m_active', subs, majors), false);
  assert.strictEqual(isDungeonRoutinePaused('s_under_paused_major', subs, majors), true);
  assert.strictEqual(isDungeonRoutinePaused('s_paused_sub', subs, majors), true);
  assert.strictEqual(isDungeonRoutinePaused('s_deep_child', subs, majors), true);
  assert.strictEqual(isDungeonRoutinePaused('s_active_child', subs, majors), false);
  assert.strictEqual(isDungeonRoutinePaused('s_non_routine_flag', subs, majors), false);
});
