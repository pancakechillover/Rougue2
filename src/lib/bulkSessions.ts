import { format } from 'date-fns';

export interface BulkCreateEntry {
  objectiveId: string;
  startTime: string; // ISO
  endTime: string;   // ISO
  focusDuration: number;
  restDuration: number;
  distractions?: { internal: number; external: number; unavoidable: number };
  location?: string;
  /** Explicit tag ids; falls back to the dungeon's inherited tags when omitted. */
  tags?: string[];
  note?: string;
}

export interface BulkCreatePayload {
  /** Exact session entries to create (preview === persisted). */
  entries?: BulkCreateEntry[];
  /** Optional XP & Gold reward calculation (no reward chest popups). Default false. */
  grantRewards?: boolean;
  // ---- Legacy fields retained for compatibility ----
  count?: number;
  objectiveId?: string;
  startTime?: string;
  endTime?: string;
  focusDuration?: number;
  restDuration?: number;
}

export type BulkSeriesMode = 'sequential' | 'even';
export type BulkCountMode = 'auto' | 'fixed';

export interface SeriesScheduleParams {
  startDate: string;      // YYYY-MM-DD
  endDate: string;        // YYYY-MM-DD
  dailyStart: string;     // HH:mm
  dailyEnd: string;       // HH:mm
  focusMinutes: number;
  restMinutes: number;
  mode: BulkSeriesMode;
  countMode: BulkCountMode;
  fixedCountPerDay: number;
}

export interface ScheduledSessionSlot {
  key: string;
  startTime: string; // ISO
  endTime: string;   // ISO
  focusDuration: number;
  restDuration: number;
  dateLabel: string; // YYYY-MM-DD
  spanLabel: string; // MM/dd HH:mm–HH:mm
}

const MAX_SERIES_DAYS = 60;
const MAX_SERIES_SLOTS = 500;

function parseYMD(dateStr: string): [number, number, number] | null {
  const parts = (dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return [parts[0], parts[1], parts[2]];
}

function parseHM(timeStr: string, fallbackH: number, fallbackM: number): [number, number] {
  const parts = (timeStr || '').split(':').map(Number);
  if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) {
    return [fallbackH, fallbackM];
  }
  return [Math.min(23, Math.max(0, parts[0])), Math.min(59, Math.max(0, parts[1]))];
}

export function formatSlotSpan(startMs: number, endMs: number): string {
  const s = new Date(startMs);
  const e = new Date(endMs);
  const sameDay = format(s, 'yyyy-MM-dd') === format(e, 'yyyy-MM-dd');
  return sameDay
    ? `${format(s, 'MM/dd HH:mm')}–${format(e, 'HH:mm')}`
    : `${format(s, 'MM/dd HH:mm')}–${format(e, 'MM/dd HH:mm')}`;
}

/**
 * Deterministically build the exact list of session slots for a Batch Series
 * backfill. The same output drives both the UI preview and the persisted
 * sessions, so what the user sees is always what gets written.
 */
export function buildSeriesSchedule(params: SeriesScheduleParams): ScheduledSessionSlot[] {
  const startYmd = parseYMD(params.startDate);
  if (!startYmd) return [];
  const endYmd = parseYMD(params.endDate) || startYmd;

  const focusMin = Math.max(1, Math.round(Number(params.focusMinutes) || 25));
  const restMin = Math.max(0, Math.round(Number(params.restMinutes) || 0));
  const focusMs = focusMin * 60_000;
  const cycleMs = (focusMin + restMin) * 60_000;

  const [sH, sM] = parseHM(params.dailyStart, 14, 0);
  const [eH, eM] = parseHM(params.dailyEnd, 16, 0);

  const firstDay = new Date(startYmd[0], startYmd[1] - 1, startYmd[2]);
  const lastDay = new Date(endYmd[0], endYmd[1] - 1, endYmd[2]);
  const totalDays = Math.min(
    MAX_SERIES_DAYS,
    Math.max(1, Math.floor((lastDay.getTime() - firstDay.getTime()) / 86_400_000) + 1)
  );

  const slots: ScheduledSessionSlot[] = [];

  for (let dayIdx = 0; dayIdx < totalDays; dayIdx++) {
    const dayStart = new Date(startYmd[0], startYmd[1] - 1, startYmd[2] + dayIdx, sH, sM, 0, 0);
    const dayEnd = new Date(startYmd[0], startYmd[1] - 1, startYmd[2] + dayIdx, eH, eM, 0, 0);
    if (dayEnd.getTime() <= dayStart.getTime()) {
      dayEnd.setDate(dayEnd.getDate() + 1);
    }

    const windowMs = dayEnd.getTime() - dayStart.getTime();
    let countForDay: number;
    if (params.countMode === 'fixed') {
      countForDay = Math.max(1, Math.min(100, Math.round(Number(params.fixedCountPerDay) || 1)));
    } else {
      // Auto fit: how many focus+rest blocks finish inside [dayStart, dayEnd].
      // The final session does not need a trailing rest inside the window.
      if (windowMs < focusMs) {
        countForDay = 0;
      } else {
        countForDay = 1 + Math.floor((windowMs - focusMs) / Math.max(60_000, cycleMs));
      }
    }

    const dateLabel = format(dayStart, 'yyyy-MM-dd');

    for (let i = 0; i < countForDay; i++) {
      if (slots.length >= MAX_SERIES_SLOTS) return slots;

      let startMs: number;
      if (params.mode === 'even' && countForDay > 1 && windowMs > focusMs) {
        const span = windowMs - focusMs;
        startMs = Math.round(dayStart.getTime() + (span * i) / (countForDay - 1));
      } else {
        startMs = dayStart.getTime() + i * cycleMs;
      }

      const endMs = startMs + focusMs;
      slots.push({
        key: `${dateLabel}-${i}-${startMs}`,
        startTime: new Date(startMs).toISOString(),
        endTime: new Date(endMs).toISOString(),
        focusDuration: focusMin,
        restDuration: restMin,
        dateLabel,
        spanLabel: formatSlotSpan(startMs, endMs),
      });
    }
  }

  return slots;
}

/** Shift both startTime and endTime of a session by a signed delta in minutes. */
export function shiftSessionByMinutes(
  startIso: string,
  endIso: string,
  deltaMinutes: number
): { startTime: string; endTime: string; timestamp: string } {
  const deltaMs = deltaMinutes * 60_000;
  const startMs = new Date(startIso).getTime();
  const endMs = new Date(endIso).getTime();
  const nextStart = Number.isFinite(startMs) ? new Date(startMs + deltaMs).toISOString() : startIso;
  const nextEnd = Number.isFinite(endMs) ? new Date(endMs + deltaMs).toISOString() : endIso;
  return {
    startTime: nextStart,
    endTime: nextEnd,
    timestamp: nextEnd,
  };
}
