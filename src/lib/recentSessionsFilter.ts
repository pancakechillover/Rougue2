import type { Dungeon, MajorDungeon, StudySession, TimeSettings } from '../types';
import { getSessionEffectiveMinutes, getSessionSettlementDate } from './utils';

export interface RecentSessionFilterCriteria {
  searchTerm: string;
  filterDungeon: string;
  dateRange: { start: string; end: string };
  durationRange: { min: string; max: string };
}

export function hasActiveRecentSessionFilter(criteria: RecentSessionFilterCriteria): boolean {
  return Boolean(
    criteria.searchTerm.trim() !== '' ||
      (criteria.filterDungeon && criteria.filterDungeon !== 'all') ||
      criteria.dateRange.start !== '' ||
      criteria.dateRange.end !== '' ||
      String(criteria.durationRange.min).trim() !== '' ||
      String(criteria.durationRange.max).trim() !== ''
  );
}

/**
 * Resolves the full set of dungeon IDs matched when filtering by `filterDungeon`,
 * including Major Dungeons -> Sub-Dungeons -> nested Sub-Dungeons.
 */
export function resolveMatchingDungeonIds(
  filterDungeon: string,
  dungeons: Dungeon[]
): Set<string> | null {
  if (!filterDungeon || filterDungeon === 'all') return null;
  if (filterDungeon === 'free_study') return new Set(['free_study', '']);

  const matched = new Set<string>([filterDungeon]);
  let added = true;
  while (added) {
    added = false;
    for (const d of dungeons) {
      if (d.parentId && matched.has(d.parentId) && !matched.has(d.id)) {
        matched.add(d.id);
        added = true;
      }
    }
  }
  return matched;
}

export function filterRecentSessionsList({
  sessions,
  criteria,
  dungeons,
  majorDungeons,
  timeSettings,
}: {
  sessions: StudySession[];
  criteria: RecentSessionFilterCriteria;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  timeSettings?: TimeSettings;
}): StudySession[] {
  if (!hasActiveRecentSessionFilter(criteria)) {
    return sessions;
  }

  const q = criteria.searchTerm.trim().toLowerCase();
  const matchedDungeonIds = resolveMatchingDungeonIds(criteria.filterDungeon, dungeons);
  const minMins =
    String(criteria.durationRange.min).trim() !== ''
      ? Number(criteria.durationRange.min)
      : null;
  const maxMins =
    String(criteria.durationRange.max).trim() !== ''
      ? Number(criteria.durationRange.max)
      : null;

  const dungeonById = new Map(dungeons.map((d) => [d.id, d]));
  const majorById = new Map(majorDungeons.map((m) => [m.id, m]));
  const resolveMajorName = (dungeonId?: string): string => {
    if (!dungeonId || dungeonId === 'free_study') return '';
    const directMajor = majorById.get(dungeonId);
    if (directMajor) return directMajor.name;
    let cur = dungeonById.get(dungeonId);
    const visited = new Set<string>();
    while (cur?.parentId && !visited.has(cur.id)) {
      visited.add(cur.id);
      const m = majorById.get(cur.parentId);
      if (m) return m.name;
      cur = dungeonById.get(cur.parentId);
    }
    return '';
  };

  return sessions.filter((session) => {
    const dungeon = dungeonById.get(session.dungeonId);
    const directMajor = !dungeon ? majorById.get(session.dungeonId) : undefined;
    const dungeonName = dungeon?.name || directMajor?.name || 'Free Study';
    const majorName = resolveMajorName(session.dungeonId);

    const matchesSearch =
      q === '' ||
      dungeonName.toLowerCase().includes(q) ||
      majorName.toLowerCase().includes(q) ||
      Boolean(session.activityName?.toLowerCase().includes(q)) ||
      Boolean(session.rewardName?.toLowerCase().includes(q)) ||
      Boolean(session.note?.toLowerCase().includes(q)) ||
      Boolean(session.location?.toLowerCase().includes(q));

    const normDungeonId = session.dungeonId || 'free_study';
    const matchesDungeon = matchedDungeonIds ? matchedDungeonIds.has(normDungeonId) : true;

    let matchesDate = true;
    if (criteria.dateRange.start || criteria.dateRange.end) {
      const sDateStr = getSessionSettlementDate(session, timeSettings);
      if (!sDateStr) {
        matchesDate = false;
      } else {
        if (criteria.dateRange.start && sDateStr < criteria.dateRange.start) {
          matchesDate = false;
        }
        if (criteria.dateRange.end && sDateStr > criteria.dateRange.end) {
          matchesDate = false;
        }
      }
    }

    let matchesDuration = true;
    if ((minMins !== null && !Number.isNaN(minMins)) || (maxMins !== null && !Number.isNaN(maxMins))) {
      const effectiveDuration = getSessionEffectiveMinutes(session);
      if (minMins !== null && !Number.isNaN(minMins)) {
        matchesDuration = matchesDuration && effectiveDuration >= minMins;
      }
      if (maxMins !== null && !Number.isNaN(maxMins)) {
        matchesDuration = matchesDuration && effectiveDuration <= maxMins;
      }
    }

    return matchesSearch && matchesDungeon && matchesDate && matchesDuration;
  });
}

/**
 * Selects sessions to export: exports ONLY filtered sessions when any filter is active,
 * otherwise exports ALL sessions.
 */
export function getSessionsForRecentExport({
  allSessions,
  criteria,
  dungeons,
  majorDungeons,
  timeSettings,
}: {
  allSessions: StudySession[];
  criteria: RecentSessionFilterCriteria;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  timeSettings?: TimeSettings;
}): { sessions: StudySession[]; isFiltered: boolean } {
  const isFiltered = hasActiveRecentSessionFilter(criteria);
  if (!isFiltered) {
    return { sessions: allSessions, isFiltered: false };
  }
  return {
    sessions: filterRecentSessionsList({
      sessions: allSessions,
      criteria,
      dungeons,
      majorDungeons,
      timeSettings,
    }),
    isFiltered: true,
  };
}
