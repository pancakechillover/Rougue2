import test from 'node:test';
import assert from 'node:assert/strict';
import type { LedgerCategory, LedgerEntry, StudySession } from '../src/types';
import {
  buildLedgerEntryKindPatch,
  calculateLedgerReward,
  getLedgerEligibilityTarget,
  getLedgerEntryKind,
  isLedgerEntryBindingAllowed,
  isLedgerEntryExpeditionFocus,
  migrateLedgerSettlement,
  reconcileLedgerSettlement,
  type LedgerRewardSettings,
} from '../src/lib/ledgerRewards';
import { splitLedgerEntryIntoParts } from '../src/lib/ledgerUtils';
import { buildRecordFocusHistory } from '../src/lib/recordFocus';
import { createCalendarIntervalEntry, duplicateCalendarEntry } from '../src/lib/ledgerCalendar';

const categories: LedgerCategory[] = [
  { id: 'cat_work', name: 'Work', color: 'indigo', order: 0 },
  { id: 'cat_rest', name: 'Leisure', color: 'sky', order: 1 },
  { id: 'cat_sleep', name: 'Sleep', color: 'violet', order: 2, isSleep: true },
];

const settings: LedgerRewardSettings = {
  coinRate: { mode: 'fixed', value: 1 },
  xpRate: { mode: 'fixed', value: 1 },
};

const baseEntry = (overrides: Partial<LedgerEntry> = {}): LedgerEntry => ({
  id: 'e1',
  settlementDate: '2026-12-22',
  startedAt: '2026-12-22T01:00:00.000Z',
  endedAt: '2026-12-22T02:00:00.000Z',
  event: 'Thesis',
  categoryId: 'cat_work',
  source: 'point',
  ...overrides,
});

const baseSession = (overrides: Partial<StudySession> = {}): StudySession => ({
  id: 's1',
  dungeonId: 'd_thesis',
  duration: 60,
  focusDuration: 60,
  restDuration: 0,
  startTime: '2026-12-22T01:00:00.000Z',
  endTime: '2026-12-22T02:00:00.000Z',
  timestamp: '2026-12-22T02:00:00.000Z',
  assignedDateStr: '2026-12-22',
  coinsEarned: 60,
  xpEarned: 60,
  ...overrides,
});

test('eligibility requires a closed, non-pause/rest/sleep entry bound to an Expedition', () => {
  assert.deepEqual(getLedgerEligibilityTarget(baseEntry({ dungeonId: 'd_thesis' }), categories), {
    dungeonId: 'd_thesis',
    minutes: 60,
  });
  assert.equal(isLedgerEntryExpeditionFocus(baseEntry({ dungeonId: 'd_thesis' }), categories), true);
  assert.equal(isLedgerEntryExpeditionFocus(baseEntry(), categories), false);
  assert.equal(isLedgerEntryExpeditionFocus(baseEntry({ dungeonId: 'free_study' }), categories), false);
  assert.equal(isLedgerEntryExpeditionFocus(baseEntry({ dungeonId: 'd_thesis', isPause: true }), categories), false);
  assert.equal(isLedgerEntryExpeditionFocus(baseEntry({ dungeonId: 'd_thesis', source: 'rest' }), categories), false);
  assert.equal(
    isLedgerEntryExpeditionFocus(baseEntry({ dungeonId: 'd_thesis', categoryId: 'cat_sleep' }), categories),
    false
  );
  assert.equal(isLedgerEntryExpeditionFocus(baseEntry({ dungeonId: 'd_thesis', endedAt: undefined }), categories), false);
  assert.equal(isLedgerEntryBindingAllowed(baseEntry({ source: 'rest' }), categories), false);
  assert.equal(isLedgerEntryBindingAllowed(baseEntry({ categoryId: 'cat_sleep' }), categories), false);
  assert.equal(isLedgerEntryBindingAllowed(baseEntry(), categories), true);
  assert.deepEqual(calculateLedgerReward(60, settings), { coins: 60, xp: 60 });
});

