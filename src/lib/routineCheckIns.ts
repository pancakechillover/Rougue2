import { format, parseISO, startOfWeek } from 'date-fns';
import type { StudySession, TimeSettings } from '../types';
import { getSessionSettlementDate } from './utils';

export type RoutineTrackerMode = 'daily' | 'weekly' | 'monthly';

export interface RoutineCheckInScope {
  id: string;
  /** The routine's own id plus every descendant dungeon id. */
  dungeonIds: Set<string>;
}

export interface RoutineCheckInQuery {
  history: StudySession[];
  routines: RoutineCheckInScope[];
  mode: RoutineTrackerMode;
  /** Calendar year being displayed. */
  year: number;
  /** 0-based calendar month being displayed. */
  month: number;
  /** Week keys (Monday-based yyyy-MM-dd) rendered by the weekly view. */
  validWeekKeys?: Set<string> | null;
  timeSettings?: TimeSettings;
  timezone?: string;
}

/**
 * Computes which routine columns have a check-in for the visible period.
 *
 * `history` is expected to be the Record focus history
 * (`buildRecordFocusHistory`): timer sessions plus Ledger entries bound to an
 * Expedition, so Ledger-bound check-ins land on the same orbit as timer ones.
 */
export function computeRoutineCheckIns(query: RoutineCheckInQuery): Record<string, Set<string>> {
  const { history, routines, mode, year, month, validWeekKeys, timeSettings, timezone } = query;
  const records: Record<string, Set<string>> = {};
  for (const routine of routines) records[routine.id] = new Set();

  for (const session of history) {
    const dayStr = getSessionSettlementDate(session, timeSettings, timezone);
    let key: string;

    if (mode === 'monthly') {
      const sessionYear = parseInt(dayStr.substring(0, 4), 10);
      if (sessionYear !== year) continue;
      key = dayStr.substring(0, 7);
    } else if (mode === 'weekly') {
      const parsed = parseISO(dayStr);
      if (isNaN(parsed.getTime())) continue;
      const weekKey = format(startOfWeek(parsed, { weekStartsOn: 1 }), 'yyyy-MM-dd');
      if (!validWeekKeys?.has(weekKey)) continue;
      key = weekKey;
    } else {
      const sessionYear = parseInt(dayStr.substring(0, 4), 10);
      const sessionMonth = parseInt(dayStr.substring(5, 7), 10) - 1;
      if (sessionYear !== year || sessionMonth !== month) continue;
      key = dayStr;
    }

    for (const routine of routines) {
      if (routine.dungeonIds.has(session.dungeonId)) {
        records[routine.id].add(key);
      }
    }
  }

  return records;
}
