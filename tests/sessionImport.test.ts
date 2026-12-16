import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  autoMapColumns,
  buildImportTemplate,
  isMapEmpty,
  parseClockCell,
  parseDateCell,
  parseDistractionCell,
  parseDurationCell,
  parseSessionImport,
  buildImportEntry,
  buildTimeLogTemplate,
  type ImportContext,
} from '../src/lib/sessionImport';

const ctx: ImportContext = {
  defaultDate: '2026-12-01',
  locations: ['Home', 'Lab', 'Library'],
  majorDungeons: [{ id: 'm1', name: 'Thesis' } as any],
  dungeons: [{ id: 'd1', name: 'Literature review', parentId: 'm1' } as any],
};

const localIso = (hour: number, minute: number, day = 1) =>
  new Date(2026, 11, day, hour, minute, 0, 0).toISOString();

const isoAt = (year: number, month: number, day: number, hour: number, minute: number) =>
  new Date(year, month - 1, day, hour, minute, 0, 0).toISOString();

test('parses a tab separated block copied from Excel', () => {
  const text = [
    'Date\tStart\tEnd\tObjective\tLocation\tNote',
    '2026-12-01\t09:00\t09:45\tThesis\tLab\tReading',
    '2026-12-01\t10:00\t10:30\t\t\t',
  ].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.format, 'tsv');
  assert.equal(res.hasHeader, true);
  assert.equal(res.rows.length, 2);
  assert.equal(res.rows[0].startIso, localIso(9, 0));
  assert.equal(res.rows[0].endIso, localIso(9, 45));
  assert.equal(res.rows[0].focusMinutes, 45);
  assert.equal(res.rows[0].objectiveId, 'm1');
  assert.equal(res.rows[0].location, 'Lab');
  assert.equal(res.rows[1].objectiveId, 'free_study');
  assert.deepEqual(res.rows[1].issues, []);
});

test('parses a markdown table and skips the alignment row', () => {
  const text = [
    '| Date | Start | Duration | Task |',
    '| --- | --- | --- | --- |',
    '| 11-27 | 14:00 | 45m | Literature review |',
  ].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.format, 'markdown');
  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].date, '2026-11-27');
  assert.equal(res.rows[0].focusMinutes, 45);
  assert.equal(res.rows[0].objectiveId, 'd1');
});

test('handles quoted csv cells containing commas', () => {
  const text = ['date,start,end,note', '2026-12-01,09:00,09:30,"a, b"'].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.format, 'csv');
  assert.equal(res.rows[0].note, 'a, b');
});

test('falls back to the default date when the row only carries clock times', () => {
  const text = ['Start\tEnd', '22:00\t22:30'].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.rows[0].date, '2026-12-01');
  assert.equal(res.rows[0].startIso, localIso(22, 0));
});

test('rolls the end time into the next day when it is before the start', () => {
  const text = ['Date\tStart\tEnd', '2026-12-01\t23:40\t00:20'].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.rows[0].focusMinutes, 40);
  assert.equal(res.rows[0].endIso, localIso(0, 20, 2));
});

test('a duration that crosses midnight keeps its real length', () => {
  const text = ['Date\tStart\tDuration', '2026-11-28\t23:40\t40m'].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.rows[0].focusMinutes, 40);
  assert.equal(res.rows[0].endClock, '00:20');
  assert.equal(res.rows[0].endIso, isoAt(2026, 11, 29, 0, 20));
  assert.deepEqual(res.rows[0].issues, []);
});

test('a row with a duration but no start is flagged, not silently accepted', () => {
  const text = ['Date\tStart\tDuration', '2026-12-01\t\t30m'].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.rows[0].selected, false);
  assert.ok(res.rows[0].issues.some((i) => i.includes('missing start')));
  assert.equal(buildImportEntry(res.rows[0]), null);
});

