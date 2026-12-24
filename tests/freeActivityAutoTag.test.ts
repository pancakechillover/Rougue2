import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInitialLedgerDefaults,
  getFreeActivityAutoTagPatch,
  inferCategoryAndTagFromEvent,
  LEDGER_CAT_IDS,
} from '../src/lib/ledgerUtils';
import type { LedgerCategory, Tag } from '../src/types';

function makeCategoriesAndTags(): { categories: LedgerCategory[]; tags: Tag[] } {
  return {
    categories: [
      { id: 'cat_work', name: 'Work', color: 'indigo', order: 0 },
      { id: 'cat_study', name: 'Study', color: 'sky', order: 1 },
    ],
    tags: [
      { id: 'tag_short', name: 'Short', color: 'indigo', categoryId: 'cat_work', keywords: ['sd'] },
      { id: 'tag_long', name: 'Deep Work', color: 'sky', categoryId: 'cat_study', keywords: ['sd study'] },
      { id: 'tag_coding', name: 'Coding', color: 'sky', categoryId: 'cat_study', keywords: ['code', '写代码'] },
      { id: 'tag_thesis', name: 'Thesis', color: 'indigo', categoryId: 'cat_work', keywords: ['论文'] },
    ],
  };
}

test('inferCategoryAndTagFromEvent matches tag names and keywords case-insensitively', () => {
  const { ledgerCategories, tags } = buildInitialLedgerDefaults([]);
  assert.deepEqual(inferCategoryAndTagFromEvent('READING', ledgerCategories, tags), {
    categoryId: LEDGER_CAT_IDS.study,
    tagId: 'tag_reading',
  });
  assert.deepEqual(inferCategoryAndTagFromEvent(' 写论文 ', ledgerCategories, tags), {
    categoryId: LEDGER_CAT_IDS.work,
    tagId: 'tag_thesis',
  });
  assert.deepEqual(inferCategoryAndTagFromEvent('   ', ledgerCategories, tags), {
    categoryId: null,
  });
});

test('inferCategoryAndTagFromEvent prefers exact hits and longer keyword matches', () => {
  const { categories, tags } = makeCategoriesAndTags();
  // Short keyword "sd" is registered first, but "sd study" is longer and wins.
  assert.deepEqual(inferCategoryAndTagFromEvent('sd study block', categories, tags), {
    categoryId: 'cat_study',
    tagId: 'tag_long',
  });
  // Exact tag name beats a partial shorter keyword match.
  assert.deepEqual(inferCategoryAndTagFromEvent('coding', categories, tags), {
    categoryId: 'cat_study',
    tagId: 'tag_coding',
  });
});

test('inferCategoryAndTagFromEvent ignores archived tags and archived categories', () => {
  const categories: LedgerCategory[] = [
    { id: 'cat_old', name: 'Old', color: 'indigo', order: 0, archived: true },
    { id: 'cat_new', name: 'New', color: 'sky', order: 1 },
  ];
  const tags: Tag[] = [
    {
      id: 'tag_archived',
      name: 'Coding',
      color: 'sky',
      archived: true,
      categoryId: 'cat_new',
      keywords: ['code'],
    },
    { id: 'tag_orphan', name: 'Writing', color: 'indigo', categoryId: 'cat_old', keywords: ['write'] },
  ];
  assert.deepEqual(inferCategoryAndTagFromEvent('coding', categories, tags), {
    categoryId: null,
  });
  assert.deepEqual(inferCategoryAndTagFromEvent('write notes', categories, tags), {
    categoryId: null,
    tagId: 'tag_orphan',
  });
});

test('inferCategoryAndTagFromEvent keeps category fallback when no tag matches', () => {
  const { ledgerCategories, tags } = buildInitialLedgerDefaults([]);
  assert.deepEqual(inferCategoryAndTagFromEvent('午睡', ledgerCategories, tags), {
    categoryId: LEDGER_CAT_IDS.sleep,
  });
  assert.deepEqual(inferCategoryAndTagFromEvent('刷手机', ledgerCategories, tags), {
    categoryId: LEDGER_CAT_IDS.drift,
  });
});

