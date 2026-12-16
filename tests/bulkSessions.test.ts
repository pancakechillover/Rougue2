import test from 'node:test';
import assert from 'node:assert';

import { buildSeriesSchedule, shiftSessionByMinutes } from '../src/lib/bulkSessions';

test('buildSeriesSchedule sequential auto-fit packs non-overlapping focus+rest blocks cleanly', () => {
  // 14:00 to 16:00 (120m) with 25m focus + 5m rest:
  // #1 14:00–14:25, #2 14:30–14:55, #3 15:00–15:25, #4 15:30–15:55 -> 4 sessions
  const slots = buildSeriesSchedule({
    startDate: '2026-11-29',
    endDate: '2026-11-29',
    dailyStart: '14:00',
    dailyEnd: '16:00',
    focusMinutes: 25,
    restMinutes: 5,
    mode: 'sequential',
    countMode: 'auto',
    fixedCountPerDay: 4,
  });

  assert.strictEqual(slots.length, 4);
  for (let i = 0; i < slots.length; i++) {
    const startMs = new Date(slots[i].startTime).getTime();
    const endMs = new Date(slots[i].endTime).getTime();
    assert.strictEqual(endMs - startMs, 25 * 60_000, 'each slot end - start equals focus duration');
    if (i > 0) {
      const prevEndMs = new Date(slots[i - 1].endTime).getTime();
      assert.strictEqual(startMs - prevEndMs, 5 * 60_000, 'gap between slots equals rest duration');
    }
  }
});

test('buildSeriesSchedule even mode spans from window start to window end', () => {
  const slots = buildSeriesSchedule({
    startDate: '2026-11-29',
    endDate: '2026-11-29',
    dailyStart: '14:00',
    dailyEnd: '17:00',
    focusMinutes: 30,
    restMinutes: 0,
    mode: 'even',
    countMode: 'fixed',
    fixedCountPerDay: 3,
  });

  assert.strictEqual(slots.length, 3);
  const firstStart = new Date(slots[0].startTime);
  const lastEnd = new Date(slots[2].endTime);
  assert.strictEqual(firstStart.getHours(), 14);
  assert.strictEqual(firstStart.getMinutes(), 0);
  assert.strictEqual(lastEnd.getHours(), 17);
  assert.strictEqual(lastEnd.getMinutes(), 0);
});

test('buildSeriesSchedule handles multi-day ranges and too-short windows safely', () => {
  const multi = buildSeriesSchedule({
    startDate: '2026-11-27',
    endDate: '2026-11-29',
    dailyStart: '09:00',
    dailyEnd: '10:00',
    focusMinutes: 25,
    restMinutes: 5,
    mode: 'sequential',
    countMode: 'auto',
    fixedCountPerDay: 2,
  });
  // 3 days × 2 sessions/day (09:00–09:25, 09:30–09:55) = 6 sessions
  assert.strictEqual(multi.length, 6);

  const tooShort = buildSeriesSchedule({
    startDate: '2026-11-29',
    endDate: '2026-11-29',
    dailyStart: '14:00',
    dailyEnd: '14:15',
    focusMinutes: 25,
    restMinutes: 5,
    mode: 'sequential',
    countMode: 'auto',
    fixedCountPerDay: 1,
  });
  assert.strictEqual(tooShort.length, 0);
});

test('shiftSessionByMinutes shifts both startTime and endTime by the exact signed delta', () => {
  const shifted = shiftSessionByMinutes(
    '2026-11-29T06:00:00.000Z',
    '2026-11-29T06:40:00.000Z',
    -90
  );
  assert.strictEqual(shifted.startTime, '2026-11-29T04:30:00.000Z');
  assert.strictEqual(shifted.endTime, '2026-11-29T05:10:00.000Z');
  assert.strictEqual(shifted.timestamp, '2026-11-29T05:10:00.000Z');
});