test('accepts am/pm, chinese periods and bare four digit clocks', () => {
  assert.equal(parseClockCell('2:30 PM'), 14 * 60 + 30);
  assert.equal(parseClockCell('下午2:30'), 14 * 60 + 30);
  assert.equal(parseClockCell('12:05 AM'), 5);
  assert.equal(parseClockCell('1435'), 14 * 60 + 35);
  assert.equal(parseClockCell('9:00'), 9 * 60);
  assert.equal(parseClockCell('nonsense'), null);
});

test('accepts several duration spellings', () => {
  assert.equal(parseDurationCell('45m'), 45);
  assert.equal(parseDurationCell('1h 20m'), 80);
  assert.equal(parseDurationCell('1:20'), 80);
  assert.equal(parseDurationCell('90'), 90);
  assert.equal(parseDurationCell('2小时'), 120);
  assert.equal(parseDurationCell(''), null);
});

test('accepts several date spellings', () => {
  assert.equal(parseDateCell('2026-11-27', 2026), '2026-11-27');
  assert.equal(parseDateCell('2026/11/27', 2026), '2026-11-27');
  assert.equal(parseDateCell('11-27', 2026), '2026-11-27');
  assert.equal(parseDateCell('11月27日', 2026), '2026-11-27');
  assert.equal(parseDateCell('not a date', 2026), null);
});

test('maps header aliases longest first so start time wins over time', () => {
  const map = autoMapColumns(['日期', '开始时间', '结束时间', '时长', '任务', '地点']);
  assert.equal(map.date, 0);
  assert.equal(map.start, 1);
  assert.equal(map.end, 2);
  assert.equal(map.duration, 3);
  assert.equal(map.objective, 4);
  assert.equal(map.location, 5);
});

test('flags rows with no usable time instead of dropping them silently', () => {
  const text = ['Date\tStart\tEnd', '2026-12-01\t\t', '2026-12-01\t09:00\t09:30'].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.rows.length, 2);
  assert.equal(res.rows[0].selected, false);
  assert.ok(res.rows[0].issues.length > 0);
  assert.equal(res.rows[1].selected, true);
});

test('deselects rows that overlap an existing session', () => {
  const text = ['Date\tStart\tEnd', '2026-12-01\t09:00\t09:45'].join('\n');
  const res = parseSessionImport(text, ctx, {
    existing: [{ startIso: localIso(9, 30), endIso: localIso(10, 0) }],
  });
  assert.equal(res.rows[0].selected, false);
  assert.ok(res.rows[0].conflictsWith);
  assert.ok(res.rows[0].issues.some((i) => i.includes('overlaps')));
});

test('an explicit column map overrides the sniffed one', () => {
  const text = ['A\tB\tC', '2026-12-01\t09:00\t09:30'].join('\n');
  const res = parseSessionImport(text, ctx, {
    map: {
      date: 0,
      start: 1,
      end: 2,
      duration: null,
      objective: null,
      location: null,
      tags: null,
      note: null,
      distraction: null,
      internal: null,
      external: null,
      unavoidable: null,
    },
  });
  // "A / B / C" carries no digits, so it is treated as a header row.
  assert.equal(res.hasHeader, true);
  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].focusMinutes, 30);
});

test('an unrecognised header leaves the map empty so the user can map manually', () => {
  const text = ['A\tB\tC', '2026-12-01\t09:00\t09:30'].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.hasHeader, true);
  assert.ok(isMapEmpty(res.map));
});

test('builds a payload entry and refuses incomplete rows', () => {
  const text = ['Date\tStart\tEnd\tNote', '2026-12-01\t09:00\t09:30\thi'].join('\n');
  const res = parseSessionImport(text, ctx);
  const entry = buildImportEntry(res.rows[0]);
  assert.ok(entry);
  assert.equal(entry?.focusDuration, 30);
  assert.equal(entry?.restDuration, 0);
  assert.equal(entry?.note, 'hi');

  const broken = { ...res.rows[0], startIso: null };
  assert.equal(buildImportEntry(broken), null);
});

test('row keys stay stable when the text is re-parsed', () => {
  const text = ['Date\tStart\tEnd', '2026-12-01\t09:00\t09:30'].join('\n');
  const a = parseSessionImport(text, ctx);
  const b = parseSessionImport(text, ctx);
  assert.equal(a.rows[0].key, b.rows[0].key);
});