test('getFreeActivityAutoTagPatch fills an empty selection and marks it auto-managed', () => {
  const { categories, tags } = makeCategoriesAndTags();
  const patch = getFreeActivityAutoTagPatch('code review', categories, tags, {
    categoryId: null,
    tagId: undefined,
    tagAutoAssigned: false,
  });
  assert.deepEqual(patch, {
    categoryId: 'cat_study',
    tagId: 'tag_coding',
    tagAutoAssigned: true,
  });
});

test('getFreeActivityAutoTagPatch updates or clears an auto-managed selection on rename', () => {
  const { categories, tags } = makeCategoriesAndTags();
  const autoCoding = {
    categoryId: 'cat_study',
    tagId: 'tag_coding',
    tagAutoAssigned: true,
  };
  assert.deepEqual(getFreeActivityAutoTagPatch('写论文', categories, tags, autoCoding), {
    categoryId: 'cat_work',
    tagId: 'tag_thesis',
    tagAutoAssigned: true,
  });
  assert.deepEqual(getFreeActivityAutoTagPatch('lunch', categories, tags, autoCoding), {
    categoryId: null,
    tagId: undefined,
    tagAutoAssigned: false,
  });
  assert.deepEqual(getFreeActivityAutoTagPatch('', categories, tags, autoCoding), {
    categoryId: null,
    tagId: undefined,
    tagAutoAssigned: false,
  });
  // Same inferred result needs no redundant patch.
  assert.equal(getFreeActivityAutoTagPatch('code review', categories, tags, autoCoding), null);
  // No match with an already-empty selection also needs no patch.
  assert.equal(
    getFreeActivityAutoTagPatch('lunch', categories, tags, {
      categoryId: null,
      tagId: undefined,
      tagAutoAssigned: false,
    }),
    null
  );
});

test('getFreeActivityAutoTagPatch never overwrites a manual Category or Tag pick', () => {
  const { categories, tags } = makeCategoriesAndTags();
  const manualTag = {
    categoryId: 'cat_work',
    tagId: 'tag_thesis',
    tagAutoAssigned: false,
  };
  assert.equal(getFreeActivityAutoTagPatch('code bug', categories, tags, manualTag), null);
  assert.equal(getFreeActivityAutoTagPatch('', categories, tags, manualTag), null);

  const manualCategoryOnly = { categoryId: 'cat_work', tagId: undefined };
  assert.equal(getFreeActivityAutoTagPatch('code bug', categories, tags, manualCategoryOnly), null);

  // Clearing back to None (empty + not auto) lets future edits auto-match again.
  assert.deepEqual(
    getFreeActivityAutoTagPatch('code bug', categories, tags, {
      categoryId: null,
      tagId: undefined,
      tagAutoAssigned: false,
    }),
    { categoryId: 'cat_study', tagId: 'tag_coding', tagAutoAssigned: true }
  );
});

test('getFreeActivityAutoTagPatch handles auto-assigned category-only fallback results', () => {
  const { ledgerCategories, tags } = buildInitialLedgerDefaults([]);
  const patch = getFreeActivityAutoTagPatch('午睡', ledgerCategories, tags, {
    categoryId: null,
    tagId: undefined,
    tagAutoAssigned: false,
  });
  assert.deepEqual(patch, {
    categoryId: LEDGER_CAT_IDS.sleep,
    tagId: undefined,
    tagAutoAssigned: true,
  });
  assert.deepEqual(
    getFreeActivityAutoTagPatch('随便走走', ledgerCategories, tags, {
      categoryId: LEDGER_CAT_IDS.sleep,
      tagId: undefined,
      tagAutoAssigned: true,
    }),
    { categoryId: null, tagId: undefined, tagAutoAssigned: false }
  );
});
