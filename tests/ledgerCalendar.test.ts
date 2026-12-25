import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCalendarColumnsAndSummary,
  computeHourlyProductivityProfile,
  createCalendarIntervalEntry,
  duplicateCalendarEntry,
  filterEntriesForCalendarWindow,
  findAdjacentCalendarBlocks,
  findCalendarGapAtMinute,
  getCalendarDays,
  layoutOverlapBlocks,
  mergeLedgerEntries,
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

test('layoutOverlapBlocks keeps dense tiny and overlapping blocks non-overlapping at every zoom level', () => {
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

  const slices: CalendarBlockSlice[] = [];
  // Back-to-back 1-minute blocks: their minimum visual height collides heavily.
  for (let i = 0; i < 16; i++) {
    slices.push(mkSlice(`tiny_${i}`, 16 * 60 + i, 16 * 60 + i + 1));
  }
  // Several very short blocks sharing the exact same start.
  for (let i = 0; i < 5; i++) {
    slices.push(mkSlice(`same_${i}`, 18 * 60, 18 * 60 + 1));
  }
  // A long block layered behind tiny ones.
  slices.push(mkSlice('long', 17 * 60, 19 * 60));

  for (const pxPerHour of [24, 60, 180, 360]) {
    const placed = layoutOverlapBlocks(slices, pxPerHour);
    assert.equal(placed.length, slices.length);
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const xOverlap =
          a.leftPct < b.leftPct + b.widthPct - 1e-6 &&
          b.leftPct < a.leftPct + a.widthPct - 1e-6;
        const yOverlap =
          a.topPx < b.topPx + b.visualHeightPx - 0.01 &&
          b.topPx < a.topPx + a.visualHeightPx - 0.01;
        assert.equal(
          xOverlap && yOverlap,
          false,
          `${a.entry.id} overlaps ${b.entry.id} at ${pxPerHour}px/hr`
        );
      }
    }
  }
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

test('past-day open entries stop at their settlement day boundary in calendar columns', () => {
  const open = makeEntry({
    id: 'open_past',
    settlementDate: '2026-12-09',
    startedAt: new Date(2026, 11, 9, 22, 0, 0, 0).toISOString(),
    endedAt: undefined,
  });
  const nowMs = new Date(2026, 11, 11, 12, 0, 0, 0).getTime();
  const view = buildCalendarColumnsAndSummary(
    [open],
    DEFAULT_LEDGER_CATEGORIES,
    ['2026-12-09', '2026-12-10', '2026-12-11'],
    '2026-12-11',
    60,
    nowMs,
    4
  );
  // 22:00 -> 04:00 next calendar morning is the end of settlement day 2026-12-09
  assert.equal(view.columns[0].totalMinutes, 360);
  assert.equal(view.columns[1].totalMinutes, 0);
  assert.equal(view.columns[2].totalMinutes, 0);
  assert.equal(view.columns[0].blocks[0].isLive, false);
});

test('computeHourlyProductivityProfile clamps past open entries and skips pause rows', () => {
  const open = makeEntry({
    id: 'open_past',
    settlementDate: '2026-12-09',
    startedAt: new Date(2026, 11, 9, 22, 0, 0, 0).toISOString(),
    endedAt: undefined,
  });
  const pause = makeEntry({
    id: 'pause_1',
    settlementDate: '2026-12-09',
    startedAt: new Date(2026, 11, 9, 12, 0, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 9, 13, 0, 0, 0).toISOString(),
    event: 'Paused',
    categoryId: null,
    isPause: true,
    source: 'pause',
  });
  const nowMs = new Date(2026, 11, 11, 12, 0, 0, 0).getTime();
  const profile = computeHourlyProductivityProfile(
    [open, pause],
    DEFAULT_LEDGER_CATEGORIES,
    nowMs
  );
  const total = profile.reduce((sum, b) => sum + b.totalMinutes, 0);
  assert.equal(total, 600);
});

