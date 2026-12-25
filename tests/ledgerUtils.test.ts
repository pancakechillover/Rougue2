import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStartOfDaySleepEntry,
  buildInitialLedgerDefaults,
  buildLiveTimerLedgerEntries,
  buildPointIso,
  closeOpenEntriesBeforeWake,
  computeCategoryTagBreakdown,
  computeDayLedgerStats,
  getEntryDurationMinutes,
  getLeisureCategoryId,
  insertPointEntry,
  isLiveTimerLedgerEntry,
  LEDGER_CAT_IDS,
  mergeImportedLedgerEntries,
  parseClockInput,
  parseShorthandLedgerText,
  resolveCategoryFromTag,
  splitLedgerEntry,
  splitLedgerEntryIntoParts,
  updatePointStartTime,
} from '../src/lib/ledgerUtils';
import {
  excelFractionToHHMM,
  excelSerialToDateString,
  parseLyubishevXlsxBuffer,
} from '../src/lib/ledgerExcelImport';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

test('buildInitialLedgerDefaults seeds 7 categories and 9 linked starter tags', () => {
  const init = buildInitialLedgerDefaults([]);
  assert.equal(init.ledgerCategories.length, 7);
  assert.deepEqual(
    init.ledgerCategories.map((c) => c.name),
    ['Work', 'Study', 'Life', 'Leisure', 'Social', 'Sleep', 'Drift']
  );
  assert.equal(init.tags.length, 9);
  const thesis = init.tags.find((t) => t.name === 'Thesis');
  assert.equal(thesis?.categoryId, LEDGER_CAT_IDS.work);
  assert.equal(resolveCategoryFromTag(thesis?.id, init.tags), LEDGER_CAT_IDS.work);
});

test('parseClockInput normalizes compact and colon time strings', () => {
  assert.equal(parseClockInput('1018'), '10:18');
  assert.equal(parseClockInput('9:5'), '09:05');
  assert.equal(parseClockInput('0:24'), '00:24');
  assert.equal(parseClockInput('23:59'), '23:59');
  assert.equal(parseClockInput('25:00'), null);
});

test('insertPointEntry auto-chains previous entry and updatePointStartTime ripples cleanly', () => {
  const t1 = buildPointIso('2026-12-15', '10:00');
  const t2 = buildPointIso('2026-12-15', '11:00', t1);
  const t3 = buildPointIso('2026-12-15', '12:30', t2);

  let list = insertPointEntry([], {
    settlementDate: '2026-12-15',
    startedAt: t1,
    event: 'Thesis',
    categoryId: LEDGER_CAT_IDS.work,
    source: 'point',
  }).entries;

  list = insertPointEntry(list, {
    settlementDate: '2026-12-15',
    startedAt: t2,
    event: 'Lunch',
    categoryId: LEDGER_CAT_IDS.life,
    source: 'point',
  }).entries;

  list = insertPointEntry(list, {
    settlementDate: '2026-12-15',
    startedAt: t3,
    event: 'Reading',
    categoryId: LEDGER_CAT_IDS.study,
    source: 'point',
  }).entries;

  assert.equal(list.length, 3);
  assert.equal(getEntryDurationMinutes(list[0]), 60);
  assert.equal(getEntryDurationMinutes(list[1]), 90);

  // Ripple second entry start from 11:00 -> 11:15
  const t2Updated = buildPointIso('2026-12-15', '11:15', t1);
  const rippled = updatePointStartTime(list, list[1].id, t2Updated);
  assert.equal(getEntryDurationMinutes(rippled[0]), 75);
  assert.equal(getEntryDurationMinutes(rippled[1]), 75);

  // Moving start time across a settlement day boundary updates settlementDate
  const nightOwlSettings = {
    morning: { start: 4, end: 12 },
    afternoon: { start: 12, end: 18 },
    night: { start: 18, end: 4 },
  };
  const crossDayIso = new Date(2026, 11, 16, 5, 30, 0, 0).toISOString();
  const shifted = updatePointStartTime(list, list[2].id, crossDayIso, nightOwlSettings);
  const shiftedEntry = shifted.find((e) => e.id === list[2].id)!;
  assert.equal(shiftedEntry.settlementDate, '2026-12-16');

  // Moving start time to 02:30 (before 04:00 reset) stays on 2026-12-15
  const preResetIso = new Date(2026, 11, 16, 2, 30, 0, 0).toISOString();
  const stayed = updatePointStartTime(shifted, list[2].id, preResetIso, nightOwlSettings);
  assert.equal(stayed.find((e) => e.id === list[2].id)?.settlementDate, '2026-12-15');
});

