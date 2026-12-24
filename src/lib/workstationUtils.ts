import { parseISO, isValid, differenceInMinutes, differenceInSeconds } from 'date-fns';
import {
  ActiveWorkstationSession,
  AppState,
  Dungeon,
  MajorDungeon,
  StudySession,
  TimeBreakdownIntervalEdit,
  WorkstationInterval,
} from '../types';
import { getSettlementDay, getSessionStartTime, getSessionEndTime } from './utils';

export const DEFAULT_WORKSTATION_LOCATIONS = [
  'Home',
  'Lab',
  'Library'
] as const;

export const MAX_WORKSTATION_SESSION_MINUTES = 240; // 4 hours default maximum single session
export const MAX_WORKSTATION_SESSION_MS = MAX_WORKSTATION_SESSION_MINUTES * 60 * 1000;
/** Default ±1 hour snap window for auto-aligning workstation check-in/out with focus sessions. */
export const WORKSTATION_SNAP_WINDOW_MINUTES = 60;
export const WORKSTATION_SNAP_WINDOW_MS = WORKSTATION_SNAP_WINDOW_MINUTES * 60 * 1000;

/**
 * Returns the configured maximum workstation session minutes (defaults to 240 = 4 hours).
 */
export function getMaxWorkstationSessionMinutes(state?: Partial<AppState> | null): number {
  const configured = state?.workstationMaxSessionMinutes;
  if (typeof configured === 'number' && configured >= 30 && configured <= 1440) {
    return configured;
  }
  return MAX_WORKSTATION_SESSION_MINUTES;
}

/**
 * Returns the configured workstation locations for the user or default 3 locations.
 */
export function getWorkstationLocations(state: AppState): string[] {
  if (state.workstationLocations && state.workstationLocations.length > 0) {
    return state.workstationLocations;
  }
  return [...DEFAULT_WORKSTATION_LOCATIONS];
}

/**
 * Calculates total workstation minutes for a given date, including any active ongoing session.
 */
export function getWorkstationTotalMinutes(
  dateStr: string,
  state: AppState,
  now: Date = new Date()
): number {
  const intervals = state.workstationLogs?.[dateStr] || [];
  let totalMins = 0;

  for (const interval of intervals) {
    if (typeof interval.durationMinutes === 'number' && interval.durationMinutes > 0) {
      totalMins += interval.durationMinutes;
    } else if (interval.startTime && interval.endTime) {
      const start = parseISO(interval.startTime);
      const end = parseISO(interval.endTime);
      if (isValid(start) && isValid(end)) {
        totalMins += Math.max(0, differenceInMinutes(end, start));
      }
    }
  }

  // Include active session if it belongs to this date
  const active = state.activeWorkstationSession;
  if (active && active.startTime) {
    const activeStart = parseISO(active.startTime);
    if (isValid(activeStart)) {
      const activeDateStr = getSettlementDay(activeStart, state.timeSettings);
      if (activeDateStr === dateStr) {
        const maxMins = getMaxWorkstationSessionMinutes(state);
        const activeMins = Math.min(maxMins, Math.max(0, differenceInMinutes(now, activeStart)));
        totalMins += activeMins;
      }
    }
  }

  return totalMins;
}

/**
 * Retrieves the count of workstation intervals for a given date.
 */
export function getWorkstationIntervalCount(
  dateStr: string,
  state: AppState
): number {
  const intervals = state.workstationLogs?.[dateStr] || [];
  let count = intervals.length;

  const active = state.activeWorkstationSession;
  if (active && active.startTime) {
    const activeStart = parseISO(active.startTime);
    if (isValid(activeStart)) {
      const activeDateStr = getSettlementDay(activeStart, state.timeSettings);
      if (activeDateStr === dateStr) {
        count += 1;
      }
    }
  }

  return count;
}

export interface EffectiveTargetFocusResult {
  targetMinutes: number;
  targetHours: number;
  source: 'workstation' | 'goal' | 'manual';
  workstationMinutes: number;
  intervalCount: number;
  fallbackGoalMinutes: number;
  conversionRate: number;
}

/**
 * Calculates the effective target focus minutes for efficiency rating.
 * Prioritizes workstation presence time when available; smoothly falls back to daily pomodoro goal.
 */
