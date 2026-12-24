import type {
  Dungeon,
  LedgerCategory,
  LedgerEntry,
  MajorDungeon,
  StudySession,
  Tag,
  TimeSettings,
} from '../types';
import { getEffectiveDungeonTagIds } from './tags';
import { getSessionEndTime, getSessionStartTime, getSettlementDay } from './utils';

export interface SessionLedgerSyncContext {
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  categories: LedgerCategory[];
  tags: Tag[];
  timeSettings?: TimeSettings;
}

const normalizeDungeonRef = (dungeonId?: string | null): string | undefined =>
  dungeonId && dungeonId !== 'free_study' ? dungeonId : undefined;

const findDungeonName = (dungeonId: string | undefined, ctx: SessionLedgerSyncContext): string | undefined => {
  if (!dungeonId) return undefined;
  return (
    ctx.dungeons.find((d) => d.id === dungeonId)?.name ||
    ctx.majorDungeons.find((m) => m.id === dungeonId)?.name
  );
};

const instantChanged = (a?: string, b?: string): boolean => {
  const sa = a || '';
  const sb = b || '';
  if (sa === sb) return false;
  const ta = new Date(sa).getTime();
  const tb = new Date(sb).getTime();
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta === tb) return false;
  return true;
};

const normalizedText = (value?: string | null): string => (value || '').trim();