test('splitLedgerEntry splits a mixed block into two estimated contiguous segments', () => {
  const t1 = buildPointIso('2026-12-15', '19:00');
  const t2 = buildPointIso('2026-12-15', '20:20', t1);
  const splitIso = buildPointIso('2026-12-15', '19:45', t1);

  const split = splitLedgerEntry(
    [
      {
        id: 'e1',
        settlementDate: '2026-12-15',
        startedAt: t1,
        endedAt: t2,
        event: 'Dinner + Gaming',
        categoryId: LEDGER_CAT_IDS.life,
        source: 'point',
      },
    ],
    'e1',
    splitIso,
    { event: 'Gaming', categoryId: LEDGER_CAT_IDS.leisure }
  );

  assert.equal(split.length, 2);
  assert.equal(getEntryDurationMinutes(split[0]), 45);
  assert.equal(getEntryDurationMinutes(split[1]), 35);
  assert.equal(split[0].estimated, true);
  assert.equal(split[1].estimated, true);
  assert.equal(split[1].categoryId, LEDGER_CAT_IDS.leisure);
});

test('splitLedgerEntryIntoParts splits a mixed block into multiple contiguous estimated segments', () => {
  const t1 = buildPointIso('2026-12-15', '19:00');
  const t2 = buildPointIso('2026-12-15', '20:20', t1);
  const original = {
    id: 'e1',
    settlementDate: '2026-12-15',
    startedAt: t1,
    endedAt: t2,
    event: 'Dinner + Gaming + Walk',
    categoryId: LEDGER_CAT_IDS.life,
    tagId: 'tag_dinner',
    goal: 'Keep the evening',
    note: 'Estimate the split',
    output: 'none',
    location: 'Home',
    source: 'point' as const,
    linkedSessionId: 's1',
  };
  const unrelated = {
    id: 'e2',
    settlementDate: '2026-12-15',
    startedAt: buildPointIso('2026-12-15', '21:00', t2),
    endedAt: buildPointIso('2026-12-15', '22:00', t2),
    event: 'Reading',
    categoryId: LEDGER_CAT_IDS.study,
    source: 'point' as const,
  };

  const split = splitLedgerEntryIntoParts([original, unrelated], 'e1', [
    { durationMin: 30, event: 'Dinner', categoryId: LEDGER_CAT_IDS.life, tagId: 'tag_dinner' },
    { durationMin: 25, event: 'Gaming', categoryId: LEDGER_CAT_IDS.leisure },
    { durationMin: 25, event: 'Walk', categoryId: LEDGER_CAT_IDS.leisure, tagId: 'tag_walk' },
  ]);

  assert.equal(split.length, 4);
  const parts = split.filter((entry) => entry.id !== 'e2');
  assert.equal(parts.length, 3);
  assert.equal(parts[0].id, 'e1');
  assert.equal(parts[0].event, 'Dinner');
  assert.equal(parts[0].tagId, 'tag_dinner');
  assert.equal(parts[0].goal, 'Keep the evening');
  assert.equal(parts[0].note, 'Estimate the split');
  assert.equal(parts[0].output, 'none');
  assert.equal(parts[0].location, 'Home');
  assert.equal(parts[1].event, 'Gaming');
  assert.equal(parts[1].categoryId, LEDGER_CAT_IDS.leisure);
  assert.equal(parts[1].output, undefined);
  assert.equal(parts[1].location, 'Home');
  assert.equal(parts[2].event, 'Walk');
  assert.equal(parts[2].tagId, 'tag_walk');
  assert.deepEqual(
    parts.map((entry) => getEntryDurationMinutes(entry)),
    [30, 25, 25]
  );
  assert.equal(parts[0].endedAt, parts[1].startedAt);
  assert.equal(parts[1].endedAt, parts[2].startedAt);
  assert.equal(parts[2].endedAt, t2);
  assert.ok(parts.every((entry) => entry.estimated === true));
  assert.ok(parts.every((entry) => entry.linkedSessionId === undefined));
  assert.ok(split.some((entry) => entry.id === 'e2'));
});