export function getEffectiveTargetFocusMinutes(
  dateStr: string,
  state: AppState,
  effectiveFocusMinutes: number = 0,
  now: Date = new Date()
): EffectiveTargetFocusResult {
  const workstationMinutes = getWorkstationTotalMinutes(dateStr, state, now);
  const intervalCount = getWorkstationIntervalCount(dateStr, state);
  const conversionRate = workstationMinutes > 0 
    ? Math.min(100, Math.round((effectiveFocusMinutes / workstationMinutes) * 100))
    : 0;

  // Derive daily pomodoro goal fallback
  const parsedDate = parseISO(dateStr);
  const day = isValid(parsedDate) ? parsedDate.getDay() : new Date().getDay();
  const dailyGoalCount = (state.useSameDailyProgressGoalEveryDay ?? true)
    ? (state.dailyProgressGoal ?? 200)
    : (state.dailyProgressGoalConfig?.[day] ?? 200);

  // The daily goal is expressed directly in minutes now, so no unit conversion.
  const fallbackGoalMinutes = Math.max(1, dailyGoalCount);

  const mode = state.efficiencyRatingConfig?.targetTimeMode || 'workstation';

  if (mode === 'daily_goal') {
    const targetMins = Math.max(fallbackGoalMinutes, effectiveFocusMinutes, 1);
    return {
      targetMinutes: targetMins,
      targetHours: Number((targetMins / 60).toFixed(2)),
      source: 'goal',
      workstationMinutes,
      intervalCount,
      fallbackGoalMinutes,
      conversionRate
    };
  }

  // Workstation mode (default)
  if (workstationMinutes > 0) {
    const targetMins = Math.max(workstationMinutes, effectiveFocusMinutes, 1);
    return {
      targetMinutes: targetMins,
      targetHours: Number((targetMins / 60).toFixed(2)),
      source: 'workstation',
      workstationMinutes,
      intervalCount,
      fallbackGoalMinutes,
      conversionRate
    };
  }

  // Fallback to daily goal if no workstation check-in today
  const targetMins = Math.max(fallbackGoalMinutes, effectiveFocusMinutes, 1);
  return {
    targetMinutes: targetMins,
    targetHours: Number((targetMins / 60).toFixed(2)),
    source: 'goal',
    workstationMinutes: 0,
    intervalCount: 0,
    fallbackGoalMinutes,
    conversionRate: 0
  };
}

/**
 * Helper to compute elapsed time string (e.g. "02h 15m 30s" or "02:15:30") from ISO start time.
 */
export function getActiveSessionDurationFormatted(
  startTimeISO: string,
  now: Date = new Date(),
  maxMinutes: number = MAX_WORKSTATION_SESSION_MINUTES
): { hours: number; minutes: number; seconds: number; textShort: string; textClock: string } {
  const start = parseISO(startTimeISO);
  if (!isValid(start)) {
    return { hours: 0, minutes: 0, seconds: 0, textShort: '0m', textClock: '00:00:00' };
  }

  const totalSecs = Math.min(
    maxMinutes * 60,
    Math.max(0, differenceInSeconds(now, start))
  );
  const hours = Math.floor(totalSecs / 3600);
  const minutes = Math.floor((totalSecs % 3600) / 60);
  const seconds = totalSecs % 60;

  const pad = (n: number) => n.toString().padStart(2, '0');
  const textClock = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;

  let textShort = '';
  if (hours > 0) {
    textShort = `${hours}h ${minutes}m`;
  } else {
    textShort = `${minutes}m ${seconds}s`;
  }

  return { hours, minutes, seconds, textShort, textClock };
}

/**
 * Resolves the inherited default location from ancestor sub-dungeons / major dungeon.
 */
