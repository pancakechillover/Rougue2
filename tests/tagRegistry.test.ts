/**
 * Guards the Tag Registry contract:
 * - level-1 categories and level-2 tags share one id space, so references stay
 *   valid when a tag is promoted or a category is demoted;
 * - moving a tag to another category follows the linked Ledger/stopwatch
 *   bindings; deleting either level strips or migrates every reference;
 * - a task carries at most one effective tag: its own overrides the nearest
 *   ancestor's, otherwise it inherits the nearest one.
 */
import test from 'node:test';
import assert from 'node:assert';

import type { LedgerCategory, Tag } from '../src/types.ts';
import { computeTagUsage, createTagRegistryMigrator, migrateTagRegistry } from '../src/lib/tagRegistry.ts';
import {
  buildTagNodes,
  getEffectiveDungeonTagIds,
  getTodoEffectiveTagIds,
} from '../src/lib/tags.ts';
import { getSleepCategoryId, resolveTagAndCategoryFromDungeon } from '../src/lib/ledgerUtils.ts';

const cats = (): LedgerCategory[] => [
  { id: 'cat_a', name: 'Work', color: 'indigo', order: 0, countsAsProductive: true },
  { id: 'cat_b', name: 'Study', color: 'sky', order: 1 },
];
const tags = (): Tag[] => [
  { id: 't1', name: 'Thesis', color: 'indigo', categoryId: 'cat_a' },
  { id: 't2', name: 'Reading', color: 'sky', categoryId: 'cat_a' },
];

const snapshot = () => ({
  majorDungeons: [{ id: 'm1', name: 'Goal', tags: ['t1'] }],
  dungeons: [
    { id: 'd1', name: 'Task', parentId: 'm1', tags: ['t2'] },
    { id: 'd2', name: 'Child', parentId: 'd1', tags: [] },
  ],
  todayTodos: [{ id: 'td1', tags: ['t1'] }],
  history: [{ id: 's1', tags: ['t2'] }],
  ledgerEntries: [
    { id: 'e1', event: 'thesis', categoryId: 'cat_a', tagId: 't1' },
    { id: 'e2', event: 'reading', categoryId: 'cat_b', tagId: undefined },
  ],
  ledgerFavorites: [{ id: 'f1', event: 'thesis', categoryId: 'cat_a', tagId: 't1' }],
  stopwatch: { categoryId: 'cat_a', tagId: 't1' },
}) as any;

test('computeTagUsage counts task, agenda, session, ledger and favorite references', () => {
  const usage = computeTagUsage(snapshot());
  assert.deepEqual(usage.t1, { expeditions: 1, agenda: 1, sessions: 0, ledger: 2 });
  assert.deepEqual(usage.t2, { expeditions: 1, agenda: 0, sessions: 1, ledger: 0 });
  assert.deepEqual(usage.cat_b, { expeditions: 0, agenda: 0, sessions: 0, ledger: 1 });
  // e1 and f1 both carry categoryId cat_a.
  assert.deepEqual(usage.cat_a, { expeditions: 0, agenda: 0, sessions: 0, ledger: 2 });
});

test('moving a tag to another category follows Ledger entries, favorites and stopwatch', () => {
  const prevTags = tags();
  const nextTags = prevTags.map((t) => (t.id === 't1' ? { ...t, categoryId: 'cat_b' } : t));
  const res = migrateTagRegistry(
    { prevTags, prevCategories: cats(), nextTags, nextCategories: cats() },
    snapshot()
  );
  assert.deepEqual(res.ledgerEntries[0], { id: 'e1', event: 'thesis', categoryId: 'cat_b', tagId: 't1' });
  assert.deepEqual(res.ledgerEntries[1], { id: 'e2', event: 'reading', categoryId: 'cat_b', tagId: undefined });
  assert.deepEqual(res.ledgerFavorites[0], { id: 'f1', event: 'thesis', categoryId: 'cat_b', tagId: 't1' });
  assert.deepEqual(res.stopwatch, { categoryId: 'cat_b', tagId: 't1' });
  assert.deepEqual(res.majorDungeons[0].tags, ['t1']);
  assert.deepEqual(res.dungeons[0].tags, ['t2']);
});

