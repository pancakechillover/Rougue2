import type {
  Dungeon,
  LedgerCategory,
  LedgerEntry,
  LedgerFavorite,
  MajorDungeon,
  StudySession,
  Tag,
  TodayTodo,
} from '../types';

export interface TagUsage {
  expeditions: number;
  agenda: number;
  sessions: number;
  ledger: number;
}

export type TagUsageMap = Record<string, TagUsage>;

interface UsageSource {
  majorDungeons?: MajorDungeon[];
  dungeons?: Dungeon[];
  todayTodos?: TodayTodo[];
  history?: StudySession[];
  ledgerEntries?: LedgerEntry[];
  ledgerFavorites?: LedgerFavorite[];
}

export function computeTagUsage(source: UsageSource): TagUsageMap {
  const usage: TagUsageMap = {};
  const bump = (id: string | undefined, key: keyof TagUsage) => {
    if (!id) return;
    const row = usage[id] || (usage[id] = { expeditions: 0, agenda: 0, sessions: 0, ledger: 0 });
    row[key] += 1;
  };

  for (const m of source.majorDungeons || []) (m.tags || []).forEach((id) => bump(id, 'expeditions'));
  for (const d of source.dungeons || []) (d.tags || []).forEach((id) => bump(id, 'expeditions'));
  for (const t of source.todayTodos || []) (t.tags || []).forEach((id) => bump(id, 'agenda'));
  for (const s of source.history || []) (s.tags || []).forEach((id) => bump(id, 'sessions'));
  for (const e of source.ledgerEntries || []) {
    bump(e.tagId, 'ledger');
    bump(e.categoryId || undefined, 'ledger');
  }
  for (const f of source.ledgerFavorites || []) {
    bump(f.tagId, 'ledger');
    bump(f.categoryId || undefined, 'ledger');
  }

  return usage;
}

export interface RegistryPair {
  prevTags: Tag[];
  prevCategories: LedgerCategory[];
  nextTags: Tag[];
  nextCategories: LedgerCategory[];
}

export interface TagRegistrySnapshot extends UsageSource {
  stopwatch?: { categoryId: string | null; tagId?: string };
}

export interface TagRegistryStopwatchBinding {
  categoryId: string | null;
  tagId?: string;
}

export interface TagRegistryMigrator {
  migrateMajorDungeons: (items: MajorDungeon[]) => MajorDungeon[];
  migrateDungeons: (items: Dungeon[]) => Dungeon[];
  migrateTodayTodos: (items: TodayTodo[]) => TodayTodo[];
  migrateHistory: (items: StudySession[]) => StudySession[];
  migrateLedgerEntries: (items: LedgerEntry[]) => LedgerEntry[];
  migrateLedgerFavorites: (items: LedgerFavorite[]) => LedgerFavorite[];
  migrateStopwatch: (binding: TagRegistryStopwatchBinding) => TagRegistryStopwatchBinding;
}

export interface TagRegistryMigrationResult {
  majorDungeons: MajorDungeon[];
  dungeons: Dungeon[];
  todayTodos: TodayTodo[];
  history: StudySession[];
  ledgerEntries: LedgerEntry[];
  ledgerFavorites: LedgerFavorite[];
  stopwatch?: TagRegistryStopwatchBinding;
}

/**
 * Builds migrators from a registry diff so callers can apply the same
 * reference cleanup to the latest React state inside functional updates.
 * This prevents a save from clobbering sessions, Agenda items or Ledger
 * entries created while the registry modal was open.
 */
