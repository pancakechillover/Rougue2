/**
 * Pins the contract behind "the session note and the journal bullet are the
 * same text".
 *
 * The bullet has no hidden id — the user asked for plain Markdown they can
 * retype — so the only thing tying a line to a session is the time, the length
 * and the dungeon name written at the front of it. These tests cover both
 * directions plus the two ways that contract can go wrong: two sessions in the
 * same minute stealing each other's line, and a line the user deleted being
 * mistaken for "clear this note".
 */
import test from 'node:test';
import assert from 'node:assert';

import {
  buildNotePrefix,
  extractNoteForSession,
  formatNoteTime,
  keyForSession,
  reconcileDayNotes,
  removeNoteLine,
  resolveDungeonName,
  resolveNoteTargetSession,
  upsertNoteLine,
} from '../src/lib/sessionJournalSync';
import type { Dungeon, MajorDungeon, StudySession } from '../src/types';

const dungeons = [
  { id: 'd1', name: '单词' },
  { id: 'd2', name: '代码' },
] as unknown as Dungeon[];

const nameOf = (id: string) => resolveDungeonName(id, dungeons, [] as MajorDungeon[]);

const session = (over: Partial<StudySession> = {}): StudySession => ({
  id: 's1',
  dungeonId: 'd1',
  duration: 25,
  focusDuration: 25,
  restDuration: 0,
  timestamp: '2026-03-02T06:35:00.000Z',
  coinsEarned: 0,
  xpEarned: 0,
  ...over,
});

const keyOf = (s: StudySession) => keyForSession(s, nameOf);

test('a new note appends one bullet and leaves the writing alone', () => {
  const before = '上午状态不错。\n\n下午计数又错了一次。';
  const after = upsertNoteLine(before, keyOf(session()), '第三组开始走神');

  assert.strictEqual(
    after,
    `${before}\n${buildNotePrefix(keyOf(session()))}第三组开始走神`
  );
  assert.ok(after.startsWith(before), 'the reflection text must not be rewritten');
});

test('retyping the note replaces the bullet in place', () => {
  const key = keyOf(session());
  const seeded = upsertNoteLine('开头一段。', key, '旧的内容');

  assert.strictEqual(
    upsertNoteLine(seeded, key, '新 的 内容'),
    `开头一段。\n${buildNotePrefix(key)}新 的 内容`
  );
  // Order and neighbours survive the edit.
  assert.strictEqual(seeded.split('\n').length, 2);
});

test('clearing the note removes the bullet, not the line next to it', () => {
  const day = [
    '复盘第一段。',
    `${buildNotePrefix(keyOf(session()))}要删掉的`,
    `${buildNotePrefix(keyOf(session({ id: 's2', dungeonId: 'd2' })))}保留`,
  ].join('\n');

  const after = upsertNoteLine(day, keyOf(session()), '');

  assert.strictEqual(
    after,
    ['复盘第一段。', `${buildNotePrefix(keyOf(session({ id: 's2', dungeonId: 'd2' })))}保留`].join('\n')
  );
});

test('emptying a note that never had a bullet is a no-op', () => {
  assert.strictEqual(upsertNoteLine('只有正文。', keyOf(session()), ''), '只有正文。');
  assert.strictEqual(upsertNoteLine('', keyOf(session()), ''), '');
});

test('a moved session takes its bullet with it', () => {
  const before = keyOf(session());
  const moved = keyOf(session({ timestamp: '2026-03-02T09:10:00.000Z' }));
  const day = `正文。\n${buildNotePrefix(before)}内容`;

  const stripped = removeNoteLine(day, before);
  assert.strictEqual(stripped, '正文。');
  assert.strictEqual(
    upsertNoteLine(stripped, moved, '内容'),
    `正文。\n${buildNotePrefix(moved)}内容`
  );
});