test('splitLedgerEntryIntoParts rejects invalid cuts without changing the list', () => {
  const t1 = buildPointIso('2026-12-15', '19:00');
  const t2 = buildPointIso('2026-12-15', '20:00', t1);
  const entries = [
    {
      id: 'e1',
      settlementDate: '2026-12-15',
      startedAt: t1,
      endedAt: t2,
      event: 'Mixed',
      categoryId: LEDGER_CAT_IDS.life,
      source: 'point' as const,
    },
  ];
  assert.equal(
    splitLedgerEntryIntoParts(entries, 'e1', [
      { durationMin: 30, event: 'A', categoryId: null },
      { durationMin: 0, event: 'B', categoryId: null },
    ]),
    entries
  );
  assert.equal(
    splitLedgerEntryIntoParts(entries, 'e1', [
      { durationMin: 40, event: 'A', categoryId: null },
      { durationMin: 30, event: 'B', categoryId: null },
    ]),
    entries
  );
  assert.equal(
    splitLedgerEntryIntoParts(entries, 'missing', [
      { durationMin: 30, event: 'A', categoryId: null },
      { durationMin: 30, event: 'B', categoryId: null },
    ]),
    entries
  );
});

test('parseShorthandLedgerText parses inline notebook shorthand and closes trailing anchor', () => {
  const { ledgerCategories, tags } = buildInitialLedgerDefaults([]);
  const parsed = parseShorthandLedgerText(
    '1018 玩手机 1100 写论文 1230 吃饭 1300',
    '2026-12-15',
    ledgerCategories,
    tags
  );
  assert.equal(parsed.length, 3);
  assert.equal(getEntryDurationMinutes(parsed[0]), 42);
  assert.equal(parsed[0].categoryId, LEDGER_CAT_IDS.drift);
  assert.equal(getEntryDurationMinutes(parsed[1]), 90);
  assert.equal(parsed[1].categoryId, LEDGER_CAT_IDS.work);
  assert.equal(getEntryDurationMinutes(parsed[2]), 30);
  assert.equal(parsed[2].categoryId, LEDGER_CAT_IDS.life);
});

test('mergeImportedLedgerEntries prefers imported ledger on conflicting dates', () => {
  const existing = [
    {
      id: 'old_1',
      settlementDate: '2026-12-10',
      startedAt: buildPointIso('2026-12-10', '10:00'),
      endedAt: buildPointIso('2026-12-10', '11:00'),
      event: 'Legacy Focus',
      categoryId: LEDGER_CAT_IDS.work,
      source: 'legacy_session' as const,
    },
    {
      id: 'keep_1',
      settlementDate: '2026-11-20',
      startedAt: buildPointIso('2026-11-20', '10:00'),
      endedAt: buildPointIso('2026-11-20', '11:00'),
      event: 'Earlier Unconflicted',
      categoryId: LEDGER_CAT_IDS.work,
      source: 'legacy_session' as const,
    },
  ];
  const imported = [
    {
      id: 'xls_1',
      settlementDate: '2026-12-10',
      startedAt: buildPointIso('2026-12-10', '07:21'),
      endedAt: buildPointIso('2026-12-10', '07:47'),
      event: 'Excel Entry',
      categoryId: LEDGER_CAT_IDS.life,
      source: 'excel_import' as const,
    },
  ];

  const { merged, replacedCount } = mergeImportedLedgerEntries(existing, imported);
  assert.equal(replacedCount, 1);
  assert.equal(merged.length, 2);
  assert.equal(merged.some((e) => e.id === 'old_1'), false);
  assert.equal(merged.some((e) => e.id === 'keep_1'), true);
  assert.equal(merged.some((e) => e.id === 'xls_1'), true);
});

test('excel date/time serial converters work accurately', () => {
  assert.equal(excelSerialToDateString(46353), '2026-11-27');
  assert.equal(excelFractionToHHMM(14.5 / 24), '14:30');
});

