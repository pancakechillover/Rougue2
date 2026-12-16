import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, parseISO, differenceInCalendarDays } from "date-fns";
import type { TodayTodo, Dungeon, MajorDungeon } from "../types";

export function formatDuration(mins: number): string {
  const totalM = Math.round(mins);
  if (totalM <= 0) return '0m';
  const hours = Math.floor(totalM / 60);
  const remainingMins = totalM % 60;
  if (hours === 0) return `${remainingMins}m`;
  if (remainingMins === 0) return `${hours}h`;
  return `${hours}h ${remainingMins}m`;
}

/** 24-hour HH:mm clock formatting (e.g. "09:00", "14:35"). */
export function formatTime24(input: string | number | Date): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return format(d, 'HH:mm');
}

/** 24-hour YYYY-MM-DD HH:mm(:ss) timestamp formatting (e.g. "2026-12-01 09:00"). */
export function formatDateTime24(input: string | number | Date, includeSeconds = false): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return format(d, includeSeconds ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd HH:mm');
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function sortAgendaTodos(
  todoList: TodayTodo[],
  dungeonList: Dungeon[],
  majorList: MajorDungeon[],
  referenceDate: Date
): TodayTodo[] {
  if (todoList.length <= 1) return todoList;

  // Build O(1) Lookup Maps
  const dungeonMap = new Map<string, Dungeon>();
  for (const d of dungeonList) {
    dungeonMap.set(d.id, d);
  }

  const majorMap = new Map<string, MajorDungeon>();
  for (const m of majorList) {
    majorMap.set(m.id, m);
  }

  // Pre-calculate score for each todo in O(N)
  const scoredTodos = todoList.map((todo, index) => {
    const dungeonItem = todo.dungeonId ? dungeonMap.get(todo.dungeonId) : undefined;
    const isDungeonCompleted = dungeonItem?.status === 'completed';
    const isChecked = todo.completed || isDungeonCompleted;

    const parentMajor = dungeonItem?.parentId ? majorMap.get(dungeonItem.parentId) : undefined;
    const effectiveDeadline = dungeonItem?.deadline?.trim() || parentMajor?.deadline?.trim();

    let daysLeft: number | null = null;
    if (effectiveDeadline) {
      try {
        const ddlDate = parseISO(effectiveDeadline);
        daysLeft = differenceInCalendarDays(ddlDate, referenceDate);
      } catch {
        daysLeft = null;
      }
    }

    const isRoutine = Boolean(todo.source === 'routine' || dungeonItem?.isRoutine || parentMajor?.isRoutine);

    let tier = 5;
    let subScore = 0;

    if (daysLeft !== null && daysLeft <= 0) {
      tier = 1; // Overdue or Due Today DDL
      subScore = daysLeft; // Lower (more overdue) comes first
    } else if (todo.source === 'ddl' && (daysLeft === null || daysLeft <= 0)) {
      tier = 1;
      subScore = daysLeft ?? 0;
    } else if (daysLeft !== null && daysLeft > 0) {
      tier = 2; // Unexpired DDL with days remaining
      subScore = daysLeft; // Fewer days remaining comes first
    } else if (todo.source === 'yesterday') {
      tier = 3; // Yesterday unfinished task
      subScore = 0;
    } else if (isRoutine) {
      tier = 4; // Routine task
      subScore = 0;
    } else {
      tier = 5; // General task (manual or regular expedition)
      subScore = 0;
    }

    return {
      todo,
      originalIndex: index,
      isChecked: isChecked ? 1 : 0,
      tier,
      subScore
    };
  });

  scoredTodos.sort((a, b) => {
    // 1. Uncompleted tasks before completed tasks
    if (a.isChecked !== b.isChecked) {
      return a.isChecked - b.isChecked;
    }

    // 2. Tier: 1 (Overdue DDL) -> 2 (Left DDL) -> 3 (Yesterday) -> 4 (Routine) -> 5 (General)
    if (a.tier !== b.tier) {
      return a.tier - b.tier;
    }

    // 3. Sub-score within tier (days left / overdue ranking)
    if (a.subScore !== b.subScore) {
      return a.subScore - b.subScore;
    }

    // 4. Stable sort preserving original relative order
    return a.originalIndex - b.originalIndex;
  });

  return scoredTodos.map(s => s.todo);
}

export const DEFAULT_TIME_SETTINGS = {
  morning: { start: 8, end: 12 },
  afternoon: { start: 14, end: 18 },
  night: { start: 20, end: 24 }
};

/**
 * The hour at which a new day begins.
 *
 * Derived from the peak periods on purpose rather than being a setting of its
 * own: shaping those blocks is how the day boundary gets decided.
 *
 * A crossing night block and a late-morning block can disagree about where the
 * day opens — night 19:00-04:00 alongside morning 08:00-12:00 leaves 04:00-08:00
 * belonging to neither. `getSettlementDay` below checks both, so the day does not
 * turn over until both have let go; that is the later of the two hours, and this
 * function has to report the same one or the labels and the numbers disagree
 * about which day it is.
 */
export function getDayStartHour(timeSettings?: any): number {
  const ts = timeSettings || DEFAULT_TIME_SETTINGS;
  if (ts.night.start > ts.night.end) return Math.max(ts.night.end, ts.morning.start);
  return ts.morning.start;
}

export function getSettlementDay(date: Date, timeSettings?: any): string {
  const ts = timeSettings || DEFAULT_TIME_SETTINGS;
  const hour = date.getHours();
  let baseDate = new Date(date);
  
  if (ts.night.start > ts.night.end && hour < ts.night.end) {
    baseDate.setDate(baseDate.getDate() - 1);
  } else if (hour < ts.morning.start) {
    baseDate.setDate(baseDate.getDate() - 1);
  }
  
  return format(baseDate, 'yyyy-MM-dd');
}

/**
 * Whether `date`'s own calendar date is the settlement day currently running.
 *
 * `date` is read as a settlement label: its year/month/day is already the name
 * of the day being displayed, the way every calendar cell and report row
 * carries it. Comparing that against `getSettlementDay(now)` is what keeps a
 * 01:00 session reading "Today" when the day runs 04:00 to 04:00.
 *
 * Plain `isToday()` cannot do this — it asks "is this the calendar date today",
 * which answers a different question once the day boundary moved.
 */
export function isSettlementToday(date: Date, timeSettings?: any, now: Date = new Date()): boolean {
  if (!date || isNaN(date.getTime())) return false;
  return format(date, 'yyyy-MM-dd') === getSettlementDay(now, timeSettings);
}

/**
 * First instant of the settlement day `date` belongs to.
 * Replaces `startOfDay` wherever a range has to honour the day boundary.
 */
export function getSettlementStart(date: Date, timeSettings?: any): Date {
  const startHour = getDayStartHour(timeSettings);
  const [y, m, d] = getSettlementDay(date, timeSettings).split('-').map(Number);
  return new Date(y, m - 1, d, startHour, 0, 0, 0);
}

/** Last instant of that same settlement day. */
export function getSettlementEnd(date: Date, timeSettings?: any): Date {
  const end = getSettlementStart(date, timeSettings);
  end.setDate(end.getDate() + 1);
  end.setMilliseconds(-1);
  return end;
}

/**
 * Minutes a session actually counts for.
 *
 * Rest minutes never count. This used to be a setting ("Include Rest Time in
 * Tasks"); it was removed in v1.0.0 together with the rest of Time-Based
 * Calculation, so the rule is now fixed: focused minutes only.
 */
export function getSessionEffectiveMinutes(session: any): number {
  let baseDuration = (session.focusDuration !== undefined && session.focusDuration !== null)
    ? session.focusDuration
    : (session.duration || 0);

  if (typeof baseDuration !== 'number' || isNaN(baseDuration)) {
    baseDuration = 0;
  }

  return baseDuration;
}

export function getSessionDistractionCount(distractions: any): number {
  if (!distractions) return 0;
  if (typeof distractions === 'number') return isNaN(distractions) ? 0 : distractions;
  if (Array.isArray(distractions)) return distractions.length;
  if (typeof distractions === 'object') {
    const internal = Number(distractions.internal) || 0;
    const external = Number(distractions.external) || 0;
    const unavoidable = Number(distractions.unavoidable) || 0;
    return internal + external + unavoidable;
  }
  return 0;
}

/**
 * Derive a session's start ISO timestamp from its end time and configured focus
 * duration when an explicit `startTime` was not recorded (legacy saves or
 * backfilled entries). Uses `focusDuration` when present, falling back to
 * `duration`, because the timer completes at the end of the focus block before
 * rest begins.
 */
export function inferSessionStartTime(
  endTimeIso: string,
  focusDuration?: number,
  duration?: number
): string {
  if (!endTimeIso) return '';
  const endMs = new Date(endTimeIso).getTime();
  if (!Number.isFinite(endMs)) return endTimeIso;
  const rawMins =
    focusDuration !== undefined && focusDuration !== null
      ? Number(focusDuration)
      : Number(duration);
  const mins = Number.isFinite(rawMins) && rawMins > 0 ? rawMins : 0;
  if (mins <= 0) return endTimeIso;
  return new Date(endMs - mins * 60_000).toISOString();
}

/** Canonical "when did this session end" reader, falling back to legacy `timestamp`. */
export function getSessionEndTime(session: any): string {
  if (typeof session?.endTime === 'string' && session.endTime) return session.endTime;
  return typeof session?.timestamp === 'string' ? session.timestamp : '';
}

/**
 * Canonical "when did this session start" reader. New sessions carry an
 * explicit `startTime`; pre-migration sessions infer `endTime - focusMinutes`
 * from legacy `timestamp` (which historically held the end time).
 */
export function getSessionStartTime(session: any): string {
  if (typeof session?.startTime === 'string' && session.startTime) return session.startTime;
  const endIso = getSessionEndTime(session);
  return inferSessionStartTime(endIso, session?.focusDuration, session?.duration);
}

/**
 * Backfill `startTime` and `endTime` on a session from a pre-v3 save (which
 * only stored `timestamp`, holding the end time). Idempotent for sessions that
 * already carry both fields.
 */
export function normalizeSessionTimes<T extends Record<string, any>>(session: T): T {
  if (!session || typeof session !== 'object') return session;
  const end =
    typeof session.endTime === 'string' && session.endTime
      ? session.endTime
      : typeof session.timestamp === 'string'
        ? session.timestamp
        : '';
  const start =
    typeof session.startTime === 'string' && session.startTime
      ? session.startTime
      : inferSessionStartTime(end, session.focusDuration, session.duration);
  if (start === session.startTime && end === session.endTime) return session;
  return { ...session, startTime: start, endTime: end };
}

export function getSessionSettlementDate(session: any, timeSettings?: any, timezone?: string): string {
  if (session?.assignedDateStr) {
    return session.assignedDateStr;
  }
  let sessionDate = new Date(getSessionEndTime(session));
  if (timezone) {
    try {
      const str = sessionDate.toLocaleString('en-US', { timeZone: timezone });
      sessionDate = new Date(str);
    } catch (e) {}
  }
  return getSettlementDay(sessionDate, timeSettings);
}

export interface RoutineSchedule {
  isRoutine?: boolean;
  routineType?: 'daily' | 'weekly' | 'monthly';
  isRoutinePaused?: boolean;
  lastRoutineReset?: string;
}

/**
 * Whether a dungeon or major goal is currently paused via its own routine toggle
 * or via any paused routine ancestor in its parent chain.
 */
export function isDungeonRoutinePaused(
  targetId: string | undefined | null,
  allDungeons: { id: string; parentId?: string; isRoutine?: boolean; isRoutinePaused?: boolean }[] = [],
  majorDungeons: { id: string; isRoutine?: boolean; isRoutinePaused?: boolean }[] = []
): boolean {
  if (!targetId) return false;
  const directMajor = majorDungeons.find(m => m.id === targetId);
  if (directMajor) {
    return Boolean(directMajor.isRoutine && directMajor.isRoutinePaused);
  }

  const visited = new Set<string>();
  let currentId: string | undefined = targetId;
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const sub = allDungeons.find(d => d.id === currentId);
    if (sub) {
      if (sub.isRoutine && sub.isRoutinePaused) return true;
      currentId = sub.parentId;
      continue;
    }
    const parentMajor = majorDungeons.find(m => m.id === currentId);
    if (parentMajor && parentMajor.isRoutine && parentMajor.isRoutinePaused) return true;
    break;
  }
  return false;
}

