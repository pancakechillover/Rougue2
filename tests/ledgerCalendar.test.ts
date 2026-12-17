import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCalendarColumnsAndSummary,
  computeHourlyProductivityProfile,
  createCalendarIntervalEntry,
  getCalendarDays,
  layoutOverlapBlocks,
  moveCalendarEntry,
  shiftCalendarAnchor,
  updateCalendarEntryRange,
  type CalendarBlockSlice,
} from '../src/lib/ledgerCalendar';
import { DEFAULT_LEDGER_CATEGORIES, LEDGER_CAT_IDS } from '../src/lib/ledgerUtils';
import type { LedgerEntry } from '../src/types';

function makeEntry(
  overrides: Partial<LedgerEntry> & { id: string; startedAt: string; endedAt?: string }
): LedgerEntry {
  return {
    settlementDate: '2026-12-10',
    event: 'Study',
    categoryId: LEDGER_CAT_IDS.study,
    source: 'stopwatch',
    ...overrides,
  };
}

test('getCalendarDays returns 1d, 3d ending on anchor, and Mon-Sun 7d week', () => {
  assert.deepEqual(getCalendarDays('2026-12-11', '1d'), ['2026-12-11']);
  assert.deepEqual(getCalendarDays('2026-12-11', '3d'), ['2026-12-09', '2026-12-10', '2026-12-11']);
  assert.deepEqual(getCalendarDays('2026-12-11', '7d'), [
    '2026-12-07',
    '2026-12-08',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
    '2026-12-12',
    '2026-12-13',
  ]);
  assert.equal(shiftCalendarAnchor('2026-12-11', '3d', -1), '2026-12-08');
  assert.equal(shiftCalendarAnchor('2026-12-11', '7d', 1), '2026-12-18');
});

test('layoutOverlapBlocks packs visually colliding short consecutive blocks side-by-side', () => {
  const mkSlice = (id: string, startMin: number, endMin: number): CalendarBlockSlice => ({
    sliceId: id,
    entry: makeEntry({
      id,
      startedAt: new Date(2026, 11, 10, Math.floor(startMin / 60), startMin % 60).toISOString(),
      endedAt: new Date(2026, 11, 10, Math.floor(endMin / 60), endMin % 60).toISOString(),
    }),
    dayStr: '2026-12-10',
    startMin,
    endMin,
    durationMin: endMin - startMin,
    totalEntryMin: endMin - startMin,
    isLive: false,
    continuesBefore: false,
    continuesAfter: false,
  });

  const placed = layoutOverlapBlocks(
    [
      mkSlice('a', 16 * 60, 16 * 60 + 5),
      mkSlice('b', 16 * 60 + 5, 16 * 60 + 35),
      mkSlice('c', 18 * 60, 19 * 60),
    ],
    60
  );

  const a = placed.find((p) => p.entry.id === 'a')!;
  const b = placed.find((p) => p.entry.id === 'b')!;
  const c = placed.find((p) => p.entry.id === 'c')!;

  assert.equal(a.totalCols, 2);
  assert.equal(b.totalCols, 2);
  assert.notEqual(a.colIndex, b.colIndex);
  assert.equal(c.totalCols, 1);
  assert.equal(c.widthPct, 100);
});

test('buildCalendarColumnsAndSummary slices midnight-crossing entries and supports settlement axisStartHour', () => {
  const overnight = makeEntry({
    id: 'night_1',
    settlementDate: '2026-12-09',
    startedAt: new Date(2026, 11, 9, 23, 30, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 10, 1, 0, 0, 0).toISOString(),
    event: 'Late Coding',
    categoryId: LEDGER_CAT_IDS.work,
  });

  // Midnight axis splits across Dec 9 and Dec 10
  const midnightView = buildCalendarColumnsAndSummary(
    [overnight],
    DEFAULT_LEDGER_CATEGORIES,
    ['2026-12-09', '2026-12-10'],
    '2026-12-10',
    60,
    Date.now(),
    0
  );
  assert.equal(midnightView.columns[0].totalMinutes, 30);
  assert.equal(midnightView.columns[1].totalMinutes, 60);

  // Night-owl 04:00 axis keeps the entire 23:30-01:00 block intact on Dec 9!
  const owlView = buildCalendarColumnsAndSummary(
    [overnight],
    DEFAULT_LEDGER_CATEGORIES,
    ['2026-12-09', '2026-12-10'],
    '2026-12-10',
    60,
    Date.now(),
    4
  );
  assert.equal(owlView.columns[0].totalMinutes, 90);
  assert.equal(owlView.columns[0].blocks.length, 1);
  assert.equal(owlView.columns[0].blocks[0].continuesAfter, false);
  assert.equal(owlView.columns[1].totalMinutes, 0);
});

test('createCalendarIntervalEntry, updateCalendarEntryRange and moveCalendarEntry preserve bounds', () => {
  const s1 = new Date(2026, 11, 10, 14, 0, 0, 0).getTime();
  const e1 = new Date(2026, 11, 10, 15, 30, 0, 0).getTime();

  const { entries, created } = createCalendarIntervalEntry([], {
    startMs: s1,
    endMs: e1,
    event: 'Thesis Writing',
    categoryId: LEDGER_CAT_IDS.work,
  });

  const resized = updateCalendarEntryRange(
    entries,
    created.id,
    new Date(2026, 11, 10, 14, 15, 0, 0).getTime(),
    new Date(2026, 11, 10, 16, 0, 0, 0).getTime()
  );
  assert.equal(new Date(resized[0].startedAt).getMinutes(), 15);
  assert.equal(new Date(resized[0].endedAt!).getHours(), 16);

  // Move 1h45m block to next day 10:00 -> should end at 11:45
  const moved = moveCalendarEntry(
    resized,
    created.id,
    new Date(2026, 11, 11, 10, 0, 0, 0).getTime()
  );
  assert.equal(new Date(moved[0].startedAt).getDate(), 11);
  assert.equal(new Date(moved[0].endedAt!).getHours(), 11);
  assert.equal(new Date(moved[0].endedAt!).getMinutes(), 45);
});

test('computeHourlyProductivityProfile splits cross-hour productive and drift entries accurately', () => {
  const entries: LedgerEntry[] = [
    makeEntry({
      id: 'w1',
      startedAt: new Date(2026, 11, 10, 9, 30, 0, 0).toISOString(),
      endedAt: new Date(2026, 11, 10, 10, 45, 0, 0).toISOString(),
      categoryId: LEDGER_CAT_IDS.work,
    }),
    makeEntry({
      id: 'd1',
      startedAt: new Date(2026, 11, 10, 22, 15, 0, 0).toISOString(),
      endedAt: new Date(2026, 11, 10, 22, 55, 0, 0).toISOString(),
      categoryId: LEDGER_CAT_IDS.drift,
    }),
    makeEntry({
      id: 's1',
      startedAt: new Date(2026, 11, 10, 2, 0, 0, 0).toISOString(),
      endedAt: new Date(2026, 11, 10, 6, 0, 0, 0).toISOString(),
      categoryId: LEDGER_CAT_IDS.sleep,
    }),
  ];

  const profile = computeHourlyProductivityProfile(entries, DEFAULT_LEDGER_CATEGORIES);
  assert.equal(profile[9].productiveMinutes, 30);
  assert.equal(profile[10].productiveMinutes, 45);
  assert.equal(profile[22].driftMinutes, 40);
  // Sleep is excluded from awake rhythm profile
  assert.equal(profile[3].totalMinutes, 0);
});