test('parseLyubishevXlsxBuffer imports real v9 workbook cleanly when present', async () => {
  const v9Path = resolve(process.cwd(), '..', 'lyubishev_records_202612_v9.xlsx');
  if (!existsSync(v9Path)) return;
  const buf = readFileSync(v9Path);
  const { ledgerCategories, tags } = buildInitialLedgerDefaults([]);
  const preview = await parseLyubishevXlsxBuffer(buf, ledgerCategories, tags);
  assert.equal(preview.sheetName, '明细记录');
  assert.ok(preview.dates.length >= 17, `Expected >=17 dates, got ${preview.dates.length}`);
  assert.ok(preview.entries.length >= 346, `Expected >=346 entries, got ${preview.entries.length}`);
  const bd = computeCategoryTagBreakdown(preview.entries, ledgerCategories, tags);
  assert.ok(bd.awakeTotal > 14000, `Expected >14000 awake minutes, got ${bd.awakeTotal}`);
});

test('applyStartOfDaySleepEntry creates a Sleep block even when non-sleep point entries exist', () => {
  const day = '2026-12-18';
  const wakeIso = buildPointIso(day, '07:00', undefined, 4);
  const existing = [
    {
      id: 'p1',
      settlementDate: day,
      startedAt: buildPointIso(day, '08:00', undefined, 4),
      endedAt: buildPointIso(day, '08:30', undefined, 4),
      event: 'Reading',
      categoryId: 'cat_work',
      source: 'point',
    },
  ] as any[];
  const out = applyStartOfDaySleepEntry(existing, {
    dateStr: day,
    wakeTime: '07:00',
    sleepTime: '23:30',
    sleepDurationMin: 450,
    dayStartHour: 4,
    sleepCategoryId: 'cat_sleep',
  });
  assert.equal(out.length, 2);
  const sleep = out.find((e) => e.event === 'Sleep');
  assert.ok(sleep);
  assert.equal(sleep.categoryId, 'cat_sleep');
  assert.equal(sleep.settlementDate, day);
  assert.equal(sleep.endedAt, wakeIso);
  assert.equal(sleep.startedAt, new Date(new Date(wakeIso).getTime() - 450 * 60_000).toISOString());
});

test('applyStartOfDaySleepEntry closes an open Sleep entry at wake time', () => {
  const day = '2026-12-18';
  const wakeIso = buildPointIso(day, '07:10', undefined, 4);
  const openSleep = {
    id: 's-open',
    settlementDate: '2026-12-17',
    startedAt: '2026-12-17T15:30:00.000Z',
    endedAt: undefined,
    event: 'Sleep',
    categoryId: 'cat_sleep',
    source: 'timed',
  } as any;
  const out = applyStartOfDaySleepEntry([openSleep], {
    dateStr: day,
    wakeTime: '07:10',
    sleepTime: '23:30',
    sleepDurationMin: 450,
    dayStartHour: 4,
    sleepCategoryId: 'cat_sleep',
  });
  assert.equal(out.length, 1);
  assert.equal(out[0].endedAt, wakeIso);
  assert.equal(out[0].startedAt, openSleep.startedAt);
});

test('applyStartOfDaySleepEntry does not duplicate an existing Sleep block for the day', () => {
  const day = '2026-12-18';
  const existingSleep = {
    id: 'slp-1',
    settlementDate: day,
    startedAt: '2026-12-17T15:00:00.000Z',
    endedAt: buildPointIso(day, '07:00', undefined, 4),
    event: 'Sleep',
    categoryId: 'cat_sleep',
    source: 'point',
  } as any;
  const out = applyStartOfDaySleepEntry([existingSleep], {
    dateStr: day,
    wakeTime: '07:30',
    sleepTime: '23:00',
    sleepDurationMin: 480,
    dayStartHour: 4,
    sleepCategoryId: 'cat_sleep',
  });
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'slp-1');
  assert.equal(out[0].endedAt, existingSleep.endedAt);
});

