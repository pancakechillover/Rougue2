import type { AppState, LedgerEntry, StudySession } from '../types';
import { getActiveLedgerCategories } from './ledgerUtils';
import {
  getClosedLedgerEntryMinutes,
  isLedgerEntryExpeditionFocus,
} from './ledgerRewards';
import { buildSessionNoteFromLedgerEntry } from './sessionLedgerSync';
import { getSessionEndTime, getSessionStartTime } from './utils';

type RecordFocusState = Pick<
  AppState,
  'history' | 'ledgerEntries' | 'ledgerCategories' | 'timeSettings' | 'tags'
>;

interface LedgerInterval {
  startMs: number;
  endMs: number;
}

const getEntryInterval = (entry: LedgerEntry): LedgerInterval | null => {
  const startMs = new Date(entry.startedAt).getTime();
  const endMs = entry.endedAt ? new Date(entry.endedAt).getTime() : NaN;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
  return { startMs, endMs };
};

/**
 * Record's focus duration comes from full Ledger time bound to an Expedition.
 * Timer sessions enrich the matching Ledger entries with distractions/period;
 * legacy bound sessions without any covering Ledger entry still count once.
 */
export function buildRecordFocusHistory(state: RecordFocusState): StudySession[] {
  const categories = getActiveLedgerCategories(state);
  const entries = state.ledgerEntries || [];
  const history = state.history || [];
  const sessionsById = new Map(history.map((session) => [session.id, session]));

  const linkedSessionIds = new Set<string>();
  const ledgerIntervals: LedgerInterval[] = [];
  for (const entry of entries) {
    if (entry.linkedSessionId) linkedSessionIds.add(entry.linkedSessionId);
    const interval = getEntryInterval(entry);
    if (interval) ledgerIntervals.push(interval);
  }

  const focus: StudySession[] = [];
  for (const entry of entries) {
    if (!isLedgerEntryExpeditionFocus(entry, categories)) continue;
    const linked = entry.linkedSessionId ? sessionsById.get(entry.linkedSessionId) : undefined;
    const minutes = getClosedLedgerEntryMinutes(entry);
    const endedAt = entry.endedAt as string;
    const note = buildSessionNoteFromLedgerEntry(entry);
    const baseTags = entry.tagId
      ? [entry.tagId]
      : entry.categoryId
        ? [entry.categoryId]
        : linked?.tags;

    focus.push({
      id: linked?.id || `ledger_${entry.id}`,
      ...(linked ? {} : { ledgerEntryId: entry.id }),
      dungeonId: entry.dungeonId as string,
      duration: minutes,
      focusDuration: minutes,
      restDuration: 0,
      distractions: linked?.distractions,
      startTime: entry.startedAt,
      endTime: endedAt,
      timestamp: endedAt,
      assignedDateStr: entry.settlementDate,
      coinsEarned: entry.settledCoins ?? linked?.coinsEarned ?? 0,
      xpEarned: entry.settledXp ?? linked?.xpEarned ?? 0,
      note: note ?? linked?.note,
      period: linked?.period,
      tags: baseTags,
      location: entry.location ?? linked?.location,
      source: linked?.source,
      activityName: entry.event,
      ...(linked?.rewardName ? { rewardName: linked.rewardName } : {}),
    });
  }

  for (const session of history) {
    if (!session.dungeonId || session.dungeonId === 'free_study') continue;
    if (linkedSessionIds.has(session.id)) continue;
    const startIso = getSessionStartTime(session);
    const endIso = getSessionEndTime(session);
    const startMs = startIso ? new Date(startIso).getTime() : NaN;
    const endMs = endIso ? new Date(endIso).getTime() : NaN;
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;
    const overlapped = ledgerIntervals.some(
      (interval) => interval.startMs < endMs && interval.endMs > startMs
    );
    if (overlapped) continue;
    focus.push(session);
  }

  return focus.sort((a, b) => {
    const aStart = getSessionStartTime(a);
    const bStart = getSessionStartTime(b);
    return new Date(aStart).getTime() - new Date(bStart).getTime();
  });
}