test('the journal bullet is the source of truth when it is edited', () => {
  const s = session();
  const day = `${buildNotePrefix(keyOf(s))}改成这句`;

  const next = reconcileDayNotes([s], day, nameOf);

  assert.ok(next, 'editing the bullet must change the session');
  assert.strictEqual(next?.[0].note, '改成这句');
  assert.strictEqual(next?.[0].id, 's1');
});

test('untouched bullets report no change', () => {
  const s = session({ note: '原样' });
  const day = `${buildNotePrefix(keyOf(s))}原样`;
  assert.strictEqual(reconcileDayNotes([s], day, nameOf), null);
});

test('deleting a bullet is not read as clearing the note', () => {
  const s = session({ note: '别丢' });
  assert.strictEqual(reconcileDayNotes([s], '只剩正文。', nameOf), null);
});

test('two sessions in the same minute keep their own text', () => {
  const a = session({ id: 'a', dungeonId: 'd1', note: '' });
  const b = session({ id: 'b', dungeonId: 'd2', note: '' });
  const day = [
    `${buildNotePrefix(keyOf(a))}单词那句`,
    `${buildNotePrefix(keyOf(b))}代码那句`,
  ].join('\n');

  const next = reconcileDayNotes([a, b], day, nameOf);

  assert.strictEqual(next?.[0].note, '单词那句');
  assert.strictEqual(next?.[1].note, '代码那句');
});

test('an ambiguous time never matches on the clock alone', () => {
  const a = session({ id: 'a', dungeonId: 'd1' });
  const b = session({ id: 'b', dungeonId: 'd2' });
  // Neither line names a dungeon either session has, so only the time matches.
  const day = [
    `${buildNotePrefix(keyOf(a))}一号`,
    `${buildNotePrefix(keyOf(b))}二号`,
  ].join('\n').replace(/单词|代码/g, '别的任务');

  assert.strictEqual(extractNoteForSession(day, keyOf(a)), null);
  assert.strictEqual(reconcileDayNotes([a, b], day, nameOf), null);
});

test('a uniquely timed line still matches after a manual rename', () => {
  const s = session();
  const day = `- ${formatNoteTime(s.timestamp)} - 25m - 背单词 - 手动改过`;

  assert.strictEqual(extractNoteForSession(day, keyOf(s)), '手动改过');
  assert.strictEqual(reconcileDayNotes([s], day, nameOf)?.[0].note, '手动改过');
});

test('a note containing " - " survives because only the prefix is parsed', () => {
  const s = session();
  const day = `${buildNotePrefix(keyOf(s))}算比值 - 差 0.3 - 明天重跑`;
  assert.strictEqual(extractNoteForSession(day, keyOf(s)), '算比值 - 差 0.3 - 明天重跑');
});

test('free study resolves to a stable name on both ends', () => {
  assert.strictEqual(resolveDungeonName('free_study', dungeons), 'Free Study');
  assert.strictEqual(resolveDungeonName(undefined, dungeons), 'Free Study');
  assert.strictEqual(resolveDungeonName('missing', dungeons), 'Free Study');
  assert.strictEqual(resolveDungeonName('d2', dungeons), '代码');
});

// The timer's note box writes to whatever this returns. Getting it wrong means
// the note lands on a session the user is not looking at, and the row they just
// finished never changes.
test('the note box follows the newest session, whatever the array order is', () => {
  const old = session({ id: 'old', timestamp: '2026-03-01T10:00:00.000Z' });
  const mid = session({ id: 'mid', timestamp: '2026-03-02T10:00:00.000Z' });
  const newest = session({ id: 'new', timestamp: '2026-03-03T10:00:00.000Z' });

  // Newest last (insertion order).
  assert.strictEqual(resolveNoteTargetSession([old, mid, newest], 'new')?.id, 'new');
  // Newest first (a save that was stored in reverse).
  assert.strictEqual(resolveNoteTargetSession([newest, mid, old], 'new')?.id, 'new');
  // No stamp at all: still the newest, not the tail of the array.
  assert.strictEqual(resolveNoteTargetSession([newest, mid, old], null)?.id, 'new');
});