export function getInheritedDungeonLocation(
  parentId: string | undefined,
  dungeons: Pick<Dungeon, 'id' | 'parentId' | 'defaultLocation'>[] = [],
  majorDungeons: Pick<MajorDungeon, 'id' | 'defaultLocation'>[] = []
): string | undefined {
  const visited = new Set<string>();
  let cur = parentId;
  while (cur && !visited.has(cur)) {
    visited.add(cur);
    const parentSub = dungeons.find((d) => d.id === cur);
    if (parentSub) {
      const loc = parentSub.defaultLocation?.trim();
      if (loc) return loc;
      cur = parentSub.parentId;
      continue;
    }
    const parentMajor = majorDungeons.find((m) => m.id === cur);
    if (parentMajor) {
      const loc = parentMajor.defaultLocation?.trim();
      if (loc) return loc;
    }
    break;
  }
  return undefined;
}

/**
 * Resolves the effective bound location for a dungeon or major dungeon:
 * own `defaultLocation` first, then inherited from ancestors.
 */
export function getEffectiveDungeonLocation(
  dungeonId: string | null | undefined,
  dungeons: Pick<Dungeon, 'id' | 'parentId' | 'defaultLocation'>[] = [],
  majorDungeons: Pick<MajorDungeon, 'id' | 'defaultLocation'>[] = []
): string | undefined {
  if (!dungeonId || dungeonId === 'free_study') return undefined;
  const sub = dungeons.find((d) => d.id === dungeonId);
  if (sub) {
    const own = sub.defaultLocation?.trim();
    if (own) return own;
    return getInheritedDungeonLocation(sub.parentId, dungeons, majorDungeons);
  }
  const major = majorDungeons.find((m) => m.id === dungeonId);
  return major?.defaultLocation?.trim() || undefined;
}

export interface SnapStartResult {
  startTime: Date;
  snappedFrom: 'timer' | 'session' | 'now';
  /** Unlocated sessions covered by the snapped start that should receive the check-in location. */
  snappedSessionIds: string[];
}

/**
 * Computes the check-in start time when a user punches in, snapping backward up to `snapWindowMs` (±1h):
 * 1. If a focus timer is currently running and started within `snapWindowMs`, snap to timer start.
 * 2. Otherwise, if recent same-day unlocated (or same-location) sessions started within `snapWindowMs`
 *    after the last completed workstation interval, snap to their earliest start.
 */
export function resolveWorkstationSnapStart({
  now = new Date(),
  runStartTimeMs,
  history = [],
  workstationLogs,
  location,
  timeSettings,
  snapWindowMs = WORKSTATION_SNAP_WINDOW_MS,
}: {
  now?: Date;
  runStartTimeMs?: number | null;
  history?: StudySession[];
  workstationLogs?: Record<string, WorkstationInterval[]>;
  location?: string;
  timeSettings?: AppState['timeSettings'];
  snapWindowMs?: number;
}): SnapStartResult {
  const nowMs = now.getTime();
  const targetLoc = location?.trim() || '';
  const todayStr = getSettlementDay(now, timeSettings);

  // Never snap earlier than the end of the latest completed workstation interval today
  let minAllowedMs = nowMs - snapWindowMs;
  const todayLogs = workstationLogs?.[todayStr] || [];
  for (const iv of todayLogs) {
    if (!iv.endTime) continue;
    const endMs = new Date(iv.endTime).getTime();
    if (Number.isFinite(endMs) && endMs <= nowMs && endMs > minAllowedMs) {
      minAllowedMs = endMs;
    }
  }

  // 1. Active running timer within snap window
  if (
    typeof runStartTimeMs === 'number' &&
    Number.isFinite(runStartTimeMs) &&
    runStartTimeMs <= nowMs &&
    nowMs - runStartTimeMs <= snapWindowMs
  ) {
    const clampedStart = Math.max(runStartTimeMs, minAllowedMs);
    if (clampedStart < nowMs) {
      return {
        startTime: new Date(clampedStart),
        snappedFrom: 'timer',
        snappedSessionIds: [],
      };
    }
  }

  // 2. Recent completed sessions within snap window (unlocated or matching location)
  const candidates = history
    .map((s) => {
      const startIso = getSessionStartTime(s);
      const endIso = getSessionEndTime(s);
      const startMs = startIso ? new Date(startIso).getTime() : NaN;
      const endMs = endIso ? new Date(endIso).getTime() : NaN;
      return { session: s, startMs, endMs };
    })
    .filter(({ session, startMs, endMs }) => {
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
      if (startMs < minAllowedMs || startMs > nowMs) return false;
      if (endMs > nowMs + snapWindowMs) return false;
      const sLoc = session.location?.trim();
      if (sLoc && targetLoc && sLoc !== targetLoc) return false;
      return true;
    })
    .sort((a, b) => a.startMs - b.startMs);

  if (candidates.length > 0) {
    const earliest = candidates[0].startMs;
    const unlocatedIds = candidates
      .filter(({ session }) => !session.location?.trim())
      .map(({ session }) => session.id);
    return {
      startTime: new Date(earliest),
      snappedFrom: 'session',
      snappedSessionIds: unlocatedIds,
    };
  }

  return {
    startTime: now,
    snappedFrom: 'now',
    snappedSessionIds: [],
  };
}