test('moving a tag to Uncategorized relinks bindings to the fallback category', () => {
  const reorderedCats: LedgerCategory[] = [
    { id: 'cat_b', name: 'Study', color: 'sky', order: 0 },
    { id: 'cat_a', name: 'Work', color: 'indigo', order: 1 },
  ];
  const prevTags = tags();
  const nextTags = prevTags.map((t) => (t.id === 't1' ? { ...t, categoryId: undefined } : t));
  const res = migrateTagRegistry(
    { prevTags, prevCategories: reorderedCats, nextTags, nextCategories: reorderedCats },
    snapshot()
  );
  assert.equal(res.ledgerEntries[0].categoryId, 'cat_b');
  assert.equal(res.ledgerEntries[0].tagId, 't1');
  assert.equal(res.stopwatch?.categoryId, 'cat_b');
  assert.equal(res.stopwatch?.tagId, 't1');
});

test('promoting a tag to a category migrates ledger bindings from tagId to categoryId', () => {
  const prevTags = tags();
  const nextTags = prevTags.filter((t) => t.id !== 't1');
  const nextCategories: LedgerCategory[] = [
    ...cats(),
    { id: 't1', name: 'Thesis', color: 'indigo', order: 2 },
  ];
  const res = migrateTagRegistry(
    { prevTags, prevCategories: cats(), nextTags, nextCategories },
    snapshot()
  );
  assert.deepEqual(res.ledgerEntries[0], { id: 'e1', event: 'thesis', categoryId: 't1', tagId: undefined });
  assert.deepEqual(res.ledgerFavorites[0], { id: 'f1', event: 'thesis', categoryId: 't1', tagId: undefined });
  assert.deepEqual(res.stopwatch, { categoryId: 't1', tagId: undefined });
  // Task/session/todo refs already use the same id and stay valid.
  assert.deepEqual(res.majorDungeons[0].tags, ['t1']);
  assert.deepEqual(res.todayTodos[0].tags, ['t1']);
  assert.deepEqual(res.history[0].tags, ['t2']);
});

test('demoting a category to a tag keeps its id and moves ledger bindings under the target category', () => {
  const prevCategories: LedgerCategory[] = [
    { id: 'cat_b', name: 'Study', color: 'sky', order: 0 },
    { id: 'cat_x', name: 'Life', color: 'teal', order: 1 },
  ];
  const nextCategories: LedgerCategory[] = [{ id: 'cat_b', name: 'Study', color: 'sky', order: 0 }];
  const prevTags: Tag[] = [{ id: 't1', name: 'Thesis', color: 'indigo', categoryId: 'cat_b' }];
  const nextTags: Tag[] = [...prevTags, { id: 'cat_x', name: 'Life', color: 'teal', categoryId: 'cat_b' }];
  const src = {
    majorDungeons: [{ id: 'm1', tags: ['cat_x'] }],
    todayTodos: [{ id: 'td1', tags: ['cat_x'] }],
    history: [{ id: 's1', tags: ['cat_x'] }],
    ledgerEntries: [
      { id: 'e1', event: 'run', categoryId: 'cat_x' },
      { id: 'e2', event: 'read', categoryId: 'cat_x', tagId: 't1' },
    ],
    ledgerFavorites: [{ id: 'f1', event: 'run', categoryId: 'cat_x' }],
    stopwatch: { categoryId: 'cat_x' },
  } as any;
  const res = migrateTagRegistry(
    { prevTags, prevCategories, nextTags, nextCategories },
    src
  );
  assert.deepEqual(res.ledgerEntries[0], { id: 'e1', event: 'run', categoryId: 'cat_b', tagId: 'cat_x' });
  assert.deepEqual(res.ledgerEntries[1], { id: 'e2', event: 'read', categoryId: 'cat_b', tagId: 't1' });
  assert.deepEqual(res.ledgerFavorites[0], { id: 'f1', event: 'run', categoryId: 'cat_b', tagId: 'cat_x' });
  assert.deepEqual(res.stopwatch, { categoryId: 'cat_b', tagId: 'cat_x' });
  assert.deepEqual(res.majorDungeons[0].tags, ['cat_x']);
  assert.deepEqual(res.todayTodos[0].tags, ['cat_x']);
  assert.deepEqual(res.history[0].tags, ['cat_x']);
});

test('deleting a tag strips it from tasks, Agenda, sessions, Ledger and stopwatch', () => {
  const prevTags = tags();
  const nextTags = prevTags.filter((t) => t.id !== 't1');
  const res = migrateTagRegistry(
    { prevTags, prevCategories: cats(), nextTags, nextCategories: cats() },
    snapshot()
  );
  assert.deepEqual(res.majorDungeons[0].tags, []);
  assert.deepEqual(res.todayTodos[0].tags, []);
  assert.deepEqual(res.ledgerEntries[0], { id: 'e1', event: 'thesis', categoryId: 'cat_a', tagId: undefined });
  assert.deepEqual(res.ledgerFavorites[0], { id: 'f1', event: 'thesis', categoryId: 'cat_a', tagId: undefined });
  assert.deepEqual(res.stopwatch, { categoryId: 'cat_a', tagId: undefined });
  assert.deepEqual(res.history[0].tags, ['t2']);
});

