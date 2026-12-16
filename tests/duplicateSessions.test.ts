/**
 * Guards the duplicate audit that the Developer panel offers.
 *
 * The question it answers is narrow on purpose: which records are the same run
 * of the timer recorded twice? Two sessions of the same dungeon and the same
 * study block, seconds apart, are a duplicate — the timer reported finishing
 * twice (see lib/sessionDedupe.ts). Two sessions an hour apart are not, and
 * neither are two different dungeons. The window is anchored on the first
 * member of a group so a chain of near-misses cannot swallow an afternoon.
 */
import test from 'node:test';
import assert from 'node:assert';

import { findDuplicateSessionGroups, pickDefaultKeep, planTimeAdjustments, DUPLICATE_AUDIT_WINDOW_MS } from '../src/lib/duplicateSessions';
import type { StudySession } from '../src/types';

const at = (iso: string, over: Partial<StudySession> = {}): StudySession =>
  ({
    id: over.id || `id_${iso}`,
    dungeonId: 'dungeon_a',
    duration: 25,
    focusDuration: 25,
    restDuration: 5,
    timestamp: iso,
    xpEarned: 110,
    coinsEarned: 10,
    ...over,
  }) as StudySession;

const names: Record<string, string> = { dungeon_a: 'Cytoscape', dungeon_b: 'Thesis' };
const nameOf = (id: string) => names[id] || 'Free Study';

test('a pair seconds apart is one group with one extra', () => {
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:49:01.000Z', { id: 'first', coinsEarned: 17 }),
      at('2026-11-28T10:49:03.000Z', { id: 'second', coinsEarned: 37 }),
    ],
    nameOf
  );

  assert.equal(report.groups.length, 1);
  assert.equal(report.groups[0].extras.length, 1);
  assert.equal(report.extraSessions.length, 1);
  // The oldest copy is the one that stays.
  assert.equal(report.groups[0].sessions[0].id, 'first');
  assert.equal(report.groups[0].extras[0].id, 'second');
});

test('three copies leave two extras', () => {
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'a' }),
      at('2026-11-28T10:00:02.000Z', { id: 'b' }),
      at('2026-11-28T10:00:04.000Z', { id: 'c' }),
    ],
    nameOf
  );
  assert.equal(report.groups[0].sessions.length, 3);
  assert.deepEqual(report.extraSessions.map((s) => s.id), ['b', 'c']);
});

test('another dungeon at the same moment is not a duplicate', () => {
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'a', dungeonId: 'dungeon_a' }),
      at('2026-11-28T10:00:02.000Z', { id: 'b', dungeonId: 'dungeon_b' }),
    ],
    nameOf
  );
  assert.equal(report.groups.length, 0);
});

test('another study length is not a duplicate', () => {
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'a', focusDuration: 25 }),
      at('2026-11-28T10:00:02.000Z', { id: 'b', focusDuration: 50, duration: 50 }),
    ],
    nameOf
  );
  assert.equal(report.groups.length, 0);
});

test('a rest that got counted differently does not hide the duplicate', () => {
  // duration 28 vs 25 with the same 25 minute study block: same run.
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'a', duration: 25, focusDuration: 25 }),
      at('2026-11-28T10:00:18.000Z', { id: 'b', duration: 28, focusDuration: 25 }),
    ],
    nameOf
  );
  assert.equal(report.groups.length, 1);
  assert.equal(report.groups[0].extras.length, 1);
});

test('the window is anchored on the first copy, not the previous one', () => {
  // 0s, 20s and 40s apart in steps of 20s. A naive chain would merge all three
  // into one group covering 40 seconds; the anchor keeps it to the first two.
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'a' }),
      at('2026-11-28T10:00:20.000Z', { id: 'b' }),
      at('2026-11-28T10:00:40.000Z', { id: 'c' }),
    ],
    nameOf
  );
  assert.equal(report.groups.length, 1);
  assert.deepEqual(report.groups[0].sessions.map((s) => s.id), ['a', 'b']);
});

test('the same length much later is a new session, not a duplicate', () => {
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'a' }),
      at('2026-11-28T11:00:00.000Z', { id: 'b' }),
    ],
    nameOf
  );
  assert.equal(report.groups.length, 0);
  assert.equal(report.scanned, 2);
});

test('input order does not matter', () => {
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:05.000Z', { id: 'late' }),
      at('2026-11-28T10:00:01.000Z', { id: 'early' }),
    ],
    nameOf
  );
  assert.equal(report.groups[0].sessions[0].id, 'early');
});

test('records without a usable timestamp are skipped rather than grouped', () => {
  const report = findDuplicateSessionGroups(
    [
      at('not a date', { id: 'broken' }),
      at('2026-11-28T10:00:00.000Z', { id: 'a' }),
      at('2026-11-28T10:00:01.000Z', { id: 'b' }),
    ],
    nameOf
  );
  assert.equal(report.scanned, 2);
  assert.equal(report.groups.length, 1);
  assert.ok(!report.extraSessions.some((s) => s.id === 'broken'));
});