/**
 * Normalised routine reset hour in [0, 23].
 * `night.end` defaults to 24 (midnight) and only represents an after-midnight
 * cutoff when the night block actually crosses midnight (`night.start > night.end`).
 * Using raw 24 (or 23 for a pre-midnight bedtime) shifted logical dates back by a day.
 */
export function getRoutineResetHour(timeSettings?: any): number {
  const night = timeSettings?.night;
  if (!night) return 0;
  const end = Number(night.end ?? 0);
  if (!Number.isFinite(end) || end <= 0 || end >= 24) return 0;
  const start = Number(night.start);
  if (Number.isFinite(start) && start <= end) return 0;
  return Math.floor(end);
}

/**
 * Resolves the routine schedule governing a dungeon: either the dungeon itself
 * or the nearest routine ancestor (sub-dungeon or major dungeon).
 */
export function getEffectiveRoutineSchedule(
  dungeon: { id: string; parentId?: string; isRoutine?: boolean; routineType?: 'daily' | 'weekly' | 'monthly'; lastRoutineReset?: string } | undefined | null,
  allDungeons: { id: string; parentId?: string; isRoutine?: boolean; routineType?: 'daily' | 'weekly' | 'monthly'; lastRoutineReset?: string }[] = [],
  majorDungeons: { id: string; isRoutine?: boolean; routineType?: 'daily' | 'weekly' | 'monthly'; lastRoutineReset?: string }[] = []
): RoutineSchedule | null {
  if (!dungeon) return null;
  if (dungeon.isRoutine) return dungeon;

  const visited = new Set<string>([dungeon.id]);
  let currentParentId = dungeon.parentId;
  while (currentParentId && !visited.has(currentParentId)) {
    visited.add(currentParentId);
    const parentSub = allDungeons.find(d => d.id === currentParentId);
    if (parentSub) {
      if (parentSub.isRoutine) return parentSub;
      currentParentId = parentSub.parentId;
      continue;
    }
    const parentMajor = majorDungeons.find(m => m.id === currentParentId);
    if (parentMajor?.isRoutine) return parentMajor;
    break;
  }
  return null;
}