test('applyStartOfDaySleepEntry leaves entries untouched without sleep data', () => {
  const day = '2026-12-18';
  const existing = [
    {
      id: 'p1',
      settlementDate: day,
      startedAt: buildPointIso(day, '08:00', undefined, 4),
      endedAt: buildPointIso(day, '09:00', undefined, 4),
      event: 'Reading',
      categoryId: 'cat_work',
      source: 'point',
    },
  ] as any[];
  const out = applyStartOfDaySleepEntry(existing, {
    dateStr: day,
    wakeTime: '07:00',
    sleepTime: undefined,
    sleepDurationMin: 0,
    dayStartHour: 4,
    sleepCategoryId: 'cat_sleep',
  });
  assert.equal(out, existing);
});

test('past-day open entries clamp to their settlement day end in durations and stats', () => {
  const startedAt = new Date(2026, 11, 10, 22, 0).toISOString();
  const entry = {
    id: 'open-1',
    settlementDate: '2026-12-10',
    startedAt,
    event: 'Reading',
    categoryId: 'cat_work',
    source: 'point',
  } as any;
  const nowMs = new Date(2026, 11, 12, 13, 0).getTime();
  // 22:00 -> next day 08:00 settlement boundary = 10h
  assert.equal(getEntryDurationMinutes(entry, nowMs), 600);
  const categories = buildInitialLedgerDefaults([]).ledgerCategories;
  const stats = computeDayLedgerStats([entry], categories, '2026-12-10', nowMs);
  assert.equal(stats.awakeMinutes, 600);
  assert.equal(stats.productiveMinutes, 600);
  const nextDayStats = computeDayLedgerStats([entry], categories, '2026-12-11', nowMs);
  assert.equal(nextDayStats.awakeMinutes, 0);
  const breakdown = computeCategoryTagBreakdown([entry], categories, [], nowMs);
  assert.equal(breakdown.awakeTotal, 600);
});

test('pause entries do not count as unclassified in stats or breakdown', () => {
  const day = '2026-12-10';
  const entries = [
    {
      id: 'w1',
      settlementDate: day,
      startedAt: new Date(2026, 11, 10, 10, 0).toISOString(),
      endedAt: new Date(2026, 11, 10, 11, 0).toISOString(),
      event: 'Work',
      categoryId: 'cat_work',
      source: 'point',
    },
    {
      id: 'p1',
      settlementDate: day,
      startedAt: new Date(2026, 11, 10, 11, 0).toISOString(),
      endedAt: new Date(2026, 11, 10, 11, 30).toISOString(),
      event: 'Paused',
      categoryId: null,
      isPause: true,
      source: 'pause',
    },
  ] as any[];
  const categories = buildInitialLedgerDefaults([]).ledgerCategories;
  const stats = computeDayLedgerStats(entries, categories, day);
  assert.equal(stats.awakeMinutes, 60);
  assert.equal(stats.productiveMinutes, 60);
  assert.equal(stats.unclassifiedCount, 0);
  assert.equal(stats.byCategory.__unclassified__, undefined);
  const breakdown = computeCategoryTagBreakdown(entries, categories, []);
  assert.equal(breakdown.awakeTotal, 60);
  assert.equal(
    breakdown.items.some((i) => i.categoryId === null && i.minutes > 0),
    false
  );
});

test('getLeisureCategoryId falls back when the built-in Leisure category is unavailable', () => {
  const defaults = buildInitialLedgerDefaults([]).ledgerCategories;
  assert.equal(getLeisureCategoryId(defaults), LEDGER_CAT_IDS.leisure);
  const archivedLeisure = defaults.map((c) =>
    c.id === LEDGER_CAT_IDS.leisure ? { ...c, archived: true } : c
  );
  assert.equal(getLeisureCategoryId(archivedLeisure), LEDGER_CAT_IDS.work);
  const noLeisure = defaults.filter((c) => c.id !== LEDGER_CAT_IDS.leisure);
  assert.equal(getLeisureCategoryId(noLeisure), LEDGER_CAT_IDS.work);
  assert.equal(getLeisureCategoryId([]), LEDGER_CAT_IDS.leisure);
});