test('an empty history is not an error', () => {
  const report = findDuplicateSessionGroups([], nameOf);
  assert.deepEqual(report.groups, []);
  assert.equal(report.extraSessions.length, 0);
  assert.equal(report.scanned, 0);
});

test('the window can be narrowed by the caller', () => {
  const history = [
    at('2026-11-28T10:00:00.000Z', { id: 'a' }),
    at('2026-11-28T10:00:10.000Z', { id: 'b' }),
  ];
  assert.equal(findDuplicateSessionGroups(history, nameOf).groups.length, 1);
  assert.equal(findDuplicateSessionGroups(history, nameOf, 5_000).groups.length, 0);
  assert.ok(DUPLICATE_AUDIT_WINDOW_MS > 5_000);
});

test('the copy holding a study note is the one kept by default', () => {
  // The note is the only thing on a session the user typed; the older copy
  // without one is worth less than the later copy that has it.
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'plain' }),
      at('2026-11-28T10:00:02.000Z', { id: 'noted', note: '第三组开始走神' }),
    ],
    nameOf
  );
  assert.equal(report.groups[0].defaultKeepId, 'noted');
  // Ordering is still chronological — only the default tick moves.
  assert.equal(report.groups[0].sessions[0].id, 'plain');
});

test('whitespace is not a note', () => {
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'blank-note', note: '   ' }),
      at('2026-11-28T10:00:02.000Z', { id: 'second' }),
    ],
    nameOf
  );
  assert.equal(report.groups[0].defaultKeepId, 'blank-note', 'falls back to the oldest');
});

test('with no notes at all the oldest copy is kept', () => {
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'a' }),
      at('2026-11-28T10:00:02.000Z', { id: 'b' }),
    ],
    nameOf
  );
  assert.equal(report.groups[0].defaultKeepId, 'a');
});

test('pickDefaultKeep ignores the array order it is given', () => {
  const noted = at('2026-11-28T10:00:05.000Z', { id: 'noted', note: '记了' });
  const plain = at('2026-11-28T10:00:01.000Z', { id: 'plain' });
  assert.equal(pickDefaultKeep([plain, noted])?.id, 'noted');
  assert.equal(pickDefaultKeep([]), undefined);
});

test('planTimeAdjustments keeps the earliest copy and spaces the rest', () => {
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'a' }),
      at('2026-11-28T10:00:02.000Z', { id: 'b' }),
      at('2026-11-28T10:00:04.000Z', { id: 'c' }),
    ],
    nameOf
  );
  const adj = planTimeAdjustments(report.groups, 1);
  assert.deepEqual(adj.map((x) => x.sessionId), ['b', 'c']);
  // The anchor keeps its original second; the extras move a minute apart.
  assert.equal(adj[0].timestamp, '2026-11-28T10:01:00.000Z');
  assert.equal(adj[1].timestamp, '2026-11-28T10:02:00.000Z');
});

test('planTimeAdjustments moves every extra past the audit window', () => {
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'a' }),
      at('2026-11-28T10:00:29.000Z', { id: 'b' }),
    ],
    nameOf
  );
  const adj = planTimeAdjustments(report.groups, 1);
  const anchor = new Date('2026-11-28T10:00:00.000Z').getTime();
  const moved = new Date(adj[0].timestamp).getTime();
  assert.ok(moved - anchor > DUPLICATE_AUDIT_WINDOW_MS, 'spread clears the window');
});

test('planTimeAdjustments handles several groups independently', () => {
  const report = findDuplicateSessionGroups(
    [
      at('2026-11-28T10:00:00.000Z', { id: 'a1', dungeonId: 'dungeon_a' }),
      at('2026-11-28T10:00:01.000Z', { id: 'a2', dungeonId: 'dungeon_a' }),
      at('2026-11-28T11:00:00.000Z', { id: 'b1', dungeonId: 'dungeon_b' }),
      at('2026-11-28T11:00:02.000Z', { id: 'b2', dungeonId: 'dungeon_b' }),
    ],
    nameOf
  );
  const adj = planTimeAdjustments(report.groups, 1);
  assert.deepEqual(adj.map((x) => x.sessionId), ['a2', 'b2']);
  assert.equal(adj[0].timestamp, '2026-11-28T10:01:00.000Z');
  assert.equal(adj[1].timestamp, '2026-11-28T11:01:00.000Z');
});

test('planTimeAdjustments leaves nothing to adjust when there are no extras', () => {
  assert.deepEqual(planTimeAdjustments([], 1), []);
  const single = findDuplicateSessionGroups(
    [at('2026-11-28T10:00:00.000Z', { id: 'a' })],
    nameOf
  );
  assert.deepEqual(planTimeAdjustments(single.groups, 1), []);
});