test('reads a single 分心 column that lists the kind of each distraction', () => {
  assert.deepEqual(parseDistractionCell(''), { internal: 0, external: 0, unavoidable: 0 });
  assert.deepEqual(parseDistractionCell('internal'), { internal: 1, external: 0, unavoidable: 0 });
  assert.deepEqual(parseDistractionCell('external, unavoidable'), { internal: 0, external: 1, unavoidable: 1 });
  assert.deepEqual(parseDistractionCell('internal, internal, external'), { internal: 2, external: 1, unavoidable: 0 });
  assert.deepEqual(parseDistractionCell('internal x2'), { internal: 2, external: 0, unavoidable: 0 });
  assert.deepEqual(parseDistractionCell('内部2次'), { internal: 2, external: 0, unavoidable: 0 });
  assert.deepEqual(parseDistractionCell('内部分心 外部分心'), { internal: 1, external: 1, unavoidable: 0 });
  assert.deepEqual(parseDistractionCell('whatever'), { internal: 0, external: 0, unavoidable: 0 });
});

test('the single 分心 column feeds the per-kind counters', () => {
  const text = ['日期\t开始\t时长\t分心', '2026-12-01\t09:00\t30m\texternal, unavoidable'].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.map.distraction, 3);
  assert.deepEqual(res.rows[0].distractions, { internal: 0, external: 1, unavoidable: 1 });
  const entry = buildImportEntry(res.rows[0]);
  assert.deepEqual(entry?.distractions, { internal: 0, external: 1, unavoidable: 1 });
});

test('separate count columns still work and add up with the 分心 column', () => {
  const text = [
    'Start\tEnd\tInternal\tExternal\t分心',
    '09:00\t09:30\t2\t1\tinternal',
  ].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.deepEqual(res.rows[0].distractions, { internal: 3, external: 1, unavoidable: 0 });
});

test('the sample template reads back cleanly with the documented column set', () => {
  const text = buildImportTemplate('2026-12-01', { objective: 'Thesis', location: 'Lab' });
  const lines = text.split('\n');
  assert.equal(lines[0], '日期\t开始\t结束\t时长\t目标\t地点\t标签\t备注\t分心');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.hasHeader, true);
  assert.equal(res.rows.length, 3);
  // An explicit end time and a duration both describe the span.
  assert.equal(res.rows[0].focusMinutes, 45);
  assert.equal(res.rows[1].focusMinutes, 25);
  assert.equal(res.rows[2].focusMinutes, 50);
  // The last row leaves date and objective blank on purpose.
  assert.equal(res.rows[2].date, '2026-12-01');
  assert.equal(res.rows[2].objectiveId, 'free_study');
  // Every sample row must be importable as-is.
  assert.deepEqual(
    res.rows.map((r) => r.issues),
    [[], [], []]
  );
  assert.equal(res.rows[1].distractions.internal, 1);
  assert.equal(res.rows[2].distractions.external, 1);
  assert.equal(res.rows[2].distractions.unavoidable, 1);
  assert.equal(res.rows[2].startClock, '14:00');
});

test('a single 时间 column holding the whole span works', () => {
  const text = [
    '日期\t时间\t事件',
    '2026-11-27\t14:00-14:45\t读文献',
    '2026-11-27\t15:00 ~ 16:30\t写作',
    '2026-11-27\t23:40-00:20\t夜读',
  ].join('\n');
  const res = parseSessionImport(text, ctx);
  // "时间" is a clock column, not a date one.
  assert.equal(res.map.start, 1);
  assert.equal(res.map.date, 0);
  assert.deepEqual(
    res.rows.map((r) => [r.startClock, r.endClock, r.focusMinutes]),
    [
      ['14:00', '14:45', 45],
      ['15:00', '16:30', 90],
      ['23:40', '00:20', 40],
    ]
  );
  assert.deepEqual(
    res.rows.map((r) => r.issues),
    [[], [], []]
  );
});