export interface SnapEndResult {
  snapped: boolean;
  endTime: Date;
  durationMinutes: number;
  lastSessionEndMs: number | null;
}

/**
 * Finds the last focus session belonging to `activeSession` (matching location or unlocated,
 * ending after `activeSession.startTime` and within `now + snapWindowMs`) and computes a
 * snapped checkout end time.
 *
 * - `mode: 'manual'` snaps only if `|now - lastSessionEnd| <= snapWindowMs` (±1h).
 * - `mode: 'auto'` (forgotten check-out) snaps to `lastSessionEnd` whenever any matching
 *   session occurred during the check-in.
 */
export function resolveWorkstationSnapEnd({
  activeSession,
  history = [],
  now = new Date(),
  snapWindowMs = WORKSTATION_SNAP_WINDOW_MS,
  mode = 'manual',
}: {
  activeSession: ActiveWorkstationSession;
  history?: StudySession[];
  now?: Date;
  snapWindowMs?: number;
  mode?: 'manual' | 'auto';
}): SnapEndResult {
  const activeStart = parseISO(activeSession.startTime);
  const startMs = isValid(activeStart) ? activeStart.getTime() : now.getTime();
  const nowMs = now.getTime();
  const activeLoc = activeSession.location?.trim() || '';

  let latestEndMs: number | null = null;
  for (const s of history) {
    const endIso = getSessionEndTime(s);
    const startIso = getSessionStartTime(s);
    const sEndMs = endIso ? new Date(endIso).getTime() : NaN;
    const sStartMs = startIso ? new Date(startIso).getTime() : sEndMs;
    if (!Number.isFinite(sEndMs)) continue;

    // Must belong to this check-in window (allow ±1h overlap tolerance at start, and end > start)
    if (sEndMs <= startMs) continue;
    if (sEndMs > nowMs + snapWindowMs) continue;
    if (Number.isFinite(sStartMs) && sStartMs < startMs - snapWindowMs) continue;

    const sLoc = s.location?.trim();
    if (sLoc && activeLoc && sLoc !== activeLoc) continue;

    if (latestEndMs === null || sEndMs > latestEndMs) {
      latestEndMs = sEndMs;
    }
  }

  if (latestEndMs !== null) {
    const withinWindow = Math.abs(nowMs - latestEndMs) <= snapWindowMs;
    if (mode === 'auto' || withinWindow) {
      return {
        snapped: true,
        endTime: new Date(latestEndMs),
        durationMinutes: Math.max(1, Math.round((latestEndMs - startMs) / 60_000)),
        lastSessionEndMs: latestEndMs,
      };
    }
  }

  return {
    snapped: false,
    endTime: now,
    durationMinutes: Math.max(1, Math.round((nowMs - startMs) / 60_000)),
    lastSessionEndMs: latestEndMs,
  };
}

export interface ForgottenCheckoutDecision {
  reason: 'idle_after_session' | 'max_duration' | 'new_settlement_day';
  endTime: Date;
  durationMinutes: number;
  snappedToLastSession: boolean;
}

/**
 * Determines whether an active workstation check-in appears forgotten and should be auto-closed.
 * Never triggers idle auto-close while a focus timer is actively running.
 */