/**
 * Start of the period a routine's `completedSessions` counter covers.
 *
 * A routine's counter is not a lifetime total: it is zeroed by the sweep in
 * App.tsx once the period that began at `lastRoutineReset` has elapsed, with
 * `getRoutineResetHour(timeSettings)` as the hour the day turns over.
 *
 * Returns null for anything that is not a routine; its counters are lifetime
 * totals with no period to compare against.
 */
export function getRoutinePeriodStart(schedule: RoutineSchedule, resetHour = 0): number | null {
  if (!schedule.isRoutine || !schedule.routineType || !schedule.lastRoutineReset) return null;
  const resetAt = new Date(schedule.lastRoutineReset).getTime();
  if (isNaN(resetAt)) return null;

  const h = Number.isFinite(resetHour) ? ((Math.floor(resetHour) % 24) + 24) % 24 : 0;
  const start = new Date(resetAt);
  // A reset recorded before the boundary belongs to the day that is ending.
  if (start.getHours() < h) start.setDate(start.getDate() - 1);
  if (schedule.routineType === 'monthly') start.setDate(1);
  start.setHours(h, 0, 0, 0);
  return start.getTime();
}

/**
 * Next scheduled reset timestamp for a routine.
 * Uses `new Date(year, month + 1, 1, ...)` for monthly routines so dates on the
 * 29th–31st never overflow and skip February.
 */
