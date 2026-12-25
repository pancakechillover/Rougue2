import { addDays, format, parseISO, startOfWeek, subDays } from 'date-fns';
import type { LedgerCategory, LedgerEntry, TagColor, TimeSettings } from '../types';
import { getSettlementDay } from './utils';
import { generateLedgerId, getOpenLedgerEntryCutoffMs, LEDGER_CAT_IDS, sortLedgerEntries } from './ledgerUtils';
import {
  buildLedgerEntryKindPatch,
  getLedgerEntryKind,
  type LedgerEntryKind,
} from './ledgerRewards';

export type CalendarRangeMode = '1d' | '3d' | '7d';

export interface CalendarBlockTone {
  bg: string;
  border: string;
  bar: string;
  accent: string;
}

/**
 * Rich saturated tones inspired by Toggl Track so pure white (#ffffff) text
 * inside calendar blocks maintains WCAG AA+ contrast across all 6 themes
 * (dark: indigo/night/forest/ocean, light: daylight/warm/candy).
 */
export const CALENDAR_BLOCK_TONES: Record<TagColor | 'slate', CalendarBlockTone> = {
  teal: { bg: '#15803d', border: '#166534', bar: '#16a34a', accent: '#4ade80' },
  sky: { bg: '#2563eb', border: '#1d4ed8', bar: '#3b82f6', accent: '#93c5fd' },
  rose: { bg: '#be123c', border: '#9f1239', bar: '#e11d48', accent: '#fda4af' },
  amber: { bg: '#b45309', border: '#92400e', bar: '#d97706', accent: '#fcd34d' },
  cyan: { bg: '#c2410c', border: '#9a3412', bar: '#ea580c', accent: '#fdba74' },
  violet: { bg: '#7c3aed', border: '#6d28d9', bar: '#8b5cf6', accent: '#c4b5fd' },
  fuchsia: { bg: '#a21caf', border: '#86198f', bar: '#c026d3', accent: '#f0abfc' },
  indigo: { bg: '#4d7c0f', border: '#3f6212', bar: '#65a30d', accent: '#bef264' },
  slate: { bg: '#475569', border: '#334155', bar: '#64748b', accent: '#cbd5e1' },
};

export function getCalendarTone(color?: TagColor | null): CalendarBlockTone {
  if (!color) return CALENDAR_BLOCK_TONES.slate;
  return CALENDAR_BLOCK_TONES[color] || CALENDAR_BLOCK_TONES.slate;
}

export const MIN_CALENDAR_BLOCK_PX = 20;

export interface CalendarBlockSlice {
  sliceId: string;
  entry: LedgerEntry;
  dayStr: string;
  /** Offset in minutes relative to axisStartHour (0..1440) */
  startMin: number;
  endMin: number;
  durationMin: number;
  totalEntryMin: number;
  isLive: boolean;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

export interface PositionedCalendarBlock extends CalendarBlockSlice {
  topPx: number;
  rawHeightPx: number;
  visualHeightPx: number;
  colIndex: number;
  colSpan: number;
  totalCols: number;
  leftPct: number;
  widthPct: number;
}

export interface CalendarDayColumn {
  dayStr: string;
  dayNum: string;
  weekdayShort: string;
  isToday: boolean;
  totalMinutes: number;
  dayStartMs: number;
  blocks: PositionedCalendarBlock[];
}

export interface RangeLoggedSegment {
  categoryId: string | null;
  name: string;
  hex: string;
  minutes: number;
  pct: number;
}

export interface RangeLoggedSummary {
  totalMinutes: number;
  segments: RangeLoggedSegment[];
}

export interface HourlyRhythmBucket {
  hour: number;
  productiveMinutes: number;
  driftMinutes: number;
  otherMinutes: number;
  totalMinutes: number;
}

/**
 * Returns the ordered YYYY-MM-DD day strings for the selected anchor date & mode:
 * - '1d': [anchorDate]
 * - '3d': 3 consecutive days ending at anchorDate (keeps today + 2 recent days visible)
 * - '7d': ISO week Monday..Sunday containing anchorDate
 */
export function getCalendarDays(anchorDate: string, mode: CalendarRangeMode): string[] {
  const base = parseISO(anchorDate);
  if (Number.isNaN(base.getTime())) return [anchorDate];

  if (mode === '1d') {
    return [format(base, 'yyyy-MM-dd')];
  }
  if (mode === '3d') {
    return [
      format(subDays(base, 2), 'yyyy-MM-dd'),
      format(subDays(base, 1), 'yyyy-MM-dd'),
      format(base, 'yyyy-MM-dd'),
    ];
  }
  const monday = startOfWeek(base, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, i) => format(addDays(monday, i), 'yyyy-MM-dd'));
}

