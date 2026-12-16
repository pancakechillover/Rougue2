import type { BulkCreateEntry } from './bulkSessions';
import type { Dungeon, MajorDungeon } from '../types';

/**
 * Parser for pasted / uploaded session tables.
 *
 * Accepts whatever the clipboard gives us: Excel (TSV), generic CSV, or a
 * Markdown table copied out of a note. Column names are sniffed, and the caller
 * can override any single column through the mapping UI.
 */

export type ImportFieldKey =
  | 'date'
  | 'start'
  | 'end'
  | 'duration'
  | 'objective'
  | 'location'
  | 'tags'
  | 'note'
  | 'distraction'
  | 'internal'
  | 'external'
  | 'unavoidable';

export const IMPORT_FIELDS: { key: ImportFieldKey; label: string; hint: string }[] = [
  { key: 'date', label: 'Date', hint: '2026-11-27 / 11-27' },
  { key: 'start', label: 'Start', hint: '14:00 / 2:00 PM' },
  { key: 'end', label: 'End', hint: '14:45 / 3:00 PM' },
  { key: 'duration', label: 'Duration', hint: '45m / 1h 20m' },
  { key: 'objective', label: 'Objective', hint: 'task name' },
  { key: 'location', label: 'Location', hint: 'Lab / Library' },
  { key: 'tags', label: 'Tags', hint: 'reading, focus' },
  { key: 'note', label: 'Note', hint: 'free text' },
  { key: 'distraction', label: 'Distraction', hint: 'internal / external / unavoidable' },
  { key: 'internal', label: 'Internal (count)', hint: 'distraction count' },
  { key: 'external', label: 'External (count)', hint: 'distraction count' },
  { key: 'unavoidable', label: 'Unavoidable (count)', hint: 'distraction count' },
];

/**
 * The column contract shown in the UI. Kept next to the parser so the reference
 * table and the actual alias list can never drift apart.
 */
export const IMPORT_COLUMN_SPEC: { label: string; aliases: string; requirement: 'required' | 'either' | 'optional'; note: string }[] = [
  { label: 'Date', aliases: 'date / 日', requirement: 'optional', note: 'falls back to the default date' },
  { label: 'Start', aliases: 'start / 起 / from / 时间', requirement: 'required', note: '14:00 or 14:00-14:45' },
  { label: 'End', aliases: 'end / 止 / to', requirement: 'either', note: 'end or duration' },
  { label: 'Duration', aliases: 'duration / 分钟 / mins', requirement: 'either', note: 'end or duration' },
  { label: 'Objective', aliases: 'objective / 任务 / task', requirement: 'optional', note: 'unmatched → Free Study' },
  { label: 'Location', aliases: 'location / 场所', requirement: 'optional', note: '' },
  { label: 'Tags', aliases: 'tags / tag', requirement: 'optional', note: 'comma separated' },
  { label: 'Note', aliases: 'note / 备注 / 描述', requirement: 'optional', note: '' },
  { label: 'Distraction', aliases: '分心 / internal · external · unavoidable', requirement: 'optional', note: 'one entry per distraction' },
];

export type ColumnMap = Record<ImportFieldKey, number | null>;

export interface ImportContext {
  /** Fallback date (yyyy-MM-dd) for rows that only carry clock times. */
  defaultDate: string;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  locations: string[];
  /** Existing tags, used to resolve tag names written in the table. */
  tags?: { id: string; name: string }[];
}

export interface ImportRow {
  key: string;
  /** 1-based row number as it appears in the source, header included. */
  rowNumber: number;
  date: string | null;
  startClock: string | null;
  endClock: string | null;
  startIso: string | null;
  endIso: string | null;
  focusMinutes: number;
  objectiveId: string;
  objectiveLabel: string;
  objectiveRaw: string;
  location: string;
  /** Tag ids resolved against the existing tag list. */
  tagIds: string[];
  tagLabels: string[];
  /** Names that did not match any existing tag; kept only for the preview. */
  unmatchedTags: string[];
  distractions: { internal: number; external: number; unavoidable: number };
  note: string;
  selected: boolean;
  issues: string[];
  /** Set when the row overlaps an existing session. */
  conflictsWith: string | null;
}

export interface ImportParseResult {
  rows: ImportRow[];
  map: ColumnMap;
  sourceColumns: string[];
  hasHeader: boolean;
  format: 'tsv' | 'csv' | 'markdown' | 'empty';
  /** Lines that produced nothing at all (blank lines are ignored silently). */
  dropped: number;
}