test('migration uses existing timer session rewards as baseline without re-paying old entries', () => {
  const linked = baseEntry({ id: 'timer', dungeonId: 'd_thesis', source: 'stopwatch', linkedSessionId: 's1' });
  const manualBound = baseEntry({ id: 'manual', dungeonId: 'd_thesis' });
  const migrated = migrateLedgerSettlement(
    [linked, manualBound],
    [baseSession({ coinsEarned: 70, xpEarned: 65 })],
    categories
  )!;
  const migratedLinked = migrated.find((e) => e.id === 'timer')!;
  assert.equal(migratedLinked.settledDungeonId, 'd_thesis');
  assert.equal(migratedLinked.settledMinutes, 60);
  assert.equal(migratedLinked.settledCoins, 70);
  assert.equal(migratedLinked.settledXp, 65);

  const migratedManual = migrated.find((e) => e.id === 'manual')!;
  assert.equal(migratedManual.settledDungeonId, 'd_thesis');
  assert.equal(migratedManual.settledMinutes, 60);
  assert.equal(migratedManual.settledCoins, 0);
  assert.equal(migratedManual.settledXp, 0);

  const noDelta = reconcileLedgerSettlement(migrated, migrated, categories, settings);
  assert.equal(noDelta.coinsDelta, 0);
  assert.equal(noDelta.xpDelta, 0);
  assert.equal(noDelta.entriesChanged, false);
});

test('binding and unbinding a manual entry awards and claws back exactly, with rebinding netting zero', () => {
  const unbound = baseEntry({
    settledMinutes: 0,
    settledCoins: 0,
    settledXp: 0,
  });
  const bound = { ...unbound, dungeonId: 'd_thesis' };
  const bind = reconcileLedgerSettlement([unbound], [bound], categories, settings);
  assert.equal(bind.coinsDelta, 60);
  assert.equal(bind.xpDelta, 60);
  assert.equal(bind.entries[0].settledDungeonId, 'd_thesis');
  assert.equal(bind.entries[0].settledCoins, 60);

  const same = reconcileLedgerSettlement(bind.entries, bind.entries, categories, settings);
  assert.equal(same.coinsDelta, 0);
  assert.equal(same.xpDelta, 0);

  const longer = {
    ...bind.entries[0],
    endedAt: '2026-12-22T03:00:00.000Z',
  };
  const extent = reconcileLedgerSettlement(bind.entries, [longer], categories, settings);
  assert.equal(extent.coinsDelta, 60);
  assert.equal(extent.xpDelta, 60);
  assert.equal(extent.entries[0].settledMinutes, 120);

  const unboundAgain = { ...extent.entries[0], dungeonId: undefined };
  const unbind = reconcileLedgerSettlement(extent.entries, [unboundAgain], categories, settings);
  assert.equal(unbind.coinsDelta, -120);
  assert.equal(unbind.xpDelta, -120);
  assert.equal(unbind.entries[0].settledCoins, 0);

  const rebound = { ...unbind.entries[0], dungeonId: 'd_thesis' };
  const rebind = reconcileLedgerSettlement(unbind.entries, [rebound], categories, settings);
  assert.equal(rebind.coinsDelta, 120);
  assert.equal(rebind.xpDelta, 120);
});

test('deleting an unlinked bound entry claws back, while linked session deletions defer to session reversal', () => {
  const manual = baseEntry({
    id: 'manual',
    dungeonId: 'd_thesis',
    settledDungeonId: 'd_thesis',
    settledMinutes: 60,
    settledCoins: 60,
    settledXp: 60,
  });
  const removedManual = reconcileLedgerSettlement([manual], [], categories, settings);
  assert.equal(removedManual.coinsDelta, -60);
  assert.equal(removedManual.xpDelta, -60);

  const linked: LedgerEntry = { ...manual, id: 'linked', linkedSessionId: 's1', source: 'stopwatch' };
  const removedLinked = reconcileLedgerSettlement([linked], [], categories, settings);
  assert.equal(removedLinked.coinsDelta, 0);
  assert.equal(removedLinked.xpDelta, 0);
});