export function shiftCalendarAnchor(
  anchorDate: string,
  mode: CalendarRangeMode,
  direction: -1 | 1
): string {
  const base = parseISO(anchorDate);
  if (Number.isNaN(base.getTime())) return anchorDate;
  const step = mode === '1d' ? 1 : mode === '3d' ? 3 : 7;
  const next = direction > 0 ? addDays(base, step) : subDays(base, step);
  return format(next, 'yyyy-MM-dd');
}

export function formatCalendarRangeTitle(days: string[]): string {
  if (days.length === 0) return '';
  const first = parseISO(days[0]);
  const last = parseISO(days[days.length - 1]);
  if (Number.isNaN(first.getTime()) || Number.isNaN(last.getTime())) {
    return days[0];
  }
  if (days.length === 1) {
    return format(first, 'EEE, MMM d, yyyy');
  }
  if (first.getFullYear() !== last.getFullYear()) {
    return `${format(first, 'MMM d, yyyy')} – ${format(last, 'MMM d, yyyy')}`;
  }
  if (first.getMonth() === last.getMonth()) {
    return `${format(first, 'MMM d')} – ${format(last, 'd, yyyy')}`;
  }
  return `${format(first, 'MMM d')} – ${format(last, 'MMM d, yyyy')}`;
}

/**
 * Packs colliding visual boxes (accounting for MIN_CALENDAR_BLOCK_PX so back-to-back
 * short blocks stagger neatly side-by-side like Toggl Track) into non-overlapping columns.
 */