test('deleting a category clears category refs and falls back to the first active category', () => {
  const prevCategories: LedgerCategory[] = [
    { id: 'cat_arch', name: 'Old', color: 'amber', order: 0, archived: true },
    ...cats(),
  ];
  const nextCategories: LedgerCategory[] = [
    { id: 'cat_arch', name: 'Old', color: 'amber', order: 0, archived: true },
    { id: 'cat_b', name: 'Study', color: 'sky', order: 1 },
  ];
  const prevTags: Tag[] = [{ id: 't1', name: 'Thesis', color: 'indigo', categoryId: 'cat_b' }];
  const src = {
    majorDungeons: [{ id: 'm1', tags: ['cat_a'] }],
    todayTodos: [{ id: 'td1', tags: ['cat_a', 't1'] }],
    history: [{ id: 's1', tags: ['cat_a'] }],
    ledgerEntries: [
      { id: 'e1', event: 'work', categoryId: 'cat_a' },
      { id: 'e2', event: 'work', categoryId: 'cat_a', tagId: 'cat_a' },
    ],
    ledgerFavorites: [{ id: 'f1', event: 'work', categoryId: 'cat_a' }],
    stopwatch: { categoryId: 'cat_a' },
  } as any;
  const res = migrateTagRegistry(
    { prevTags, prevCategories, nextTags: prevTags, nextCategories },
    src
  );
  assert.deepEqual(res.majorDungeons[0].tags, []);
  assert.deepEqual(res.todayTodos[0].tags, ['t1']);
  assert.deepEqual(res.history[0].tags, []);
  assert.deepEqual(res.ledgerEntries[0], { id: 'e1', event: 'work', categoryId: 'cat_b', tagId: undefined });
  assert.deepEqual(res.ledgerEntries[1], { id: 'e2', event: 'work', categoryId: 'cat_b', tagId: undefined });
  assert.deepEqual(res.ledgerFavorites[0], { id: 'f1', event: 'work', categoryId: 'cat_b', tagId: undefined });
  assert.deepEqual(res.stopwatch, { categoryId: 'cat_b', tagId: undefined });
});

test('buildTagNodes exposes categories as level-1 nodes with self categoryId', () => {
  const nodes = buildTagNodes(tags(), cats());
  assert.equal(nodes.length, 4);
  const first = nodes[0] as any;
  assert.equal(first.id, 'cat_a');
  assert.equal(first.isCategory, true);
  assert.equal(first.categoryId, 'cat_a');
  assert.equal((nodes[2] as any).isCategory, false);
});

test('own tag overrides the nearest ancestor tag; untagged tasks inherit one tag', () => {
  const dungeons = [
    { id: 'd1', name: 'Task', parentId: 'm1', tags: ['t2'] },
    { id: 'd2', name: 'Child', parentId: 'd1', tags: [] },
    { id: 'd3', name: 'Override', parentId: 'd1', tags: ['t3'] },
  ] as any[];
  const majors = [{ id: 'm1', name: 'Goal', tags: ['t1'] }] as any[];
  assert.deepEqual(getEffectiveDungeonTagIds('m1', dungeons, majors), ['t1']);
  assert.deepEqual(getEffectiveDungeonTagIds('d1', dungeons, majors), ['t2']);
  assert.deepEqual(getEffectiveDungeonTagIds('d2', dungeons, majors), ['t2']);
  assert.deepEqual(getEffectiveDungeonTagIds('d3', dungeons, majors), ['t3']);
  assert.deepEqual(getEffectiveDungeonTagIds('free_study', dungeons, majors), []);

  const todoOwn = { id: 'td1', tags: ['t-own'], dungeonId: 'd3' } as any;
  assert.deepEqual(getTodoEffectiveTagIds(todoOwn, dungeons, majors), ['t-own']);
  const todoInherit = { id: 'td2', tags: [], dungeonId: 'd2' } as any;
  assert.deepEqual(getTodoEffectiveTagIds(todoInherit, dungeons, majors), ['t2']);
});