test('closeOpenEntriesBeforeWake closes stale non-sleep entries at sleep start and caps old days', () => {
  const cutoff = new Date(2026, 11, 10, 23, 0).toISOString();
  const entries = [
    {
      id: 'recent',
      settlementDate: '2026-12-10',
      startedAt: new Date(2026, 11, 10, 22, 0).toISOString(),
      event: 'Reading',
      categoryId: 'cat_study',
      source: 'point',
    },
    {
      id: 'old',
      settlementDate: '2026-12-09',
      startedAt: new Date(2026, 11, 9, 22, 0).toISOString(),
      event: 'Coding',
      categoryId: 'cat_work',
      source: 'point',
    },
    {
      id: 'sleep',
      settlementDate: '2026-12-10',
      startedAt: new Date(2026, 11, 10, 23, 0).toISOString(),
      event: 'Sleep',
      categoryId: 'cat_sleep',
      source: 'point',
    },
  ] as any[];
  const out = closeOpenEntriesBeforeWake(entries, {
    dateStr: '2026-12-11',
    wakeTime: '07:00',
    sleepTime: '23:00',
    sleepDurationMin: 480,
    dayStartHour: 8,
    sleepCategoryId: 'cat_sleep',
  });
  assert.equal(out.find((e) => e.id === 'recent')!.endedAt, cutoff);
  assert.equal(
    out.find((e) => e.id === 'old')!.endedAt,
    new Date(2026, 11, 10, 8, 0).toISOString()
  );
  assert.equal(out.find((e) => e.id === 'sleep')!.endedAt, undefined);
});

test('insertPointEntry closes an open entry from a previous settlement day at its day end', () => {
  const entries = [
    {
      id: 'old-open',
      settlementDate: '2026-12-10',
      startedAt: new Date(2026, 11, 10, 22, 0).toISOString(),
      event: 'Reading',
      categoryId: 'cat_study',
      source: 'point',
    },
  ] as any[];
  const { entries: out } = insertPointEntry(entries, {
    settlementDate: '2026-12-11',
    startedAt: new Date(2026, 11, 11, 9, 0).toISOString(),
    event: 'New Task',
    categoryId: 'cat_work',
    source: 'point',
  });
  const closed = out.find((e) => e.id === 'old-open')!;
  assert.equal(closed.endedAt, new Date(2026, 11, 11, 8, 0).toISOString());
  assert.equal(getEntryDurationMinutes(closed), 600);
});