export function layoutOverlapBlocks(
  slices: CalendarBlockSlice[],
  pxPerHour: number,
  minBlockPx = MIN_CALENDAR_BLOCK_PX
): PositionedCalendarBlock[] {
  if (slices.length === 0) return [];

  const prepared = slices
    .map((slice) => {
      const topPx = (slice.startMin / 60) * pxPerHour;
      const rawHeightPx = Math.max(2, ((slice.endMin - slice.startMin) / 60) * pxPerHour);
      const visualHeightPx = Math.max(minBlockPx, rawHeightPx);
      const visualBottomPx = topPx + visualHeightPx;
      return {
        slice,
        topPx,
        rawHeightPx,
        visualHeightPx,
        visualBottomPx,
      };
    })
    .sort((a, b) => {
      if (a.topPx !== b.topPx) return a.topPx - b.topPx;
      if (b.visualHeightPx !== a.visualHeightPx) return b.visualHeightPx - a.visualHeightPx;
      return a.slice.entry.id.localeCompare(b.slice.entry.id);
    });

  const clusters: typeof prepared[] = [];
  let currentCluster: typeof prepared = [];
  let clusterMaxBottom = -1;

  for (const item of prepared) {
    if (currentCluster.length === 0 || item.topPx < clusterMaxBottom - 0.5) {
      currentCluster.push(item);
      if (item.visualBottomPx > clusterMaxBottom) {
        clusterMaxBottom = item.visualBottomPx;
      }
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxBottom = item.visualBottomPx;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const positioned: PositionedCalendarBlock[] = [];

  for (const cluster of clusters) {
    const colEndBottoms: number[] = [];
    const placed: Array<{
      item: (typeof prepared)[number];
      colIndex: number;
    }> = [];

    for (const item of cluster) {
      let chosenCol = -1;
      for (let c = 0; c < colEndBottoms.length; c++) {
        if (colEndBottoms[c] <= item.topPx + 0.5) {
          chosenCol = c;
          break;
        }
      }
      if (chosenCol === -1) {
        chosenCol = colEndBottoms.length;
        colEndBottoms.push(item.visualBottomPx);
      } else {
        colEndBottoms[chosenCol] = item.visualBottomPx;
      }
      placed.push({ item, colIndex: chosenCol });
    }

    const totalCols = Math.max(1, colEndBottoms.length);

    for (const p of placed) {
      let colSpan = 1;
      for (let nextCol = p.colIndex + 1; nextCol < totalCols; nextCol++) {
        const collidesInNextCol = placed.some(
          (other) =>
            other.colIndex === nextCol &&
            other.item.topPx < p.item.visualBottomPx - 0.5 &&
            other.item.visualBottomPx > p.item.topPx + 0.5
        );
        if (collidesInNextCol) break;
        colSpan += 1;
      }

      positioned.push({
        ...p.item.slice,
        topPx: p.item.topPx,
        rawHeightPx: p.item.rawHeightPx,
        visualHeightPx: p.item.visualHeightPx,
        colIndex: p.colIndex,
        colSpan,
        totalCols,
        leftPct: (p.colIndex / totalCols) * 100,
        widthPct: (colSpan / totalCols) * 100,
      });
    }
  }

  return positioned;
}

/**
 * Pre-filters ledger entries to only those overlapping the visible calendar window
 * (`[days[0] @ axisStartHour, days[last] + 24h]`), plus any pinned IDs currently
 * being dragged/resized so active previews are never dropped.
 */
export function filterEntriesForCalendarWindow(
  entries: LedgerEntry[],
  days: string[],
  axisStartHour = 0,
  todayStr?: string,
  pinnedEntryIds?: ReadonlySet<string>
): LedgerEntry[] {
  if (days.length === 0 || entries.length === 0) return [];
  const safeAxisHour = Math.max(0, Math.min(12, Math.floor(axisStartHour)));
  const [y0, m0, d0] = days[0].split('-').map(Number);
  const [y1, m1, d1] = days[days.length - 1].split('-').map(Number);
  const windowStartMs = new Date(y0, m0 - 1, d0, safeAxisHour, 0, 0, 0).getTime();
  const windowEndMs = new Date(y1, m1 - 1, d1, safeAxisHour, 0, 0, 0).getTime() + 24 * 60 * 60_000;
  if (!Number.isFinite(windowStartMs) || !Number.isFinite(windowEndMs)) return entries;

  const result: LedgerEntry[] = [];
  for (const entry of entries) {
    if (pinnedEntryIds?.has(entry.id)) {
      result.push(entry);
      continue;
    }
    const sMs = new Date(entry.startedAt).getTime();
    if (!Number.isFinite(sMs) || sMs >= windowEndMs) continue;

    if (entry.endedAt) {
      const rawEndMs = new Date(entry.endedAt).getTime();
      if (!Number.isFinite(rawEndMs)) continue;
      const effectiveEndMs = rawEndMs <= sMs ? sMs + 60_000 : rawEndMs;
      if (effectiveEndMs <= windowStartMs) continue;
      result.push(entry);
      continue;
    }

    // Open entry: if it belongs to a past settlement day, bound by that day's end.
    if (todayStr && entry.settlementDate && entry.settlementDate < todayStr) {
      const [ey, em, ed] = entry.settlementDate.split('-').map(Number);
      const dayEndMs = new Date(ey, em - 1, ed, safeAxisHour, 0, 0, 0).getTime() + 24 * 60 * 60_000;
      if (Number.isFinite(dayEndMs) && dayEndMs <= windowStartMs) continue;
    }
    result.push(entry);
  }
  return result;
}

/**
 * Slices ledger entries across visible calendar day columns, supporting either
 * standard midnight boundaries (`axisStartHour = 0`) or night-owl settlement
 * boundaries (e.g. `axisStartHour = 4` -> 04:00 to 04:00 next day).
 */
export function buildCalendarColumnsAndSummary(
  entries: LedgerEntry[],
  categories: LedgerCategory[],
  days: string[],
  todayStr: string,
  pxPerHour: number,
  nowMs = Date.now(),
  axisStartHour = 0
): {
  columns: CalendarDayColumn[];
  summary: RangeLoggedSummary;
} {
  const safeAxisHour = Math.max(0, Math.min(12, Math.floor(axisStartHour)));

  const dayBounds = days.map((dayStr) => {
    const [y, m, d] = dayStr.split('-').map(Number);
    const startMs = new Date(y, m - 1, d, safeAxisHour, 0, 0, 0).getTime();
    const endMs = startMs + 24 * 60 * 60_000;
    const dateObj = new Date(y, m - 1, d);
    return {
      dayStr,
      dayNum: String(d),
      weekdayShort: format(dateObj, 'EEE'),
      startMs,
      endMs,
      slices: [] as CalendarBlockSlice[],
      totalMinutes: 0,
    };
  });

  if (dayBounds.length === 0) {
    return { columns: [], summary: { totalMinutes: 0, segments: [] } };
  }

  const windowStartMs = dayBounds[0].startMs;
  const windowEndMs = dayBounds[dayBounds.length - 1].endMs;

  const catTotals = new Map<string | null, number>();

  for (const entry of entries) {
    const sMs = new Date(entry.startedAt).getTime();
    if (!Number.isFinite(sMs)) continue;
    const isPastOpen = !entry.endedAt && Boolean(entry.settlementDate) && entry.settlementDate < todayStr;
    const isLive = !entry.endedAt && !isPastOpen;
    let rawEndMs = entry.endedAt ? new Date(entry.endedAt).getTime() : nowMs;
    if (isPastOpen) {
      const [y, m, d] = entry.settlementDate.split('-').map(Number);
      const dayEndMs = new Date(y, m - 1, d, safeAxisHour, 0, 0, 0).getTime() + 24 * 60 * 60_000;
      if (Number.isFinite(dayEndMs)) rawEndMs = Math.min(nowMs, dayEndMs);
    }
    if (!Number.isFinite(rawEndMs)) continue;
    const isZeroOrFuture = rawEndMs <= sMs;
    const effectiveEndMs = isZeroOrFuture ? sMs + 60_000 : rawEndMs;
    if (effectiveEndMs <= windowStartMs || sMs >= windowEndMs) continue;

    const totalEntryMin = isZeroOrFuture
      ? 0
      : Math.max(1, Math.round((effectiveEndMs - sMs) / 60_000));

    for (const day of dayBounds) {
      if (effectiveEndMs <= day.startMs || sMs >= day.endMs) continue;
      const clampedStart = Math.max(sMs, day.startMs);
      const clampedEnd = Math.min(effectiveEndMs, day.endMs);
      const durationMin = isZeroOrFuture
        ? 0
        : Math.max(1, Math.round((clampedEnd - clampedStart) / 60_000));
      const startMin = (clampedStart - day.startMs) / 60_000;
      const endMin = (clampedEnd - day.startMs) / 60_000;

      day.slices.push({
        sliceId: `${entry.id}__${day.dayStr}`,
        entry,
        dayStr: day.dayStr,
        startMin,
        endMin,
        durationMin,
        totalEntryMin,
        isLive,
        continuesBefore: sMs < day.startMs,
        continuesAfter: !isZeroOrFuture && effectiveEndMs > day.endMs,
      });
      if (durationMin > 0) {
        day.totalMinutes += durationMin;

        const catKey = entry.categoryId ?? null;
        catTotals.set(catKey, (catTotals.get(catKey) || 0) + durationMin);
      }
    }
  }

  const columns: CalendarDayColumn[] = dayBounds.map((day) => ({
    dayStr: day.dayStr,
    dayNum: day.dayNum,
    weekdayShort: day.weekdayShort,
    isToday: day.dayStr === todayStr,
    totalMinutes: day.totalMinutes,
    dayStartMs: day.startMs,
    blocks: layoutOverlapBlocks(day.slices, pxPerHour),
  }));

  const totalMinutes = Array.from(catTotals.values()).reduce((sum, v) => sum + v, 0);
  const sortedCats = [...categories].sort((a, b) => a.order - b.order);
  const segments: RangeLoggedSegment[] = [];

  for (const cat of sortedCats) {
    const mins = catTotals.get(cat.id) || 0;
    if (mins <= 0) continue;
    segments.push({
      categoryId: cat.id,
      name: cat.name,
      hex: getCalendarTone(cat.color).bar,
      minutes: mins,
      pct: totalMinutes > 0 ? (mins / totalMinutes) * 100 : 0,
    });
  }

  const uncatMins = catTotals.get(null) || 0;
  if (uncatMins > 0) {
    segments.push({
      categoryId: null,
      name: 'Uncategorized',
      hex: CALENDAR_BLOCK_TONES.slate.bar,
      minutes: uncatMins,
      pct: totalMinutes > 0 ? (uncatMins / totalMinutes) * 100 : 0,
    });
  }

  return {
    columns,
    summary: {
      totalMinutes,
      segments,
    },
  };
}

/**
 * Updates an entry's start and/or end timestamps directly from Calendar drag/edit
 * without breaking unrelated entries, keeping settlementDate synced.
 */
export function updateCalendarEntryRange(
  entries: LedgerEntry[],
  entryId: string,
  newStartMs: number,
  newEndMs: number | undefined,
  timeSettings?: TimeSettings
): LedgerEntry[] {
  const safeStart = Math.round(newStartMs / 60_000) * 60_000;
  const safeEnd =
    newEndMs !== undefined
      ? Math.max(safeStart + 60_000, Math.round(newEndMs / 60_000) * 60_000)
      : undefined;
  const nextSettlementDate = getSettlementDay(new Date(safeStart), timeSettings);

  return sortLedgerEntries(
    entries.map((entry) => {
      if (entry.id !== entryId) return entry;
      return {
        ...entry,
        settlementDate: nextSettlementDate,
        startedAt: new Date(safeStart).toISOString(),
        endedAt: safeEnd !== undefined ? new Date(safeEnd).toISOString() : undefined,
      };
    })
  );
}

/**
 * Moves an entry to a new start timestamp while preserving its exact duration.
 */
export function moveCalendarEntry(
  entries: LedgerEntry[],
  entryId: string,
  newStartMs: number,
  timeSettings?: TimeSettings
): LedgerEntry[] {
  const target = entries.find((e) => e.id === entryId);
  if (!target || !target.endedAt) return entries;
  const oldStart = new Date(target.startedAt).getTime();
  const oldEnd = new Date(target.endedAt).getTime();
  const durMs = Math.max(60_000, oldEnd - oldStart);
  return updateCalendarEntryRange(entries, entryId, newStartMs, newStartMs + durMs, timeSettings);
}

/**
 * Creates a bounded calendar time block directly from clicking or dragging on the grid.
 */
export function createCalendarIntervalEntry(
  entries: LedgerEntry[],
  draft: {
    startMs: number;
    endMs: number;
    event: string;
    categoryId: string | null;
    tagId?: string;
    dungeonId?: string;
    output?: string;
    note?: string;
    entryKind?: LedgerEntryKind;
    timeSettings?: TimeSettings;
  }
): { entries: LedgerEntry[]; created: LedgerEntry } {
  const safeStart = Math.round(draft.startMs / 60_000) * 60_000;
  const safeEnd = Math.max(safeStart + 60_000, Math.round(draft.endMs / 60_000) * 60_000);
  const entryKind: LedgerEntryKind = draft.entryKind ?? 'focus';
  const kindPatch = buildLedgerEntryKindPatch(
    { source: 'point', isPause: undefined, dungeonId: draft.dungeonId },
    entryKind
  );
  const created: LedgerEntry = {
    id: generateLedgerId('cal'),
    settlementDate: getSettlementDay(new Date(safeStart), draft.timeSettings),
    startedAt: new Date(safeStart).toISOString(),
    endedAt: new Date(safeEnd).toISOString(),
    event: draft.event.trim(),
    categoryId: draft.categoryId,
    tagId: draft.tagId,
    dungeonId: entryKind === 'focus' ? draft.dungeonId : undefined,
    output: draft.output?.trim() || undefined,
    note: draft.note?.trim() || undefined,
    source: 'point',
    ...kindPatch,
  };

  return {
    entries: sortLedgerEntries([...entries, created]),
    created,
  };
}

/**
 * Aggregates logged minutes across the 24 clock hours (0..23) into
 * Productive vs Drift vs Other buckets (excluding sleep) for the Analytics rhythm chart.
 */
export function computeHourlyProductivityProfile(
  entries: LedgerEntry[],
  categories: LedgerCategory[],
  nowMs = Date.now(),
  timeSettings?: TimeSettings
): HourlyRhythmBucket[] {
  const buckets: HourlyRhythmBucket[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    productiveMinutes: 0,
    driftMinutes: 0,
    otherMinutes: 0,
    totalMinutes: 0,
  }));

  const catMap = new Map(categories.map((c) => [c.id, c]));

  for (const entry of entries) {
    if (entry.isPause) continue;
    const cat = entry.categoryId ? catMap.get(entry.categoryId) : undefined;
    if (cat?.isSleep) continue;

    const sMs = new Date(entry.startedAt).getTime();
    const eMs = entry.endedAt
      ? new Date(entry.endedAt).getTime()
      : getOpenLedgerEntryCutoffMs(entry, nowMs, timeSettings);
    if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) continue;
    // Guard against runaway open entries (> 18h)
    const clampedEnd = Math.min(eMs, sMs + 18 * 3600_000);

    const isProductive = Boolean(cat?.countsAsProductive);
    const isDrift =
      cat?.id === LEDGER_CAT_IDS.drift || Boolean(cat?.name.toLowerCase().includes('drift'));

    let cursor = sMs;
    while (cursor < clampedEnd) {
      const d = new Date(cursor);
      const hour = d.getHours();
      const nextHourMs = new Date(
        d.getFullYear(),
        d.getMonth(),
        d.getDate(),
        hour + 1,
        0,
        0,
        0
      ).getTime();
      const segEnd = Math.min(clampedEnd, nextHourMs);
      const mins = (segEnd - cursor) / 60_000;
      if (mins > 0) {
        const b = buckets[hour];
        if (isProductive) b.productiveMinutes += mins;
        else if (isDrift) b.driftMinutes += mins;
        else b.otherMinutes += mins;
        b.totalMinutes += mins;
      }
      cursor = segEnd;
    }
  }

  return buckets.map((b) => ({
    hour: b.hour,
    productiveMinutes: Math.round(b.productiveMinutes),
    driftMinutes: Math.round(b.driftMinutes),
    otherMinutes: Math.round(b.otherMinutes),
    totalMinutes: Math.round(b.totalMinutes),
  }));
}