const EMPTY_MAP: ColumnMap = {
  date: null,
  start: null,
  end: null,
  duration: null,
  objective: null,
  location: null,
  tags: null,
  note: null,
  distraction: null,
  internal: null,
  external: null,
  unavoidable: null,
};

/** Aliases are matched longest-first so "开始时间" wins over "时间". */
const HEADER_ALIASES: Record<ImportFieldKey, string[]> = {
  date: ['date', 'day', '日期', '开始日期', '日'],
  start: ['start', 'start time', 'starttime', 'from', 'begin', '开始', '开始时间', '起始', '起', '时间'],
  end: ['end', 'end time', 'endtime', 'to', 'finish', 'until', '结束', '结束时间', '终止', '止'],
  duration: ['duration', 'minutes', 'mins', 'mins spent', 'length', '时长', '分钟', '耗时', '用时'],
  objective: ['objective', 'task', 'dungeon', 'project', 'subject', '目标', '任务', '项目', '科目'],
  location: ['location', 'place', 'where', 'room', '地点', '位置', '场所'],
  tags: ['tags', 'tag', 'labels', 'label', '标签', '分类', '类别', '类型'],
  note: ['note', 'notes', 'memo', 'description', 'remark', '备注', '描述', '说明', '内容', '事件', '产出'],
  // One column holding a distraction *kind* per entry, e.g. "internal, unavoidable".
  distraction: ['distraction', 'distractions', 'interruption', 'interruptions', '分心', '干扰', '分神', '打断'],
  internal: ['internal', 'internal distractions', '内部分心', '内在干扰', '内在', '内部'],
  external: ['external', 'external distractions', '外部分心', '外在干扰', '外在', '外部'],
  unavoidable: ['unavoidable', 'unavoidable distractions', '不可避', '不可避免', '客观干扰'],
};

const CLOCK_RE = /(\d{1,2}):(\d{2})(?::(\d{2}))?/;
const PERIOD_RE = /(上午|下午|中午|凌晨|晚上|早上|am|pm|a\.m\.|p\.m\.)/i;

function splitDelimitedLine(line: string, delim: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === '"' && cur.trim() === '') {
      quoted = true;
      cur = '';
      continue;
    }
    if (ch === delim) {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function detectFormat(text: string): { format: ImportParseResult['format']; delimiter: string } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) return { format: 'empty', delimiter: '\t' };
  const sample = lines.slice(0, 5);
  const markdown = sample.filter((l) => l.trim().startsWith('|') && l.trim().endsWith('|'));
  if (markdown.length >= Math.min(2, sample.length)) return { format: 'markdown', delimiter: '|' };
  const tabScore = sample.reduce((n, l) => n + (l.split('\t').length - 1), 0);
  const commaScore = sample.reduce((n, l) => n + (l.split(',').length - 1), 0);
  if (tabScore === 0 && commaScore === 0) return { format: 'tsv', delimiter: '\t' };
  return tabScore >= commaScore
    ? { format: 'tsv', delimiter: '\t' }
    : { format: 'csv', delimiter: ',' };
}

function splitLines(text: string, format: ImportParseResult['format'], delimiter: string): string[][] {
  const raw = text.split(/\r?\n/);
  const rows: string[][] = [];
  for (const line of raw) {
    if (line.trim() === '') continue;
    if (format === 'markdown') {
      const trimmed = line.trim();
      if (!trimmed.startsWith('|')) continue;
      // Drop the alignment row: |---|---|
      if (/^\|[\s:|-]+\|?$/.test(trimmed) && trimmed.includes('-')) continue;
      const body = trimmed.replace(/^\|/, '').replace(/\|$/, '');
      rows.push(body.split('|').map((c) => c.trim()));
      continue;
    }
    rows.push(splitDelimitedLine(line, delimiter));
  }
  return rows;
}

