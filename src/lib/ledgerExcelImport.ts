import JSZip from 'jszip';
import type { LedgerCategory, LedgerEntry, Tag } from '../types';
import {
  chainParsedTokensToEntries,
  matchCategoryByLabel,
  parseClockInput,
  parseShorthandLedgerText,
} from './ledgerUtils';

export interface ParsedExcelRowToken {
  date: string;
  hhmm: string;
  event: string;
  categoryRaw: string;
  note: string;
  output: string;
  estimated: boolean;
}

export interface ExcelImportPreview {
  sheetName: string;
  tokens: ParsedExcelRowToken[];
  rawCategories: string[];
  dates: string[];
  entries: LedgerEntry[];
  warnings: string[];
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

/**
 * Converts an Excel 1900-epoch serial number to YYYY-MM-DD.
 * Excel treats 1900 as a leap year (serial 60 = 1900-02-29), so base is 1899-12-30 UTC.
 */
export function excelSerialToDateString(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 20000 || serial > 90000) return null;
  const days = Math.floor(serial);
  const utcMs = Date.UTC(1899, 11, 30) + days * 86400_000;
  const d = new Date(utcMs);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Converts an Excel fractional day (0..1) or datetime serial into "HH:mm".
 */
export function excelFractionToHHMM(val: number): string | null {
  if (!Number.isFinite(val) || val < 0) return null;
  const frac = val % 1;
  const totalMins = Math.round(frac * 1440) % 1440;
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function parseSharedStringsXml(xml: string): string[] {
  const strings: string[] = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = siRe.exec(xml)) !== null) {
    const body = m[1];
    const parts: string[] = [];
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(body)) !== null) {
      parts.push(decodeXmlEntities(tm[1]));
    }
    strings.push(parts.join(''));
  }
  return strings;
}

function parseSheetRowsXml(xml: string, sharedStrings: string[]): string[][] {
  const rows: string[][] = [];
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rm: RegExpExecArray | null;
  while ((rm = rowRe.exec(xml)) !== null) {
    const rowBody = rm[1];
    const cells: string[] = [];
    const cellRe = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
    let cm: RegExpExecArray | null;
    while ((cm = cellRe.exec(rowBody)) !== null) {
      const attrs = cm[1];
      const inner = cm[2];
      const rMatch = attrs.match(/\br="([A-Z]+\d+)"/i);
      const tMatch = attrs.match(/\bt="([^"]+)"/i);
      const colIdx = rMatch ? colRefToIndex(rMatch[1]) : cells.length;
      const cellType = tMatch ? tMatch[1] : '';

      let value = '';
      if (cellType === 'inlineStr') {
        const tParts: string[] = [];
        const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tm: RegExpExecArray | null;
        while ((tm = tRe.exec(inner)) !== null) {
          tParts.push(decodeXmlEntities(tm[1]));
        }
        value = tParts.join('');
      } else {
        const vMatch = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        if (vMatch) {
          const rawV = decodeXmlEntities(vMatch[1]);
          if (cellType === 's') {
            const idx = Number(rawV);
            value = Number.isFinite(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
          } else {
            value = rawV;
          }
        }
      }

      while (cells.length <= colIdx) cells.push('');
      cells[colIdx] = value;
    }
    if (cells.some((c) => c.trim() !== '')) {
      rows.push(cells);
    }
  }
  return rows;
}

function parseFlexibleDateCell(raw: string): string | null {
  const s = (raw || '').trim();
  if (!s) return null;
  if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(s)) {
    const [y, m, d] = s.slice(0, 10).split(/[-/.]/).map(Number);
    if (y && m && d) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  const num = Number(s);
  if (Number.isFinite(num) && num >= 20000) {
    return excelSerialToDateString(num);
  }
  return null;
}

function parseFlexibleTimeCell(raw: string): string | null {
  const s = (raw || '').trim();
  if (!s) return null;
  const clock = parseClockInput(s.slice(0, 5));
  if (clock) return clock;
  const num = Number(s);
  if (Number.isFinite(num) && num >= 0) {
    return excelFractionToHHMM(num);
  }
  return null;
}

/**
 * Parses a Lyubishev `.xlsx` workbook (e.g. `lyubishev_records_202612_v9.xlsx`)
 * directly in the browser using JSZip — zero external heavy spreadsheet deps.
 */
