import { differenceInMinutes, format, isValid, parseISO, subDays } from 'date-fns';
import type {
  AppState,
  Dungeon,
  MajorDungeon,
  StudySession,
  Tag,
  WorkstationInterval,
} from '../types';
import {
  getDayStartHour,
  getSessionDistractionCount,
  getSessionEffectiveMinutes,
  getSessionEndTime,
  getSessionSettlementDate,
  getSessionStartTime,
  getSettlementDay,
} from './utils';
import { getSessionEffectiveTagIds, TAG_COLOR_STYLES } from './tags';
import {
  getMaxWorkstationSessionMinutes,
  getWorkstationLocations,
} from './workstationUtils';
import { resolveLocationHex } from '../components/workstation/LocationIcon';

export const UNTAGGED_ID = '__untagged__';
export const UNTAGGED_HEX = '#64748b';
export const DEFAULT_MERGE_GAP_MINS = 30;
export const MERGE_GAP_OPTIONS = [15, 30, 45, 60] as const;
export type MergeGapOption = (typeof MERGE_GAP_OPTIONS)[number];
export type TimeBreakdownRange = 'day' | '7d' | '30d' | 'all';

// ==================== PURE SVG GEOMETRY ====================

export function polar(cx: number, cy: number, r: number, deg: number): { x: number; y: number } {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

/**
 * Rounded annular sector SVG path matching the v3 prototype.
 * Supports full 360-deg rings (returns an evenodd circle pair) as well as partial arcs.
 */
export function roundedAnnularSector(
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  startDeg: number,
  endDeg: number,
  maxR = 6
): string {
  const span = endDeg - startDeg;
  if (span <= 0.1) return '';
  if (span >= 359.5) {
    return (
      `M ${cx - r1} ${cy} A ${r1} ${r1} 0 1 0 ${cx + r1} ${cy} A ${r1} ${r1} 0 1 0 ${cx - r1} ${cy} Z ` +
      `M ${cx - r0} ${cy} A ${r0} ${r0} 0 1 1 ${cx + r0} ${cy} A ${r0} ${r0} 0 1 1 ${cx - r0} ${cy} Z`
    );
  }
  const rad = (d: number) => ((d - 90) * Math.PI) / 180;
  const pt = (r: number, a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const a0 = rad(startDeg);
  const a1 = rad(endDeg);
  const delta = a1 - a0;
  const thick = r1 - r0;
  const cr = Math.min(maxR, thick * 0.44, (r0 * delta) * 0.42);
  if (cr < 0.8) {
    const [x1, y1] = pt(r1, a0);
    const [x2, y2] = pt(r1, a1);
    const [x3, y3] = pt(r0, a1);
    const [x4, y4] = pt(r0, a0);
    const lg = span > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${r1} ${r1} 0 ${lg} 1 ${x2} ${y2} L ${x3} ${y3} A ${r0} ${r0} 0 ${lg} 0 ${x4} ${y4} Z`;
  }
  const da1 = Math.asin(Math.min(0.95, cr / (r1 - cr)));
  const da0 = Math.asin(Math.min(0.95, cr / (r0 + cr)));
  const [oS_x, oS_y] = pt(r1, a0 + da1);
  const [oE_x, oE_y] = pt(r1, a1 - da1);
  const [rE1_x, rE1_y] = pt(r1 - cr, a1);
  const [rE0_x, rE0_y] = pt(r0 + cr, a1);
  const [iE_x, iE_y] = pt(r0, a1 - da0);
  const [iS_x, iS_y] = pt(r0, a0 + da0);
  const [rS0_x, rS0_y] = pt(r0 + cr, a0);
  const [rS1_x, rS1_y] = pt(r1 - cr, a0);
  const lgOuter = a1 - da1 - (a0 + da1) > Math.PI ? 1 : 0;
  const lgInner = a1 - da0 - (a0 + da0) > Math.PI ? 1 : 0;
  return [
    `M ${oS_x.toFixed(2)} ${oS_y.toFixed(2)}`,
    `A ${r1} ${r1} 0 ${lgOuter} 1 ${oE_x.toFixed(2)} ${oE_y.toFixed(2)}`,
    `A ${cr} ${cr} 0 0 1 ${rE1_x.toFixed(2)} ${rE1_y.toFixed(2)}`,
    `L ${rE0_x.toFixed(2)} ${rE0_y.toFixed(2)}`,
    `A ${cr} ${cr} 0 0 1 ${iE_x.toFixed(2)} ${iE_y.toFixed(2)}`,
    `A ${r0} ${r0} 0 ${lgInner} 0 ${iS_x.toFixed(2)} ${iS_y.toFixed(2)}`,
    `A ${cr} ${cr} 0 0 1 ${rS0_x.toFixed(2)} ${rS0_y.toFixed(2)}`,
    `L ${rS1_x.toFixed(2)} ${rS1_y.toFixed(2)}`,
    `A ${cr} ${cr} 0 0 1 ${oS_x.toFixed(2)} ${oS_y.toFixed(2)} Z`,
  ].join(' ');
}

export function describeStrokeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const diff = Math.max(1.5, Math.min(359.2, endDeg - startDeg));
  const s = polar(cx, cy, r, startDeg);
  const e = polar(cx, cy, r, startDeg + diff);
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${diff > 180 ? 1 : 0} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

// ==================== TIME FORMATTING & PARSING ====================

export function formatMinutesHHMM(mins: number): string {
  const normalized = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseTime24(str: string): number | null {
  const s = (str || '').trim();
  let h: number;
  let m: number;
  if (/^\d{1,2}:\d{1,2}$/.test(s)) {
    const parts = s.split(':').map(Number);
    h = parts[0];
    m = parts[1];
  } else if (/^\d{3,4}$/.test(s)) {
    const pad = s.padStart(4, '0');
    h = Number(pad.slice(0, 2));
    m = Number(pad.slice(2, 4));
  } else {
    return null;
  }
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function formatDurationPlain(mins: number): string {
  const total = Math.max(0, Math.round(mins));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (total <= 0) return '0m';
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function toTimezoneDate(isoOrDate: string | Date, timezone?: string): Date | null {
  const base = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (!base || Number.isNaN(base.getTime())) return null;
  if (!timezone) return base;
  try {
    const str = base.toLocaleString('en-US', { timeZone: timezone });
    const converted = new Date(str);
    return Number.isNaN(converted.getTime()) ? base : converted;
  } catch {
    return base;
  }
}

export function getClockMinutes(isoOrDate: string | Date, timezone?: string): number | null {
  const d = toTimezoneDate(isoOrDate, timezone);
  if (!d) return null;
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * Maps a 0..1439 clock minute into a linear timeline starting at `dayStartHour * 60`
 * so post-midnight sessions belonging to the previous settlement day sort after 23:59.
 */
export function toSettlementSortMin(clockMin: number, dayStartHour: number): number {
  const norm = ((clockMin % 1440) + 1440) % 1440;
  const boundary = dayStartHour * 60;
  return norm < boundary ? norm + 1440 : norm;
}

// ==================== LOCATION RESOLUTION ====================

/**
 * Returns the active location for new focus sessions, only when explicitly known:
 * 1. Active workstation check-in location (highest priority)
 * 2. Selected task/routine bound `defaultLocation`
 * 3. Last location explicitly picked on the timer pill / check-in (same settlement day only)
 * 4. `undefined` when the user has not chosen a location (never silently fabricates "Home")
 */
export function getEffectiveTimerLocation(
  state: Pick<
    AppState,
    | 'activeWorkstationSession'
    | 'lastSessionLocation'
    | 'lastSessionLocationAt'
    | 'workstationLocations'
    | 'timeSettings'
  >,
  taskBoundLocation?: string,
  now: Date = new Date()
): string | undefined {
  const activeLoc = state.activeWorkstationSession?.location?.trim();
  if (activeLoc) return activeLoc;

  const bound = taskBoundLocation?.trim();
  if (bound) return bound;

  const last = state.lastSessionLocation?.trim();
  if (last) {
    if (state.lastSessionLocationAt) {
      const lastDate = parseISO(state.lastSessionLocationAt);
      if (isValid(lastDate)) {
        const lastDay = getSettlementDay(lastDate, state.timeSettings);
        const today = getSettlementDay(now, state.timeSettings);
        if (lastDay !== today) return undefined;
      }
    }
    return last;
  }

  return undefined;
}

export interface TimeBreakdownFocusItem {
  id: string;
  session: StudySession;
  /** Clock minute-of-day (0..1439) for display and 24h ring start angle */
  s: number;
  /** Clock minute-of-day (0..1439) for display */
  e: number;
  /** Linear settlement-day minute for sorting, gap math, and continuous 24h arc sweep */
  sortS: number;
  sortE: number;
  /** Wall-clock span in minutes */
  wallMins: number;
  /** Effective focus minutes (pauses excluded, rest never counted) */
  focusMins: number;
  tagId: string;
  tagName: string;
  tag?: Tag;
  tagHex: string;
  questName: string;
  /** Resolved location (explicit session.location -> manual workstation fallback -> default) */
  baseLoc: string;
  distractions: number;
  distInternal: number;
  distExternal: number;
  distUnavoidable: number;
  note?: string;
}

export interface DeskBlock {
  id: string;
  dateStr: string;
  loc: string;
  /** Display clock minute 0..1439 */
  s: number;
  /** Display clock minute 0..1439 */
  e: number;
  /** Linear settlement-day minute */
  sortS: number;
  sortE: number;
  /** Original auto-computed bounds (only meaningful when source !== 'manual') */
  autoS: number;
  autoE: number;
  autoLoc: string;
  source: 'auto' | 'edited' | 'manual' | 'unlocated';
  manual: boolean;
  edited: boolean;
  /** True for historical focus sessions with no chosen location (excluded from outer location blocks). */
  unlocated?: boolean;
  isLive?: boolean;
  intervalRef?: WorkstationInterval;
  items: TimeBreakdownFocusItem[];
  focusMins: number;
  duration: number;
  idleMins: number;
  conv: number;
}

export interface TagBreakdownRow {
  tagId: string;
  name: string;
  tag?: Tag;
  hex: string;
  mins: number;
  pctFocus: number;
  pctDesk: number;
  sessions: number;
  avgSession: number;
  dph: number;
  distractions: number;
  distInternal: number;
  distExternal: number;
  distUnavoidable: number;
}

export interface LocationBreakdownRow {
  loc: string;
  hex: string;
  presence: number;
  focus: number;
  idle: number;
  conv: number;
  share: number;
  tags: Record<string, number>;
}

export interface DaySummaryRow {
  idx: number;
  dateStr: string;
  short: string;
  label: string;
  presence: number;
  focus: number;
  idle: number;
  conv: number;
  dist: number;
  distInternal: number;
  distExternal: number;
  distUnavoidable: number;
  locs: LocationBreakdownRow[];
  tags: Record<string, number>;
  blocks: DeskBlock[];
}

export interface TimeBreakdownAggregation {
  presence: number;
  focus: number;
  idle: number;
  conv: number;
  distPerHour: number;
  totalDistractions: number;
  totalSessions: number;
  tagEntries: TagBreakdownRow[];
  locList: LocationBreakdownRow[];
  dayRows: DaySummaryRow[];
  dayBlocks: DeskBlock[];
  allKnownLocations: string[];
}

interface ParsedManualInterval {
  id: string;
  loc: string;
  s: number;
  e: number;
  sortS: number;
  sortE: number;
  startMs: number | null;
  endMs: number | null;
  durationMins: number;
  isLive?: boolean;
  intervalRef?: WorkstationInterval;
}

function parseManualIntervalsForDay(
  dateStr: string,
  state: Pick<
    AppState,
    | 'workstationLogs'
    | 'activeWorkstationSession'
    | 'workstationLocations'
    | 'workstationMaxSessionMinutes'
    | 'timeSettings'
    | 'timezone'
  >,
  defaultLoc: string,
  dayStartHour: number,
  now: Date
): ParsedManualInterval[] {
  const result: ParsedManualInterval[] = [];
  const logs = state.workstationLogs?.[dateStr] || [];
  const tz = state.timezone;

  for (const iv of logs) {
    if (!iv.startTime) continue;
    const startDate = parseISO(iv.startTime);
    const endDate = iv.endTime ? parseISO(iv.endTime) : null;
    if (!isValid(startDate)) continue;
    const sClock = getClockMinutes(startDate, tz);
    if (sClock === null) continue;

    let dur =
      typeof iv.durationMinutes === 'number' && iv.durationMinutes > 0
        ? Math.round(iv.durationMinutes)
        : endDate && isValid(endDate)
          ? Math.max(1, differenceInMinutes(endDate, startDate))
          : 1;
    dur = Math.min(1440, Math.max(1, dur));

    const sortS = toSettlementSortMin(sClock, dayStartHour);
    const sortE = sortS + dur;
    const eClock = sortE % 1440;

    result.push({
      id: iv.id,
      loc: iv.location?.trim() || defaultLoc,
      s: sClock,
      e: eClock,
      sortS,
      sortE,
      startMs: startDate.getTime(),
      endMs: endDate && isValid(endDate) ? endDate.getTime() : startDate.getTime() + dur * 60000,
      durationMins: dur,
      isLive: false,
      intervalRef: iv,
    });
  }

  // Include live active check-in session if it belongs to dateStr
  const active = state.activeWorkstationSession;
  if (active?.startTime) {
    const activeStart = parseISO(active.startTime);
    if (isValid(activeStart)) {
      const localActiveStart = toTimezoneDate(activeStart, tz) || activeStart;
      if (getSettlementDay(localActiveStart, state.timeSettings) === dateStr) {
        const sClock = getClockMinutes(activeStart, tz);
        if (sClock !== null) {
          const maxMins = getMaxWorkstationSessionMinutes(state);
          const dur = Math.min(maxMins, Math.max(1, differenceInMinutes(now, activeStart)));
          const sortS = toSettlementSortMin(sClock, dayStartHour);
          const sortE = sortS + dur;
          result.push({
            id: `${active.id}-live`,
            loc: active.location?.trim() || defaultLoc,
            s: sClock,
            e: sortE % 1440,
            sortS,
            sortE,
            startMs: activeStart.getTime(),
            endMs: activeStart.getTime() + dur * 60000,
            durationMins: dur,
            isLive: true,
          });
        }
      }
    }
  }

  result.sort((a, b) => a.sortS - b.sortS || a.sortE - b.sortE);
  return result;
}

function resolveSessionTag(
  session: StudySession,
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[],
  tags: Tag[]
): { tagId: string; tagName: string; tag?: Tag; tagHex: string } {
  const effTagIds = getSessionEffectiveTagIds(session, dungeons, majorDungeons);
  const matchedTag = effTagIds.length > 0 ? tags.find((t) => t.id === effTagIds[0]) : undefined;
  if (matchedTag) {
    const style = TAG_COLOR_STYLES[matchedTag.color] || TAG_COLOR_STYLES.indigo;
    return {
      tagId: matchedTag.id,
      tagName: matchedTag.name,
      tag: matchedTag,
      tagHex: style.hex,
    };
  }
  return {
    tagId: UNTAGGED_ID,
    tagName: 'Untagged',
    tagHex: UNTAGGED_HEX,
  };
}

function resolveQuestName(
  session: StudySession,
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[]
): string {
  if (!session.dungeonId || session.dungeonId === 'free_study') return 'Free Study';
  const sub = dungeons.find((d) => d.id === session.dungeonId);
  if (sub) return sub.name;
  const major = majorDungeons.find((m) => m.id === session.dungeonId);
  if (major) return major.name;
  return 'Free Study';
}

function sessionFallsInManualInterval(
  sortS: number,
  sortE: number,
  startMs: number | null,
  endMs: number | null,
  iv: ParsedManualInterval
): boolean {
  // Prefer exact epoch overlap when both sides have valid timestamps
  if (startMs !== null && endMs !== null && iv.startMs !== null && iv.endMs !== null) {
    const tol = 60_000; // 1 min tolerance
    const midMs = (startMs + endMs) / 2;
    if (startMs >= iv.startMs - tol && endMs <= iv.endMs + tol) return true;
    if (midMs >= iv.startMs && midMs <= iv.endMs) return true;
    return false;
  }
  const mid = (sortS + sortE) / 2;
  if (sortS >= iv.sortS - 1 && sortE <= iv.sortE + 1) return true;
  if (mid >= iv.sortS && mid <= iv.sortE) return true;
  return false;
}

/**
 * Infers On-Desk intervals for a single settlement day with strict precedence:
 * 1. Explicit manual workstation intervals (`workstationLogs` + live check-in) absorb
 *    focus sessions inside their window (zero double-counting).
 * 2. Remaining unclaimed focus sessions are sorted chronologically and auto-merged when
 *    they share the same location and gap <= `mergeGapMins`.
 * 3. User edits (`timeBreakdownIntervalEdits[dateStr][blockId]`) override auto intervals
 *    while preserving `autoS`/`autoE`/`autoLoc` for "Reset to Auto".
 */
export function inferDayDeskBlocks(
  dateStr: string,
  daySessions: StudySession[],
  state: Pick<
    AppState,
    | 'workstationLogs'
    | 'activeWorkstationSession'
    | 'workstationLocations'
    | 'workstationLocationIcons'
    | 'workstationMaxSessionMinutes'
    | 'timeBreakdownIntervalEdits'
    | 'timeSettings'
    | 'timezone'
  >,
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[],
  tags: Tag[],
  mergeGapMins: number = DEFAULT_MERGE_GAP_MINS,
  now: Date = new Date()
): DeskBlock[] {
  const locations = getWorkstationLocations(state as AppState);
  const defaultLoc = locations[0] || 'Home';
  const dayStartHour = getDayStartHour(state.timeSettings);
  const tz = state.timezone;

  const manualIntervals = parseManualIntervalsForDay(dateStr, state, defaultLoc, dayStartHour, now);

  // Build normalized focus items for this day
  const focusItems: Array<TimeBreakdownFocusItem & { startMs: number | null; endMs: number | null }> =
    [];

  for (const session of daySessions) {
    const focusMins = Math.round(getSessionEffectiveMinutes(session));
    if (focusMins <= 0) continue;

    const endIso = getSessionEndTime(session);
    const startIso = getSessionStartTime(session);
    const endDate = endIso ? new Date(endIso) : null;
    const startDate = startIso ? new Date(startIso) : null;
    if (!endDate || Number.isNaN(endDate.getTime())) continue;

    const validStart =
      startDate && !Number.isNaN(startDate.getTime()) && startDate.getTime() <= endDate.getTime()
        ? startDate
        : new Date(endDate.getTime() - Math.max(1, session.duration || focusMins) * 60_000);

    const sClock = getClockMinutes(validStart, tz);
    if (sClock === null) continue;

    const wallMins = Math.max(
      1,
      Math.min(1440, Math.round((endDate.getTime() - validStart.getTime()) / 60_000) || focusMins)
    );
    const sortS = toSettlementSortMin(sClock, dayStartHour);
    const sortE = sortS + wallMins;
    const eClock = sortE % 1440;

    // Location precedence: explicit session.location -> covering manual workstation interval -> none
    // Historical sessions with no user-selected location stay unlocated (never forced to "Home").
    let baseLoc = session.location?.trim() || '';
    if (!baseLoc) {
      const covering = manualIntervals.find((iv) =>
        sessionFallsInManualInterval(sortS, sortE, validStart.getTime(), endDate.getTime(), iv)
      );
      baseLoc = covering ? covering.loc : '';
    }

    const tagInfo = resolveSessionTag(session, dungeons, majorDungeons, tags);
    const rawDist = session.distractions as any;
    const distInternal =
      typeof rawDist === 'number'
        ? Number.isNaN(rawDist)
          ? 0
          : rawDist
        : Number(rawDist?.internal) || 0;
    const distExternal = typeof rawDist === 'object' && rawDist ? Number(rawDist.external) || 0 : 0;
    const distUnavoidable =
      typeof rawDist === 'object' && rawDist ? Number(rawDist.unavoidable) || 0 : 0;

    focusItems.push({
      id: session.id,
      session,
      s: sClock,
      e: eClock,
      sortS,
      sortE,
      wallMins,
      focusMins,
      tagId: tagInfo.tagId,
      tagName: tagInfo.tagName,
      tag: tagInfo.tag,
      tagHex: tagInfo.tagHex,
      questName: resolveQuestName(session, dungeons, majorDungeons),
      baseLoc,
      distractions: getSessionDistractionCount(session.distractions),
      distInternal,
      distExternal,
      distUnavoidable,
      note: session.note,
      startMs: validStart.getTime(),
      endMs: endDate.getTime(),
    });
  }

  focusItems.sort((a, b) => a.sortS - b.sortS || a.sortE - b.sortE);

  const blocks: DeskBlock[] = [];
  const claimedIds = new Set<string>();

  // 1. Mount explicit manual intervals first & absorb matching focus sessions inside their window.
  //    Historical sessions without an explicit `session.location` always inherit the manual interval;
  //    sessions explicitly tagged to a DIFFERENT location stay decoupled so per-session edits take effect.
  for (const iv of manualIntervals) {
    const inside = focusItems.filter(
      (f) =>
        !claimedIds.has(f.id) &&
        (!f.session.location?.trim() || f.session.location.trim() === iv.loc) &&
        sessionFallsInManualInterval(f.sortS, f.sortE, f.startMs, f.endMs, iv)
    );
    inside.forEach((f) => claimedIds.add(f.id));

    const focusMins = inside.reduce((acc, f) => acc + f.focusMins, 0);
    const spanMins = Math.max(0, iv.sortE - iv.sortS);
    const duration = Math.max(focusMins, spanMins);
    const idleMins = Math.max(0, duration - focusMins);
    const conv = duration > 0 ? Math.min(100, Math.round((focusMins / duration) * 100)) : 0;

    blocks.push({
      id: iv.id,
      dateStr,
      loc: iv.loc,
      s: iv.s,
      e: iv.e,
      sortS: iv.sortS,
      sortE: iv.sortE,
      autoS: iv.s,
      autoE: iv.e,
      autoLoc: iv.loc,
      source: 'manual',
      manual: true,
      edited: false,
      isLive: iv.isLive,
      intervalRef: iv.intervalRef,
      items: inside,
      focusMins,
      duration,
      idleMins,
      conv,
    });
  }

  // 2. Auto-merge unclaimed focus sessions that HAVE a user-selected location.
  //    Unlocated historical sessions become lightweight carrier blocks (inner Focus/Tag intact, no outer Location block).
  const remaining = focusItems.filter((f) => !claimedIds.has(f.id));
  const locatedRemaining = remaining.filter((f) => Boolean(f.baseLoc));
  const unlocatedRemaining = remaining.filter((f) => !f.baseLoc);

  const autoGroups: Array<{
    loc: string;
    sortS: number;
    sortE: number;
    items: TimeBreakdownFocusItem[];
  }> = [];

  for (const f of locatedRemaining) {
    const prev = autoGroups[autoGroups.length - 1];
    if (prev && prev.loc === f.baseLoc && f.sortS - prev.sortE <= mergeGapMins) {
      prev.sortE = Math.max(prev.sortE, f.sortE);
      prev.items.push(f);
    } else {
      autoGroups.push({
        loc: f.baseLoc,
        sortS: f.sortS,
        sortE: f.sortE,
        items: [f],
      });
    }
  }

  for (const f of unlocatedRemaining) {
    blocks.push({
      id: `unlocated-${f.id}`,
      dateStr,
      loc: '',
      s: f.s,
      e: f.e,
      sortS: f.sortS,
      sortE: f.sortE,
      autoS: f.s,
      autoE: f.e,
      autoLoc: '',
      source: 'unlocated',
      manual: false,
      edited: false,
      unlocated: true,
      items: [f],
      focusMins: f.focusMins,
      duration: f.focusMins,
      idleMins: 0,
      conv: 100,
    });
  }

  // 3. Apply per-day user edits to auto groups
  const dayEdits = state.timeBreakdownIntervalEdits?.[dateStr] || {};
  for (const g of autoGroups) {
    const firstId = g.items[0]?.id || String(g.sortS);
    const id = `auto-${firstId}`;
    const autoS = g.sortS % 1440;
    const autoE = g.sortE % 1440;
    const edit = dayEdits[id];
    // A hidden edit is the auto-interval equivalent of delete: the underlying
    // focus sessions stay in history, but this block disappears from the breakdown.
    if (edit?.hidden) continue;

    const finalS = edit?.startMin !== undefined ? edit.startMin : autoS;
    const finalE = edit?.endMin !== undefined ? edit.endMin : autoE;
    const finalLoc = edit?.location?.trim() || g.loc;

    const finalSortS = edit?.startMin !== undefined ? toSettlementSortMin(finalS, dayStartHour) : g.sortS;
    let finalSortE = edit?.endMin !== undefined ? toSettlementSortMin(finalE, dayStartHour) : g.sortE;
    if (finalSortE < finalSortS) {
      finalSortE += 1440;
    }

    const focusMins = g.items.reduce((acc, f) => acc + f.focusMins, 0);
    const spanMins = Math.max(0, finalSortE - finalSortS);
    const duration = Math.max(focusMins, spanMins);
    const idleMins = Math.max(0, duration - focusMins);
    const conv = duration > 0 ? Math.min(100, Math.round((focusMins / duration) * 100)) : 0;
    const isEdited = Boolean(
      edit &&
        (edit.startMin !== undefined || edit.endMin !== undefined || edit.location !== undefined)
    );

    blocks.push({
      id,
      dateStr,
      loc: finalLoc,
      s: finalS,
      e: finalE,
      sortS: finalSortS,
      sortE: finalSortE,
      autoS,
      autoE,
      autoLoc: g.loc,
      source: isEdited ? 'edited' : 'auto',
      manual: false,
      edited: isEdited,
      items: g.items,
      focusMins,
      duration,
      idleMins,
      conv,
    });
  }

  blocks.sort((a, b) => a.sortS - b.sortS || a.sortE - b.sortE);
  return blocks;
}

// ==================== MULTI-DAY AGGREGATION ====================

export interface AggregateParams {
  range: TimeBreakdownRange;
  anchorDate: Date;
  focusedWeekDay: number | null;
  selectedLocs: Set<string>;
  selectedTags: Set<string>;
  mergeGapMins: number;
  state: AppState;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  tags: Tag[];
  now?: Date;
}

/**
 * Computes full Time Breakdown aggregation for Day / 7 Days / 30 Days / All Time.
 * Every day goes through `inferDayDeskBlocks` so auto-merged intervals, manual overrides,
 * and zero double-counting are 100% consistent across every view!
 */
export function aggregateTimeBreakdown({
  range,
  anchorDate,
  focusedWeekDay,
  selectedLocs,
  selectedTags,
  mergeGapMins,
  state,
  dungeons,
  majorDungeons,
  tags,
  now = new Date(),
}: AggregateParams): TimeBreakdownAggregation {
  const configuredLocations = getWorkstationLocations(state);
  const knownLocSet = new Set<string>(configuredLocations);

  // Group all sessions by settlement date once (O(N))
  const sessionsByDate = new Map<string, StudySession[]>();
  for (const s of state.history || []) {
    const dStr = getSessionSettlementDate(s, state.timeSettings, state.timezone);
    if (!dStr) continue;
    const list = sessionsByDate.get(dStr);
    if (list) list.push(s);
    else sessionsByDate.set(dStr, [s]);
    if (s.location?.trim()) knownLocSet.add(s.location.trim());
  }

  // Include dates from workstationLogs and live active session
  const logDates = Object.keys(state.workstationLogs || {});
  for (const dStr of logDates) {
    for (const iv of state.workstationLogs?.[dStr] || []) {
      if (iv.location?.trim()) knownLocSet.add(iv.location.trim());
    }
  }
  if (state.activeWorkstationSession?.location?.trim()) {
    knownLocSet.add(state.activeWorkstationSession.location.trim());
  }

  const allKnownLocations = Array.from(knownLocSet);

  // Determine the list of settlement date strings for the selected range
  const dateStrList: string[] = [];
  if (range === 'day') {
    dateStrList.push(format(anchorDate, 'yyyy-MM-dd'));
  } else if (range === '7d') {
    for (let i = 6; i >= 0; i--) {
      dateStrList.push(format(subDays(anchorDate, i), 'yyyy-MM-dd'));
    }
  } else if (range === '30d') {
    for (let i = 29; i >= 0; i--) {
      dateStrList.push(format(subDays(anchorDate, i), 'yyyy-MM-dd'));
    }
  } else {
    // 'all': every date with either a session or a workstation log
    const allDates = new Set<string>([...sessionsByDate.keys(), ...logDates]);
    if (state.activeWorkstationSession?.startTime) {
      const activeStart = parseISO(state.activeWorkstationSession.startTime);
      if (isValid(activeStart)) {
        const localStart = toTimezoneDate(activeStart, state.timezone) || activeStart;
        allDates.add(getSettlementDay(localStart, state.timeSettings));
      }
    }
    dateStrList.push(...Array.from(allDates).sort());
  }

  const locOk = (blk: DeskBlock) =>
    selectedLocs.size === 0 ? true : !blk.unlocated && selectedLocs.has(blk.loc);
  const tagOk = (tagId: string) => selectedTags.size === 0 || selectedTags.has(tagId);

  // Helper to resolve tag metadata by id
  const tagMetaMap = new Map<string, { name: string; tag?: Tag; hex: string }>();
  for (const t of tags) {
    const style = TAG_COLOR_STYLES[t.color] || TAG_COLOR_STYLES.indigo;
    tagMetaMap.set(t.id, { name: t.name, tag: t, hex: style.hex });
  }
  tagMetaMap.set(UNTAGGED_ID, { name: 'Untagged', hex: UNTAGGED_HEX });

  const locHex = (loc: string) => resolveLocationHex(loc, state.workstationLocationIcons);

  // Compute blocks per date & per-day summary rows
  const blocksByDate = new Map<string, DeskBlock[]>();
  const dayRows: DaySummaryRow[] = [];

  for (let idx = 0; idx < dateStrList.length; idx++) {
    const dStr = dateStrList[idx];
    const daySessions = sessionsByDate.get(dStr) || [];
    const blocks = inferDayDeskBlocks(
      dStr,
      daySessions,
      state,
      dungeons,
      majorDungeons,
      tags,
      mergeGapMins,
      now
    );
    blocksByDate.set(dStr, blocks);

    const parsed = parseISO(dStr);
    const short =
      range === '7d'
        ? isValid(parsed)
          ? format(parsed, 'EEE')
          : dStr.slice(5)
        : isValid(parsed)
          ? format(parsed, 'M/d')
          : dStr.slice(5);
    const label = isValid(parsed) ? format(parsed, 'EEE, MMM d') : dStr;

    const perLoc = new Map<
      string,
      { focus: number; idle: number; tags: Record<string, number> }
    >();
    const dayTags: Record<string, number> = {};
    let dayFocus = 0;
    let dayIdle = 0;
    let dayDist = 0;
    let dayDistInternal = 0;
    let dayDistExternal = 0;
    let dayDistUnavoidable = 0;

    for (const blk of blocks) {
      if (!locOk(blk)) continue;
      let matchedFocus = 0;
      const hasLoc = !blk.unlocated && Boolean(blk.loc);
      const locEntry = hasLoc ? perLoc.get(blk.loc) || { focus: 0, idle: 0, tags: {} } : null;

      for (const f of blk.items) {
        if (!tagOk(f.tagId)) continue;
        matchedFocus += f.focusMins;
        dayFocus += f.focusMins;
        dayDist += f.distractions;
        dayDistInternal += f.distInternal;
        dayDistExternal += f.distExternal;
        dayDistUnavoidable += f.distUnavoidable;
        if (locEntry) {
          locEntry.focus += f.focusMins;
          locEntry.tags[f.tagId] = (locEntry.tags[f.tagId] || 0) + f.focusMins;
        }
        dayTags[f.tagId] = (dayTags[f.tagId] || 0) + f.focusMins;
      }

      if (selectedTags.size > 0 && matchedFocus === 0) continue;

      const effIdle =
        selectedTags.size > 0
          ? blk.focusMins > 0
            ? Math.round(blk.idleMins * (matchedFocus / blk.focusMins))
            : 0
          : blk.idleMins;
      dayIdle += effIdle;
      if (locEntry) {
        locEntry.idle += effIdle;
        perLoc.set(blk.loc, locEntry);
      }
    }

    const dayPresence = dayFocus + dayIdle;
    const locRows: LocationBreakdownRow[] = Array.from(perLoc.entries())
      .map(([loc, v]) => {
        const presence = v.focus + v.idle;
        return {
          loc,
          hex: locHex(loc),
          presence,
          focus: v.focus,
          idle: v.idle,
          conv: presence > 0 ? Math.min(100, Math.round((v.focus / presence) * 100)) : 0,
          share: dayPresence > 0 ? (presence / dayPresence) * 100 : 0,
          tags: v.tags,
        };
      })
      .filter((r) => r.presence > 0)
      .sort((a, b) => b.presence - a.presence);

    const filteredDayBlocks = blocks.filter(
      (b) => locOk(b) && (selectedTags.size === 0 || b.items.some((f) => tagOk(f.tagId)))
    );

    dayRows.push({
      idx,
      dateStr: dStr,
      short,
      label,
      presence: dayPresence,
      focus: dayFocus,
      idle: dayIdle,
      conv: dayPresence > 0 ? Math.min(100, Math.round((dayFocus / dayPresence) * 100)) : 0,
      dist: dayDist,
      distInternal: dayDistInternal,
      distExternal: dayDistExternal,
      distUnavoidable: dayDistUnavoidable,
      locs: locRows,
      tags: dayTags,
      blocks: filteredDayBlocks,
    });
  }

  // Decide which dates contribute to the top-level vitals, By Tag, and By Location
  const activeDates =
    range === '7d' && focusedWeekDay !== null && dateStrList[focusedWeekDay]
      ? [dateStrList[focusedWeekDay]]
      : dateStrList;

  const aggLocMap = new Map<
    string,
    { focus: number; idle: number; tags: Record<string, number> }
  >();
  const aggTagMap = new Map<
    string,
    {
      mins: number;
      sessions: number;
      distractions: number;
      distInternal: number;
      distExternal: number;
      distUnavoidable: number;
    }
  >();
  let totalFocus = 0;
  let totalIdle = 0;
  let totalDistractions = 0;
  let totalSessions = 0;

  for (const dStr of activeDates) {
    const blocks = blocksByDate.get(dStr) || [];
    for (const blk of blocks) {
      if (!locOk(blk)) continue;
      let matchedFocus = 0;
      const hasLoc = !blk.unlocated && Boolean(blk.loc);
      const locBucket = hasLoc ? aggLocMap.get(blk.loc) || { focus: 0, idle: 0, tags: {} } : null;

      for (const f of blk.items) {
        if (!tagOk(f.tagId)) continue;
        matchedFocus += f.focusMins;
        totalFocus += f.focusMins;
        totalDistractions += f.distractions;
        totalSessions += 1;

        if (locBucket) {
          locBucket.focus += f.focusMins;
          locBucket.tags[f.tagId] = (locBucket.tags[f.tagId] || 0) + f.focusMins;
        }

        const tagBucket = aggTagMap.get(f.tagId) || {
          mins: 0,
          sessions: 0,
          distractions: 0,
          distInternal: 0,
          distExternal: 0,
          distUnavoidable: 0,
        };
        tagBucket.mins += f.focusMins;
        tagBucket.sessions += 1;
        tagBucket.distractions += f.distractions;
        tagBucket.distInternal += f.distInternal;
        tagBucket.distExternal += f.distExternal;
        tagBucket.distUnavoidable += f.distUnavoidable;
        aggTagMap.set(f.tagId, tagBucket);
      }

      if (selectedTags.size > 0 && matchedFocus === 0) continue;

      const effIdle =
        selectedTags.size > 0
          ? blk.focusMins > 0
            ? Math.round(blk.idleMins * (matchedFocus / blk.focusMins))
            : 0
          : blk.idleMins;
      totalIdle += effIdle;
      if (locBucket) {
        locBucket.idle += effIdle;
        aggLocMap.set(blk.loc, locBucket);
      }
    }
  }

  const totalPresence = totalFocus + totalIdle;
  const locatedTotalPresence = Array.from(aggLocMap.values()).reduce(
    (sum, v) => sum + v.focus + v.idle,
    0
  );
  const conv =
    totalPresence > 0 ? Math.min(100, Math.round((totalFocus / totalPresence) * 100)) : 0;
  const distPerHour = totalFocus > 0 ? totalDistractions / (totalFocus / 60) : 0;

  const locList: LocationBreakdownRow[] = Array.from(aggLocMap.entries())
    .map(([loc, v]) => {
      const presence = v.focus + v.idle;
      return {
        loc,
        hex: locHex(loc),
        presence,
        focus: v.focus,
        idle: v.idle,
        conv: presence > 0 ? Math.min(100, Math.round((v.focus / presence) * 100)) : 0,
        share: locatedTotalPresence > 0 ? (presence / locatedTotalPresence) * 100 : 0,
        tags: v.tags,
      };
    })
    .filter((r) => r.presence > 0)
    .sort((a, b) => b.presence - a.presence);

  const tagEntries: TagBreakdownRow[] = Array.from(aggTagMap.entries())
    .map(([tagId, v]) => {
      const meta = tagMetaMap.get(tagId) || { name: 'Untagged', hex: UNTAGGED_HEX };
      return {
        tagId,
        name: meta.name,
        tag: meta.tag,
        hex: meta.hex,
        mins: v.mins,
        pctFocus: totalFocus > 0 ? (v.mins / totalFocus) * 100 : 0,
        pctDesk: totalPresence > 0 ? (v.mins / totalPresence) * 100 : 0,
        sessions: v.sessions,
        avgSession: v.sessions > 0 ? Math.round(v.mins / v.sessions) : 0,
        dph: v.mins > 0 ? v.distractions / (v.mins / 60) : 0,
        distractions: v.distractions,
        distInternal: v.distInternal,
        distExternal: v.distExternal,
        distUnavoidable: v.distUnavoidable,
      };
    })
    .sort((a, b) => {
      if (a.tagId === UNTAGGED_ID && b.tagId !== UNTAGGED_ID) return 1;
      if (b.tagId === UNTAGGED_ID && a.tagId !== UNTAGGED_ID) return -1;
      return b.mins - a.mins;
    });

  // Per-day filtered blocks (for the 24h clock + Desk Intervals list).
  // Day mode always has one; the 7-Day dial gets them once a day is focused, so the
  // same edit surface (and Auto fill) is available without leaving the week view.
  const dayStr = dateStrList[0] || format(anchorDate, 'yyyy-MM-dd');
  const focusedDayStr =
    range === '7d' && focusedWeekDay !== null ? dateStrList[focusedWeekDay] : null;
  const blocksDayStr = range === 'day' ? dayStr : focusedDayStr;
  const rawDayBlocks = blocksDayStr ? blocksByDate.get(blocksDayStr) || [] : [];
  const dayBlocks = rawDayBlocks.filter(
    (b) => locOk(b) && (selectedTags.size === 0 || b.items.some((f) => tagOk(f.tagId)))
  );

  return {
    presence: totalPresence,
    focus: totalFocus,
    idle: totalIdle,
    conv,
    distPerHour,
    totalDistractions,
    totalSessions,
    tagEntries,
    locList,
    dayRows,
    dayBlocks,
    allKnownLocations,
  };
}

// ==================== AUTO LOCATION FILL ====================

export interface LocationGuess {
  blockId: string;
  dateStr: string;
  loc: string;
  /** Tag whose history produced the guess. */
  tagId: string;
  /** 0..1 — share of that tag's located minutes that sit at `loc`. */
  share: number;
}

/**
 * Learns "this tag usually happens at that location" from history.
 * Only sessions that actually carry a location contribute, so the map stays
 * honest even when most of the log predates location tracking.
 */
export function buildTagLocationHistory(
  history: StudySession[],
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[]
): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const s of history) {
    const loc = s.location?.trim();
    if (!loc) continue;
    const tagId = getSessionEffectiveTagIds(s, dungeons, majorDungeons)[0];
    if (!tagId) continue;
    // Raw focus minutes are enough for weighting; rest-time policy doesn't matter here.
    const mins =
      (typeof s.focusDuration === 'number' ? s.focusDuration : (s.duration as number)) || 0;
    if (!(mins > 0)) continue;
    let dist = out.get(tagId);
    if (!dist) {
      dist = new Map<string, number>();
      out.set(tagId, dist);
    }
    dist.set(loc, (dist.get(loc) || 0) + mins);
  }
  return out;
}

/**
 * Fills locations for blocks that have none, using each block's dominant tag and
 * where that tag usually gets logged. A block whose tags have no located history
 * stays unresolved — leaving a grey band is better than inventing a location.
 */
export function guessUnlocatedBlockLocations(
  blocks: DeskBlock[],
  tagLoc: Map<string, Map<string, number>>
): { guesses: LocationGuess[]; unresolved: number } {
  const guesses: LocationGuess[] = [];
  let unresolved = 0;
  for (const b of blocks) {
    if (b.unlocated !== true && b.loc) continue;
    const byTag = new Map<string, number>();
    b.items.forEach((f) => byTag.set(f.tagId, (byTag.get(f.tagId) || 0) + f.focusMins));
    const rankedTags = Array.from(byTag.entries()).sort((x, y) => y[1] - x[1]);
    let picked: LocationGuess | null = null;
    for (const [tagId] of rankedTags) {
      const dist = tagLoc.get(tagId);
      if (!dist || dist.size === 0) continue;
      let total = 0;
      let bestLoc = '';
      let bestMins = 0;
      dist.forEach((mins, loc) => {
        total += mins;
        if (mins > bestMins) {
          bestMins = mins;
          bestLoc = loc;
        }
      });
      if (bestLoc && total > 0) {
        picked = {
          blockId: b.id,
          dateStr: b.dateStr,
          loc: bestLoc,
          tagId,
          share: bestMins / total,
        };
        break;
      }
    }
    if (picked) guesses.push(picked);
    else unresolved += 1;
  }
  return { guesses, unresolved };
}
