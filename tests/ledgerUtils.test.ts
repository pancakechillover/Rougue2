import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInitialLedgerDefaults,
  buildPointIso,
  computeCategoryTagBreakdown,
  getEntryDurationMinutes,
  insertPointEntry,
  LEDGER_CAT_IDS,
  mergeImportedLedgerEntries,
  parseClockInput,
  parseShorthandLedgerText,
  resolveCategoryFromTag,
  splitLedgerEntry,
  updatePointStartTime,
} from '../src/lib/ledgerUtils';
import {
  excelFractionToHHMM,
  excelSerialToDateString,
  parseLyubishevXlsxBuffer,
} from '../src/lib/ledgerExcelImport';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

test('buildInitialLedgerDefaults seeds 7 categories and 9 linked starter tags', () => {
  const init = buildInitialLedgerDefaults([]);
  assert.equal(init.ledgerCategories.length, 7);
  assert.deepEqual(
    init.ledgerCategories.map((c) => c.name),
    ['Work', 'Study', 'Life', 'Leisure', 'Social', 'Sleep', 'Drift']
  );
  assert.equal(init.tags.length, 9);
  const thesis = init.tags.find((t) => t.name === 'Thesis');
  assert.equal(thesis?.categoryId, LEDGER_CAT_IDS.work);
  assert.equal(resolveCategoryFromTag(thesis?.id, init.tags), LEDGER_CAT_IDS.work);
});

test('parseClockInput normalizes compact and colon time strings', () => {
  assert.equal(parseClockInput('1018'), '10:18');
  assert.equal(parseClockInput('9:5'), '09:05');
  assert.equal(parseClockInput('0:24'), '00:24');
  assert.equal(parseClockInput('23:59'), '23:59');
  assert.equal(parseClockInput('25:00'), null);
});

test('insertPointEntry auto-chains previous entry and updatePointStartTime ripples cleanly', () => {
  const t1 = buildPointIso('2026-12-15', '10:00');
  const t2 = buildPointIso('2026-12-15', '11:00', t1);
  const t3 = buildPointIso('2026-12-15', '12:30', t2);

  let list = insertPointEntry([], {
    settlementDate: '2026-12-15',
    startedAt: t1,
    event: 'Thesis',
    categoryId: LEDGER_CAT_IDS.work,
    source: 'point',
  }).entries;

  list = insertPointEntry(list, {
    settlementDate: '2026-12-15',
    startedAt: t2,
    event: 'Lunch',
    categoryId: LEDGER_CAT_IDS.life,
    source: 'point',
  }).entries;

  list = insertPointEntry(list, {
    settlementDate: '2026-12-15',
    startedAt: t3,
    event: 'Reading',
    categoryId: LEDGER_CAT_IDS.study,
    source: 'point',
  }).entries;

  assert.equal(list.length, 3);
  assert.equal(getEntryDurationMinutes(list[0]), 60);
  assert.equal(getEntryDurationMinutes(list[1]), 90);

  // Ripple second entry start from 11:00 -> 11:15
  const t2Updated = buildPointIso('2026-12-15', '11:15', t1);
  const rippled = updatePointStartTime(list, list[1].id, t2Updated);
  assert.equal(getEntryDurationMinutes(rippled[0]), 75);
  assert.equal(getEntryDurationMinutes(rippled[1]), 75);
});

test('splitLedgerEntry splits a mixed block into two estimated contiguous segments', () => {
  const t1 = buildPointIso('2026-12-15', '19:00');
  const t2 = buildPointIso('2026-12-15', '20:20', t1);
  const splitIso = buildPointIso('2026-12-15', '19:45', t1);

  const split = splitLedgerEntry(
    [
      {
        id: 'e1',
        settlementDate: '2026-12-15',
        startedAt: t1,
        endedAt: t2,
        event: 'Dinner + Gaming',
        categoryId: LEDGER_CAT_IDS.life,
        source: 'point',
      },
    ],
    'e1',
    splitIso,
    { event: 'Gaming', categoryId: LEDGER_CAT_IDS.leisure }
  );

  assert.equal(split.length, 2);
  assert.equal(getEntryDurationMinutes(split[0]), 45);
  assert.equal(getEntryDurationMinutes(split[1]), 35);
  assert.equal(split[0].estimated, true);
  assert.equal(split[1].estimated, true);
  assert.equal(split[1].categoryId, LEDGER_CAT_IDS.leisure);
});