export function formatHourLabel(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  if (normalized === 0) return '12:00 AM';
  if (normalized < 12) return `${normalized}:00 AM`;
  if (normalized === 12) return '12:00 PM';
  return `${normalized - 12}:00 PM`;
}

export function minutesToHHMM(totalMinutes: number): string {
  const mod = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(mod / 60);
  const m = mod % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function joinUniqueText(values: Array<string | undefined>, separator: string): string | undefined {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out.length > 0 ? out.join(separator) : undefined;
}

/**
 * Merges two or more ledger entries into a single continuous interval spanning
 * the earliest start to the latest end (preserving an open live end if the last
 * merged entry is still live) and deduplicating combined notes/outputs.
 */
export function mergeLedgerEntries(
  entries: LedgerEntry[],
  targetIds: string[],
  timeSettings?: TimeSettings
): { entries: LedgerEntry[]; merged: LedgerEntry | null } {
  const idSet = new Set(targetIds);
  if (idSet.size < 2) return { entries, merged: null };

  const targets = entries
    .filter((e) => idSet.has(e.id))
    .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());
  if (targets.length < 2) return { entries, merged: null };

  const primary =
    targets.find((e) => getLedgerEntryKind(e) === 'focus' && Boolean(e.linkedSessionId)) ||
    targets.find((e) => getLedgerEntryKind(e) === 'focus') ||
    targets.find((e) => !e.isPause) ||
    targets[0];
  const first = targets[0];
  const last = targets[targets.length - 1];

  let latestEndMs = -Infinity;
  for (const t of targets) {
    if (t.endedAt) {
      const ms = new Date(t.endedAt).getTime();
      if (Number.isFinite(ms) && ms > latestEndMs) latestEndMs = ms;
    }
  }
  const keepOpenEnd = !last.endedAt;
  const startedAt = first.startedAt;
  const startMs = new Date(startedAt).getTime();
  const endedAt = keepOpenEnd
    ? undefined
    : Number.isFinite(latestEndMs) && latestEndMs > startMs
      ? new Date(latestEndMs).toISOString()
      : new Date(startMs + 60_000).toISOString();

  const mergedEvent =
    primary.event.trim() ||
    targets.find((t) => t.event.trim())?.event.trim() ||
    'Merged block';

  const resolvedKind: LedgerEntryKind = targets.every((t) => getLedgerEntryKind(t) === 'pause')
    ? 'pause'
    : targets.every((t) => getLedgerEntryKind(t) === 'rest')
      ? 'rest'
      : getLedgerEntryKind(primary);
  const kindPatch = buildLedgerEntryKindPatch(primary, resolvedKind);

  const merged: LedgerEntry = {
    ...primary,
    settlementDate: getSettlementDay(new Date(startedAt), timeSettings),
    startedAt,
    endedAt,
    event: mergedEvent,
    categoryId: primary.categoryId ?? targets.find((t) => t.categoryId)?.categoryId ?? null,
    tagId: primary.tagId ?? targets.find((t) => t.tagId)?.tagId,
    dungeonId:
      resolvedKind === 'focus'
        ? (primary.dungeonId ?? targets.find((t) => t.dungeonId)?.dungeonId)
        : undefined,
    note: joinUniqueText(
      targets.map((t) => t.note),
      ' · '
    ),
    output: joinUniqueText(
      targets.map((t) => t.output),
      '; '
    ),
    ...kindPatch,
  };

  const remaining = entries.filter((e) => !idSet.has(e.id));
  return {
    entries: sortLedgerEntries([...remaining, merged]),
    merged,
  };
}