export function evaluateForgottenWorkstationCheckout({
  activeSession,
  history = [],
  isTimerRunning = false,
  now = new Date(),
  maxSessionMinutes = MAX_WORKSTATION_SESSION_MINUTES,
  timeSettings,
  snapWindowMs = WORKSTATION_SNAP_WINDOW_MS,
}: {
  activeSession: ActiveWorkstationSession | null | undefined;
  history?: StudySession[];
  isTimerRunning?: boolean;
  now?: Date;
  maxSessionMinutes?: number;
  timeSettings?: AppState['timeSettings'];
  snapWindowMs?: number;
}): ForgottenCheckoutDecision | null {
  if (!activeSession?.startTime) return null;
  const start = parseISO(activeSession.startTime);
  if (!isValid(start)) return null;

  const startMs = start.getTime();
  const nowMs = now.getTime();
  const maxSessionMs = maxSessionMinutes * 60_000;
  const elapsedMs = nowMs - startMs;

  const autoSnap = resolveWorkstationSnapEnd({
    activeSession,
    history,
    now,
    snapWindowMs,
    mode: 'auto',
  });

  // 1. Crossed into a new settlement day while still checked in (and no live timer)
  if (
    !isTimerRunning &&
    elapsedMs >= snapWindowMs &&
    getSettlementDay(start, timeSettings) !== getSettlementDay(now, timeSettings)
  ) {
    if (autoSnap.snapped) {
      return {
        reason: 'new_settlement_day',
        endTime: autoSnap.endTime,
        durationMinutes: autoSnap.durationMinutes,
        snappedToLastSession: true,
      };
    }
    const cappedEndMs = Math.min(nowMs, startMs + maxSessionMs);
    return {
      reason: 'new_settlement_day',
      endTime: new Date(cappedEndMs),
      durationMinutes: Math.max(1, Math.round((cappedEndMs - startMs) / 60_000)),
      snappedToLastSession: false,
    };
  }

  // 2. Idle > 1h after the last focus session ended (and no timer currently running)
  if (
    !isTimerRunning &&
    autoSnap.snapped &&
    autoSnap.lastSessionEndMs !== null &&
    nowMs - autoSnap.lastSessionEndMs >= snapWindowMs
  ) {
    return {
      reason: 'idle_after_session',
      endTime: autoSnap.endTime,
      durationMinutes: autoSnap.durationMinutes,
      snappedToLastSession: true,
    };
  }

  // 3. Exceeded configured safety cap (e.g. 4 hours)
  if (elapsedMs >= maxSessionMs) {
    if (autoSnap.snapped) {
      return {
        reason: 'max_duration',
        endTime: autoSnap.endTime,
        durationMinutes: autoSnap.durationMinutes,
        snappedToLastSession: true,
      };
    }
    return {
      reason: 'max_duration',
      endTime: new Date(startMs + maxSessionMs),
      durationMinutes: maxSessionMinutes,
      snappedToLastSession: false,
    };
  }

  return null;
}

export interface LocationReferenceCounts {
  sessions: number;
  intervals: number;
  edits: number;
  activeSession: number;
  lastSession: number;
}

export interface LocationMergeResult {
  state: AppState;
  counts: LocationReferenceCounts;
}

const emptyLocationCounts = (): LocationReferenceCounts => ({
  sessions: 0,
  intervals: 0,
  edits: 0,
  activeSession: 0,
  lastSession: 0,
});

const matchesLocation = (value: unknown, source: string): boolean =>
  typeof value === 'string' && value.trim() === source;

export function countWorkstationLocationReferences(
  state: Partial<AppState>,
  sourceRaw: string
): LocationReferenceCounts {
  const source = sourceRaw.trim();
  const counts = emptyLocationCounts();
  if (!source) return counts;

  for (const session of state.history || []) {
    if (matchesLocation(session.location, source)) counts.sessions += 1;
  }
  for (const list of Object.values(state.workstationLogs || {})) {
    for (const interval of list || []) {
      if (matchesLocation(interval?.location, source)) counts.intervals += 1;
    }
  }
  for (const day of Object.values(state.timeBreakdownIntervalEdits || {})) {
    for (const edit of Object.values(day || {})) {
      if (matchesLocation(edit?.location, source)) counts.edits += 1;
    }
  }
  if (matchesLocation(state.activeWorkstationSession?.location, source)) {
    counts.activeSession = 1;
  }
  if (matchesLocation(state.lastSessionLocation, source)) {
    counts.lastSession = 1;
  }
  return counts;
}