export function getNextRoutineResetDate(
  schedule: RoutineSchedule,
  timeSettings?: any
): Date | null {
  const h = getRoutineResetHour(timeSettings);
  const startMs = getRoutinePeriodStart(schedule, h);
  if (startMs === null || !schedule.routineType) return null;

  const next = new Date(startMs);
  if (schedule.routineType === 'daily') {
    next.setDate(next.getDate() + 1);
    next.setHours(h, 0, 0, 0);
    return next;
  }
  if (schedule.routineType === 'weekly') {
    next.setDate(next.getDate() + 7);
    next.setHours(h, 0, 0, 0);
    return next;
  }
  // monthly
  return new Date(next.getFullYear(), next.getMonth() + 1, 1, h, 0, 0, 0);
}

/** Whether `now` has reached or passed the routine's next reset boundary. */
export function shouldRoutineReset(
  schedule: RoutineSchedule,
  now: Date,
  timeSettings?: any
): boolean {
  if (schedule.isRoutinePaused) return false;
  const nextReset = getNextRoutineResetDate(schedule, timeSettings);
  if (!nextReset) return false;
  return now.getTime() >= nextReset.getTime();
}

/** Is this moment inside the period the routine's counter is currently counting? */
export function isInCurrentRoutinePeriod(
  schedule: RoutineSchedule,
  timestamp: string | number | Date,
  resetHour = 0
): boolean {
  const start = getRoutinePeriodStart(schedule, resetHour);
  if (start === null) return true;
  const t = new Date(timestamp).getTime();
  return !isNaN(t) && t >= start;
}

export const getXPForLevel = (lvl: number) => 1000 + Math.floor((lvl - 1) / 10) * 100;

export function getTitleForLevel(level: number): string {
  if (level >= 1 && level < 4) {
    return 'Novice';
  } else if (level >= 4 && level < 16) {
    return 'Veteran';
  } else if (level >= 16 && level < 43) {
    return 'Master';
  } else {
    return 'Grandmaster';
  }
}

