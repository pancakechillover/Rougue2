import { Dungeon, MajorDungeon, StudySession } from '../types';
import { getSessionStartTime, getSessionEndTime } from './utils';

/**
 * Session notes and the daily journal are the same text.
 *
 * Finishing a focus session lets you write a note; that note is stored on the
 * session and mirrored into the day's journal as a plain Markdown bullet:
 *
 *   - 14:10–14:35 25m | 单词 | 能记3组单词，第三组开始走神
 *
 * The prefix carries the run's start and end clock times, then its duration,
 * then the dungeon name, separated from the note by " | ". Legacy lines
 * written before start/end time existed used a single end time and dashes:
 *
 *   - 14:35 - 25m - 单词 - note text
 *
 * Both are parsed so old journals keep reconciling. The bullet is the only
 * place the two meet, so both directions go through this module. No hidden
 * markers — the line stays editable as ordinary Markdown, and matching is done
 * on the numbers (time, minutes, dungeon name), falling back to the time alone.
 */

export interface NoteLineKey {
  timeStr: string;
  durationMin: number;
  dungeonName: string;
}

/** 24-hour HH:mm clock format (e.g. "09:00", "14:35"). */
export function formatNoteTime(timestamp: string | number | Date): string {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** A run's "start–end" clock span for the note prefix. */
export function formatNoteSpan(session: Pick<StudySession, 'timestamp' | 'startTime' | 'endTime'>): string {
  const start = formatNoteTime(getSessionStartTime(session));
  const end = formatNoteTime(getSessionEndTime(session));
  if (!start) return end;
  if (!end || start === end) return start;
  return `${start}–${end}`;
}

export function buildNotePrefix(key: NoteLineKey): string {
  return `- ${key.timeStr} ${key.durationMin}m | ${key.dungeonName} | `;
}

export function resolveDungeonName(
  dungeonId: string | undefined,
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[] = []
): string {
  if (!dungeonId || dungeonId === 'free_study') return 'Free Study';
  return (
    dungeons.find((d) => d.id === dungeonId)?.name ||
    majorDungeons.find((m) => m.id === dungeonId)?.name ||
    'Free Study'
  );
}

export function keyForSession(
  session: Pick<StudySession, 'timestamp' | 'startTime' | 'endTime' | 'duration' | 'focusDuration' | 'restDuration' | 'dungeonId'>,
  dungeonNameOf: (dungeonId: string) => string
): NoteLineKey {
  const focusMin =
    session.focusDuration !== undefined && session.focusDuration !== null
      ? Number(session.focusDuration)
      : Number(session.duration);
  return {
    timeStr: formatNoteSpan(session),
    durationMin: Number.isFinite(focusMin) ? focusMin : 0,
    dungeonName: dungeonNameOf(session.dungeonId),
  };
}

// - 14:10–14:35 25m | 单词 | note text
// - 14:35 - 25m - 单词 - note text        ← legacy format (kept for old journals)
// - 02:35 PM - 25m - 单词 - note text
// - 下午02:35 - 25m - 单词 - note text     ← zh-CN, what the app actually writes
//
// The clock is spelled by toLocaleTimeString, so the prefix can carry a day
// period before the digits and an AM/PM after them. Both are tolerated; the
// digits themselves are the only part compared.
const CLOCK_PATTERN = String.raw`\D{0,3}\d{1,2}:\d{2}(?:\s*[AP]M)?`;
const TIME_SPAN_PATTERN = `${CLOCK_PATTERN}(?:\\s*[-–—]\\s*${CLOCK_PATTERN})?`;

// New format: `- 14:10–14:35 25m | 单词 | note`
const NEW_NOTE_LINE_RE = new RegExp(
  `^-\\s*(${TIME_SPAN_PATTERN})\\s+(\\d+)m\\s*\\|\\s*(.+?)\\s*\\|\\s?(.*)$`,
  'i'
);

// Legacy format: `- 14:35 - 25m - 单词 - note` (single end time, dash separators)
const LEGACY_NOTE_LINE_RE = new RegExp(
  `^-\\s*(${TIME_SPAN_PATTERN})\\s*-\\s*(\\d+)m\\s*-\\s*(.+?)\\s*-\\s?(.*)$`,
  'i'
);

interface ParsedNoteLine {
  index: number;
  time: string;
  minutes: number;
  dungeon: string;
  text: string;
}

/**
 * Normalizes the last clock in a time string (including legacy AM/PM or
 * Chinese 上午/下午 prefixes) to canonical 24-hour HH:mm so old journals
 * keep reconciling against 24-hour session keys.
 */
function endClockOf(time: string): string {
  const regex = /(上午|下午)?\s*(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/gi;
  let last: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(time)) !== null) {
    last = m;
  }
  if (!last) return time.trim();
  let hour = Number(last[2]);
  const min = Number(last[3]);
  const period = (last[1] || last[4] || '').toUpperCase();
  if ((period === 'PM' || period === '下午') && hour < 12) hour += 12;
  if ((period === 'AM' || period === '上午') && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function parseNoteLines(reflection: string): ParsedNoteLine[] {
  const out: ParsedNoteLine[] = [];
  reflection.split('\n').forEach((line, index) => {
    const m = line.match(NEW_NOTE_LINE_RE) || line.match(LEGACY_NOTE_LINE_RE);
    if (!m) return;
    out.push({
      index,
      time: m[1].replace(/\s+/g, ' ').trim(),
      minutes: Number(m[2]),
      dungeon: m[3].trim(),
      text: m[4],
    });
  });
  return out;
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * A key's time and a parsed line's time match when they share the same *end*
 * clock. New keys carry a "start–end" span; legacy lines carry only the end
 * time — both resolve to the same last clock.
 */
const sameEndClock = (keyTime: string, lineTime: string) =>
  norm(endClockOf(keyTime)) === norm(endClockOf(lineTime));

/**
 * Exact match on time + minutes + dungeon first, then the same time alone —
 * but only when that time is unambiguous. `used` keeps two sessions that
 * happen to share a minute from claiming the same line twice.
 */
function findParsedLine(
  parsed: ParsedNoteLine[],
  key: NoteLineKey,
  used: Set<number> = new Set()
): ParsedNoteLine | null {
  const free = parsed.filter((p) => !used.has(p.index));
  const exact = free.find(
    (p) =>
      sameEndClock(key.timeStr, p.time) &&
      p.minutes === key.durationMin &&
      norm(p.dungeon) === norm(key.dungeonName)
  );
  if (exact) return exact;
  const sameClock = free.filter((p) => sameEndClock(key.timeStr, p.time));
  return sameClock.length === 1 ? sameClock[0] : null;
}

/** The note text currently written in the journal for this session, if any. */
export function extractNoteForSession(reflection: string, key: NoteLineKey): string | null {
  const hit = findParsedLine(parseNoteLines(reflection), key);
  return hit ? hit.text : null;
}

/** Insert the line, or replace the existing one in place. */
export function upsertNoteLine(reflection: string, key: NoteLineKey, note: string): string {
  const trimmed = note.trim();
  const lines = reflection ? reflection.split('\n') : [];
  const parsed = parseNoteLines(reflection || '');
  const hit = findParsedLine(parsed, key);

  if (!trimmed) {
    return hit ? lines.filter((_, i) => i !== hit.index).join('\n') : reflection;
  }

  const newLine = `${buildNotePrefix(key)}${trimmed}`;
  if (hit) {
    const next = [...lines];
    next[hit.index] = newLine;
    return next.join('\n');
  }
  return [...lines, newLine].join('\n');
}

/** Drop the line for this session (used when its time or dungeon changes). */
export function removeNoteLine(reflection: string, key: NoteLineKey): string {
  const lines = reflection ? reflection.split('\n') : [];
  const hit = findParsedLine(parseNoteLines(reflection || ''), key);
  return hit ? lines.filter((_, i) => i !== hit.index).join('\n') : reflection;
}

/**
 * Journal → sessions. For one day, read every session's line back into its
 * note. A session whose line is gone keeps its note: deleting a line is too
 * easily done by accident to be treated as "clear this note".
 */
export function reconcileDayNotes(
  sessions: StudySession[],
  reflection: string,
  dungeonNameOf: (dungeonId: string) => string
): StudySession[] | null {
  const parsed = parseNoteLines(reflection || '');
  if (parsed.length === 0) return null;

  const used = new Set<number>();
  let changed = false;
  const next = sessions.map((session) => {
    const key = keyForSession(session, dungeonNameOf);
    const hit = findParsedLine(parsed, key, used);
    if (!hit) return session;
    used.add(hit.index);
    const nextNote = hit.text.trim();
    if (nextNote === (session.note || '').trim()) return session;
    changed = true;
    return { ...session, note: nextNote || undefined };
  });

  return changed ? next : null;
}

/**
 * Which session the timer's note box is editing.
 *
 * It is the session the box just wrote — the one at the top of Recent Sessions.
 * Two things make "the last one in the array" the wrong answer: the array is in
 * insertion order, not time order (redating a session now moves its timestamp
 * without moving its slot), and sessions also arrive from check-ins and bulk
 * entry, where nothing stamps `lastCompletedSession`. Prefer that stamp when it
 * still exists and is not older than the newest session; otherwise take the
 * newest by time.
 */
export function resolveNoteTargetSession(
  history: StudySession[],
  lastCompletedId?: string | null
): StudySession | null {
  if (!history || history.length === 0) return null;

  const time = (s: StudySession) => new Date(getSessionEndTime(s)).getTime() || 0;
  let newest = history[0];
  for (const s of history) if (time(s) > time(newest)) newest = s;

  const stamped = lastCompletedId ? history.find((s) => s.id === lastCompletedId) : undefined;
  if (stamped && time(stamped) >= time(newest)) return stamped;
  return newest;
}