test('mergeLedgerEntries spans earliest start to latest end and deduplicates notes & outputs', () => {
  const e1 = makeEntry({
    id: 'm1',
    startedAt: new Date(2026, 11, 10, 9, 0, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 10, 9, 45, 0, 0).toISOString(),
    event: 'Deep Reading',
    note: 'Chapter 1',
    output: 'Finished Ch.1',
  });
  const e2 = makeEntry({
    id: 'm2',
    startedAt: new Date(2026, 11, 10, 9, 45, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 10, 10, 30, 0, 0).toISOString(),
    event: 'Deep Reading',
    note: 'chapter 1',
    output: 'Summary notes',
  });
  const e3 = makeEntry({
    id: 'm3',
    startedAt: new Date(2026, 11, 10, 11, 0, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 10, 12, 0, 0, 0).toISOString(),
    event: 'Lunch',
  });

  const { entries, merged } = mergeLedgerEntries([e3, e2, e1], ['m2', 'm1']);
  assert.ok(merged);
  assert.equal(entries.length, 2);
  assert.equal(merged.startedAt, e1.startedAt);
  assert.equal(merged.endedAt, e2.endedAt);
  assert.equal(merged.note, 'Chapter 1');
  assert.equal(merged.output, 'Finished Ch.1; Summary notes');

  // Preserves live open end when last target is live
  const live = makeEntry({
    id: 'live1',
    startedAt: new Date(2026, 11, 10, 12, 0, 0, 0).toISOString(),
    endedAt: undefined,
    event: 'Afternoon Focus',
  });
  const liveMerge = mergeLedgerEntries([e3, live], ['m3', 'live1']);
  assert.ok(liveMerge.merged);
  assert.equal(liveMerge.merged.endedAt, undefined);
});

test('duplicateCalendarEntry creates a copy immediately after target end', () => {
  const e1 = makeEntry({
    id: 'd1',
    startedAt: new Date(2026, 11, 10, 14, 0, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 10, 14, 45, 0, 0).toISOString(),
    event: 'Problem Set',
    output: 'Solved 3 problems',
    note: 'Linear algebra',
  });
  const { entries, created } = duplicateCalendarEntry([e1], 'd1');
  assert.ok(created);
  assert.equal(entries.length, 2);
  assert.equal(new Date(created.startedAt).getHours(), 14);
  assert.equal(new Date(created.startedAt).getMinutes(), 45);
  assert.equal(new Date(created.endedAt!).getHours(), 15);
  assert.equal(new Date(created.endedAt!).getMinutes(), 30);
  assert.equal(created.output, undefined);
  assert.equal(created.note, 'Linear algebra');
});

test('findCalendarGapAtMinute detects exact bounded gap, open neighbors, and returns null inside blocks', () => {
  const blocks = [
    { startMin: 9 * 60, endMin: 10 * 60 },
    { startMin: 10 * 60 + 40, endMin: 12 * 60 },
  ];

  // Inside existing block -> null
  assert.equal(findCalendarGapAtMinute(blocks, 9 * 60 + 30), null);

  // Between two blocks -> exact [10:00, 10:40]
  const bounded = findCalendarGapAtMinute(blocks, 10 * 60 + 20);
  assert.deepEqual(bounded, { startMin: 10 * 60, endMin: 10 * 60 + 40, boundedBoth: true });

  // After last block -> [12:00, 13:00]
  const after = findCalendarGapAtMinute(blocks, 12 * 60 + 30, { fallbackDurationMin: 60 });
  assert.deepEqual(after, { startMin: 12 * 60, endMin: 13 * 60, boundedBoth: false });

  // Empty column -> snapped 60m slot
  const empty = findCalendarGapAtMinute([], 8 * 60 + 22, { snapStepMin: 15, fallbackDurationMin: 60 });
  assert.deepEqual(empty, { startMin: 8 * 60 + 15, endMin: 9 * 60 + 15, boundedBoth: false });
});

test('findAdjacentCalendarBlocks identifies immediately previous and next blocks within threshold', () => {
  const view = buildCalendarColumnsAndSummary(
    [
      makeEntry({
        id: 'b1',
        startedAt: new Date(2026, 11, 10, 9, 0, 0, 0).toISOString(),
        endedAt: new Date(2026, 11, 10, 10, 0, 0, 0).toISOString(),
      }),
      makeEntry({
        id: 'b2',
        startedAt: new Date(2026, 11, 10, 10, 5, 0, 0).toISOString(),
        endedAt: new Date(2026, 11, 10, 11, 0, 0, 0).toISOString(),
      }),
      makeEntry({
        id: 'b3',
        startedAt: new Date(2026, 11, 10, 12, 0, 0, 0).toISOString(),
        endedAt: new Date(2026, 11, 10, 13, 0, 0, 0).toISOString(),
      }),
    ],
    DEFAULT_LEDGER_CATEGORIES,
    ['2026-12-10'],
    '2026-12-10',
    60
  );
  const colBlocks = view.columns[0].blocks;
  const adjB2 = findAdjacentCalendarBlocks(colBlocks, 'b2', 15);
  assert.equal(adjB2.prev?.entry.id, 'b1');
  assert.equal(adjB2.next, null);
});