export function createTagRegistryMigrator(pair: RegistryPair): TagRegistryMigrator {
  const prevTags = Array.isArray(pair.prevTags) ? pair.prevTags : [];
  const prevCategories = Array.isArray(pair.prevCategories) ? pair.prevCategories : [];
  const nextTags = Array.isArray(pair.nextTags) ? pair.nextTags : [];
  const nextCategories = Array.isArray(pair.nextCategories) ? pair.nextCategories : [];

  const prevTagIds = new Set(prevTags.map((t) => t.id));
  const prevCatIds = new Set(prevCategories.map((c) => c.id));
  const nextTagIds = new Set(nextTags.map((t) => t.id));
  const nextCatIds = new Set(nextCategories.map((c) => c.id));

  const promotedIds = new Set([...prevTagIds].filter((id) => !nextTagIds.has(id) && nextCatIds.has(id)));
  const demotedIds = new Set([...prevCatIds].filter((id) => !nextCatIds.has(id) && nextTagIds.has(id)));
  const deletedRefIds = new Set([
    ...[...prevTagIds].filter((id) => !nextTagIds.has(id) && !nextCatIds.has(id)),
    ...[...prevCatIds].filter((id) => !nextCatIds.has(id) && !nextTagIds.has(id)),
  ]);
  const deletedCatIds = new Set([...prevCatIds].filter((id) => !nextCatIds.has(id) && !nextTagIds.has(id)));

  const fallbackCatId =
    [...nextCategories].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).find((c) => !c.archived)?.id ??
    nextCategories[0]?.id ??
    null;

  const prevTagById = new Map(prevTags.map((t) => [t.id, t]));
  const nextTagById = new Map(nextTags.map((t) => [t.id, t]));
  const movedTagTarget = new Map<string, string | null>();
  for (const nt of nextTags) {
    const pt = prevTagById.get(nt.id);
    if (pt && (pt.categoryId || null) !== (nt.categoryId || null)) {
      movedTagTarget.set(nt.id, nt.categoryId || null);
    }
  }

  const migrateBinding = (
    categoryId: string | null | undefined,
    tagId: string | undefined
  ): { categoryId: string | null; tagId?: string } => {
    let cat = categoryId ?? null;
    let tag = tagId;

    if (tag) {
      if (deletedRefIds.has(tag)) {
        tag = undefined;
      } else if (promotedIds.has(tag)) {
        cat = tag;
        tag = undefined;
      } else if (demotedIds.has(tag)) {
        cat = nextTagById.get(tag)?.categoryId ?? fallbackCatId;
      } else if (movedTagTarget.has(tag)) {
        cat = movedTagTarget.get(tag) ?? fallbackCatId;
      }
    }

    if (cat) {
      if (deletedCatIds.has(cat)) {
        cat = fallbackCatId;
      } else if (demotedIds.has(cat)) {
        const targetCat = nextTagById.get(cat)?.categoryId ?? fallbackCatId;
        if (!tag) tag = cat;
        cat = targetCat;
      }
    }

    return { categoryId: cat, tagId: tag };
  };

  const stripDeleted = <T extends { tags?: string[] }>(item: T): T => {
    if (!Array.isArray(item.tags) || item.tags.length === 0) return item;
    const filtered = item.tags.filter((id) => !deletedRefIds.has(id));
    if (filtered.length === item.tags.length) return item;
    return { ...item, tags: filtered };
  };

  const migrateLedgerEntry = <T extends { categoryId: string | null; tagId?: string }>(entry: T): T => {
    const next = migrateBinding(entry.categoryId, entry.tagId);
    if (next.categoryId === (entry.categoryId ?? null) && next.tagId === entry.tagId) return entry;
    return { ...entry, categoryId: next.categoryId, tagId: next.tagId };
  };

  return {
    migrateMajorDungeons: (items) => (Array.isArray(items) ? items : []).map(stripDeleted),
    migrateDungeons: (items) => (Array.isArray(items) ? items : []).map(stripDeleted),
    migrateTodayTodos: (items) => (Array.isArray(items) ? items : []).map(stripDeleted),
    migrateHistory: (items) => (Array.isArray(items) ? items : []).map(stripDeleted),
    migrateLedgerEntries: (items) => (Array.isArray(items) ? items : []).map(migrateLedgerEntry),
    migrateLedgerFavorites: (items) => (Array.isArray(items) ? items : []).map(migrateLedgerEntry),
    migrateStopwatch: (binding) => {
      const next = migrateBinding(binding.categoryId, binding.tagId);
      return { categoryId: next.categoryId, tagId: next.tagId };
    },
  };
}

/**
 * Applies a category/tag registry save to every place that references tags.
 *
 * Tags and categories share one id space:
 * - moving a level-2 tag to another category updates ledger/stopwatch targets
 *   that followed the tag;
 * - promoting a tag to a category (same id) keeps task/session refs valid, and
 *   turns matching ledger `tagId`s into `categoryId`s;
 * - demoting a category to a tag turns its ledger `categoryId`s into that tag
 *   under the chosen target category;
 * - deleting either level strips references instead of leaving dangling ids.
 */
export function migrateTagRegistry(
  pair: RegistryPair,
  snapshot: TagRegistrySnapshot = {}
): TagRegistryMigrationResult {
  const migrator = createTagRegistryMigrator(pair);
  const result: TagRegistryMigrationResult = {
    majorDungeons: migrator.migrateMajorDungeons(snapshot.majorDungeons || []),
    dungeons: migrator.migrateDungeons(snapshot.dungeons || []),
    todayTodos: migrator.migrateTodayTodos(snapshot.todayTodos || []),
    history: migrator.migrateHistory(snapshot.history || []),
    ledgerEntries: migrator.migrateLedgerEntries(snapshot.ledgerEntries || []),
    ledgerFavorites: migrator.migrateLedgerFavorites(snapshot.ledgerFavorites || []),
  };

  if (snapshot.stopwatch) {
    result.stopwatch = migrator.migrateStopwatch(snapshot.stopwatch);
  }

  return result;
}