test('a task tagged with a promoted category resolves as that ledger category', () => {
  const dungeons = [
    { id: 'd-cat', name: 'Category task', parentId: 'm1', tags: ['cat_b'] },
    { id: 'd-tag', name: 'Tag task', parentId: 'm1', tags: ['t1'] },
    { id: 'd-none', name: 'Untagged', parentId: 'm1', tags: [] },
  ] as any[];
  const majors = [{ id: 'm1', name: 'Goal', tags: [] }] as any[];
  const resolvedCat = resolveTagAndCategoryFromDungeon('d-cat', dungeons, majors, tags(), cats());
  assert.equal(resolvedCat.categoryId, 'cat_b');
  assert.equal(resolvedCat.tagId, undefined);
  const resolvedTag = resolveTagAndCategoryFromDungeon('d-tag', dungeons, majors, tags(), cats());
  assert.equal(resolvedTag.categoryId, 'cat_a');
  assert.equal(resolvedTag.tagId, 't1');
  const resolvedNone = resolveTagAndCategoryFromDungeon('d-none', dungeons, majors, tags(), cats());
  assert.equal(resolvedNone.categoryId, 'cat_a');
  assert.equal(resolvedNone.tagId, undefined);
});


test('getSleepCategoryId prefers the active isSleep category and falls back to cat_sleep', () => {
  const base = { name: 'Sleep', color: 'cyan', order: 0 } as const;
  assert.equal(getSleepCategoryId([{ ...base, id: 'cat_sleep', isSleep: true }]), 'cat_sleep');
  assert.equal(getSleepCategoryId([{ ...base, id: 'cat_custom_sleep', isSleep: true }]), 'cat_custom_sleep');
  assert.equal(
    getSleepCategoryId([
      { ...base, id: 'cat_sleep', archived: true, isSleep: true },
      { ...base, id: 'cat_rest', order: 1, isSleep: true },
    ]),
    'cat_rest'
  );
  assert.equal(getSleepCategoryId([{ ...base, id: 'cat_work', color: 'indigo', isSleep: undefined }]), 'cat_sleep');
  assert.equal(getSleepCategoryId(undefined), 'cat_sleep');
});

test('resolveTagAndCategoryFromDungeon keeps archived references instead of falling back to Work', () => {
  const archivedCats: LedgerCategory[] = [
    { id: 'cat_a', name: 'Work', color: 'indigo', order: 0, archived: true },
    { id: 'cat_b', name: 'Study', color: 'sky', order: 1 },
  ];
  const archivedTags: Tag[] = [
    { id: 't-arch', name: 'Old Thesis', color: 'indigo', categoryId: 'cat_a' },
  ];
  const dungeons = [
    { id: 'd-cat', name: 'Category task', parentId: 'm1', tags: ['cat_a'] },
    { id: 'd-tag', name: 'Archived-category task', parentId: 'm1', tags: ['t-arch'] },
    { id: 'd-none', name: 'Untagged', parentId: 'm1', tags: [] },
  ] as any[];
  const majors = [{ id: 'm1', name: 'Goal', tags: [] }] as any[];

  const resolvedCat = resolveTagAndCategoryFromDungeon('d-cat', dungeons, majors, archivedTags, archivedCats);
  assert.equal(resolvedCat.categoryId, 'cat_a');
  assert.equal(resolvedCat.tagId, undefined);

  const resolvedTag = resolveTagAndCategoryFromDungeon('d-tag', dungeons, majors, archivedTags, archivedCats);
  assert.equal(resolvedTag.categoryId, 'cat_a');
  assert.equal(resolvedTag.tagId, 't-arch');

  const resolvedNone = resolveTagAndCategoryFromDungeon('d-none', dungeons, majors, archivedTags, archivedCats);
  assert.equal(resolvedNone.categoryId, 'cat_b');
  assert.equal(resolvedNone.tagId, undefined);
});

test('createTagRegistryMigrator cleans entries added after the modal snapshot', () => {
  const prevTags = tags();
  const nextTags = prevTags.filter((t) => t.id !== 't1');
  const migrator = createTagRegistryMigrator({
    prevTags,
    prevCategories: cats(),
    nextTags,
    nextCategories: cats(),
  });

  const ledger = migrator.migrateLedgerEntries([
    { id: 'new-e', event: 'thesis', categoryId: 'cat_a', tagId: 't1' },
  ] as any[]);
  assert.deepEqual(ledger[0], { id: 'new-e', event: 'thesis', categoryId: 'cat_a', tagId: undefined });

  const todos = migrator.migrateTodayTodos([
    { id: 'new-td', tags: ['t1', 't2'] },
  ] as any[]);
  assert.deepEqual(todos[0].tags, ['t2']);

  const history = migrator.migrateHistory([
    { id: 'new-s', tags: ['t1'] },
  ] as any[]);
  assert.deepEqual(history[0].tags, []);

  const stopwatch = migrator.migrateStopwatch({ categoryId: 'cat_a', tagId: 't1' });
  assert.deepEqual(stopwatch, { categoryId: 'cat_a', tagId: undefined });
});