test('reads chinese 点 clock readings', () => {
  assert.equal(parseClockCell('下午2点'), 14 * 60);
  assert.equal(parseClockCell('下午2点半'), 14 * 60 + 30);
  assert.equal(parseClockCell('9点'), 9 * 60);
  assert.equal(parseClockCell('10点15'), 10 * 60 + 15);
  assert.equal(parseClockCell('23时05'), 23 * 60 + 5);
  const text = ['日期\t开始\t结束', '2026-11-27\t下午2点\t下午3点半'].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.rows[0].focusMinutes, 90);
});

test('a period written once applies to both ends, without eating real overnight spans', () => {
  // 下午 on the start only: the end is 15:30, not 03:30 the next morning.
  const shared = parseSessionImport(
    ['日期\t时间\t事件', '2026-11-27\t下午2点到3点半\t讨论'].join('\n'),
    ctx
  );
  assert.equal(shared.rows[0].focusMinutes, 90);

  // No period anywhere: these are genuine crossings into the next day.
  const overnight = parseSessionImport(
    ['日期\t开始\t结束', '2026-11-27\t19:00\t09:00', '2026-11-27\t22:00\t06:00'].join('\n'),
    ctx
  );
  assert.deepEqual(
    overnight.rows.map((r) => r.focusMinutes),
    [14 * 60, 8 * 60]
  );
});

test('accepts spoken durations', () => {
  assert.equal(parseDurationCell('半小时'), 30);
  assert.equal(parseDurationCell('半个小时'), 30);
  assert.equal(parseDurationCell('一个半小时'), 90);
  assert.equal(parseDurationCell('个半小时'), 90);
});

test('two rows of the same paste that overlap each other are caught', () => {
  const text = [
    'Date\tStart\tEnd',
    '2026-12-01\t14:00\t15:00',
    '2026-12-01\t14:30\t15:30',
    '2026-12-01\t16:00\t16:30',
  ].join('\n');
  const res = parseSessionImport(text, ctx);
  assert.equal(res.rows[0].selected, true);
  assert.equal(res.rows[1].selected, false);
  assert.ok(res.rows[1].issues.some((i) => i.includes('overlaps row 2')));
  assert.equal(res.rows[2].selected, true);
});

test('a row that only clashes with history does not veto the next row', () => {
  const text = ['Date\tStart\tEnd', '2026-12-01\t10:00\t11:00', '2026-12-01\t10:30\t10:45'].join('\n');
  const res = parseSessionImport(text, ctx, {
    existing: [{ startIso: localIso(10, 0), endIso: localIso(10, 10) }],
  });
  assert.equal(res.rows[0].selected, false);
  assert.ok(res.rows[0].issues.some((i) => i.includes('existing session')));
  // Row 3 overlaps row 2, but row 2 is already out of the running, and row 3
  // itself never touches the stored session at 10:00-10:10.
  assert.equal(res.rows[1].selected, true);
});

test('the time-log sample goes through the same parser without special casing', () => {
  const text = buildTimeLogTemplate('2026-12-01', { category: 'Study' });
  assert.equal(text.split('\n')[0], '日期\t开始\t结束\t时长\t事件\t分类');
  const res = parseSessionImport(text, { ...ctx, tags: [{ id: 'tg1', name: 'Study' }] });
  assert.equal(res.rows.length, 4);
  assert.deepEqual(
    res.rows.map((r) => r.issues),
    [[], [], [], []]
  );
  // 事件 → note, 分类 → tags, and there is no objective column at all.
  assert.equal(res.rows[0].note, 'Morning reading');
  assert.deepEqual(res.rows[0].tagLabels, ['Study']);
  assert.equal(res.rows[0].objectiveId, 'free_study');
  // Explicit end, then two durations, then a duration that crosses an hour.
  assert.equal(res.rows[0].focusMinutes, 30);
  assert.equal(res.rows[1].focusMinutes, 45);
  assert.equal(res.rows[3].focusMinutes, 80);
  // Blank date and blank 分类 are both fine.
  assert.equal(res.rows[3].date, '2026-12-01');
  assert.deepEqual(res.rows[2].unmatchedTags, []);
});
