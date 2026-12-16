import type { StudySession } from '../types';
import { getSessionEndTime } from './utils';

/**
 * One run of the timer is one session, however many times it says it finished.
 *
 * A focus session ends when the countdown reaches zero, and the timer can reach
 * zero more than once for the same run: the countdown effect is rebuilt whenever
 * `handleComplete`'s identity changes (it depends on about twenty values,
 * including an inline `onComplete` closure from ExploreView), and the fullscreen
 * portal unmounts and remounts the timer. Each of those paths calls `onComplete`
 * again, so two sessions — same dungeon, same length, a few seconds apart, each
 * with its own random coins — land in the history. That is the duplicate pair
 * people see in Recent Sessions and cannot reproduce.
 *
 * The old guard fingerprinted the call and included the distraction counts. Those
 * are read from the live timer store, which the first completion zeroes, so the
 * second call always looked like a different session and slipped through. What
 * actually separates a new run from a repeated one is the dungeon, the length,
 * and the moment; the distraction counters are exactly what must not be part of
 * it.
 */
export const SAME_RUN_WINDOW_MS = 5000;

/**
 * The session this completion would be a duplicate of, if there is one.
 * `focusDuration` is optional at the call site — a caller that does not know how
 * long the focus block was is matched on the total alone.
 */
export function findSessionRecordedAround(
  history: StudySession[] | undefined,
  dungeonId: string | null,
  duration: number,
  focusDuration: number | undefined,
  atMs: number
): StudySession | undefined {
  if (!history || history.length === 0) return undefined;
  const dungeonKey = dungeonId || 'free_study';

  return history.find((session) => {
    if ((session.dungeonId || 'free_study') !== dungeonKey) return false;
    if (Number(session.duration) !== Number(duration)) return false;
    if (focusDuration !== undefined) {
      const otherFocus = Number(session.focusDuration ?? session.duration);
      if (otherFocus !== Number(focusDuration)) return false;
    }
    const endedAt = new Date(getSessionEndTime(session)).getTime();
    if (!Number.isFinite(endedAt)) return false;
    return Math.abs(atMs - endedAt) <= SAME_RUN_WINDOW_MS;
  });
}
