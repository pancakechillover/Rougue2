/**
 * Guards "one run of the timer is one session".
 *
 * The same focus session was being recorded twice, a few seconds apart, with
 * identical dungeon and length but different random coins — the duplicate pairs
 * that show up in Recent Sessions and that nobody could reproduce. The timer can
 * report finishing more than once for one run (its countdown effect is rebuilt
 * whenever handleComplete's identity changes, and the fullscreen portal remounts
 * it). The old guard fingerprinted the call including the distraction counts,
 * which the first completion zeroes, so the second call never matched. These
 * tests pin what a duplicate is and, just as importantly, what it is not.
 */
import test from 'node:test';
import assert from 'node:assert';

import { findSessionRecordedAround, SAME_RUN_WINDOW_MS } from '../src/lib/sessionDedupe';
import type { StudySession } from '../src/types';

const session = (over: Partial<StudySession> = {}): StudySession =>
  ({
    id: over.id || 'abc123456',
    dungeonId: 'dungeon_a',
    duration: 50,
    focusDuration: 50,
    restDuration: 10,
    timestamp: '2026-11-28T10:49:01.000Z',
    xpEarned: 220,
    coinsEarned: 17,
    distractions: { internal: 0, external: 0, unavoidable: 0 },
    ...over,
  }) as StudySession;

const at = (iso: string) => new Date(iso).getTime();

test('the second completion of the same run is recognised', () => {
  const history = [session()];
  const found = findSessionRecordedAround(history, 'dungeon_a', 50, 50, at('2026-11-28T10:49:02.000Z'));
  assert.equal(found?.id, 'abc123456');
});

test('distraction counts do not make it a different session', () => {
  // The first completion zeroes the live counter, so the repeat reports 0 where
  // the original reported 1. That difference is what used to hide the duplicate.
  const history = [session({ distractions: { internal: 1, external: 0, unavoidable: 0 } })];
  const found = findSessionRecordedAround(history, 'dungeon_a', 50, 50, at('2026-11-28T10:49:01.007Z'));
  assert.ok(found, 'a repeat with zeroed distractions must still be caught');
});

test('a different dungeon is a different session', () => {
  const history = [session()];
  assert.equal(findSessionRecordedAround(history, 'dungeon_b', 50, 50, at('2026-11-28T10:49:01.000Z')), undefined);
});

test('a different length is a different session', () => {
  const history = [session()];
  assert.equal(findSessionRecordedAround(history, 'dungeon_a', 25, 25, at('2026-11-28T10:49:01.000Z')), undefined);
});

test('the same length much later in the day is a new session', () => {
  const history = [session()];
  const later = at('2026-11-28T10:49:01.000Z') + SAME_RUN_WINDOW_MS + 1;
  assert.equal(findSessionRecordedAround(history, 'dungeon_a', 50, 50, later), undefined);
});

test('free study is matched on its own key, not on a missing id', () => {
  const history = [session({ dungeonId: 'free_study', id: 'free00001' })];
  assert.ok(findSessionRecordedAround(history, null, 50, 50, at('2026-11-28T10:49:01.000Z')));
  assert.equal(findSessionRecordedAround(history, 'dungeon_a', 50, 50, at('2026-11-28T10:49:01.000Z')), undefined);
});

test('a caller that omits the focus length still matches on the total', () => {
  const history = [session()];
  assert.ok(findSessionRecordedAround(history, 'dungeon_a', 50, undefined, at('2026-11-28T10:49:01.000Z')));
});

test('sessions without a usable timestamp are never treated as duplicates', () => {
  const history = [session({ timestamp: 'not a date' })];
  assert.equal(findSessionRecordedAround(history, 'dungeon_a', 50, 50, Date.now()), undefined);
});

test('an empty history has nothing to duplicate', () => {
  assert.equal(findSessionRecordedAround([], 'dungeon_a', 50, 50, Date.now()), undefined);
  assert.equal(findSessionRecordedAround(undefined, 'dungeon_a', 50, 50, Date.now()), undefined);
});
