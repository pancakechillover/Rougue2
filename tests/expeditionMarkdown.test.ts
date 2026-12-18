import test from 'node:test';
import assert from 'node:assert/strict';

import type { LedgerCategory, Tag } from '../src/types.ts';
import {
  exportExpeditionsToMarkdown,
  importExpeditionsFromMarkdown,
} from '../src/lib/expeditionMarkdown.ts';

test('markdown export includes level-1 category tags and import resolves them', () => {
  const categories: LedgerCategory[] = [
    { id: 'cat_work', name: 'Work', color: 'indigo', order: 0 },
  ];
  const tags: Tag[] = [
    { id: 't1', name: 'Thesis', color: 'indigo', categoryId: 'cat_work' },
  ];
  const majors = [
    { id: 'm1', name: 'Goal', status: 'active', description: '', rewards: [], tags: ['cat_work'] },
  ] as any[];
  const subs = [
    {
      id: 'd1',
      parentId: 'm1',
      name: 'Task',
      status: 'active',
      targetMinutes: 60,
      totalFocusTime: 0,
      rewards: [],
      tags: ['t1', 'cat_work'],
    },
  ] as any[];

  const md = exportExpeditionsToMarkdown(majors, subs, tags, categories);
  assert.match(md, /^Tags: #Work$/m);
  assert.match(md, /^- Tags: #Thesis, #Work$/m);

  const imported = importExpeditionsFromMarkdown(md, tags, categories);
  assert.deepEqual(imported.majors[0].tags, ['cat_work']);
  assert.deepEqual(imported.subs[0].tags, ['t1', 'cat_work']);
  assert.equal(imported.updatedTags.length, tags.length);
});