test('zero-duration and future-started open entries stay visible on Calendar without inflating totals', () => {
  const zeroPoint = makeEntry({
    id: 'zero_1',
    startedAt: new Date(2026, 11, 10, 14, 0, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 10, 14, 0, 0, 0).toISOString(),
    event: 'Instant Point',
  });
  const futureOpen = makeEntry({
    id: 'future_1',
    startedAt: new Date(2026, 11, 10, 19, 0, 0, 0).toISOString(),
    endedAt: undefined,
    event: 'Planned Dinner',
  });
  const nowMs = new Date(2026, 11, 10, 18, 0, 0, 0).getTime();
  const view = buildCalendarColumnsAndSummary(
    [zeroPoint, futureOpen],
    DEFAULT_LEDGER_CATEGORIES,
    ['2026-12-10'],
    '2026-12-10',
    60,
    nowMs,
    0
  );
  assert.equal(view.columns[0].blocks.length, 2);
  assert.equal(view.columns[0].totalMinutes, 0);
  assert.equal(view.summary.totalMinutes, 0);
});

test('mergeLedgerEntries prefers a linked focus entry as primary over an unlinked entry', () => {
  const manual = makeEntry({
    id: 'manual_1',
    startedAt: new Date(2026, 11, 10, 9, 0, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 10, 9, 30, 0, 0).toISOString(),
    event: 'Prep',
    source: 'point',
  });
  const linked = makeEntry({
    id: 'timer_1',
    startedAt: new Date(2026, 11, 10, 9, 30, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 10, 10, 30, 0, 0).toISOString(),
    event: 'Deep Focus',
    source: 'stopwatch',
    linkedSessionId: 'sess_keep',
  });

  const res = mergeLedgerEntries([manual, linked], ['manual_1', 'timer_1']);
  assert.ok(res.merged);
  assert.equal(res.merged.id, 'timer_1');
  assert.equal(res.merged.linkedSessionId, 'sess_keep');
  assert.equal(res.merged.startedAt, manual.startedAt);
  assert.equal(res.merged.endedAt, linked.endedAt);
});

test('filterEntriesForCalendarWindow prunes outside entries while preserving overlaps, live entries, and pinned drags', () => {
  const beforeWindow = makeEntry({
    id: 'before',
    settlementDate: '2026-12-08',
    startedAt: new Date(2026, 11, 8, 10, 0, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 8, 11, 0, 0, 0).toISOString(),
  });
  const crossingStart = makeEntry({
    id: 'cross_start',
    settlementDate: '2026-12-09',
    startedAt: new Date(2026, 11, 9, 23, 0, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 10, 1, 0, 0, 0).toISOString(),
  });
  const inside = makeEntry({
    id: 'inside',
    settlementDate: '2026-12-10',
    startedAt: new Date(2026, 11, 10, 14, 0, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 10, 15, 0, 0, 0).toISOString(),
  });
  const afterWindow = makeEntry({
    id: 'after',
    settlementDate: '2026-12-12',
    startedAt: new Date(2026, 11, 12, 9, 0, 0, 0).toISOString(),
    endedAt: new Date(2026, 11, 12, 10, 0, 0, 0).toISOString(),
  });
  const pastOpen = makeEntry({
    id: 'past_open',
    settlementDate: '2026-12-08',
    startedAt: new Date(2026, 11, 8, 22, 0, 0, 0).toISOString(),
    endedAt: undefined,
  });
  const liveToday = makeEntry({
    id: 'live_today',
    settlementDate: '2026-12-10',
    startedAt: new Date(2026, 11, 10, 16, 0, 0, 0).toISOString(),
    endedAt: undefined,
  });

  const pruned = filterEntriesForCalendarWindow(
    [beforeWindow, crossingStart, inside, afterWindow, pastOpen, liveToday],
    ['2026-12-10'],
    0,
    '2026-12-10'
  );
  assert.deepEqual(
    pruned.map((e) => e.id),
    ['cross_start', 'inside', 'live_today']
  );

  // Pinned entry outside the window is preserved for active drag previews
  const withPinned = filterEntriesForCalendarWindow(
    [beforeWindow, inside, afterWindow],
    ['2026-12-10'],
    0,
    '2026-12-10',
    new Set(['before'])
  );
  assert.deepEqual(
    withPinned.map((e) => e.id),
    ['before', 'inside']
  );
});


