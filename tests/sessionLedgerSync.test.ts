import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLedgerEntryFromSession,
  buildSessionNoteFromLedgerEntry,
  getSessionUpdatesFromLedgerChange,
  parseSessionNoteToLedgerFields,
  planLedgerToSessionSync,
  removeLinkedLedgerEntries,
  syncLedgerEntryFromSessionChange,
  type SessionLedgerSyncContext,
} from '../src/lib/sessionLedgerSync';
import { splitLedgerEntry } from '../src/lib/ledgerUtils';
import { buildLedgerEntryKindPatch } from '../src/lib/ledgerRewards';
import { mergeLedgerEntries } from '../src/lib/ledgerCalendar';
import type { LedgerEntry, StudySession } from '../src/types';

const ctx: SessionLedgerSyncContext = {
  dungeons: [
    {
      id: 'd_thesis',
      name: 'Thesis Draft',
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      isLongTerm: false,
      status: 'active',
      tags: ['tag_thesis'],
    },
    {
      id: 'd_coding',
      name: 'Coding Sprint',
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      isLongTerm: false,
      status: 'active',
      tags: ['tag_coding'],
    },
  ],
  majorDungeons: [],
  categories: [
    { id: 'cat_work', name: 'Work', color: 'indigo', order: 0 },
    { id: 'cat_study', name: 'Study', color: 'sky', order: 1 },
  ],
  tags: [
    { id: 'tag_thesis', name: 'Thesis', color: 'indigo', categoryId: 'cat_work', keywords: ['论文'] },
    { id: 'tag_coding', name: 'Coding', color: 'sky', categoryId: 'cat_study', keywords: ['code'] },
    { id: 'tag_gaming', name: 'Gaming', color: 'violet' },
  ],
};

function makeSession(overrides: Partial<StudySession> = {}): StudySession {
  return {
    id: 's1',
    dungeonId: 'free_study',
    duration: 60,
    focusDuration: 60,
    restDuration: 0,
    startTime: '2026-12-21T08:00:00.000Z',
    endTime: '2026-12-21T09:00:00.000Z',
    timestamp: '2026-12-21T09:00:00.000Z',
    assignedDateStr: '2026-12-21',
    coinsEarned: 0,
    xpEarned: 0,
    note: 'Goal: draft · notes · Output: slides',
    location: 'Lab',
    tags: ['tag_thesis'],
    source: 'stopwatch',
    activityName: 'Writing',
    ...overrides,
  };
}

function makeEntry(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    id: 'led1',
    settlementDate: '2026-12-21',
    startedAt: '2026-12-21T08:00:00.000Z',
    endedAt: '2026-12-21T09:00:00.000Z',
    event: 'Writing',
    categoryId: 'cat_work',
    tagId: 'tag_thesis',
    goal: 'draft',
    note: 'notes',
    output: 'slides',
    location: 'Lab',
    source: 'stopwatch',
    linkedSessionId: 's1',
    ...overrides,
  };
}

test('session note fields compose and parse back without losing structure', () => {
  const entry = { goal: 'draft', note: 'notes', output: 'slides' };
  const combined = buildSessionNoteFromLedgerEntry(entry);
  assert.equal(combined, 'Goal: draft · notes · Output: slides');
  assert.deepEqual(parseSessionNoteToLedgerFields(combined), entry);

  assert.equal(buildSessionNoteFromLedgerEntry({ goal: 'draft' }), 'Goal: draft');
  assert.deepEqual(parseSessionNoteToLedgerFields('Goal: draft'), {
    goal: 'draft',
    note: undefined,
    output: undefined,
  });
  assert.equal(buildSessionNoteFromLedgerEntry({ note: 'plain thought' }), 'plain thought');
  assert.deepEqual(parseSessionNoteToLedgerFields('plain thought'), {
    goal: undefined,
    note: 'plain thought',
    output: undefined,
  });
  assert.deepEqual(parseSessionNoteToLedgerFields('  '), {
    goal: undefined,
    note: undefined,
    output: undefined,
  });
});

