/**
 * Ledger entries bound to an Expedition must count as Routine Tracker check-ins.
 *
 * The tracker now reads the same fused focus history as Record
 * (`buildRecordFocusHistory`), so a Ledger entry bound to a routine — or to
 * one of its sub-dungeons — marks the cell checked on its settlement date.
 * These tests pin that bridge end to end: eligibility, date bucketing for
 * daily / weekly / monthly, descendant roll-up, and the duration totals.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { LedgerCategory, LedgerEntry, StudySession } from '../src/types';
import { buildRecordFocusHistory } from '../src/lib/recordFocus';
import { computeRoutineCheckIns } from '../src/lib/routineCheckIns';

const categories: LedgerCategory[] = [
  { id: 'cat_work', name: 'Work', color: 'indigo', order: 0 },
  { id: 'cat_sleep', name: 'Sleep', color: 'violet', order: 1, isSleep: true },
];

const entry = (overrides: Partial<LedgerEntry> = {}): LedgerEntry => ({
  id: 'e1',
  settlementDate: '2026-12-22',
  startedAt: '2026-12-22T09:00:00.000Z',
  endedAt: '2026-12-22T10:00:00.000Z',
  event: 'Routine',
  categoryId: 'cat_work',
  source: 'point',
  ...overrides,
});

const session = (overrides: Partial<StudySession> = {}): StudySession => ({
  id: 's1',
  dungeonId: 'r_daily',
  duration: 25,
  focusDuration: 25,
  startTime: '2026-12-19T09:00:00.000Z',
  endTime: '2026-12-19T09:25:00.000Z',
  assignedDateStr: '2026-12-19',
  coinsEarned: 25,
  xpEarned: 25,
  ...overrides,
});

const focusHistory = (ledgerEntries: LedgerEntry[], history: StudySession[] = []) =>
  buildRecordFocusHistory({
    history,
    ledgerEntries,
    ledgerCategories: categories,
    timeSettings: undefined,
    tags: [],
  });

const dailyScope = {
  id: 'r_daily',
  dungeonIds: new Set(['r_daily', 'r_daily_child']),
};

test('bound Ledger entries mark daily, weekly and monthly check-in cells', () => {
  const history = focusHistory([
    entry({ id: 'self', dungeonId: 'r_daily', settlementDate: '2026-12-22' }),
    entry({
      id: 'child',
      dungeonId: 'r_daily_child',
      settlementDate: '2026-12-21',
      startedAt: '2026-12-21T09:00:00.000Z',
      endedAt: '2026-12-21T09:30:00.000Z',
    }),
    entry({
      id: 'older',
      dungeonId: 'r_daily',
      settlementDate: '2026-12-19',
      startedAt: '2026-12-19T09:00:00.000Z',
      endedAt: '2026-12-19T09:15:00.000Z',
    }),
  ]);

  const daily = computeRoutineCheckIns({
    history,
    routines: [dailyScope],
    mode: 'daily',
    year: 2026,
    month: 11,
  });
  assert.deepEqual([...daily.r_daily].sort(), ['2026-12-19', '2026-12-21', '2026-12-22']);

  const weekly = computeRoutineCheckIns({
    history,
    routines: [dailyScope],
    mode: 'weekly',
    year: 2026,
    month: 11,
    validWeekKeys: new Set(['2026-12-14', '2026-12-21', '2026-12-28']),
  });
  assert.deepEqual([...weekly.r_daily].sort(), ['2026-12-14', '2026-12-21']);

  const monthly = computeRoutineCheckIns({
    history,
    routines: [dailyScope],
    mode: 'monthly',
    year: 2026,
    month: 11,
  });
  assert.deepEqual([...monthly.r_daily], ['2026-12']);

  // A sub-dungeon routine only counts its own subtree, not the parent's entries.
  const childOnly = computeRoutineCheckIns({
    history,
    routines: [{ id: 'r_daily_child', dungeonIds: new Set(['r_daily_child']) }],
    mode: 'monthly',
    year: 2026,
    month: 11,
  });
  assert.deepEqual([...childOnly.r_daily_child], ['2026-12']);
});

test('only eligible Ledger entries reach routine check-ins', () => {
  const history = focusHistory([
    entry({ id: 'bound', dungeonId: 'r_daily', settlementDate: '2026-12-22' }),
    entry({ id: 'unbound', dungeonId: undefined }),
    entry({ id: 'pause', dungeonId: 'r_daily', isPause: true, source: 'pause' }),
    entry({ id: 'rest', dungeonId: 'r_daily', source: 'rest' }),
    entry({ id: 'sleep', dungeonId: 'r_daily', categoryId: 'cat_sleep' }),
    entry({ id: 'free', dungeonId: 'free_study' }),
    entry({ id: 'open', dungeonId: 'r_daily', endedAt: undefined }),
    entry({
      id: 'zero',
      dungeonId: 'r_daily',
      startedAt: '2026-12-22T10:00:00.000Z',
      endedAt: '2026-12-22T10:00:00.000Z',
    }),
  ]);

  const ids = history.map((s) => s.id);
  assert.deepEqual(ids, ['ledger_bound']);
  assert.equal(history[0].ledgerEntryId, 'bound');
  assert.equal(history[0].dungeonId, 'r_daily');

  const checkIns = computeRoutineCheckIns({
    history,
    routines: [dailyScope],
    mode: 'daily',
    year: 2026,
    month: 11,
  });
  assert.deepEqual([...checkIns.r_daily], ['2026-12-22']);
});

test('Ledger-bound entries and timer sessions share one check-in per day', () => {
  const linkedSession = session({
    id: 's_linked',
    dungeonId: 'r_daily',
    assignedDateStr: '2026-12-22',
    startTime: '2026-12-22T09:00:00.000Z',
    endTime: '2026-12-22T10:00:00.000Z',
    duration: 60,
    focusDuration: 60,
  });
  const legacySession = session({ id: 's_legacy', assignedDateStr: '2026-12-19' });
  const history = focusHistory(
    [
      entry({
        id: 'linked',
        dungeonId: 'r_daily',
        settlementDate: '2026-12-22',
        source: 'stopwatch',
        linkedSessionId: 's_linked',
      }),
    ],
    [linkedSession, legacySession]
  );

  // Linked Ledger entry reuses the timer session id (no synthetic duplicate).
  const linkedOut = history.find((s) => s.id === 's_linked');
  assert.ok(linkedOut);
  assert.equal(linkedOut!.ledgerEntryId, undefined);
  assert.ok(!history.some((s) => s.id === 'ledger_linked'));

  const checkIns = computeRoutineCheckIns({
    history,
    routines: [dailyScope],
    mode: 'daily',
    year: 2026,
    month: 11,
  });
  assert.deepEqual([...checkIns.r_daily].sort(), ['2026-12-19', '2026-12-22']);

  const routineMinutes = history
    .filter((s) => dailyScope.dungeonIds.has(s.dungeonId))
    .reduce((sum, s) => sum + (s.focusDuration ?? s.duration), 0);
  assert.equal(routineMinutes, 60 + 25);
});

test('today-only entries still produce no check-ins outside their month', () => {
  const history = focusHistory([
    entry({ id: 'dec', dungeonId: 'r_daily', settlementDate: '2026-12-22' }),
  ]);
  const november = computeRoutineCheckIns({
    history,
    routines: [dailyScope],
    mode: 'daily',
    year: 2026,
    month: 10,
  });
  assert.deepEqual([...november.r_daily], []);
});