export const getDefaultRewardForLevel = (lvl: number) => {
  if (lvl <= 1) return null;
  if (lvl <= 4) return { type: 'talentPoint', amount: 1 };
  if (lvl > 4 && lvl <= 16 && (lvl - 4) % 2 === 0) return { type: 'talentPoint', amount: 1 };
  if (lvl > 16 && lvl <= 43 && (lvl - 16) % 3 === 0) return { type: 'talentPoint', amount: 1 };
  if (lvl > 43 && (lvl - 43) % 5 === 0) return { type: 'talentPoint', amount: 1 };
  return null;
};

export function getDeviceType(): string {
  if (typeof navigator === 'undefined') return 'Unknown';
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'Android';
  if (/iPad|iPhone|iPod/.test(ua)) return 'iOS';
  if (/windows phone/i.test(ua)) return 'Windows Phone';
  if (/Macintosh/i.test(ua)) return 'macOS';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Unknown Device';
}

export function getDescendantDungeonIds(targetId: string, allDungeons: Dungeon[] = []): Set<string> {
  const ids = new Set<string>([targetId]);
  let added = true;
  while (added) {
    added = false;
    for (const d of allDungeons) {
      if (d.parentId && ids.has(d.parentId) && !ids.has(d.id)) {
        ids.add(d.id);
        added = true;
      }
    }
  }
  return ids;
}

export interface TierSegment {
  level: number;
  label: string;
  minutes: number;
  percent: number;
}

export interface DungeonHierarchyStats {
  hasChildren: boolean;
  targetMinutes: number;
  completedMinutes: number;
  totalFocusTime: number;
  directCompletedMinutes: number;
  childrenCompletedMinutes: number;
  isOpenEnded: boolean;
  progressPercent: number;
  directPercent: number;
  childrenPercent: number;
  tierSegments: TierSegment[];
  isAllCompleted: boolean;
}

export function getDungeonLevel(nodeId: string, allDungeons: Dungeon[] = []): number {
  let level = 1;
  let curr = allDungeons.find(d => d.id === nodeId);
  if (!curr) return 0;
  const visited = new Set<string>();
  while (curr && curr.parentId) {
    if (visited.has(curr.id)) break;
    visited.add(curr.id);
    const parent = allDungeons.find(d => d.id === curr.parentId);
    if (!parent) {
      break;
    }
    level++;
    curr = parent;
  }
  return level;
}

export function getTierProgressColor(
  level: number, 
  isCompleted: boolean = false, 
  variant: 'indigo' | 'amber' = 'indigo'
): string {
  if (isCompleted) {
    if (level <= 1) return 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]';
    if (level === 2) return 'bg-emerald-500';
    if (level === 3) return 'bg-emerald-400';
    return 'bg-emerald-400/90';
  }

  if (variant === 'amber') {
    if (level === 0) return 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.4)]';
    if (level === 1) return 'bg-amber-500';
    if (level === 2) return 'bg-amber-400';
    return 'bg-amber-400/90';
  }

  if (level <= 1) return 'bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.4)]';
  if (level === 2) return 'bg-indigo-500';
  if (level === 3) return 'bg-indigo-400';
  return 'bg-indigo-400/90';
}

function collectSubtreeLevelMinutes(
  nodeId: string,
  allDungeons: Dungeon[],
  timePerRoom: number,
  levelMap: Map<number, number>,
  visited: Set<string>
) {
  if (visited.has(nodeId)) return;
  visited.add(nodeId);

  const node = allDungeons.find(d => d.id === nodeId);
  const level = getDungeonLevel(nodeId, allDungeons);
  const directMinutes = getDungeonCompletedMinutes(node, timePerRoom);

  if (directMinutes > 0) {
    levelMap.set(level, (levelMap.get(level) || 0) + directMinutes);
  }

  const children = allDungeons.filter(d => d.parentId === nodeId);
  for (const child of children) {
    collectSubtreeLevelMinutes(child.id, allDungeons, timePerRoom, levelMap, visited);
  }
}