test('syncLedgerEntryFromSessionChange mirrors times, location, note and keeps ledger-only fields', () => {
  const prev = makeSession();
  const next = makeSession({
    startTime: '2026-12-21T10:00:00.000Z',
    endTime: '2026-12-21T10:45:00.000Z',
    timestamp: '2026-12-21T10:45:00.000Z',
    focusDuration: 45,
    duration: 45,
    location: 'Home',
    note: 'Goal: final · thoughts · Output: deck',
  });
  const entry = makeEntry({ event: 'Custom Ledger Name' });
  const synced = syncLedgerEntryFromSessionChange(entry, prev, next, ctx);
  assert.notEqual(synced, entry);
  assert.equal(synced.startedAt, next.startTime);
  assert.equal(synced.endedAt, next.endTime);
  assert.equal(synced.location, 'Home');
  assert.equal(synced.goal, 'final');
  assert.equal(synced.note, 'thoughts');
  assert.equal(synced.output, 'deck');
  assert.equal(synced.event, 'Custom Ledger Name');
  assert.equal(synced.tagId, 'tag_thesis');
  assert.equal(synced.categoryId, 'cat_work');
});

test('syncLedgerEntryFromSessionChange updates event and classification when dungeon changes', () => {
  const prev = makeSession({ dungeonId: 'free_study', tags: [] });
  const next = makeSession({ dungeonId: 'd_coding', tags: ['tag_coding'] });
  const entry = makeEntry({
    dungeonId: undefined,
    event: 'Free task',
    categoryId: null,
    tagId: undefined,
  });
  const synced = syncLedgerEntryFromSessionChange(entry, prev, next, ctx);
  assert.equal(synced.dungeonId, 'd_coding');
  assert.equal(synced.event, 'Coding Sprint');
  assert.equal(synced.tagId, 'tag_coding');
  assert.equal(synced.categoryId, 'cat_study');

  const back = syncLedgerEntryFromSessionChange(
    synced,
    next,
    makeSession({ dungeonId: 'free_study', tags: [], activityName: 'Paper notes' }),
    ctx
  );
  assert.equal(back.dungeonId, undefined);
  assert.equal(back.event, 'Paper notes');
  assert.equal(back.tagId, undefined);
  assert.equal(back.categoryId, null);
});

test('syncLedgerEntryFromSessionChange returns the same entry when nothing mirrored changed', () => {
  const session = makeSession();
  const entry = makeEntry({ event: 'Ledger-only rename', tagId: 'tag_gaming', categoryId: null });
  const synced = syncLedgerEntryFromSessionChange(entry, session, { ...session, distractions: { internal: 2, external: 0, unavoidable: 0 } }, ctx);
  assert.equal(synced, entry);
});

test('getSessionUpdatesFromLedgerChange maps Ledger note, time, location and event edits back', () => {
  const session = makeSession();
  const prev = makeEntry();
  const next = makeEntry({
    event: 'Updated task',
    startedAt: '2026-12-21T10:00:00.000Z',
    endedAt: '2026-12-21T10:30:00.000Z',
    location: 'Library',
    note: 'edited thought',
    output: 'new deck',
  });
  const updates = getSessionUpdatesFromLedgerChange(prev, next, session, ctx);
  assert.ok(updates);
  assert.equal(updates.activityName, 'Updated task');
  assert.equal(updates.startTime, next.startedAt);
  assert.equal(updates.endTime, next.endedAt);
  assert.equal(updates.timestamp, next.endedAt);
  assert.equal(updates.location, 'Library');
  assert.equal(updates.note, 'Goal: draft · edited thought · Output: new deck');
});