test('a stamp that no longer exists falls back to the newest session', () => {
  const mid = session({ id: 'mid', timestamp: '2026-03-02T10:00:00.000Z' });
  const newest = session({ id: 'new', timestamp: '2026-03-03T10:00:00.000Z' });
  assert.strictEqual(resolveNoteTargetSession([mid, newest], 'deleted')?.id, 'new');
});

test('a session created after the timer one wins, so the box edits the top row', () => {
  const timer = session({ id: 'timer', timestamp: '2026-03-03T10:00:00.000Z' });
  const later = session({ id: 'checkin', timestamp: '2026-03-03T11:00:00.000Z' });
  assert.strictEqual(resolveNoteTargetSession([timer, later], 'timer')?.id, 'checkin');
});

test('empty history has no note target', () => {
  assert.strictEqual(resolveNoteTargetSession([], 'anything'), null);
});

test('new bullet format prints start–end span, configured focus minutes, and pipe separators', () => {
  // Paused mid-session: wall-clock span is 40m (14:00–14:40), but configured focus is 25m
  const paused = session({
    startTime: '2026-03-02T06:00:00.000Z',
    endTime: '2026-03-02T06:40:00.000Z',
    timestamp: '2026-03-02T06:40:00.000Z',
    focusDuration: 25,
    restDuration: 5,
    duration: 30,
  });
  const key = keyOf(paused);
  const startClock = formatNoteTime(paused.startTime!);
  const endClock = formatNoteTime(paused.endTime!);
  assert.strictEqual(buildNotePrefix(key), `- ${startClock}–${endClock} 25m | 单词 | `);

  const day = upsertNoteLine('', key, '中间暂停了15分钟 | 还能继续');
  assert.strictEqual(day, `- ${startClock}–${endClock} 25m | 单词 | 中间暂停了15分钟 | 还能继续`);
  assert.strictEqual(extractNoteForSession(day, key), '中间暂停了15分钟 | 还能继续');

  const edited = day.replace('中间暂停了15分钟 | 还能继续', '改后的笔记');
  const next = reconcileDayNotes([paused], edited, nameOf);
  assert.strictEqual(next?.[0].note, '改后的笔记');
});

test('legacy journal lines with dashes keep reconciling against migrated start/end sessions', () => {
  const migrated = session({
    startTime: '2026-03-02T06:10:00.000Z',
    endTime: '2026-03-02T06:35:00.000Z',
    timestamp: '2026-03-02T06:35:00.000Z',
  });
  const legacyDay = `- ${formatNoteTime(migrated.endTime!)} - 25m - 单词 - 旧日记内容`;
  assert.strictEqual(extractNoteForSession(legacyDay, keyOf(migrated)), '旧日记内容');
  const next = reconcileDayNotes([migrated], legacyDay, nameOf);
  assert.strictEqual(next?.[0].note, '旧日记内容');
});

test('formatNoteTime always outputs zero-padded 24h HH:mm and reconciles legacy 12h AM/PM journal lines', () => {
  const morning = new Date(2026, 11, 1, 9, 5, 0);
  const afternoon = new Date(2026, 11, 1, 14, 35, 0);
  assert.strictEqual(formatNoteTime(morning), '09:05');
  assert.strictEqual(formatNoteTime(afternoon), '14:35');

  const afternoonSession = session({
    startTime: new Date(2026, 11, 1, 14, 10, 0).toISOString(),
    endTime: afternoon.toISOString(),
    timestamp: afternoon.toISOString(),
  });
  // Legacy journal written under 12h zh-CN or en-US locale still matches 24h key
  assert.strictEqual(
    extractNoteForSession('- 下午02:10–下午02:35 25m | 单词 | 兼容中文十二小时制', keyOf(afternoonSession)),
    '兼容中文十二小时制'
  );
  assert.strictEqual(
    extractNoteForSession('- 02:35 PM - 25m - 单词 - 兼容英文十二小时制', keyOf(afternoonSession)),
    '兼容英文十二小时制'
  );
});