export function getDungeonHierarchyStats(
  targetId: string,
  allDungeons: Dungeon[] = [],
  timePerRoom: number = 25,
  visited: Set<string> = new Set()
): DungeonHierarchyStats {
  if (visited.has(targetId)) {
    return {
      hasChildren: false,
      targetMinutes: 0,
      completedMinutes: 0,
      totalFocusTime: 0,
      directCompletedMinutes: 0,
      childrenCompletedMinutes: 0,
      isOpenEnded: false,
      progressPercent: 0,
      directPercent: 0,
      childrenPercent: 0,
      tierSegments: [],
      isAllCompleted: false,
    };
  }
  visited.add(targetId);

  const directChildren = allDungeons.filter(d => d.parentId === targetId);
  const targetNode = allDungeons.find(d => d.id === targetId);
  const targetLevel = getDungeonLevel(targetId, allDungeons);

  if (directChildren.length === 0) {
    const isOpenEnded = !!targetNode?.isOpenEnded;
    const targetMinutes = getDungeonTargetMinutes(targetNode, timePerRoom);
    const completedMinutes = getDungeonCompletedMinutes(targetNode, timePerRoom);
    const totalFocusTime = completedMinutes;
    const isAllCompleted = targetNode?.status === 'completed' || (!isOpenEnded && targetMinutes > 0 && completedMinutes >= targetMinutes);
    const progressPercent = isAllCompleted
      ? 100
      : isOpenEnded
        ? 0
        : targetMinutes > 0
          ? Math.min(100, Math.max(0, (completedMinutes / targetMinutes) * 100))
          : 0;

    const tierSegments: TierSegment[] = completedMinutes > 0 || isAllCompleted
      ? [{
          level: targetLevel,
          label: targetLevel === 0 ? 'Major' : `Tier ${targetLevel}`,
          minutes: completedMinutes,
          percent: progressPercent,
        }]
      : [];

    return {
      hasChildren: false,
      targetMinutes,
      completedMinutes,
      totalFocusTime,
      directCompletedMinutes: completedMinutes,
      childrenCompletedMinutes: 0,
      isOpenEnded,
      progressPercent,
      directPercent: progressPercent,
      childrenPercent: 0,
      tierSegments,
      isAllCompleted,
    };
  }

  // Parent node with children: calculate recursively from children
  let sumTargetMinutes = 0;
  let sumCompletedMinutes = 0;
  let sumFocusTime = 0;
  let anyChildOpenEnded = false;
  let allChildrenCompleted = true;

  for (const child of directChildren) {
    const childStats = getDungeonHierarchyStats(child.id, allDungeons, timePerRoom, visited);
    sumTargetMinutes += childStats.targetMinutes;
    sumCompletedMinutes += childStats.completedMinutes;
    sumFocusTime += childStats.totalFocusTime;

    if (childStats.isOpenEnded) {
      anyChildOpenEnded = true;
    }
    if (!childStats.isAllCompleted) {
      allChildrenCompleted = false;
    }
  }

  // Direct minutes logged on the parent itself, if any.
  const parentDirectFocusTime = getDungeonCompletedMinutes(targetNode, timePerRoom);

  const totalCompletedMinutes = Math.round(sumCompletedMinutes + parentDirectFocusTime);
  const effectiveFocusTime = Math.round(sumFocusTime + parentDirectFocusTime);

  // If sub-tiers carry no target, fall back to the parent's own target minutes.
  const effectiveTargetMinutes = sumTargetMinutes > 0
    ? sumTargetMinutes
    : getDungeonTargetMinutes(targetNode, timePerRoom);

  // A parent task is open-ended if any of its children is open-ended; the
  // parent itself never carries its own timed/endless state, it mirrors its
  // children.
  const isOpenEnded = anyChildOpenEnded;
  const isAllCompleted = targetNode?.status === 'completed' || (allChildrenCompleted && (!effectiveTargetMinutes || totalCompletedMinutes >= effectiveTargetMinutes));

  let directPercent = 0;
  let childrenPercent = 0;

  if (isAllCompleted) {
    if (totalCompletedMinutes > 0) {
      directPercent = (parentDirectFocusTime / totalCompletedMinutes) * 100;
      childrenPercent = 100 - directPercent;
    } else {
      childrenPercent = 100;
    }
  } else if (!isOpenEnded && effectiveTargetMinutes > 0) {
    directPercent = Math.min(100, Math.max(0, (parentDirectFocusTime / effectiveTargetMinutes) * 100));
    childrenPercent = Math.min(100 - directPercent, Math.max(0, (sumCompletedMinutes / effectiveTargetMinutes) * 100));
  }

  const progressPercent = Math.min(100, directPercent + childrenPercent);

  // Collect level minutes across the whole subtree to generate stacked tier segments
  const levelMinutesMap = new Map<number, number>();
  const subtreeVisited = new Set<string>();
  collectSubtreeLevelMinutes(targetId, allDungeons, timePerRoom, levelMinutesMap, subtreeVisited);

  // Sort by level ascending (Level 0/1 -> Level 2 -> Level 3 -> ...)
  const sortedLevels = Array.from(levelMinutesMap.keys()).sort((a, b) => a - b);
  const tierSegments: TierSegment[] = [];

  let allocatedPercent = 0;
  for (let i = 0; i < sortedLevels.length; i++) {
    const lvl = sortedLevels[i];
    const mins = levelMinutesMap.get(lvl) || 0;
    if (mins <= 0) continue;

    let segPercent = 0;
    if (isAllCompleted) {
      segPercent = totalCompletedMinutes > 0 ? (mins / totalCompletedMinutes) * 100 : (100 / sortedLevels.length);
    } else if (!isOpenEnded && effectiveTargetMinutes > 0) {
      segPercent = (mins / effectiveTargetMinutes) * 100;
    }

    // Ensure total segments percent doesn't exceed progressPercent due to rounding
    if (i === sortedLevels.length - 1 && isAllCompleted) {
      segPercent = Math.max(0, 100 - allocatedPercent);
    } else {
      segPercent = Math.min(progressPercent - allocatedPercent, Math.max(0, segPercent));
    }
    allocatedPercent += segPercent;

    tierSegments.push({
      level: lvl,
      label: lvl === 0 ? 'Major' : `Tier ${lvl}`,
      minutes: mins,
      percent: segPercent,
    });
  }

  return {
    hasChildren: true,
    targetMinutes: effectiveTargetMinutes,
    completedMinutes: totalCompletedMinutes,
    totalFocusTime: effectiveFocusTime,
    directCompletedMinutes: parentDirectFocusTime,
    childrenCompletedMinutes: sumCompletedMinutes,
    isOpenEnded,
    progressPercent,
    directPercent,
    childrenPercent,
    tierSegments,
    isAllCompleted,
  };
}

