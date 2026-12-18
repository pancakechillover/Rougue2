import type { TagColor, Dungeon, MajorDungeon, StudySession, TodayTodo, Tag, LedgerCategory } from '../types';

export const TAG_COLORS: TagColor[] = [
  'teal',
  'sky',
  'rose',
  'amber',
  'cyan',
  'violet',
  'fuchsia',
  'indigo',
];

export const TAG_COLOR_STYLES: Record<
  TagColor,
  {
    label: string;
    bg: string;
    text: string;
    border: string;
    dot: string;
    hex: string;
    activeBg: string;
  }
> = {
  teal: {
    label: 'Emerald',
    bg: 'bg-emerald-500/15',
    text: 'tag-text-teal text-emerald-300',
    border: 'border-emerald-500/35',
    dot: 'bg-emerald-400',
    hex: '#34d399',
    activeBg: 'tag-active-teal bg-emerald-500/25 border-emerald-500 text-white shadow-sm ring-1 ring-emerald-500/30',
  },
  sky: {
    label: 'Blue',
    bg: 'bg-blue-500/15',
    text: 'tag-text-sky text-blue-300',
    border: 'border-blue-500/35',
    dot: 'bg-blue-500',
    hex: '#3b82f6',
    activeBg: 'tag-active-sky bg-blue-500/25 border-blue-500 text-white shadow-sm ring-1 ring-blue-500/30',
  },
  rose: {
    label: 'Rose',
    bg: 'bg-rose-500/15',
    text: 'tag-text-rose text-rose-300',
    border: 'border-rose-500/35',
    dot: 'bg-rose-500',
    hex: '#f43f5e',
    activeBg: 'tag-active-rose bg-rose-500/25 border-rose-500 text-white shadow-sm ring-1 ring-rose-500/30',
  },
  amber: {
    label: 'Amber',
    bg: 'bg-amber-400/15',
    text: 'tag-text-amber text-amber-300',
    border: 'border-amber-400/35',
    dot: 'bg-amber-400',
    hex: '#fbbf24',
    activeBg: 'tag-active-amber bg-amber-500/25 border-amber-500 text-white shadow-sm ring-1 ring-amber-500/30',
  },
  cyan: {
    label: 'Orange',
    bg: 'bg-orange-500/15',
    text: 'tag-text-cyan text-orange-300',
    border: 'border-orange-500/35',
    dot: 'bg-orange-500',
    hex: '#f97316',
    activeBg: 'tag-active-cyan bg-orange-500/25 border-orange-500 text-white shadow-sm ring-1 ring-orange-500/30',
  },
  violet: {
    label: 'Violet',
    bg: 'bg-violet-500/15',
    text: 'tag-text-violet text-violet-300',
    border: 'border-violet-500/35',
    dot: 'bg-violet-500',
    hex: '#8b5cf6',
    activeBg: 'tag-active-violet bg-violet-500/25 border-violet-500 text-white shadow-sm ring-1 ring-violet-500/30',
  },
  fuchsia: {
    label: 'Fuchsia',
    bg: 'bg-fuchsia-500/15',
    text: 'tag-text-fuchsia text-fuchsia-300',
    border: 'border-fuchsia-500/35',
    dot: 'bg-fuchsia-500',
    hex: '#d946ef',
    activeBg: 'tag-active-fuchsia bg-fuchsia-500/25 border-fuchsia-500 text-white shadow-sm ring-1 ring-fuchsia-500/30',
  },
  indigo: {
    label: 'Lime',
    bg: 'bg-lime-500/15',
    text: 'tag-text-indigo text-lime-300',
    border: 'border-lime-500/35',
    dot: 'bg-lime-400',
    hex: '#a3e635',
    activeBg: 'tag-active-indigo bg-lime-500/25 border-lime-500 text-white shadow-sm ring-1 ring-lime-500/30',
  },
};

export const generateTagId = () =>
  `tag_${Math.random().toString(36).substring(2, 9)}_${Date.now().toString(36).slice(-3)}`;

export interface TagNode extends Tag {
  /** True when this node is a level-1 LedgerCategory rather than a level-2 Tag. */
  isCategory?: boolean;
}

/**
 * Unified view of both taxonomy levels as assignable tag nodes: level-1
 * categories first, then level-2 tags. Category nodes point categoryId at
 * themselves so existing tag -> category resolvers keep working.
 */