test('getSessionUpdatesFromLedgerChange maps category/tag and dungeon changes back', () => {
  const session = makeSession({ dungeonId: 'free_study', tags: ['tag_thesis'] });
  const prev = makeEntry({ dungeonId: undefined, categoryId: 'cat_work', tagId: 'tag_thesis' });
  const next = makeEntry({
    dungeonId: 'd_coding',
    event: 'Coding Sprint',
    categoryId: 'cat_study',
    tagId: 'tag_coding',
  });
  const updates = getSessionUpdatesFromLedgerChange(prev, next, session, ctx);
  assert.ok(updates);
  assert.equal(updates.dungeonId, 'd_coding');
  assert.deepEqual(updates.tags, ['tag_coding']);
  assert.equal(updates.activityName, undefined);

  const clearCls = getSessionUpdatesFromLedgerChange(
    next,
    makeEntry({ dungeonId: 'd_coding', event: 'Coding Sprint', categoryId: null, tagId: undefined }),
    { ...session, dungeonId: 'd_coding', tags: ['tag_coding'] },
    ctx
  );
  assert.deepEqual(clearCls, { tags: [] });
});

test('session-driven Ledger updates do not bounce back into session updates', () => {
  const prevSession = makeSession();
  const nextSession = makeSession({
    startTime: '2026-12-21T10:00:00.000Z',
    endTime: '2026-12-21T10:45:00.000Z',
    timestamp: '2026-12-21T10:45:00.000Z',
    location: 'Home',
    note: 'Goal: final · thoughts · Output: deck',
    tags: ['tag_coding'],
    activityName: 'Coding session',
  });
  const prevEntry = makeEntry();
  const nextEntry = syncLedgerEntryFromSessionChange(prevEntry, prevSession, nextSession, ctx);
  assert.notEqual(nextEntry, prevEntry);
  assert.equal(
    getSessionUpdatesFromLedgerChange(prevEntry, nextEntry, nextSession, ctx),
    null
  );
});

test('removeLinkedLedgerEntries removes only matching links and keeps unrelated entries', () => {
  const linkedA = makeEntry({ id: 'a', linkedSessionId: 's1' });
  const linkedB = makeEntry({ id: 'b', linkedSessionId: 's2' });
  const manual = makeEntry({ id: 'c', linkedSessionId: undefined, source: 'point' });
  const entries = [linkedA, linkedB, manual];
  const removed = removeLinkedLedgerEntries(entries, new Set(['s1']));
  assert.deepEqual(removed?.map((e) => e.id), ['b', 'c']);
  assert.equal(removeLinkedLedgerEntries(entries, new Set(['missing'])), entries);
  assert.equal(removeLinkedLedgerEntries(undefined, new Set(['s1'])), undefined);
});

test('splitLedgerEntry detaches both halves from the linked session', () => {
  const entry = makeEntry({ endedAt: '2026-12-21T10:00:00.000Z' });
  const split = splitLedgerEntry([entry], entry.id, '2026-12-21T09:00:00.000Z', {
    event: 'Second half',
    categoryId: 'cat_study',
    tagId: 'tag_coding',
  });
  assert.equal(split.length, 2);
  assert.equal(split[0].linkedSessionId, undefined);
  assert.equal(split[1].linkedSessionId, undefined);
});