/**
 * Minutes one old "session" / "room" stood for, when a legacy count has to be
 * turned back into time.
 *
 * This used to be configurable (standard focus + standard rest). The engine no
 * longer thinks in blocks at all — progress, XP and gold are all per-minute —
 * so this constant only exists to convert old data: `completedSessions`,
 * `totalSessions`, an old daily goal of "8 sessions", an old expedition plan
 * measured in sessions. Nothing new is ever written in these units.
 *
 * It is deliberately NOT the length of anything today. For the reward-chest
 * rhythm see `DEFAULT_CHEST_INTERVAL_MINUTES` in `lib/rewardLogic`.
 */
export const LEGACY_MINUTES_PER_SESSION = 25;

/** Default rest length offered by the manual session editors. Never used for maths. */
export const DEFAULT_REST_MINUTES = 5;

/** Focus length offered when a new routine cell is created. Editable per cell. */
export const DEFAULT_FOCUS_MINUTES = 25;

export function getSessionUnitMinutes(_state?: unknown): number {
  return LEGACY_MINUTES_PER_SESSION;
}

/**
 * Target length of a dungeon in minutes.
 *
 * New saves store `targetMinutes` directly. Old saves stored a session count in
 * `totalSessions`, which is converted to minutes here (count × minutes-per-room)
 * so the two never disagree. Open-ended tasks have no target.
 */
export function getDungeonTargetMinutes(
  dungeon: Pick<Dungeon, 'isOpenEnded' | 'targetMinutes' | 'totalSessions'> | null | undefined,
  timePerRoom: number
): number {
  if (!dungeon) return 0;
  if (dungeon.isOpenEnded) return 0;
  if (typeof dungeon.targetMinutes === 'number' && !isNaN(dungeon.targetMinutes)) {
    return Math.round(dungeon.targetMinutes);
  }
  const total = Number(dungeon.totalSessions) || 0;
  return total > 0 ? Math.round(total * timePerRoom) : 0;
}

/**
 * Progress of a dungeon in minutes.
 *
 * New saves store `totalFocusTime` (already minutes). Old saves stored a session
 * count in `completedSessions`, converted to minutes here. This is the single
 * authoritative "how many minutes are done" for a task.
 */
export function getDungeonCompletedMinutes(
  dungeon: Pick<Dungeon, 'totalFocusTime' | 'completedSessions'> | null | undefined,
  timePerRoom: number
): number {
  if (!dungeon) return 0;
  if (typeof dungeon.totalFocusTime === 'number' && !isNaN(dungeon.totalFocusTime)) {
    return Math.round(dungeon.totalFocusTime);
  }
  const done = Number(dungeon.completedSessions) || 0;
  return done > 0 ? Math.round(done * timePerRoom) : 0;
}

export interface DungeonProgress {
  completedMinutes: number;
  /** Zero for open-ended dungeons, which have no target to divide by. */
  targetMinutes: number;
  percent: number;
  isOpenEnded: boolean;
  isComplete: boolean;
}

/**
 * Progress of a dungeon and everything under it, in minutes, from one place.
 *
 * Every surface that shows "150m / 230m" or a progress bar for the active
 * dungeon goes through here so they cannot drift apart again.
 */