export function buildTagNodes(tags: Tag[] = [], categories: LedgerCategory[] = []): TagNode[] {
  const safeCats = (Array.isArray(categories) ? categories : [])
    .filter((c): c is LedgerCategory => Boolean(c && typeof c === 'object' && typeof c.id === 'string' && typeof c.name === 'string'))
    .map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      archived: c.archived,
      categoryId: c.id,
      isCategory: true,
    }));
  const safeTags = (Array.isArray(tags) ? tags : [])
    .filter((t): t is Tag => Boolean(t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string'))
    .map((t) => ({ ...t, isCategory: false }));
  return [...safeCats, ...safeTags];
}

const firstTagRef = (refs?: string[]): string | null => {
  if (!Array.isArray(refs)) return null;
  const found = refs.find((id): id is string => typeof id === 'string' && id.length > 0);
  return found || null;
};

/**
 * Returns the inherited tag ref from the nearest ancestor that carries one.
 * At most one ref is returned so an unconfigured leaf stays single-tagged.
 */
export function getInheritedTagIds(
  parentId: string | undefined,
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[]
): string[] {
  if (!parentId) return [];
  const visited = new Set<string>();

  let currId: string | undefined = parentId;
  while (currId && !visited.has(currId)) {
    visited.add(currId);
    const parentSub = dungeons.find((d) => d.id === currId);
    if (parentSub) {
      const own = firstTagRef(parentSub.tags);
      if (own) return [own];
      currId = parentSub.parentId;
    } else {
      const parentMajor = majorDungeons.find((m) => m.id === currId);
      const own = parentMajor ? firstTagRef(parentMajor.tags) : null;
      return own ? [own] : [];
    }
  }

  return [];
}

/**
 * Returns the effective tag ref for a Dungeon ID or MajorDungeon ID: its own
 * tag overrides any inherited one; without one it inherits the nearest
 * ancestor's tag. Always at most one id.
 */
export function getEffectiveDungeonTagIds(
  dungeonId: string | null | undefined,
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[]
): string[] {
  if (!dungeonId || dungeonId === 'free_study') return [];

  const major = majorDungeons.find((m) => m.id === dungeonId);
  if (major) {
    const own = firstTagRef(major.tags);
    return own ? [own] : [];
  }

  const sub = dungeons.find((d) => d.id === dungeonId);
  if (!sub) return [];

  const own = firstTagRef(sub.tags);
  if (own) return [own];
  return getInheritedTagIds(sub.parentId, dungeons, majorDungeons);
}

/**
 * Returns the effective tag IDs for a StudySession — exactly one, or none.
 *
 * Prefers the persisted `session.tags` snapshot if present, otherwise falls
 * back to the current effective tags of `session.dungeonId`.
 *
 * A session belongs to one tag. It used to return however many it carried, and
 * Tag Breakdown credits a session's full duration to each of them: a session
 * with three tags counted three times, so the card's own total and its donut
 * disagreed and every percentage was divided by an inflated sum. Sessions saved
 * before the pickers were single-choice still hold several ids in storage —
 * those records are left untouched (nothing is destroyed), the first one is the
 * one that counts, and re-tagging a session rewrites it to a single id.
 */
export function getSessionEffectiveTagIds(
  session: StudySession,
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[]
): string[] {
  const own = Array.isArray(session.tags)
    ? session.tags.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : [];
  if (own.length > 0) return [own[0]];

  const inherited = getEffectiveDungeonTagIds(session.dungeonId, dungeons, majorDungeons);
  return inherited.length > 0 ? [inherited[0]] : [];
}

/**
 * Returns the effective tag ref for a TodayTodo item — its own tag overrides
 * the linked dungeon's tag; at most one id.
 */
export function getTodoEffectiveTagIds(
  todo: TodayTodo,
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[]
): string[] {
  const own = firstTagRef(todo.tags);
  if (own) return [own];
  if (!todo.dungeonId) return [];
  return getEffectiveDungeonTagIds(todo.dungeonId, dungeons, majorDungeons);
}

/**
 * Calculate depth of a sub-dungeon (Tier 1 = 1, Tier 2 = 2, Tier 3 = 3)
 */
export function getDungeonDepth(subId: string, dungeons: Dungeon[]): number {
  let current = dungeons.find((d) => d.id === subId);
  if (!current) return 0;

  let depth = 1;
  const visited = new Set<string>([subId]);
  while (current && current.parentId) {
    if (visited.has(current.parentId)) break;
    visited.add(current.parentId);
    const parent = dungeons.find((d) => d.id === current!.parentId);
    if (parent) {
      depth++;
      current = parent;
    } else {
      break;
    }
  }
  return depth;
}

/**
 * Calculate the maximum subtree depth below a given sub-dungeon.
 * E.g. if sub has no children -> 0. If sub has direct children only -> 1.
 */
export function getSubtreeMaxRelativeDepth(subId: string, dungeons: Dungeon[]): number {
  const visited = new Set<string>();
  const helper = (id: string): number => {
    if (visited.has(id)) return 0;
    visited.add(id);
    const children = dungeons.filter((d) => d.parentId === id);
    if (children.length === 0) return 0;
    return 1 + Math.max(...children.map((c) => helper(c.id)));
  };
  return helper(subId);
}

/**
 * Checks if moving `movingId` under `targetParentId` would create a cycle or exceed max depth 3.
 */
export function canMoveSubDungeonToParent(
  movingId: string,
  targetParentId: string,
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[]
): { valid: boolean; reason?: string; newTier?: number } {
  if (movingId === targetParentId) {
    return { valid: false, reason: 'Cannot move a task into itself.' };
  }

  // Check if targetParentId is a MajorDungeon
  const isTargetMajor = majorDungeons.some((m) => m.id === targetParentId);
  const subtreeDepth = getSubtreeMaxRelativeDepth(movingId, dungeons);

  if (isTargetMajor) {
    const newTier = 1;
    if (newTier + subtreeDepth > 3) {
      return {
        valid: false,
        reason: `Sub-tasks would exceed maximum Tier 3 depth.`,
      };
    }
    return { valid: true, newTier };
  }

  // Target is another sub-dungeon: check cycle
  let curr: string | undefined = targetParentId;
  const visited = new Set<string>();
  while (curr) {
    if (curr === movingId) {
      return { valid: false, reason: 'Cannot move a task into its own sub-tier.' };
    }
    if (visited.has(curr)) break;
    visited.add(curr);
    const p = dungeons.find((d) => d.id === curr);
    curr = p?.parentId;
  }

  const targetDepth = getDungeonDepth(targetParentId, dungeons);
  const newTier = targetDepth + 1;
  if (newTier + subtreeDepth > 3) {
    return {
      valid: false,
      reason: `Moving here would place tiers at level ${newTier + subtreeDepth} (max is Tier 3).`,
    };
  }

  return { valid: true, newTier };
}