test('linked entries update the linked session rewards to the settled totals', () => {
  const entry = baseEntry({
    id: 'timer',
    dungeonId: 'd_thesis',
    source: 'stopwatch',
    linkedSessionId: 's1',
    settledMinutes: 0,
    settledCoins: 0,
    settledXp: 0,
  });
  const result = reconcileLedgerSettlement([entry], [{ ...entry, dungeonId: 'd_thesis' }], categories, settings);
  assert.equal(result.coinsDelta, 60);
  assert.equal(result.xpDelta, 60);
  assert.deepEqual(result.linkedSessionRewards.get('s1'), { coins: 60, xp: 60 });
});

test('splitting a bound entry preserves Expedition binding and nets settlement to zero', () => {
  const original = baseEntry({
    id: 'split',
    dungeonId: 'd_thesis',
    settledDungeonId: 'd_thesis',
    settledMinutes: 60,
    settledCoins: 60,
    settledXp: 60,
    linkedSessionId: 's1',
  });
  const parts = splitLedgerEntryIntoParts(
    [original],
    'split',
    [
      { durationMin: 30, event: 'Thesis A', categoryId: 'cat_work' },
      { durationMin: 30, event: 'Thesis B', categoryId: 'cat_work' },
    ]
  );
  assert.equal(parts.length, 2);
  assert.equal(parts[0].dungeonId, 'd_thesis');
  assert.equal(parts[1].dungeonId, 'd_thesis');
  const result = reconcileLedgerSettlement([original], parts, categories, settings);
  assert.equal(result.coinsDelta, 0);
  assert.equal(result.xpDelta, 0);
  assert.equal(result.entries.every((e) => e.settledDungeonId === 'd_thesis'), true);
  assert.equal(
    result.entries.reduce((sum, e) => sum + (e.settledCoins || 0), 0),
    60
  );
});

test('Record focus history includes only Expedition-bound non-pause/rest/sleep Ledger time', () => {
  const boundManual = baseEntry({
    id: 'bound',
    dungeonId: 'd_thesis',
    settledCoins: 60,
    settledXp: 60,
    settledDungeonId: 'd_thesis',
    settledMinutes: 60,
  });
  const unbound = baseEntry({
    id: 'unbound',
    startedAt: '2026-12-22T03:00:00.000Z',
    endedAt: '2026-12-22T04:00:00.000Z',
  });
  const pause = baseEntry({
    id: 'pause',
    dungeonId: 'd_thesis',
    isPause: true,
    source: 'pause',
  });
  const sleep = baseEntry({
    id: 'sleep',
    dungeonId: 'd_thesis',
    categoryId: 'cat_sleep',
  });
  const linked = baseEntry({
    id: 'linked',
    dungeonId: 'd_thesis',
    source: 'stopwatch',
    linkedSessionId: 's1',
    startedAt: '2026-12-22T05:00:00.000Z',
    endedAt: '2026-12-22T05:30:00.000Z',
    settledCoins: 30,
    settledXp: 30,
    settledDungeonId: 'd_thesis',
    settledMinutes: 30,
  });
  const linkedSession = baseSession({
    id: 's1',
    startTime: '2026-12-22T05:00:00.000Z',
    endTime: '2026-12-22T05:30:00.000Z',
    timestamp: '2026-12-22T05:30:00.000Z',
    focusDuration: 30,
    duration: 30,
    coinsEarned: 30,
    xpEarned: 30,
    distractions: { internal: 1, external: 0, unavoidable: 0 },
  });
  const legacyBound = baseSession({
    id: 'legacy',
    startTime: '2026-12-21T01:00:00.000Z',
    endTime: '2026-12-21T01:40:00.000Z',
    timestamp: '2026-12-21T01:40:00.000Z',
    focusDuration: 40,
    duration: 40,
    coinsEarned: 40,
    xpEarned: 40,
  });
  const unboundSession = baseSession({
    id: 'free',
    dungeonId: 'free_study',
    startTime: '2026-12-21T03:00:00.000Z',
    endTime: '2026-12-21T04:00:00.000Z',
    timestamp: '2026-12-21T04:00:00.000Z',
    coinsEarned: 0,
    xpEarned: 0,
  });
  const history = buildRecordFocusHistory({
    history: [linkedSession, legacyBound, unboundSession],
    ledgerEntries: [boundManual, unbound, pause, sleep, linked],
    ledgerCategories: categories,
    timeSettings: undefined,
    tags: [],
  });
  const ids = history.map((s) => s.id).sort();
  assert.deepEqual(ids, ['ledger_bound', 'legacy', 's1']);
  const linkedOut = history.find((s) => s.id === 's1')!;
  assert.equal(linkedOut.focusDuration, 30);
  assert.equal(linkedOut.distractions?.internal, 1);
  const manualOut = history.find((s) => s.id === 'ledger_bound')!;
  assert.equal(manualOut.dungeonId, 'd_thesis');
  assert.equal(manualOut.coinsEarned, 60);
  assert.equal(manualOut.focusDuration, 60);
});