function normalizeHeaderCell(raw: string): string {
  return raw.toLowerCase().replace(/[*_`]/g, '').replace(/[（(].*?[)）]/g, '').trim();
}

function matchField(cell: string): ImportFieldKey | null {
  const norm = normalizeHeaderCell(cell);
  if (!norm) return null;
  let best: { key: ImportFieldKey; len: number } | null = null;
  (Object.keys(HEADER_ALIASES) as ImportFieldKey[]).forEach((key) => {
    for (const alias of HEADER_ALIASES[key]) {
      const a = alias.toLowerCase();
      if (norm === a || norm.includes(a)) {
        if (!best || a.length > best.len) best = { key, len: a.length };
      }
    }
  });
  return best ? best.key : null;
}

function looksLikeHeader(cells: string[]): boolean {
  const hits = cells.filter((c) => matchField(c) !== null).length;
  if (hits >= Math.max(1, Math.ceil(cells.length * 0.34))) return true;
  // Fallback: a row made of words with no digits at all is a header even when
  // the column names are ones we do not recognise (e.g. "A / B / C").
  const hasDigit = cells.some((c) => /\d/.test(c));
  const hasWord = cells.some((c) => /[a-zA-Z\u4e00-\u9fa5]/.test(c));
  return !hasDigit && hasWord && cells.length >= 2;
}

export function autoMapColumns(header: string[]): ColumnMap {
  const map: ColumnMap = { ...EMPTY_MAP };
  header.forEach((cell, idx) => {
    const field = matchField(cell);
    if (field && map[field] === null) map[field] = idx;
  });
  return map;
}

/** True when nothing could be guessed — the caller should ask for a manual map. */
export function isMapEmpty(map: ColumnMap): boolean {
  return ImportFieldKeys().every((k) => map[k] === null);
}

function ImportFieldKeys(): ImportFieldKey[] {
  return IMPORT_FIELDS.map((f) => f.key);
}

/** "2" / "2次" / "" → small non-negative integer, null when unreadable. */
export function parseCountCell(raw: string): number | null {
  if (!raw) return null;
  const text = raw.trim();
  if (!text) return null;
  const m = text.match(/\d+/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
}

/** "reading, focus" / "reading;专注" / "reading、focus" → trimmed names. */
export function parseTagList(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;、|/]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const DISTRACTION_WORD_KIND: Record<string, 'internal' | 'external' | 'unavoidable'> = {
  internal: 'internal',
  内部分心: 'internal',
  内在: 'internal',
  内部: 'internal',
  走神: 'internal',
  分心: 'internal',
  内: 'internal',
  external: 'external',
  外部分心: 'external',
  外在: 'external',
  外部: 'external',
  被打断: 'external',
  外: 'external',
  unavoidable: 'unavoidable',
  不可避免: 'unavoidable',
  不可避: 'unavoidable',
  客观: 'unavoidable',
};

/** Longest words first so "内部分心" is not read as 内部 + 分心. */
const DISTRACTION_SCAN_RE = new RegExp(
  `(${Object.keys(DISTRACTION_WORD_KIND)
    .sort((a, b) => b.length - a.length)
    .join('|')})\\s*(?:[x×*:]\\s*)?(\\d+)?`,
  'gi'
);

/**
 * "internal" / "external, unavoidable" / "内部2次" / "internal x2" → per-kind counts.
 *
 * Each entry in the cell stands for one distraction of that kind, so the cell is
 * a list rather than a number: the author writes down what pulled them away, not
 * how to tally it.
 */
export function parseDistractionCell(raw: string): { internal: number; external: number; unavoidable: number } {
  const totals = { internal: 0, external: 0, unavoidable: 0 };
  if (!raw) return totals;
  DISTRACTION_SCAN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  // eslint-disable-next-line no-cond-assign
  while ((m = DISTRACTION_SCAN_RE.exec(raw)) !== null) {
    const kind = DISTRACTION_WORD_KIND[m[1].toLowerCase()];
    if (!kind) continue;
    const count = m[2] ? Math.max(1, Number(m[2])) : 1;
    totals[kind] += count;
  }
  return totals;
}

/** "14:35" / "2:30 PM" / "下午2:30" / "1435" → minutes since midnight. */
export function parseClockCell(raw: string): number | null {
  if (!raw) return null;
  const text = raw.trim();
  if (!text) return null;
  const m = text.match(CLOCK_RE);
  if (m) {
    let hour = Number(m[1]);
    const minute = Number(m[2]);
    if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute > 59) return null;
    hour = applyPeriod(hour, text);
    if (hour === 24) hour = 0;
    if (hour > 23) return null;
    return hour * 60 + minute;
  }
  // "下午2点" / "9点半" / "14点30" — how a hand-written Chinese log reads.
  const cn = text.match(/(\d{1,2})\s*[点點时時]\s*(半|\d{1,2})?/);
  if (cn) {
    let hour = Number(cn[1]);
    const minute = cn[2] === '半' ? 30 : cn[2] ? Number(cn[2]) : 0;
    if (minute > 59) return null;
    hour = applyPeriod(hour, text);
    if (hour === 24) hour = 0;
    if (hour > 23) return null;
    return hour * 60 + minute;
  }
  // Bare 3-4 digit like "1435"
  if (/^\d{3,4}$/.test(text)) {
    const padded = text.padStart(4, '0');
    const hour = Number(padded.slice(0, 2));
    const minute = Number(padded.slice(2));
    if (hour > 23 || minute > 59) return null;
    return hour * 60 + minute;
  }
  return null;
}

/** Shared am/pm / 下午 / 凌晨 handling for a 12-hour clock reading. */
function applyPeriod(hour: number, text: string): number {
  const period = (text.match(PERIOD_RE) || [])[1]?.toLowerCase();
  if (!period) return hour;
  const isPm = period === 'pm' || period === 'p.m.' || period === '下午' || period === '晚上' || period === '中午';
  const isAm = period === 'am' || period === 'a.m.' || period === '上午' || period === '早上' || period === '凌晨';
  if (isPm && hour < 12) return hour + 12;
  if (isAm && hour === 12) return 0;
  return hour;
}

const RANGE_SPLIT_RE = /\s*(?:-|–|—|~|～|至|到)\s*/;

/**
 * "14:00-14:45" / "15:00 ~ 16:30" / "下午2点到3点半" → both ends.
 *
 * Time logs often keep one column for the whole span instead of two, so a single
 * cell has to be able to describe the start and the end at once.
 */
export function parseClockRangeCell(raw: string): { start: number; end: number } | null {
  if (!raw) return null;
  const text = raw.trim();
  if (!text) return null;
  const parts = text.split(RANGE_SPLIT_RE).filter((p) => p.trim() !== '');
  if (parts.length !== 2) return null;
  const start = parseClockCell(parts[0]);
  const end = parseClockCell(parts[1]);
  if (start === null || end === null) return null;
  return { start, end: liftEndIntoRange(start, end, parts[0], parts[1]) };
}

/**
 * "下午2点到3点半" — the period is written once and applies to both ends, so an
 * end that lands before the start is read as the same half of the day rather than
 * as a crossing into the next morning.
 *
 * Only applies when the period is on the start and missing on the end; a plain
 * "19:00 → 09:00" is a real overnight session and must be left alone.
 */
function liftEndIntoRange(start: number, end: number, startRaw: string, endRaw: string): number {
  if (end > start) return end;
  if (!PERIOD_RE.test(startRaw) || PERIOD_RE.test(endRaw)) return end;
  const shifted = end + 12 * 60;
  if (shifted > start && shifted - start <= 12 * 60) return shifted;
  return end;
}

/** "45m" / "45 min" / "1h 20m" / "1:20" / "90" → minutes. */
export function parseDurationCell(raw: string): number | null {
  if (!raw) return null;
  const text = raw.trim().toLowerCase();
  if (!text) return null;
  // "半小时" / "一个半小时" — written the way people actually say it.
  if (/^(?:一|个)\s*个?\s*半\s*(?:小时|小時)$/.test(text)) return 90;
  if (/^半\s*个?\s*(?:小时|小時)$/.test(text)) return 30;
  const hm = text.match(/^(?:(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|小时|時|時))?\s*(?:(\d+(?:\.\d+)?)\s*(?:m|min|mins|分钟|分))?$/);
  if (hm && (hm[1] || hm[2])) {
    const hours = hm[1] ? Number(hm[1]) : 0;
    const mins = hm[2] ? Number(hm[2]) : 0;
    const total = Math.round(hours * 60 + mins);
    return total > 0 ? total : null;
  }
  const colon = text.match(/^(\d{1,2}):(\d{2})$/);
  if (colon) {
    const total = Number(colon[1]) * 60 + Number(colon[2]);
    return total > 0 ? total : null;
  }
  const plain = text.match(/^(\d+(?:\.\d+)?)$/);
  if (plain) {
    const total = Math.round(Number(plain[1]));
    return total > 0 ? total : null;
  }
  return null;
}

/** "2026-11-27" / "2026/11/27" / "11-27" / "11/27" / "11月27日" → yyyy-MM-dd. */
export function parseDateCell(raw: string, fallbackYear: number): string | null {
  if (!raw) return null;
  const text = raw.trim();
  if (!text) return null;
  let m = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = text.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = text.match(/^(\d{1,2})[-/.](\d{1,2})$/);
  if (m) return ymd(fallbackYear, Number(m[1]), Number(m[2]));
  m = text.match(/^(\d{1,2})月(\d{1,2})日?$/);
  if (m) return ymd(fallbackYear, Number(m[1]), Number(m[2]));
  return null;
}

function ymd(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day);
  if (Number.isNaN(d.getTime())) return null;
  if (d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function clockLabel(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function toIso(dateStr: string, dayOffset: number, minutes: number): string {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, mo - 1, d + dayOffset, Math.floor(minutes / 60), minutes % 60, 0, 0);
  return dt.toISOString();
}

function matchObjective(raw: string, ctx: ImportContext): { id: string; label: string } {
  const target = raw.trim().toLowerCase();
  if (!target) return { id: 'free_study', label: 'Free Study' };
  const pick = (name: string, id: string) => ({ id, label: name });
  const major = ctx.majorDungeons.find((m) => m.name.trim().toLowerCase() === target);
  if (major) return pick(major.name, major.id);
  const sub = ctx.dungeons.find((d) => d.name.trim().toLowerCase() === target);
  if (sub) return pick(sub.name, sub.id);
  const majorLoose = ctx.majorDungeons.find((m) => m.name.trim().toLowerCase().includes(target));
  if (majorLoose) return pick(majorLoose.name, majorLoose.id);
  const subLoose = ctx.dungeons.find((d) => d.name.trim().toLowerCase().includes(target));
  if (subLoose) return pick(subLoose.name, subLoose.id);
  return { id: 'free_study', label: 'Free Study' };
}

function resolveTags(raw: string, ctx: ImportContext): { tagIds: string[]; tagLabels: string[]; unmatchedTags: string[] } {
  const names = parseTagList(raw);
  const byName = new Map((ctx.tags || []).map((t) => [t.name.trim().toLowerCase(), t]));
  const tagIds: string[] = [];
  const tagLabels: string[] = [];
  const unmatchedTags: string[] = [];
  names.forEach((name) => {
    const hit = byName.get(name.toLowerCase());
    if (!hit) {
      unmatchedTags.push(name);
      return;
    }
    if (!tagIds.includes(hit.id)) {
      tagIds.push(hit.id);
      tagLabels.push(hit.name);
    }
  });
  return { tagIds, tagLabels, unmatchedTags };
}

function overlapLabel(row: ImportRow, session: { startIso: string; endIso: string }): string | null {
  if (!row.startIso || !row.endIso) return null;
  const a1 = new Date(row.startIso).getTime();
  const a2 = new Date(row.endIso).getTime();
  const b1 = new Date(session.startIso).getTime();
  const b2 = new Date(session.endIso).getTime();
  if (![a1, a2, b1, b2].every((n) => Number.isFinite(n))) return null;
  const overlap = Math.min(a2, b2) - Math.max(a1, b1);
  return overlap > 0 ? session.startIso : null;
}

export interface ParseOptions {
  map?: ColumnMap;
  existing?: { startIso: string; endIso: string }[];
}

export function parseSessionImport(
  text: string,
  ctx: ImportContext,
  options: ParseOptions = {}
): ImportParseResult {
  const { format, delimiter } = detectFormat(text);
  if (format === 'empty') {
    return { rows: [], map: { ...EMPTY_MAP }, sourceColumns: [], hasHeader: false, format, dropped: 0 };
  }

  const table = splitLines(text, format, delimiter);
  if (table.length === 0) {
    return { rows: [], map: { ...EMPTY_MAP }, sourceColumns: [], hasHeader: false, format, dropped: 0 };
  }

  const hasHeader = looksLikeHeader(table[0]);
  const sourceColumns = hasHeader
    ? table[0].map((c) => c || '')
    : table[0].map((_, i) => `Column ${i + 1}`);
  const map = options.map ?? (hasHeader ? autoMapColumns(table[0]) : { ...EMPTY_MAP });
  const body = hasHeader ? table.slice(1) : table;

  const fallbackYear = (() => {
    const parsed = parseDateCell(ctx.defaultDate, new Date().getFullYear());
    return parsed ? Number(parsed.slice(0, 4)) : new Date().getFullYear();
  })();

  const cell = (row: string[], idx: number | null): string => {
    if (idx === null || idx < 0 || idx >= row.length) return '';
    return (row[idx] || '').trim();
  };

  const rows: ImportRow[] = [];
  let dropped = 0;
  /** Rows already accepted from this paste, used to spot self-overlaps. */
  const batch: { rowNumber: number; startIso: string; endIso: string }[] = [];

  body.forEach((raw, i) => {
    const rowNumber = i + (hasHeader ? 2 : 1);
    const joined = raw.join(' ').trim();
    if (!joined) {
      dropped++;
      return;
    }

    const issues: string[] = [];
    const dateRaw = cell(raw, map.date);
    const dateStr = dateRaw ? parseDateCell(dateRaw, fallbackYear) : null;
    if (dateRaw && !dateStr) issues.push(`unreadable date "${dateRaw}"`);
    const date = dateStr || ctx.defaultDate;

    const startRaw = cell(raw, map.start);
    const endRaw = cell(raw, map.end);
    const durationRaw = cell(raw, map.duration);

    // One cell may already carry the whole span ("14:00-14:45"), in which case it
    // wins over an empty end column.
    const span = parseClockRangeCell(startRaw);
    const startMin = span ? span.start : parseClockCell(startRaw);
    let endMin = span ? span.end : parseClockCell(endRaw);
    if (!span && startMin !== null && endMin !== null) {
      endMin = liftEndIntoRange(startMin, endMin, startRaw, endRaw);
    }
    const durationMin = parseDurationCell(durationRaw);

    if (startRaw && startMin === null) issues.push(`unreadable start "${startRaw}"`);
    if (endRaw && endMin === null) issues.push(`unreadable end "${endRaw}"`);

    // A duration or an end time both describe the span; the duration wins when
    // present because it is what the author actually wrote down.
    let dayOffset = 0;
    let focusMinutes = 0;
    if (startMin !== null) {
      if (durationMin) {
        focusMinutes = durationMin;
        // Leave dayOffset at 0: an end past 1440 rolls over inside Date itself.
        endMin = startMin + durationMin;
      } else if (endMin !== null) {
        if (endMin <= startMin) dayOffset = 1;
        focusMinutes = endMin - startMin + dayOffset * 24 * 60;
      }
    }
    if (focusMinutes > 24 * 60) {
      // Clamp both ends together, otherwise the stored end drifts past the
      // duration we report.
      focusMinutes = 24 * 60;
      if (startMin !== null) {
        endMin = startMin + focusMinutes;
        dayOffset = 0;
      }
    }

    if (startMin === null) issues.push('missing start time');
    else if (focusMinutes <= 0) issues.push('missing end time or duration');

    const objectiveRaw = cell(raw, map.objective);
    const objective = matchObjective(objectiveRaw, ctx);
    const locationRaw = cell(raw, map.location);
    const noteRaw = cell(raw, map.note);
    const tagRes = resolveTags(cell(raw, map.tags), ctx);
    // Two supported shapes: three separate count columns, or one column listing
    // the kinds ("internal, unavoidable"). They add up when both are present.
    const kindTotals = parseDistractionCell(cell(raw, map.distraction));
    const distractions = {
      internal: (parseCountCell(cell(raw, map.internal)) ?? 0) + kindTotals.internal,
      external: (parseCountCell(cell(raw, map.external)) ?? 0) + kindTotals.external,
      unavoidable: (parseCountCell(cell(raw, map.unavoidable)) ?? 0) + kindTotals.unavoidable,
    };

    const noteParts: string[] = [];
    if (objective.id === 'free_study' && objectiveRaw) noteParts.push(objectiveRaw);
    if (noteRaw) noteParts.push(noteRaw);
    const note = noteParts.join(' · ');

    const startIso = startMin !== null ? toIso(date, 0, startMin) : null;
    const endIso = startMin !== null && endMin !== null ? toIso(date, dayOffset, endMin) : null;

    const row: ImportRow = {
      // Stable across re-parses so per-row overrides survive edits to the text.
      key: `r${rowNumber}:${date || ''}:${startMin ?? ''}`,
      rowNumber,
      date: date || null,
      startClock: startMin !== null ? clockLabel(startMin) : null,
      endClock: endMin !== null ? clockLabel(endMin % (24 * 60)) : null,
      startIso,
      endIso,
      focusMinutes,
      objectiveId: objective.id,
      objectiveLabel: objective.label,
      objectiveRaw,
      location: locationRaw,
      tagIds: tagRes.tagIds,
      tagLabels: tagRes.tagLabels,
      unmatchedTags: tagRes.unmatchedTags,
      distractions,
      note,
      selected: issues.length === 0,
      issues,
      conflictsWith: null,
    };

    if (options.existing && row.startIso && row.endIso) {
      const hit = options.existing.find((s) => overlapLabel(row, s));
      if (hit) {
        row.conflictsWith = hit.startIso;
        row.selected = false;
        row.issues.push('overlaps an existing session');
      }
    }

    // Two rows of the same paste can collide with each other, which no amount of
    // comparing against history would catch. The earlier row wins; the later one
    // is flagged and left unchecked.
    if (row.startIso && row.endIso) {
      if (!row.conflictsWith) {
        const clash = batch.find((b) => overlapLabel(row, b));
        if (clash) {
          row.conflictsWith = clash.startIso;
          row.selected = false;
          row.issues.push(`overlaps row ${clash.rowNumber} above`);
        }
      }
      // A row already fighting with history does not get to veto later rows too.
      if (!row.conflictsWith) batch.push({ rowNumber, startIso: row.startIso, endIso: row.endIso });
    }

    rows.push(row);
  });

  return { rows, map, sourceColumns, hasHeader, format, dropped };
}

export function buildImportEntry(row: ImportRow): BulkCreateEntry | null {
  if (!row.startIso || !row.endIso || row.focusMinutes <= 0) return null;
  const d = row.distractions || { internal: 0, external: 0, unavoidable: 0 };
  const hasDistractions = d.internal > 0 || d.external > 0 || d.unavoidable > 0;
  return {
    objectiveId: row.objectiveId || 'free_study',
    startTime: row.startIso,
    endTime: row.endIso,
    focusDuration: row.focusMinutes,
    restDuration: 0,
    distractions: hasDistractions ? d : undefined,
    location: row.location.trim() || undefined,
    // Omit when empty so the session inherits its dungeon's tags instead.
    tags: row.tagIds.length > 0 ? row.tagIds : undefined,
    note: row.note.trim() || undefined,
  };
}

/**
 * The sample table behind the "Sample" button.
 *
 * Column names mirror the contract in `IMPORT_COLUMN_SPEC` (Chinese first, since
 * that is what a hand-kept log looks like) and the rows deliberately exercise the
 * three shapes the parser has to cope with: an explicit end time, a duration, and
 * a row that leaves both the date and the objective blank.
 */
export function buildImportTemplate(
  dateStr: string,
  options: { objective?: string; location?: string } = {}
): string {
  const obj = options.objective || 'Deep Work';
  const loc = options.location || 'Lab';
  const header = ['日期', '开始', '结束', '时长', '目标', '地点', '标签', '备注', '分心'].join('\t');
  const rows = [
    [dateStr, '09:00', '09:45', '', obj, loc, 'reading,focus', 'Reading group notes', ''],
    [dateStr, '10:00', '', '25m', obj, loc, 'writing', 'Outline draft', 'internal'],
    ['', '14:00', '', '50m', '', loc, '', 'Literature cards', 'external, unavoidable'],
  ];
  return [header, ...rows.map((r) => r.join('\t'))].join('\n');
}

/**
 * Second sample table: the time-log shape (one row per activity, a free-text
 * 事件 column and a coarse 分类 column) that people already keep by hand.
 *
 * Same parser, different column names — 事件 lands in the note and 分类 in the
 * tags, which is why no special-casing exists anywhere else.
 */
export function buildTimeLogTemplate(
  dateStr: string,
  options: { category?: string } = {}
): string {
  const cat = options.category || '';
  const header = ['日期', '开始', '结束', '时长', '事件', '分类'].join('\t');
  const rows = [
    [dateStr, '08:50', '09:20', '', 'Morning reading', cat],
    [dateStr, '09:25', '', '45m', 'Literature cards', cat],
    [dateStr, '10:20', '', '15m', 'Coffee break', ''],
    ['', '14:00', '', '1h 20m', 'Drafting the method section', cat],
  ];
  return [header, ...rows.map((r) => r.join('\t'))].join('\n');
}

export function formatImportSpan(row: ImportRow): string {
  if (!row.startClock) return '—';
  return row.endClock ? `${row.startClock}–${row.endClock}` : row.startClock;
}

export function formatImportMinutes(total: number): string {
  if (!total || total <= 0) return '0m';
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