test('buildLiveTimerLedgerEntries emits live virtual entries for Stopwatch, Countdown, Pause, and Rest', () => {
  const { ledgerCategories, tags } = buildInitialLedgerDefaults([]);
  const nowMs = new Date(2026, 11, 25, 15, 30, 0, 0).getTime();
  const baseStopwatch = {
    isRunning: false,
    isPaused: false,
    segmentStartMs: null,
    pauseStartMs: null,
    pauseEvent: '',
    event: '',
    categoryId: null,
    tagId: undefined,
    expeditionId: null,
    uncommittedMs: 0,
  };
  const dungeons = [
    {
      id: 'd1',
      name: 'Thesis Chapter 3',
      tagIds: [tags[0].id],
    },
  ] as any[];

  // Idle -> empty
  const idle = buildLiveTimerLedgerEntries({
    timerMode: 'stopwatch',
    isTimerActive: false,
    isResting: false,
    isRestOvertime: false,
    activeRestStartMs: null,
    stopwatch: baseStopwatch,
    runStartTime: null,
    pausedAt: null,
    dungeons,
    majorDungeons: [],
    tags,
    categories: ledgerCategories,
    nowMs,
  });
  assert.equal(idle.length, 0);

  // Stopwatch running with bound expedition + uncommitted time + notes
  const swRunning = buildLiveTimerLedgerEntries({
    timerMode: 'stopwatch',
    isTimerActive: false,
    isResting: false,
    isRestOvertime: false,
    activeRestStartMs: null,
    stopwatch: {
      ...baseStopwatch,
      isRunning: true,
      segmentStartMs: nowMs - 10 * 60_000,
      uncommittedMs: 5 * 60_000,
      expeditionId: 'd1',
    },
    runStartTime: null,
    pausedAt: null,
    sessionNotes: { goal: 'Finish intro', think: 'Keep it crisp', output: '2 pages' },
    dungeons,
    majorDungeons: [],
    tags,
    categories: ledgerCategories,
    nowMs,
  });
  assert.equal(swRunning.length, 1);
  assert.equal(isLiveTimerLedgerEntry(swRunning[0]), true);
  assert.equal(swRunning[0].event, 'Thesis Chapter 3');
  assert.equal(swRunning[0].dungeonId, 'd1');
  assert.equal(swRunning[0].endedAt, undefined);
  assert.equal(swRunning[0].startedAt, new Date(nowMs - 15 * 60_000).toISOString());
  assert.equal(swRunning[0].output, '2 pages');

  // Stopwatch paused -> uncommitted focus + live pause
  const swPaused = buildLiveTimerLedgerEntries({
    timerMode: 'stopwatch',
    isTimerActive: false,
    isResting: false,
    isRestOvertime: false,
    activeRestStartMs: null,
    stopwatch: {
      ...baseStopwatch,
      isRunning: true,
      isPaused: true,
      pauseStartMs: nowMs - 3 * 60_000,
      uncommittedMs: 20 * 60_000,
      event: 'Reading Papers',
      categoryId: LEDGER_CAT_IDS.study,
    },
    runStartTime: null,
    pausedAt: null,
    pauseReason: 'Coffee refill',
    dungeons,
    majorDungeons: [],
    tags,
    categories: ledgerCategories,
    nowMs,
  });
  assert.equal(swPaused.length, 2);
  assert.ok(swPaused.every((e) => isLiveTimerLedgerEntry(e)));
  assert.equal(swPaused[0].event, 'Reading Papers');
  assert.equal(swPaused[0].endedAt, new Date(nowMs - 3 * 60_000).toISOString());
  assert.equal(swPaused[1].isPause, true);
  assert.equal(swPaused[1].event, 'Coffee refill');
  assert.equal(swPaused[1].endedAt, undefined);

  // Countdown running & paused
  const cdRunning = buildLiveTimerLedgerEntries({
    timerMode: 'countdown',
    isTimerActive: true,
    isResting: false,
    isRestOvertime: false,
    activeRestStartMs: null,
    stopwatch: baseStopwatch,
    runStartTime: nowMs - 12 * 60_000,
    pausedAt: null,
    currentDungeonId: 'd1',
    dungeons,
    majorDungeons: [],
    tags,
    categories: ledgerCategories,
    nowMs,
  });
  assert.equal(cdRunning.length, 1);
  assert.equal(cdRunning[0].source, 'countdown');
  assert.equal(cdRunning[0].event, 'Thesis Chapter 3');
  assert.equal(cdRunning[0].endedAt, undefined);

  const cdPaused = buildLiveTimerLedgerEntries({
    timerMode: 'countdown',
    isTimerActive: false,
    isResting: false,
    isRestOvertime: false,
    activeRestStartMs: null,
    stopwatch: baseStopwatch,
    runStartTime: nowMs - 18 * 60_000,
    pausedAt: nowMs - 2 * 60_000,
    currentDungeonId: null,
    studyNote: 'Drafting slides',
    dungeons,
    majorDungeons: [],
    tags,
    categories: ledgerCategories,
    nowMs,
  });
  assert.equal(cdPaused.length, 2);
  assert.equal(cdPaused[0].event, 'Drafting slides');
  assert.equal(cdPaused[0].endedAt, new Date(nowMs - 2 * 60_000).toISOString());
  assert.equal(cdPaused[1].isPause, true);
  assert.equal(cdPaused[1].endedAt, undefined);

  // Active Rest
  const rest = buildLiveTimerLedgerEntries({
    timerMode: 'countdown',
    isTimerActive: true,
    isResting: true,
    isRestOvertime: false,
    activeRestStartMs: nowMs - 4 * 60_000,
    stopwatch: baseStopwatch,
    runStartTime: null,
    pausedAt: null,
    dungeons,
    majorDungeons: [],
    tags,
    categories: ledgerCategories,
    nowMs,
  });
  assert.equal(rest.length, 1);
  assert.equal(rest[0].source, 'rest');
  assert.equal(rest[0].event, 'Rest');
  assert.equal(rest[0].categoryId, LEDGER_CAT_IDS.leisure);
  assert.equal(rest[0].endedAt, undefined);
  assert.equal(isLiveTimerLedgerEntry('normal_id'), false);
});