test('switching entry kind between Focus, Rest, and Pause updates binding and reconciles rewards', () => {
  const focusEntry = baseEntry({
    id: 'k1',
    source: 'stopwatch',
    dungeonId: 'd_thesis',
    settledDungeonId: 'd_thesis',
    settledMinutes: 60,
    settledCoins: 60,
    settledXp: 60,
  });

  assert.equal(getLedgerEntryKind(focusEntry), 'focus');

  // Switch Focus -> Rest: clears dungeonId and claws back settled coins/XP
  const asRest: LedgerEntry = {
    ...focusEntry,
    ...buildLedgerEntryKindPatch(focusEntry, 'rest'),
  };
  assert.equal(getLedgerEntryKind(asRest), 'rest');
  assert.equal(asRest.isPause, undefined);
  assert.equal(asRest.source, 'rest');
  assert.equal(asRest.dungeonId, undefined);
  assert.equal(isLedgerEntryBindingAllowed(asRest, categories), false);
  const restRecon = reconcileLedgerSettlement([focusEntry], [asRest], categories, settings);
  assert.equal(restRecon.coinsDelta, -60);
  assert.equal(restRecon.xpDelta, -60);
  const settledRest = restRecon.entries[0];

  // Switch Rest -> Pause: marks isPause + source pause, stays ineligible
  const asPause: LedgerEntry = {
    ...settledRest,
    ...buildLedgerEntryKindPatch(settledRest, 'pause'),
  };
  assert.equal(getLedgerEntryKind(asPause), 'pause');
  assert.equal(asPause.isPause, true);
  assert.equal(asPause.source, 'pause');
  assert.equal(isLedgerEntryBindingAllowed(asPause, categories), false);

  // Switch Pause -> Focus and re-bind: becomes eligible and re-pays coins/XP
  const backToFocus: LedgerEntry = {
    ...asPause,
    ...buildLedgerEntryKindPatch(asPause, 'focus'),
    dungeonId: 'd_thesis',
  };
  assert.equal(getLedgerEntryKind(backToFocus), 'focus');
  assert.equal(backToFocus.isPause, undefined);
  assert.equal(backToFocus.source, 'point');
  assert.equal(isLedgerEntryBindingAllowed(backToFocus, categories), true);
  const focusRecon = reconcileLedgerSettlement([settledRest], [backToFocus], categories, settings);
  assert.equal(focusRecon.coinsDelta, 60);
  assert.equal(focusRecon.xpDelta, 60);
});

test('createCalendarIntervalEntry and duplicateCalendarEntry preserve Rest/Pause entry kinds', () => {
  const startMs = new Date('2026-12-22T09:00:00.000Z').getTime();
  const endMs = new Date('2026-12-22T09:30:00.000Z').getTime();
  const { entries, created } = createCalendarIntervalEntry([], {
    startMs,
    endMs,
    event: 'Tea Break',
    categoryId: 'cat_rest',
    dungeonId: 'd_thesis',
    entryKind: 'rest',
  });
  assert.equal(getLedgerEntryKind(created), 'rest');
  assert.equal(created.source, 'rest');
  assert.equal(created.isPause, undefined);
  assert.equal(created.dungeonId, undefined);

  const dup = duplicateCalendarEntry(entries, created.id);
  assert.ok(dup.created);
  assert.equal(getLedgerEntryKind(dup.created), 'rest');
  assert.equal(dup.created.source, 'rest');
});