test('parseShorthandLedgerText parses inline notebook shorthand and closes trailing anchor', () => {
  const { ledgerCategories, tags } = buildInitialLedgerDefaults([]);
  const parsed = parseShorthandLedgerText(
    '1018 玩手机 1100 写论文 1230 吃饭 1300',
    '2026-12-15',
    ledgerCategories,
    tags
  );
  assert.equal(parsed.length, 3);
  assert.equal(getEntryDurationMinutes(parsed[0]), 42);
  assert.equal(parsed[0].categoryId, LEDGER_CAT_IDS.drift);
  assert.equal(getEntryDurationMinutes(parsed[1]), 90);
  assert.equal(parsed[1].categoryId, LEDGER_CAT_IDS.work);
  assert.equal(getEntryDurationMinutes(parsed[2]), 30);
  assert.equal(parsed[2].categoryId, LEDGER_CAT_IDS.life);
});

test('mergeImportedLedgerEntries prefers imported ledger on conflicting dates', () => {
  const existing = [
    {
      id: 'old_1',
      settlementDate: '2026-12-10',
      startedAt: buildPointIso('2026-12-10', '10:00'),
      endedAt: buildPointIso('2026-12-10', '11:00'),
      event: 'Legacy Focus',
      categoryId: LEDGER_CAT_IDS.work,
      source: 'legacy_session' as const,
    },
    {
      id: 'keep_1',
      settlementDate: '2026-11-20',
      startedAt: buildPointIso('2026-11-20', '10:00'),
      endedAt: buildPointIso('2026-11-20', '11:00'),
      event: 'Earlier Unconflicted',
      categoryId: LEDGER_CAT_IDS.work,
      source: 'legacy_session' as const,
    },
  ];
  const imported = [
    {
      id: 'xls_1',
      settlementDate: '2026-12-10',
      startedAt: buildPointIso('2026-12-10', '07:21'),
      endedAt: buildPointIso('2026-12-10', '07:47'),
      event: 'Excel Entry',
      categoryId: LEDGER_CAT_IDS.life,
      source: 'excel_import' as const,
    },
  ];

  const { merged, replacedCount } = mergeImportedLedgerEntries(existing, imported);
  assert.equal(replacedCount, 1);
  assert.equal(merged.length, 2);
  assert.equal(merged.some((e) => e.id === 'old_1'), false);
  assert.equal(merged.some((e) => e.id === 'keep_1'), true);
  assert.equal(merged.some((e) => e.id === 'xls_1'), true);
});

test('excel date/time serial converters work accurately', () => {
  assert.equal(excelSerialToDateString(46353), '2026-11-27');
  assert.equal(excelFractionToHHMM(14.5 / 24), '14:30');
});

test('parseLyubishevXlsxBuffer imports real v9 workbook cleanly when present', async () => {
  const v9Path = resolve(process.cwd(), '..', 'lyubishev_records_202612_v9.xlsx');
  if (!existsSync(v9Path)) return;
  const buf = readFileSync(v9Path);
  const { ledgerCategories, tags } = buildInitialLedgerDefaults([]);
  const preview = await parseLyubishevXlsxBuffer(buf, ledgerCategories, tags);
  assert.equal(preview.sheetName, '明细记录');
  assert.ok(preview.dates.length >= 17, `Expected >=17 dates, got ${preview.dates.length}`);
  assert.ok(preview.entries.length >= 346, `Expected >=346 entries, got ${preview.entries.length}`);
  const bd = computeCategoryTagBreakdown(preview.entries, ledgerCategories, tags);
  assert.ok(bd.awakeTotal > 14000, `Expected >14000 awake minutes, got ${bd.awakeTotal}`);
});