/** Rebuilds the combined session note from structured Ledger fields. */
export function buildSessionNoteFromLedgerEntry(
  entry: Pick<LedgerEntry, 'goal' | 'note' | 'output'>
): string | undefined {
  const goal = entry.goal?.trim();
  const note = entry.note?.trim();
  const output = entry.output?.trim();
  const parts = [
    goal ? `Goal: ${goal}` : '',
    note || '',
    output ? `Output: ${output}` : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

/** Splits a combined timer session note back into Ledger goal/note/output fields. */
export function parseSessionNoteToLedgerFields(note?: string): {
  goal?: string;
  note?: string;
  output?: string;
} {
  const trimmed = (note || '').trim();
  if (!trimmed) return { goal: undefined, note: undefined, output: undefined };

  let rest = trimmed;
  let goal: string | undefined;
  let output: string | undefined;

  const goalMatch = rest.match(/^Goal:\s*/);
  if (goalMatch) {
    const sepIdx = rest.indexOf(' · ', goalMatch[0].length);
    if (sepIdx >= 0) {
      goal = rest.slice(goalMatch[0].length, sepIdx).trim() || undefined;
      rest = rest.slice(sepIdx + 3);
    } else {
      goal = rest.slice(goalMatch[0].length).trim() || undefined;
      rest = '';
    }
  }

  const outputPrefix = 'Output: ';
  const outputSeparator = ' · Output: ';
  if (rest.startsWith(outputPrefix)) {
    output = rest.slice(outputPrefix.length).trim() || undefined;
    rest = '';
  } else {
    const outIdx = rest.lastIndexOf(outputSeparator);
    if (outIdx >= 0) {
      output = rest.slice(outIdx + outputSeparator.length).trim() || undefined;
      rest = rest.slice(0, outIdx);
    }
  }

  return {
    goal,
    note: rest.trim() || undefined,
    output,
  };
}

/** Resolves the effective category/tag pair for a session tag ref. */
function classifyFromTagRef(
  ref: string | undefined,
  ctx: Pick<SessionLedgerSyncContext, 'categories' | 'tags'>
): { categoryId: string | null; tagId?: string } {
  if (!ref) return { categoryId: null, tagId: undefined };
  const category = ctx.categories.find((c) => c.id === ref);
  if (category) return { categoryId: category.id, tagId: undefined };
  const tag = ctx.tags.find((t) => t.id === ref);
  if (!tag) return { categoryId: null, tagId: ref };
  const categoryId =
    tag.categoryId && ctx.categories.some((c) => c.id === tag.categoryId)
      ? tag.categoryId
      : null;
  return { categoryId, tagId: tag.id };
}

/**
 * Applies a session edit to its linked Ledger entry. Only fields whose session
 * side actually changed are rewritten so Ledger-only edits are preserved.
 */
export function syncLedgerEntryFromSessionChange(
  entry: LedgerEntry,
  prevSession: StudySession,
  nextSession: StudySession,
  ctx: SessionLedgerSyncContext
): LedgerEntry {
  const next: LedgerEntry = { ...entry };
  let changed = false;
  const update = <K extends keyof LedgerEntry>(key: K, value: LedgerEntry[K]) => {
    if (next[key] !== value) {
      next[key] = value;
      changed = true;
    }
  };

  const prevStart = getSessionStartTime(prevSession);
  const nextStart = getSessionStartTime(nextSession);
  const prevEnd = getSessionEndTime(prevSession);
  const nextEnd = getSessionEndTime(nextSession);
  if (instantChanged(prevStart, nextStart) || instantChanged(prevEnd, nextEnd)) {
    if (nextStart) {
      update('startedAt', nextStart);
      const nextDate = new Date(nextStart);
      if (Number.isFinite(nextDate.getTime())) {
        update('settlementDate', getSettlementDay(nextDate, ctx.timeSettings));
      }
    }
    if (nextEnd) update('endedAt', nextEnd);
  }

  const prevLocation = prevSession.location?.trim() || undefined;
  const nextLocation = nextSession.location?.trim() || undefined;
  if (prevLocation !== nextLocation) {
    update('location', nextLocation);
  }

  if (normalizedText(prevSession.note) !== normalizedText(nextSession.note)) {
    const parsed = parseSessionNoteToLedgerFields(nextSession.note);
    update('goal', parsed.goal);
    update('note', parsed.note);
    update('output', parsed.output);
  }

  const prevDungeon = normalizeDungeonRef(prevSession.dungeonId);
  const nextDungeon = normalizeDungeonRef(nextSession.dungeonId);
  if (prevDungeon !== nextDungeon) {
    update('dungeonId', nextDungeon);
    if (nextDungeon) {
      const dungeonName = findDungeonName(nextDungeon, ctx);
      if (dungeonName) update('event', dungeonName);
      const effectiveRef = getEffectiveDungeonTagIds(
        nextDungeon,
        ctx.dungeons,
        ctx.majorDungeons
      )[0];
      if (effectiveRef) {
        const cls = classifyFromTagRef(effectiveRef, ctx);
        update('tagId', cls.tagId);
        update('categoryId', cls.categoryId);
      }
    } else {
      const freeName = nextSession.activityName?.trim();
      if (freeName) update('event', freeName);
    }
  }

  const prevActivity = prevSession.activityName?.trim() || '';
  const nextActivity = nextSession.activityName?.trim() || '';
  if (prevActivity !== nextActivity && !nextDungeon && nextActivity) {
    update('event', nextActivity);
  }

  const prevTagRef = (prevSession.tags || []).find((id) => Boolean(id));
  const nextTagRef = (nextSession.tags || []).find((id) => Boolean(id));
  if (prevTagRef !== nextTagRef) {
    const cls = classifyFromTagRef(nextTagRef, ctx);
    update('tagId', cls.tagId);
    update('categoryId', cls.categoryId);
  }

  return changed ? next : entry;
}

/**
 * Maps a direct Ledger entry edit to linked-session updates. Fields already
 * equal to the session (e.g. Ledger changes that came from updateSession) are
 * omitted so the Ledger sync effect cannot bounce back into a loop.
 */
export function getSessionUpdatesFromLedgerChange(
  prevEntry: LedgerEntry,
  nextEntry: LedgerEntry,
  session: StudySession,
  ctx: SessionLedgerSyncContext
): Partial<StudySession> | null {
  const updates: Partial<StudySession> = {};
  let changed = false;
  const setUpdate = <K extends keyof StudySession>(key: K, value: StudySession[K]) => {
    updates[key] = value;
    changed = true;
  };

  const ledgerTimeChanged =
    instantChanged(prevEntry.startedAt, nextEntry.startedAt) ||
    instantChanged(prevEntry.endedAt, nextEntry.endedAt);
  if (ledgerTimeChanged) {
    const currentStart = getSessionStartTime(session);
    const currentEnd = getSessionEndTime(session);
    if (nextEntry.startedAt && instantChanged(nextEntry.startedAt, currentStart)) {
      setUpdate('startTime', nextEntry.startedAt);
    }
    if (nextEntry.endedAt && instantChanged(nextEntry.endedAt, currentEnd)) {
      setUpdate('endTime', nextEntry.endedAt);
      setUpdate('timestamp', nextEntry.endedAt);
    }
  }

  if (normalizedText(prevEntry.location) !== normalizedText(nextEntry.location)) {
    const desiredLocation = nextEntry.location?.trim() || undefined;
    if (normalizedText(session.location) !== normalizedText(desiredLocation)) {
      setUpdate('location', desiredLocation);
    }
  }

  const prevLedgerNote = buildSessionNoteFromLedgerEntry(prevEntry);
  const nextLedgerNote = buildSessionNoteFromLedgerEntry(nextEntry);
  if (normalizedText(prevLedgerNote) !== normalizedText(nextLedgerNote)) {
    if (normalizedText(session.note) !== normalizedText(nextLedgerNote)) {
      setUpdate('note', nextLedgerNote);
    }
  }

  if (normalizedText(prevEntry.event) !== normalizedText(nextEntry.event)) {
    const nextDungeon = normalizeDungeonRef(nextEntry.dungeonId);
    const dungeonName = findDungeonName(nextDungeon, ctx);
    const nextEvent = nextEntry.event?.trim() || undefined;
    const isDerivedDungeonName = Boolean(dungeonName && nextEvent === dungeonName.trim());
    if (!isDerivedDungeonName && normalizedText(session.activityName) !== normalizedText(nextEvent)) {
      setUpdate('activityName', nextEvent);
    }
  }

  const prevDungeonRef = normalizeDungeonRef(prevEntry.dungeonId);
  const nextDungeonRef = normalizeDungeonRef(nextEntry.dungeonId);
  if ((prevDungeonRef || 'free_study') !== (nextDungeonRef || 'free_study')) {
    const desiredDungeon = nextDungeonRef || 'free_study';
    if ((session.dungeonId || 'free_study') !== desiredDungeon) {
      setUpdate('dungeonId', desiredDungeon);
    }
    const nextEvent = nextEntry.event?.trim() || undefined;
    if (!nextDungeonRef && nextEvent && !normalizedText(session.activityName)) {
      setUpdate('activityName', nextEvent);
    }
  }

  const prevCategory = prevEntry.categoryId ?? null;
  const nextCategory = nextEntry.categoryId ?? null;
  const prevTag = prevEntry.tagId ?? undefined;
  const nextTag = nextEntry.tagId ?? undefined;
  if (prevCategory !== nextCategory || prevTag !== nextTag) {
    const nextRef = nextTag || nextCategory || undefined;
    const currentRef = (session.tags || []).find((id) => Boolean(id));
    if (currentRef !== nextRef) {
      setUpdate('tags', nextRef ? [nextRef] : []);
    }
  }

  return changed ? updates : null;
}

/** Removes Ledger entries linked to any of the deleted session IDs. */
export function removeLinkedLedgerEntries(
  entries: LedgerEntry[] | undefined,
  sessionIds: Set<string>
): LedgerEntry[] | undefined {
  if (!Array.isArray(entries) || sessionIds.size === 0) return entries;
  let removed = false;
  const next = entries.filter((entry) => {
    const linked = entry.linkedSessionId;
    if (linked && sessionIds.has(linked)) {
      removed = true;
      return false;
    }
    return true;
  });
  return removed ? next : entries;
}