test('planLedgerToSessionSync handles edit, hard delete, Focus->Rest/Pause detach, split detach, and merge', () => {
  const s1 = makeSession({ id: 's1', dungeonId: 'd_thesis' });
  const s2 = makeSession({
    id: 's2',
    dungeonId: 'd_coding',
    startTime: '2026-12-21T09:00:00.000Z',
    endTime: '2026-12-21T10:00:00.000Z',
    timestamp: '2026-12-21T10:00:00.000Z',
  });
  const e1 = makeEntry({ id: 'led1', linkedSessionId: 's1', dungeonId: 'd_thesis' });
  const e2 = makeEntry({
    id: 'led2',
    linkedSessionId: 's2',
    dungeonId: 'd_coding',
    startedAt: '2026-12-21T09:00:00.000Z',
    endedAt: '2026-12-21T10:00:00.000Z',
  });

  // 1. Hard deletion of e1
  const delPlan = planLedgerToSessionSync([e1, e2], [e2], [s1, s2], ctx);
  assert.deepEqual(delPlan.hardDeleteSessionIds, ['s1']);
  assert.deepEqual(delPlan.detachReverseDungeonSessionIds, []);
  assert.deepEqual(delPlan.detachKeepDungeonSessionIds, []);

  // 2. Focus -> Rest / Pause switches detach session and reverse dungeon time without double reward clawback
  const e1AsRest: LedgerEntry = { ...e1, ...buildLedgerEntryKindPatch(e1, 'rest') };
  assert.equal(e1AsRest.linkedSessionId, undefined);
  const restPlan = planLedgerToSessionSync([e1], [e1AsRest], [s1], ctx);
  assert.deepEqual(restPlan.hardDeleteSessionIds, []);
  assert.deepEqual(restPlan.detachReverseDungeonSessionIds, ['s1']);
  assert.deepEqual(restPlan.detachKeepDungeonSessionIds, []);

  // 3. Split detaches obsolete monolithic session without reversing rewards or dungeon time
  const splitParts = splitLedgerEntry([e1], e1.id, '2026-12-21T08:30:00.000Z', {
    event: 'Second half',
    categoryId: 'cat_work',
  });
  const splitPlan = planLedgerToSessionSync([e1], splitParts, [s1], ctx);
  assert.deepEqual(splitPlan.hardDeleteSessionIds, []);
  assert.deepEqual(splitPlan.detachReverseDungeonSessionIds, []);
  assert.deepEqual(splitPlan.detachKeepDungeonSessionIds, ['s1']);

  // 4. Merge expands primary linked session s1 and hard-deletes secondary merged session s2
  const merged = mergeLedgerEntries([e1, e2], ['led1', 'led2']);
  const mergePlan = planLedgerToSessionSync([e1, e2], merged.entries, [s1, s2], ctx);
  assert.deepEqual(mergePlan.hardDeleteSessionIds, ['s2']);
  assert.equal(mergePlan.updatesBySession.get('s1')?.endTime, e2.endedAt);

  // 5. Settlement date change mirrors back to session.assignedDateStr
  const movedNext = {
    ...e1,
    settlementDate: '2026-12-22',
    startedAt: '2026-12-22T08:00:00.000Z',
    endedAt: '2026-12-22T09:00:00.000Z',
  };
  const movePlan = planLedgerToSessionSync([e1], [movedNext], [s1], ctx);
  assert.equal(movePlan.updatesBySession.get('s1')?.assignedDateStr, '2026-12-22');
});

test('buildLedgerEntryFromSession creates a properly linked Ledger entry for backfilled sessions', () => {
  const backfilled = makeSession({
    id: 'bf_s1',
    dungeonId: 'd_thesis',
    coinsEarned: 60,
    xpEarned: 60,
    tags: ['tag_thesis'],
    note: 'Goal: chapter 1 · drafted outline · Output: 2 pages',
  });
  const created = buildLedgerEntryFromSession(backfilled, ctx, () => 'bf_entry_1');
  assert.ok(created);
  assert.equal(created.id, 'bf_entry_1');
  assert.equal(created.linkedSessionId, 'bf_s1');
  assert.equal(created.dungeonId, 'd_thesis');
  assert.equal(created.event, 'Thesis Draft');
  assert.equal(created.categoryId, 'cat_work');
  assert.equal(created.tagId, 'tag_thesis');
  assert.equal(created.goal, 'chapter 1');
  assert.equal(created.note, 'drafted outline');
  assert.equal(created.output, '2 pages');
  assert.equal(created.settledCoins, 60);
  assert.equal(created.settledXp, 60);
  assert.equal(created.settledMinutes, 60);
});