/**
 * Duplicates a ledger entry immediately after its end time with the same duration.
 */
export function duplicateCalendarEntry(
  entries: LedgerEntry[],
  entryId: string,
  nowMs = Date.now(),
  timeSettings?: TimeSettings
): { entries: LedgerEntry[]; created: LedgerEntry | null } {
  const target = entries.find((e) => e.id === entryId);
  if (!target) return { entries, created: null };

  const startMs = new Date(target.startedAt).getTime();
  if (!Number.isFinite(startMs)) return { entries, created: null };
  const endMs = target.endedAt ? new Date(target.endedAt).getTime() : Math.max(startMs + 30 * 60_000, nowMs);
  const durMs = Math.max(60_000, endMs - startMs);
  const nextStartMs = Math.round(endMs / 60_000) * 60_000;
  const nextEndMs = nextStartMs + Math.round(durMs / 60_000) * 60_000;

  const { entries: nextEntries, created } = createCalendarIntervalEntry(entries, {
    startMs: nextStartMs,
    endMs: nextEndMs,
    event: target.event,
    categoryId: target.categoryId,
    tagId: target.tagId,
    dungeonId: target.dungeonId,
    note: target.note,
    entryKind: getLedgerEntryKind(target),
    timeSettings,
  });
  return { entries: nextEntries, created };
}

