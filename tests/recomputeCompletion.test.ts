/**
 * Guards the completion re-derivation behind "I need more time".
 *
 * A dungeon's `status` used to be a frozen snapshot: once it hit its target it
 * stayed "completed" even after the target was raised, leaving a green check and
 * a green bar that no longer matched reality. `recomputeDungeonCompletion`
 * re-derives the verdict from the current target and progress (in minutes)
 * without touching the progress numbers themselves.
 */
import test from 'node:test';
import assert from 'node:assert';

import { recomputeDungeonCompletion } from '../src/lib/utils';
import type { Dungeon } from '../src/types';

type Input = Pick<Dungeon, 'isOpenEnded' | 'targetMinutes' | 'totalFocusTime' | 'totalSessions' | 'completedSessions' | 'status' | 'completedAt'>;

const base = (over: Partial<Input> = {}): Input => ({
  isOpenEnded: false,
  targetMinutes: 250,
  totalFocusTime: 250,
  status: 'completed',
  completedAt: '2026-11-28T10:00:00.000Z',
  ...over,
});

test('raising the target above current progress un-completes the task', () => {
  const v = recomputeDungeonCompletion(base({ targetMinutes: 500 }), 25);
  assert.equal(v.status, 'active');
  assert.equal(v.completedAt, undefined);
});

test('lowering the target below current progress keeps it completed', () => {
  const v = recomputeDungeonCompletion(base({ targetMinutes: 125, totalFocusTime: 250 }), 25);
  assert.equal(v.status, 'completed');
  assert.ok(v.completedAt);
});

test('a completed task that is still at its target stays completed', () => {
  const v = recomputeDungeonCompletion(base({ targetMinutes: 250, totalFocusTime: 250 }), 25);
  assert.equal(v.status, 'completed');
  assert.ok(v.completedAt);
});

test('an active task raised to exactly its progress completes', () => {
  const v = recomputeDungeonCompletion(
    base({ status: 'active', completedAt: undefined, targetMinutes: 250, totalFocusTime: 250 }),
    25
  );
  assert.equal(v.status, 'completed');
  assert.ok(v.completedAt);
});

test('switching to open-ended clears completion and the timestamp', () => {
  const v = recomputeDungeonCompletion(base({ isOpenEnded: true }), 25);
  assert.equal(v.status, 'active');
  assert.equal(v.completedAt, undefined);
});

test('switching off open-ended re-derives from progress', () => {
  const v = recomputeDungeonCompletion(
    base({ isOpenEnded: false, status: 'active', completedAt: undefined, targetMinutes: 250, totalFocusTime: 200 }),
    25
  );
  assert.equal(v.status, 'active');

  const done = recomputeDungeonCompletion(
    base({ isOpenEnded: false, status: 'active', completedAt: undefined, targetMinutes: 200, totalFocusTime: 200 }),
    25
  );
  assert.equal(done.status, 'completed');
});

test('a zero target never reads as completed', () => {
  const v = recomputeDungeonCompletion(base({ targetMinutes: 0, totalFocusTime: 0 }), 25);
  assert.equal(v.status, 'active');
});

test('the existing completedAt is preserved when it is already set', () => {
  const stamp = '2026-11-27T09:00:00.000Z';
  const v = recomputeDungeonCompletion(base({ completedAt: stamp, targetMinutes: 125, totalFocusTime: 250 }), 25);
  assert.equal(v.completedAt, stamp);
});

// ---- Legacy session-count fields still drive the numbers via fallback ----

test('legacy totalSessions/completedSessions are converted to minutes', () => {
  const legacy: Input = {
    isOpenEnded: false,
    totalSessions: 10,
    completedSessions: 8,
    status: 'active',
    completedAt: undefined,
  };
  // 10 rooms × 25m = 250m target, 8 rooms × 25m = 200m done → not complete.
  assert.equal(recomputeDungeonCompletion(legacy, 25).status, 'active');

  const done: Input = { ...legacy, completedSessions: 10 };
  assert.equal(recomputeDungeonCompletion(done, 25).status, 'completed');
});

test('new targetMinutes/totalFocusTime win over legacy fields', () => {
  const mixed: Input = {
    isOpenEnded: false,
    targetMinutes: 100,
    totalFocusTime: 100,
    totalSessions: 99,
    completedSessions: 99,
    status: 'active',
    completedAt: undefined,
  };
  // 100m / 100m → complete, ignoring the legacy 99-room fields.
  assert.equal(recomputeDungeonCompletion(mixed, 25).status, 'completed');
});