export async function parseLyubishevXlsxBuffer(
  buffer: ArrayBuffer | Uint8Array,
  categories: LedgerCategory[],
  tags: Tag[],
  categoryOverrides?: Record<string, string | null>,
  dayStartHour = 4
): Promise<ExcelImportPreview> {
  const zip = await JSZip.loadAsync(buffer);
  const warnings: string[] = [];

  const sharedStringsFile = zip.file('xl/sharedStrings.xml');
  const sharedStrings = sharedStringsFile
    ? parseSharedStringsXml(await sharedStringsFile.async('string'))
    : [];

  // Resolve target worksheet ("明细记录" preferred, else first sheet)
  let sheetPath = 'xl/worksheets/sheet1.xml';
  let sheetName = 'Sheet1';
  const wbFile = zip.file('xl/workbook.xml');
  const relsFile = zip.file('xl/_rels/workbook.xml.rels');

  if (wbFile && relsFile) {
    const wbXml = await wbFile.async('string');
    const relsXml = await relsFile.async('string');
    const relMap = new Map<string, string>();
    const relRe = /<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g;
    let rm: RegExpExecArray | null;
    while ((rm = relRe.exec(relsXml)) !== null) {
      relMap.set(rm[1], rm[2]);
    }

    const sheets: Array<{ name: string; rId: string }> = [];
    const shRe = /<sheet\b[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g;
    let sm: RegExpExecArray | null;
    while ((sm = shRe.exec(wbXml)) !== null) {
      sheets.push({ name: decodeXmlEntities(sm[1]), rId: sm[2] });
    }

    const chosen =
      sheets.find((s) => /明细|记录|ledger|log/i.test(s.name)) || sheets[0];
    if (chosen) {
      sheetName = chosen.name;
      const target = relMap.get(chosen.rId);
      if (target) {
        sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^xl\//, '')}`;
      }
    }
  }

  const sheetFile = zip.file(sheetPath) || zip.file('xl/worksheets/sheet1.xml');
  if (!sheetFile) {
    throw new Error('Could not find worksheet data inside the .xlsx file.');
  }

  const rawRows = parseSheetRowsXml(await sheetFile.async('string'), sharedStrings);
  if (rawRows.length < 2) {
    return { sheetName, tokens: [], rawCategories: [], dates: [], entries: [], warnings: ['Worksheet appears empty.'] };
  }

  // Detect columns from header row
  const header = rawRows[0].map((h) => h.trim().toLowerCase());
  const findCol = (patterns: RegExp[], fallback: number): number => {
    const idx = header.findIndex((h) => patterns.some((p) => p.test(h)));
    return idx >= 0 ? idx : fallback;
  };

  const colDate = findCol([/日期|date/], 0);
  const colTime = findCol([/开始时间|start|时间/], 2);
  const colEvent = findCol([/事件|event|内容|activity/], 4);
  const colCat = findCol([/分类|类别|category/], 5);
  const colNote = findCol([/note|备注|说明/], 6);
  const colOut = findCol([/产出|output/], 7);
  const colEst = findCol([/估算|拆分|estimated/], 8);

  const tokens: ParsedExcelRowToken[] = [];
  const rawCatsSet = new Set<string>();
  const datesSet = new Set<string>();

  for (let i = 1; i < rawRows.length; i++) {
    const row = rawRows[i];
    const dateStr = parseFlexibleDateCell(row[colDate] || '');
    const hhmm = parseFlexibleTimeCell(row[colTime] || '');
    if (!dateStr || !hhmm) continue;

    const event = (row[colEvent] || '').trim();
    const categoryRaw = (row[colCat] || '').trim();
    const note = (row[colNote] || '').trim();
    const output = (row[colOut] || '').trim();
    const estRaw = (row[colEst] || '').trim();
    const estimated = estRaw === '是' || /^true|yes|1$/i.test(estRaw);

    if (categoryRaw) rawCatsSet.add(categoryRaw);
    datesSet.add(dateStr);

    tokens.push({
      date: dateStr,
      hhmm,
      event,
      categoryRaw,
      note,
      output,
      estimated,
    });
  }

  // Apply category overrides if user remapped raw Excel categories in preview
  const resolvedTokens = tokens.map((t) => {
    if (categoryOverrides && t.categoryRaw && Object.prototype.hasOwnProperty.call(categoryOverrides, t.categoryRaw)) {
      const targetId = categoryOverrides[t.categoryRaw];
      const catObj = categories.find((c) => c.id === targetId);
      return { ...t, categoryRaw: catObj ? catObj.name : '' };
    }
    return t;
  });

  const entries = chainParsedTokensToEntries(
    resolvedTokens,
    categories,
    tags,
    'excel_import',
    dayStartHour
  );

  // Deduplicate exact identical consecutive rows (guards against raw v7-style double rows)
  const deduped: LedgerEntry[] = [];
  for (const e of entries) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.startedAt === e.startedAt && prev.event === e.event) {
      warnings.push(`Skipped duplicate row at ${e.settlementDate} ${e.event}`);
      continue;
    }
    deduped.push(e);
  }

  return {
    sheetName,
    tokens,
    rawCategories: Array.from(rawCatsSet),
    dates: Array.from(datesSet).sort(),
    entries: deduped,
    warnings,
  };
}

/**
 * Helper to build default raw-category -> LedgerCategory ID mapping for the import preview UI.
 */
export function buildDefaultCategoryImportMap(
  rawCategories: string[],
  categories: LedgerCategory[]
): Record<string, string | null> {
  const map: Record<string, string | null> = {};
  for (const raw of rawCategories) {
    map[raw] = matchCategoryByLabel(raw, categories);
  }
  return map;
}

/**
 * Convenience wrapper for CSV / plain-text file upload.
 */
export function parseLyubishevTextFile(
  text: string,
  defaultDate: string,
  categories: LedgerCategory[],
  tags: Tag[],
  dayStartHour = 4
): LedgerEntry[] {
  return parseShorthandLedgerText(text, defaultDate, categories, tags, dayStartHour);
}