export function getDungeonProgress(
  dungeon: Dungeon | null | undefined,
  allDungeons: Dungeon[] = []
): DungeonProgress {
  if (!dungeon) {
    return { completedMinutes: 0, targetMinutes: 0, percent: 0, isOpenEnded: false, isComplete: false };
  }

  const stats = getDungeonHierarchyStats(dungeon.id, allDungeons, getSessionUnitMinutes());
  return {
    completedMinutes: stats.completedMinutes,
    targetMinutes: stats.targetMinutes,
    percent: stats.isAllCompleted ? 100 : Math.min(100, Math.max(0, stats.progressPercent)),
    isOpenEnded: stats.isOpenEnded,
    isComplete: stats.isAllCompleted || dungeon.status === 'completed',
  };
}

/**
 * Stable per-browser identity.
 *
 * Chrome and Edge on the same machine keep completely separate localStorage, so
 * they hold separate saves and must not be treated as one device. The random
 * suffix already guaranteed that, but it told you nothing about which browser
 * you were looking at, and a sync used to overwrite it with the cloud copy
 * (both browsers ended up sharing one code). New codes therefore carry a
 * browser prefix; existing codes are never regenerated, because re-issuing them
 * would make every device look brand new and trigger a conflict modal each time.
 */
export function getBrowserEnvLabel(): string {
  if (typeof navigator === 'undefined') return 'Web';
  const ua = navigator.userAgent;
  if (ua.includes('Edg/')) return 'Edge';
  if (ua.includes('OPR/') || ua.includes('Opera')) return 'Opera';
  if (ua.includes('Firefox/')) return 'Firefox';
  if (ua.includes('Chrome/')) return 'Chrome';
  if (ua.includes('Safari/')) return 'Safari';
  return 'Web';
}

function getBrowserEnvPrefix(): string {
  switch (getBrowserEnvLabel()) {
    case 'Edge': return 'edg';
    case 'Opera': return 'opr';
    case 'Firefox': return 'ffx';
    case 'Chrome': return 'chr';
    case 'Safari': return 'saf';
    default: return 'web';
  }
}

/** Accepts legacy 8-char codes as well as prefixed ones like `edg3f9a2c`. */
const DEVICE_CODE_PATTERN = /^[a-z0-9]{1,12}$/i;

export function getDeviceCode(): string {
  if (typeof localStorage === 'undefined') return 'server';
  const stored = localStorage.getItem('scholars_dungeon_device_code');
  if (stored && DEVICE_CODE_PATTERN.test(stored)) return stored;
  const code = getBrowserEnvPrefix() + Math.random().toString(36).substring(2, 8);
  localStorage.setItem('scholars_dungeon_device_code', code);
  return code;
}

/** Forces a new identity, e.g. after a sync copied another browser's code over. */
export function resetDeviceCode(): string {
  if (typeof localStorage === 'undefined') return 'server';
  const code = getBrowserEnvPrefix() + Math.random().toString(36).substring(2, 8);
  localStorage.setItem('scholars_dungeon_device_code', code);
  return code;
}

/**
 * Re-derive a dungeon's completion state after its target length or its
 * open-ended flag changes.
 *
 * `status` used to be a frozen snapshot: once a dungeon hit its target it stayed
 * "completed" even after the target was raised, so "I need more time" left a
 * green check and a green bar behind. This returns the verdict to write back,
 * and leaves the progress fields untouched — only the flag and the timestamp
 * move.
 *
 * Progress and target are compared in minutes. `timePerRoom` converts the
 * legacy session-count fields when a pre-migration save is still driving the
 * numbers.
 *
 * Returns `{ status, completedAt }` to merge into the dungeon.
 */
export function recomputeDungeonCompletion(
  dungeon: Pick<Dungeon, 'isOpenEnded' | 'targetMinutes' | 'totalFocusTime' | 'totalSessions' | 'completedSessions' | 'status' | 'completedAt'>,
  timePerRoom: number = 25,
  now: Date = new Date()
): { status: Dungeon['status']; completedAt?: string } {
  const isOpen = !!dungeon.isOpenEnded;
  if (isOpen) {
    // Open-ended tasks have no completion state to reach.
    return { status: 'active', completedAt: undefined };
  }

  const target = getDungeonTargetMinutes(dungeon, timePerRoom);
  const done = getDungeonCompletedMinutes(dungeon, timePerRoom);

  if (target > 0 && done >= target) {
    return { status: 'completed', completedAt: dungeon.completedAt || now.toISOString() };
  }
  return { status: 'active', completedAt: undefined };
}