/**
 * Merges `sourceRaw` into `targetRaw` across every location reference in state:
 * configured locations/icons, focus history, manual check-in intervals, Time
 * Breakdown interval edits, active check-in and the last-used location.
 * The target keeps its name/icon/order; the source is removed.
 */
export function mergeWorkstationLocations(
  state: AppState,
  sourceRaw: string,
  targetRaw: string
): LocationMergeResult {
  const source = sourceRaw.trim();
  const target = targetRaw.trim();
  if (!source || !target || source === target) {
    return { state, counts: emptyLocationCounts() };
  }

  const prevLocations = getWorkstationLocations(state);
  const sourceIndex = prevLocations.findIndex((loc) => loc.trim() === source);
  const nextLocations: string[] = [];
  let hasTarget = false;
  for (const loc of prevLocations) {
    const trimmed = loc.trim();
    if (trimmed === source) continue;
    if (trimmed === target) hasTarget = true;
    nextLocations.push(loc);
  }
  if (!hasTarget) {
    if (sourceIndex >= 0) {
      nextLocations.splice(Math.min(sourceIndex, nextLocations.length), 0, target);
    } else {
      nextLocations.push(target);
    }
  }

  const prevIcons = state.workstationLocationIcons || {};
  const nextIcons: Record<string, string> = {};
  let iconsChanged = false;
  for (const [key, icon] of Object.entries(prevIcons)) {
    if (key.trim() === source) {
      iconsChanged = true;
      continue;
    }
    nextIcons[key] = icon;
  }

  const counts = emptyLocationCounts();
  const nextHistory = (state.history || []).map((session) => {
    if (!matchesLocation(session.location, source)) return session;
    counts.sessions += 1;
    return { ...session, location: target };
  });

  const prevLogs = state.workstationLogs;
  const nextLogs: Record<string, WorkstationInterval[]> | undefined = prevLogs
    ? Object.fromEntries(
        Object.entries(prevLogs).map(([dateStr, list]) => [
          dateStr,
          (list || []).map((interval) => {
            if (!matchesLocation(interval.location, source)) return interval;
            counts.intervals += 1;
            return { ...interval, location: target };
          }),
        ])
      )
    : undefined;

  const prevEdits = state.timeBreakdownIntervalEdits;
  const nextEdits: Record<string, Record<string, TimeBreakdownIntervalEdit>> | undefined =
    prevEdits
      ? Object.fromEntries(
          Object.entries(prevEdits).map(([dateStr, dayMap]) => {
            const rewritten: Record<string, TimeBreakdownIntervalEdit> = {};
            for (const [blockId, edit] of Object.entries(dayMap || {})) {
              if (edit && matchesLocation(edit.location, source)) {
                counts.edits += 1;
                rewritten[blockId] = { ...edit, location: target };
              } else {
                rewritten[blockId] = edit;
              }
            }
            return [dateStr, rewritten];
          })
        )
      : undefined;

  const active = state.activeWorkstationSession;
  const activeMatched = Boolean(active && matchesLocation(active.location, source));
  if (activeMatched) counts.activeSession = 1;
  const nextActive = activeMatched && active ? { ...active, location: target } : active;

  const lastMatched = matchesLocation(state.lastSessionLocation, source);
  if (lastMatched) counts.lastSession = 1;

  const nextState: AppState = {
    ...state,
    workstationLocations: nextLocations,
    workstationLocationIcons: iconsChanged ? nextIcons : prevIcons,
    history: counts.sessions > 0 ? nextHistory : state.history,
    workstationLogs: counts.intervals > 0 ? nextLogs : state.workstationLogs,
    timeBreakdownIntervalEdits: counts.edits > 0 ? nextEdits : state.timeBreakdownIntervalEdits,
    activeWorkstationSession: activeMatched ? nextActive : state.activeWorkstationSession,
    lastSessionLocation: lastMatched ? target : state.lastSessionLocation,
    lastUpdated: new Date().toISOString(),
  };

  return { state: nextState, counts };
}