export interface CalendarGapMatch {
  startMin: number;
  endMin: number;
  boundedBoth: boolean;
}

/**
 * Detects the empty gap containing `minuteOffset` (0..1440) within a day column.
 * When flanked on both sides by blocks, returns the exact [prevEnd, nextStart] span.
 * When open on one or both ends, returns a snapped default block clamped to neighbors.
 */
export function findCalendarGapAtMinute(
  blocks: Array<{ startMin: number; endMin: number }>,
  minuteOffset: number,
  options?: { snapStepMin?: number; fallbackDurationMin?: number }
): CalendarGapMatch | null {
  const clampedMin = Math.max(0, Math.min(1440, minuteOffset));
  const snapStep = Math.max(1, options?.snapStepMin ?? 15);
  const fallbackDur = Math.max(15, options?.fallbackDurationMin ?? 60);

  for (const b of blocks) {
    if (b.startMin < clampedMin && clampedMin < b.endMin) {
      return null;
    }
  }

  let prevEnd: number | null = null;
  let nextStart: number | null = null;
  for (const b of blocks) {
    if (b.endMin <= clampedMin) {
      if (prevEnd === null || b.endMin > prevEnd) prevEnd = b.endMin;
    }
    if (b.startMin >= clampedMin) {
      if (nextStart === null || b.startMin < nextStart) nextStart = b.startMin;
    }
  }

  if (prevEnd !== null && nextStart !== null) {
    const startMin = Math.max(0, Math.round(prevEnd));
    const endMin = Math.min(1440, Math.round(nextStart));
    if (endMin - startMin < 1) return null;
    return { startMin, endMin, boundedBoth: true };
  }

  if (prevEnd !== null && nextStart === null) {
    const startMin = Math.max(0, Math.round(prevEnd));
    const endMin = Math.min(1440, startMin + fallbackDur);
    if (endMin - startMin < 1) return null;
    return { startMin, endMin, boundedBoth: false };
  }

  if (prevEnd === null && nextStart !== null) {
    const endMin = Math.min(1440, Math.round(nextStart));
    const startMin = Math.max(0, endMin - fallbackDur);
    if (endMin - startMin < 1) return null;
    return { startMin, endMin, boundedBoth: false };
  }

  const snapped = Math.floor(clampedMin / snapStep) * snapStep;
  const startMin = Math.max(0, Math.min(1440 - 15, snapped));
  const endMin = Math.min(1440, startMin + fallbackDur);
  return { startMin, endMin, boundedBoth: false };
}

/**
 * Finds the immediately previous and next blocks on the same day column
 * within `maxGapMin` minutes for quick 1-click merging from the Calendar menu.
 */
export function findAdjacentCalendarBlocks(
  blocks: PositionedCalendarBlock[],
  entryId: string,
  maxGapMin = 15
): { prev: PositionedCalendarBlock | null; next: PositionedCalendarBlock | null } {
  const target = blocks.find((b) => b.entry.id === entryId);
  if (!target) return { prev: null, next: null };

  let prev: PositionedCalendarBlock | null = null;
  let next: PositionedCalendarBlock | null = null;

  for (const b of blocks) {
    if (b.entry.id === entryId) continue;
    // Immediately preceding (ending at or near target.startMin)
    const gapBefore = target.startMin - b.endMin;
    if (b.startMin < target.startMin && gapBefore >= -5 && gapBefore <= maxGapMin) {
      if (!prev || b.endMin > prev.endMin) prev = b;
    }
    // Immediately following (starting at or near target.endMin)
    const gapAfter = b.startMin - target.endMin;
    if (b.endMin > target.endMin && gapAfter >= -5 && gapAfter <= maxGapMin) {
      if (!next || b.startMin < next.startMin) next = b;
    }
  }

  return { prev, next };
}

