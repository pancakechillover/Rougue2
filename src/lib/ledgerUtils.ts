import type {
  AppState,
  Dungeon,
  LedgerCategory,
  LedgerEntry,
  LedgerEntrySource,
  LedgerFavorite,
  MajorDungeon,
  StudySession,
  Tag,
  TimeSettings,
} from '../types';
import { getEffectiveDungeonTagIds, getSessionEffectiveTagIds } from './tags';
import {
  getDayStartHour,
  getSessionEffectiveMinutes,
  getSessionEndTime,
  getSessionSettlementDate,
  getSessionStartTime,
  getSettlementDay,
} from './utils';

export const LEDGER_CAT_IDS = {
  work: 'cat_work',
  study: 'cat_study',
  life: 'cat_life',
  leisure: 'cat_leisure',
  social: 'cat_social',
  sleep: 'cat_sleep',
  drift: 'cat_drift',
} as const;

export const DEFAULT_LEDGER_CATEGORIES: LedgerCategory[] = [
  {
    id: LEDGER_CAT_IDS.work,
    name: 'Work',
    color: 'indigo',
    countsAsProductive: true,
    order: 0,
  },
  {
    id: LEDGER_CAT_IDS.study,
    name: 'Study',
    color: 'sky',
    countsAsProductive: true,
    order: 1,
  },
  {
    id: LEDGER_CAT_IDS.life,
    name: 'Life',
    color: 'teal',
    order: 2,
  },
  {
    id: LEDGER_CAT_IDS.leisure,
    name: 'Leisure',
    color: 'violet',
    order: 3,
  },
  {
    id: LEDGER_CAT_IDS.social,
    name: 'Social',
    color: 'rose',
    order: 4,
  },
  {
    id: LEDGER_CAT_IDS.sleep,
    name: 'Sleep',
    color: 'cyan',
    isSleep: true,
    order: 5,
  },
  {
    id: LEDGER_CAT_IDS.drift,
    name: 'Drift',
    color: 'amber',
    order: 6,
  },
];

export const DEFAULT_LEDGER_TAGS: Tag[] = [
  {
    id: 'tag_thesis',
    name: 'Thesis',
    color: 'indigo',
    categoryId: LEDGER_CAT_IDS.work,
    keywords: ['论文', '文献', 'wgcna', 'cytoscape', '基因', '汇报', '导师', '老师讨论', 'thesis', 'paper'],
  },
  {
    id: 'tag_coursework',
    name: 'Coursework',
    color: 'indigo',
    categoryId: LEDGER_CAT_IDS.work,
    keywords: ['课业', '作业', '形势与政策', '填表', '开会', 'coursework', 'homework', 'class'],
  },
  {
    id: 'tag_reading',
    name: 'Reading',
    color: 'sky',
    categoryId: LEDGER_CAT_IDS.study,
    keywords: ['阅读', '看书', '奇特的一生', '寂寞的游戏', '单词', '复盘', '日记', 'reading', 'book', 'review'],
  },
  {
    id: 'tag_coding',
    name: 'Coding',
    color: 'sky',
    categoryId: LEDGER_CAT_IDS.study,
    keywords: ['代码', 'vibecoding', 'vibe coding', 'bug', 'sd', 'coding', 'dev', '记账', '账单'],
  },
  {
    id: 'tag_meal',
    name: 'Meal',
    color: 'teal',
    categoryId: LEDGER_CAT_IDS.life,
    keywords: ['吃饭', '早餐', '午餐', '晚餐', '宵夜', '外卖', '烤鸡', '麦当劳', '老乡鸡', '馄饨', '肠粉', '海苔', '吃东西', 'meal', 'eat', 'dinner', 'lunch'],
  },
  {
    id: 'tag_commute',
    name: 'Commute',
    color: 'teal',
    categoryId: LEDGER_CAT_IDS.life,
    keywords: ['通勤', '回寝', '出门', '下楼', '骑车', '骑自行车', '打车', '前往', '抵达', '去自习室', '回学校', 'commute', 'walk'],
  },
  {
    id: 'tag_workout',
    name: 'Workout',
    color: 'teal',
    categoryId: LEDGER_CAT_IDS.life,
    keywords: ['运动', '健身', '跑步', '跑步机', '深蹲', '拉伸', '散步', 'workout', 'gym', 'run'],
  },
  {
    id: 'tag_gaming',
    name: 'Gaming',
    color: 'violet',
    categoryId: LEDGER_CAT_IDS.leisure,
    keywords: ['游戏', '卫戍协议', '卫', '明日方舟', 'game', 'gaming'],
  },
  {
    id: 'tag_chat',
    name: 'Chat',
    color: 'rose',
    categoryId: LEDGER_CAT_IDS.social,
    keywords: ['聊天', '电话', '找安宁', '陪', '朋友', 'chat', 'call', 'friend'],
  },
];

export const DEFAULT_LEDGER_FAVORITES: LedgerFavorite[] = [
  { id: 'fav_thesis', event: 'Thesis', categoryId: LEDGER_CAT_IDS.work, tagId: 'tag_thesis' },
  { id: 'fav_reading', event: 'Review / Reading', categoryId: LEDGER_CAT_IDS.study, tagId: 'tag_reading' },
  { id: 'fav_meal', event: 'Meal', categoryId: LEDGER_CAT_IDS.life, tagId: 'tag_meal' },
  { id: 'fav_gaming', event: 'Gaming', categoryId: LEDGER_CAT_IDS.leisure, tagId: 'tag_gaming' },
  { id: 'fav_drift', event: 'Phone Scrolling', categoryId: LEDGER_CAT_IDS.drift },
  { id: 'fav_sleep', event: 'Sleep', categoryId: LEDGER_CAT_IDS.sleep },
];

export const generateLedgerId = (prefix = 'led') =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function getActiveLedgerCategories(state: Pick<AppState, 'ledgerCategories'>): LedgerCategory[] {
  const list = Array.isArray(state.ledgerCategories) && state.ledgerCategories.length > 0
    ? state.ledgerCategories
    : DEFAULT_LEDGER_CATEGORIES;
  return [...list].sort((a, b) => a.order - b.order);
}

/**
 * Resolves the category that should receive sleep blocks. The built-in id is
 * only a fallback: users can rename/restyle the Sleep category, and a custom
 * category flagged as Sleep must win over the legacy id.
 */
export function getSleepCategoryId(categories?: LedgerCategory[]): string {
  const list = Array.isArray(categories) ? categories : [];
  return (
    list.find((c) => c && c.isSleep && !c.archived)?.id ||
    list.find((c) => c && c.isSleep)?.id ||
    LEDGER_CAT_IDS.sleep
  );
}

export function getLeisureCategoryId(categories?: LedgerCategory[]): string {
  const list = Array.isArray(categories) ? categories : [];
  const builtin = list.find((c) => c && c.id === LEDGER_CAT_IDS.leisure);
  if (builtin && !builtin.archived) return builtin.id;
  const fallback =
    list.find((c) => c && !c.archived && !c.isSleep)?.id ||
    list.find((c) => c && !c.isSleep)?.id;
  return fallback || builtin?.id || LEDGER_CAT_IDS.leisure;
}

export function getSettlementDayEndMs(dateStr: string, timeSettings?: TimeSettings): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  const start = new Date(y, m - 1, d, getDayStartHour(timeSettings), 0, 0, 0).getTime();
  return Number.isFinite(start) ? start + 24 * 60 * 60_000 : null;
}

export function getOpenLedgerEntryCutoffMs(
  entry: Pick<LedgerEntry, 'settlementDate'>,
  nowMs: number,
  timeSettings?: TimeSettings
): number {
  if (!entry.settlementDate) return nowMs;
  const today = getSettlementDay(new Date(nowMs), timeSettings);
  if (entry.settlementDate < today) {
    const dayEnd = getSettlementDayEndMs(entry.settlementDate, timeSettings);
    if (dayEnd !== null) return Math.min(nowMs, dayEnd);
  }
  return nowMs;
}

export function isOpenLedgerEntryLive(
  entry: Pick<LedgerEntry, 'endedAt' | 'settlementDate'>,
  nowMs = Date.now(),
  timeSettings?: TimeSettings
): boolean {
  if (entry.endedAt) return false;
  if (!entry.settlementDate) return true;
  return entry.settlementDate >= getSettlementDay(new Date(nowMs), timeSettings);
}

/**
 * Seeds the initial 7 Ledger categories and starter linked tags once without
 * clobbering any user-created tags or future edits/deletions.
 */
export function buildInitialLedgerDefaults(existingTags: Tag[] = []): {
  ledgerCategories: LedgerCategory[];
  tags: Tag[];
  ledgerFavorites: LedgerFavorite[];
  ledgerDefaultsSeeded: boolean;
} {
  const mergedTags = [...existingTags];
  const existingByLower = new Map<string, number>();
  mergedTags.forEach((t, idx) => existingByLower.set(t.name.trim().toLowerCase(), idx));

  for (const starter of DEFAULT_LEDGER_TAGS) {
    const key = starter.name.trim().toLowerCase();
    const existingIdx = existingByLower.get(key);
    if (existingIdx !== undefined) {
      const cur = mergedTags[existingIdx];
      if (!cur.categoryId) {
        mergedTags[existingIdx] = {
          ...cur,
          categoryId: starter.categoryId,
          keywords: cur.keywords?.length ? cur.keywords : starter.keywords,
        };
      }
    } else {
      mergedTags.push({ ...starter });
    }
  }

  return {
    ledgerCategories: DEFAULT_LEDGER_CATEGORIES.map((c) => ({ ...c })),
    tags: mergedTags,
    ledgerFavorites: DEFAULT_LEDGER_FAVORITES.map((f) => ({ ...f })),
    ledgerDefaultsSeeded: true,
  };
}

/**
 * Maps common Chinese/English category names (including v9 Excel categories) to
 * the best matching LedgerCategory ID.
 */
const CATEGORY_ALIASES: Record<string, string[]> = {
  [LEDGER_CAT_IDS.work]: ['work', '工作', '论文', '任务', 'focus'],
  [LEDGER_CAT_IDS.study]: ['study', '学习', '阅读', '复盘'],
  [LEDGER_CAT_IDS.life]: ['life', '生活', '生活照料', '日常', '休息'],
  [LEDGER_CAT_IDS.leisure]: ['leisure', 'entertainment', '娱乐', 'play', '游戏'],
  [LEDGER_CAT_IDS.social]: ['social', '社交', '聊天'],
  [LEDGER_CAT_IDS.sleep]: ['sleep', '睡觉', '睡眠', '午睡', '入睡', '睡着'],
  [LEDGER_CAT_IDS.drift]: ['drift', 'unconscious', '无意识度过', '无意识', '刷手机', '荒废'],
};

export function matchCategoryByLabel(
  rawLabel: string | null | undefined,
  categories: LedgerCategory[]
): string | null {
  const norm = (rawLabel || '').trim().toLowerCase();
  if (!norm) return null;

  // Exact match on current category name
  const exact = categories.find((c) => !c.archived && c.name.trim().toLowerCase() === norm);
  if (exact) return exact.id;

  // Alias match
  for (const [canonicalId, aliases] of Object.entries(CATEGORY_ALIASES)) {
    if (aliases.some((a) => norm === a || norm.includes(a))) {
      const byId = categories.find((c) => !c.archived && c.id === canonicalId);
      if (byId) return byId.id;
    }
  }

  // Substring fallback on category name
  const partial = categories.find((c) => !c.archived && norm.includes(c.name.trim().toLowerCase()));
  return partial ? partial.id : null;
}

/**
 * Infers a suggested { categoryId, tagId } from free-text event descriptions
 * using user tag keywords + built-in Lyubishev heuristics.
 */
export function inferCategoryAndTagFromEvent(
  eventText: string,
  categories: LedgerCategory[],
  tags: Tag[]
): { categoryId: string | null; tagId?: string } {
  // 1. Check user tags (name + keywords). Exact hits beat partial hits, and
  // longer matches win so short keywords like "sd" do not shadow specific ones.
  const text = (eventText || '').trim().toLowerCase();
  if (!text) return { categoryId: null };

  let bestTag: Tag | null = null;
  let bestScore = 0;
  for (const tag of tags) {
    if (tag.archived) continue;
    const needles: Array<{ value: string; isName: boolean }> = [];
    const nameKey = (tag.name || '').trim().toLowerCase();
    if (nameKey) needles.push({ value: nameKey, isName: true });
    for (const rawKeyword of tag.keywords || []) {
      const keyword = (rawKeyword || '').trim().toLowerCase();
      if (keyword) needles.push({ value: keyword, isName: false });
    }
    for (const { value, isName } of needles) {
      let score = 0;
      if (text === value) {
        score = 4000 + value.length * 10 + (isName ? 5 : 0);
      } else if (text.includes(value)) {
        score = value.length * 10;
      }
      if (score > bestScore) {
        bestScore = score;
        bestTag = tag;
      }
    }
  }

  if (bestTag) {
    const matchedTag = bestTag;
    const catId = matchedTag.categoryId && categories.some((c) => c.id === matchedTag.categoryId && !c.archived)
      ? matchedTag.categoryId
      : null;
    return { categoryId: catId, tagId: matchedTag.id };
  }

  // 2. Fallback heuristics for un-tagged common phrases
  const fallbackRules: Array<{ needles: string[]; catId: string }> = [
    { needles: ['睡着', '入睡', '午睡', '睡觉', 'やすみ', 'sleep', 'nap'], catId: LEDGER_CAT_IDS.sleep },
    { needles: ['刷手机', '玩手机', '耍手机', '小红书', '刷视频', '睡不着', '不记得', '发呆', '无意识', 'scroll', 'drift'], catId: LEDGER_CAT_IDS.drift },
    { needles: ['术力口', '视频', '电影', '番剧', '听歌', 'video', 'music'], catId: LEDGER_CAT_IDS.leisure },
    { needles: ['洗澡', '洗漱', '刷牙', '洗脸', '吹头', '收拾', '洗衣', '晒衣', '快递', '买', '上厕所', '卫生间', '医院', '抢号', '休息', '醒来', '起床', '下床'], catId: LEDGER_CAT_IDS.life },
  ];

  for (const rule of fallbackRules) {
    if (rule.needles.some((k) => text.includes(k))) {
      const cat = categories.find((c) => c.id === rule.catId && !c.archived);
      if (cat) return { categoryId: cat.id };
    }
  }

  return { categoryId: null };
}

export interface FreeActivityAutoTagPatch {
  categoryId: string | null;
  tagId?: string;
  tagAutoAssigned: boolean;
}

/**
 * Computes the Category & Tag patch for a free-task name change. Empty or
 * auto-assigned selections follow keyword inference, while a non-empty manual
 * pick is locked and yields null so it is never overwritten.
 */
export function getFreeActivityAutoTagPatch(
  eventText: string,
  categories: LedgerCategory[],
  tags: Tag[],
  current: { categoryId: string | null; tagId?: string; tagAutoAssigned?: boolean }
): FreeActivityAutoTagPatch | null {
  const currentCategoryId = current.categoryId ?? null;
  const hasSelection = Boolean(currentCategoryId || current.tagId);
  if (!current.tagAutoAssigned && hasSelection) return null;

  const inferred = inferCategoryAndTagFromEvent(eventText, categories, tags);
  const categoryId = inferred.categoryId ?? null;
  const tagId = inferred.tagId;
  const tagAutoAssigned = Boolean(categoryId || tagId);
  if (
    categoryId === currentCategoryId &&
    tagId === current.tagId &&
    tagAutoAssigned === Boolean(current.tagAutoAssigned)
  ) {
    return null;
  }
  return { categoryId, tagId, tagAutoAssigned };
}

/**
 * Resolves two-way Category <-> Tag linkage when picking a Tag.
 */
export function resolveCategoryFromTag(
  tagId: string | undefined,
  tags: Tag[],
  fallbackCategoryId: string | null = null
): string | null {
  if (!tagId) return fallbackCategoryId;
  const tag = tags.find((t) => t.id === tagId);
  return tag?.categoryId ?? fallbackCategoryId;
}

/**
 * Resolves Tag & Category inherited from an Expedition (Dungeon / MajorDungeon).
 */
export function resolveTagAndCategoryFromDungeon(
  dungeonId: string | null | undefined,
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[],
  tags: Tag[],
  categories: LedgerCategory[]
): { tagId?: string; categoryId: string | null } {
  const safeCategories = Array.isArray(categories) ? categories : [];
  const tagIds = getEffectiveDungeonTagIds(dungeonId, dungeons, majorDungeons);
  const firstTagId = tagIds[0];
  if (firstTagId) {
    // Explicit references keep resolving even when a category or tag was
    // archived, otherwise historical sessions/ledger entries silently fall
    // back to Work.
    const levelOneCat = safeCategories.find((c) => c.id === firstTagId);
    if (levelOneCat) {
      return { categoryId: levelOneCat.id };
    }
    const tag = tags.find((t) => t.id === firstTagId);
    if (tag) {
      const cat = tag.categoryId
        ? safeCategories.find((c) => c.id === tag.categoryId)?.id ?? null
        : null;
      const fallbackCat =
        safeCategories.find((c) => c.id === LEDGER_CAT_IDS.work && !c.archived) ||
        safeCategories.find((c) => !c.archived) ||
        safeCategories.find((c) => c.id === LEDGER_CAT_IDS.work) ||
        safeCategories[0];
      return { tagId: tag.id, categoryId: cat || fallbackCat?.id || null };
    }
  }
  const workCat =
    safeCategories.find((c) => c.id === LEDGER_CAT_IDS.work && !c.archived) ||
    safeCategories.find((c) => !c.archived) ||
    safeCategories.find((c) => c.id === LEDGER_CAT_IDS.work) ||
    safeCategories[0];
  return { categoryId: workCat ? workCat.id : null };
}

/**
 * Parses flexible clock input ("1018", "9:5", "14:37", "0:24") into normalized "HH:mm".
 */
export function parseClockInput(raw: string): string | null {
  const s = (raw || '').trim().replace('：', ':');
  let h = -1;
  let m = -1;
  if (/^\d{1,2}:\d{1,2}$/.test(s)) {
    const [hs, ms] = s.split(':').map(Number);
    h = hs;
    m = ms;
  } else if (/^\d{3,4}$/.test(s)) {
    const padded = s.padStart(4, '0');
    h = Number(padded.slice(0, 2));
    m = Number(padded.slice(2, 4));
  } else {
    return null;
  }
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatIsoToHHMM(iso: string | undefined): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatMinutesCompact(mins: number): string {
  const total = Math.max(0, Math.round(mins));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Builds a local ISO timestamp for `settlementDate` + `HH:mm`.
 * Automatically handles post-midnight timestamps (e.g. 00:24 after 23:45 on the
 * same settlement day, or clocks earlier than `dayStartHour` when belonging to
 * the previous night).
 */
export function buildPointIso(
  settlementDate: string,
  hhmm: string,
  prevIso?: string,
  dayStartHour = 4
): string {
  const [y, mo, da] = settlementDate.split('-').map(Number);
  const [h, m] = hhmm.split(':').map(Number);
  const base = new Date(y, mo - 1, da, h, m, 0, 0);

  if (prevIso) {
    const prevMs = new Date(prevIso).getTime();
    if (Number.isFinite(prevMs) && base.getTime() < prevMs) {
      // Advance by +1 day when crossing midnight (e.g. 23:45 -> 00:24)
      const nextDay = new Date(base.getTime() + 86400_000);
      if (nextDay.getTime() - prevMs <= 16 * 3600_000) {
        return nextDay.toISOString();
      }
    }
  } else if (h < dayStartHour && dayStartHour > 0) {
    // Standalone early-morning point on a settlement day that starts at dayStartHour
    // Keep on calendar date if user explicitly entered early-morning wake/sleep, unless prevIso pushes it.
  }

  return base.toISOString();
}

export function getEntryDurationMinutes(
  entry: LedgerEntry,
  nowMs = Date.now(),
  timeSettings?: TimeSettings
): number {
  const s = new Date(entry.startedAt).getTime();
  const e = entry.endedAt
    ? new Date(entry.endedAt).getTime()
    : getOpenLedgerEntryCutoffMs(entry, nowMs, timeSettings);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return Math.max(0, Math.round((e - s) / 60_000));
}

export function sortLedgerEntries(entries: LedgerEntry[]): LedgerEntry[] {
  return [...entries].sort((a, b) => {
    const diff = new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime();
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Start of Day sleep reconciliation:
 * - closes an open sleep block at the recorded wake time;
 * - otherwise inserts a Sleep block from the recorded sleep duration unless
 *   this settlement day already has a closed Sleep block.
 * Non-sleep point entries on the same day never suppress sleep recording.
 */
export function applyStartOfDaySleepEntry(
  entries: LedgerEntry[],
  params: {
    dateStr: string;
    wakeTime: string;
    sleepTime?: string;
    sleepDurationMin: number;
    dayStartHour: number;
    sleepCategoryId: string;
  }
): LedgerEntry[] {
  const { dateStr, wakeTime, sleepTime, sleepDurationMin, dayStartHour, sleepCategoryId } = params;
  if (!wakeTime) return entries;

  const wakeIso = buildPointIso(dateStr, wakeTime, undefined, dayStartHour);
  const openSleepIdx = entries.findIndex(
    (e) => e.categoryId === sleepCategoryId && !e.endedAt
  );
  if (openSleepIdx >= 0) {
    return entries.map((e, idx) =>
      idx === openSleepIdx ? { ...e, endedAt: wakeIso } : e
    );
  }

  if (!sleepTime || sleepDurationMin <= 0) return entries;
  const hasSleepBlockForDay = entries.some(
    (e) => e.categoryId === sleepCategoryId && e.settlementDate === dateStr
  );
  if (hasSleepBlockForDay) return entries;

  const wakeMs = new Date(wakeIso).getTime();
  const sleepStartIso = new Date(wakeMs - sleepDurationMin * 60_000).toISOString();
  return sortLedgerEntries([
    ...entries,
    {
      id: generateLedgerId('slp'),
      settlementDate: dateStr,
      startedAt: sleepStartIso,
      endedAt: wakeIso,
      event: 'Sleep',
      categoryId: sleepCategoryId,
      source: 'point',
    },
  ]);
}

/**
 * Closes any still-open non-sleep entries before the wake-up boundary during
 * Start of Day reconciliation, so an old unfinished entry cannot stay live
 * forever and inflate later days. Sleep entries are closed separately by
 * `applyStartOfDaySleepEntry`.
 */
export function closeOpenEntriesBeforeWake(
  entries: LedgerEntry[],
  params: {
    dateStr: string;
    wakeTime: string;
    sleepTime?: string;
    sleepDurationMin: number;
    dayStartHour: number;
    sleepCategoryId: string;
  }
): LedgerEntry[] {
  const { dateStr, wakeTime, sleepTime, sleepDurationMin, dayStartHour, sleepCategoryId } = params;
  if (!wakeTime) return entries;
  const wakeIso = buildPointIso(dateStr, wakeTime, undefined, dayStartHour);
  const wakeMs = new Date(wakeIso).getTime();
  if (!Number.isFinite(wakeMs)) return entries;
  const cutoffMs =
    sleepTime && sleepDurationMin > 0
      ? wakeMs - sleepDurationMin * 60_000
      : wakeMs;
  let changed = false;
  const next = entries.map((e) => {
    if (e.endedAt || e.categoryId === sleepCategoryId) return e;
    const startMs = new Date(e.startedAt).getTime();
    if (!Number.isFinite(startMs)) return e;
    let endMs = cutoffMs;
    if (e.settlementDate && /^\d{4}-\d{2}-\d{2}$/.test(e.settlementDate)) {
      const [y, m, d] = e.settlementDate.split('-').map(Number);
      const dayEnd = new Date(y, m - 1, d, dayStartHour, 0, 0, 0).getTime() + 24 * 60 * 60_000;
      if (Number.isFinite(dayEnd)) endMs = Math.min(endMs, dayEnd);
    }
    if (endMs <= startMs) return e;
    changed = true;
    return { ...e, endedAt: new Date(endMs).toISOString() };
  });
  return changed ? next : entries;
}

/**
 * Inserts a new time-point entry into a settlement day and auto-chains the
 * surrounding points so `prev.endedAt = new.startedAt` and `new.endedAt = next.startedAt`
 * (when a later point already exists on that day).
 */
export function insertPointEntry(
  entries: LedgerEntry[],
  draft: Omit<LedgerEntry, 'id'> & { id?: string },
  timeSettings?: TimeSettings
): { entries: LedgerEntry[]; created: LedgerEntry } {
  const newEntry: LedgerEntry = {
    ...draft,
    id: draft.id || generateLedgerId(),
  };
  const newStartMs = new Date(newEntry.startedAt).getTime();

  const closedStale = new Map<string, string>();
  if (Number.isFinite(newStartMs)) {
    for (const e of entries) {
      if (e.endedAt || e.id === newEntry.id) continue;
      if (e.settlementDate === newEntry.settlementDate) continue;
      const startMs = new Date(e.startedAt).getTime();
      if (!Number.isFinite(startMs) || startMs >= newStartMs) continue;
      const dayEnd = e.settlementDate ? getSettlementDayEndMs(e.settlementDate, timeSettings) : null;
      const endMs = Math.min(newStartMs, dayEnd ?? newStartMs);
      if (endMs > startMs) closedStale.set(e.id, new Date(endMs).toISOString());
    }
  }
  const adjustedEntries = closedStale.size
    ? entries.map((e) => (closedStale.has(e.id) ? { ...e, endedAt: closedStale.get(e.id) } : e))
    : entries;

  const sameDay = sortLedgerEntries(
    adjustedEntries.filter((e) => e.settlementDate === newEntry.settlementDate)
  );
  const others = adjustedEntries.filter((e) => e.settlementDate !== newEntry.settlementDate);

  const combined = sortLedgerEntries([...sameDay, newEntry]);
  const idx = combined.findIndex((e) => e.id === newEntry.id);

  // Close previous entry if it was open OR if it overlapped / ended before this point in a continuous chain
  if (idx > 0) {
    const prev = combined[idx - 1];
    const prevStart = new Date(prev.startedAt).getTime();
    const curStart = new Date(newEntry.startedAt).getTime();
    if (curStart >= prevStart) {
      const prevEnd = prev.endedAt ? new Date(prev.endedAt).getTime() : null;
      // Chain if prev was open, overlapped, or ended immediately adjacent
      if (prevEnd === null || prevEnd > curStart || prev.source === 'point') {
        combined[idx - 1] = { ...prev, endedAt: newEntry.startedAt };
      }
    }
  }

  // If inserting before an existing later point on the same day, cap endedAt to next.startedAt
  if (!newEntry.endedAt && idx < combined.length - 1) {
    const next = combined[idx + 1];
    combined[idx] = { ...combined[idx], endedAt: next.startedAt };
  }

  return {
    entries: sortLedgerEntries([...others, ...combined]),
    created: combined[idx],
  };
}

/**
 * Updates an entry's start time point and ripples the boundary cleanly to the
 * previous entry on the same settlement day so no gaps or negative durations occur.
 */
export function updatePointStartTime(
  entries: LedgerEntry[],
  entryId: string,
  newStartedAtIso: string,
  timeSettings?: TimeSettings
): LedgerEntry[] {
  const target = entries.find((e) => e.id === entryId);
  if (!target) return entries;

  const newStartDate = new Date(newStartedAtIso);
  const nextSettlementDate = Number.isFinite(newStartDate.getTime())
    ? getSettlementDay(newStartDate, timeSettings)
    : target.settlementDate;

  const sameDay = sortLedgerEntries(
    entries.filter((e) => e.settlementDate === target.settlementDate)
  );
  const others = entries.filter((e) => e.settlementDate !== target.settlementDate);
  const oldIdx = sameDay.findIndex((e) => e.id === entryId);

  const updatedDay = sameDay.map((e, i) => {
    if (e.id === entryId) {
      return { ...e, startedAt: newStartedAtIso, settlementDate: nextSettlementDate };
    }
    if (oldIdx > 0 && i === oldIdx - 1 && e.endedAt === target.startedAt) {
      // Ripple boundary seamlessly if prev ended exactly at old start
      const prevStart = new Date(e.startedAt).getTime();
      if (newStartDate.getTime() >= prevStart) {
        return { ...e, endedAt: newStartedAtIso };
      }
    }
    return e;
  });

  // Re-sort entries on the original day and ensure no inverted endedAt after reorder
  const stillSameDay = sortLedgerEntries(
    updatedDay.filter((e) => e.settlementDate === target.settlementDate)
  );
  const movedOut = updatedDay.filter((e) => e.settlementDate !== target.settlementDate);
  for (let i = 0; i < stillSameDay.length; i++) {
    const cur = stillSameDay[i];
    const next = stillSameDay[i + 1];
    if (cur.endedAt && new Date(cur.endedAt).getTime() < new Date(cur.startedAt).getTime()) {
      stillSameDay[i] = { ...cur, endedAt: next ? next.startedAt : undefined };
    }
  }
  const normalizedMovedOut = movedOut.map((cur) => {
    if (cur.endedAt && new Date(cur.endedAt).getTime() < new Date(cur.startedAt).getTime()) {
      return { ...cur, endedAt: undefined };
    }
    return cur;
  });

  return sortLedgerEntries([...others, ...stillSameDay, ...normalizedMovedOut]);
}

/**
 * Splits a mixed interval (e.g. "吃饭+玩卫", 83m) into two contiguous entries
 * at `splitAtIso` and marks both `estimated: true`.
 */
export function splitLedgerEntry(
  entries: LedgerEntry[],
  entryId: string,
  splitAtIso: string,
  secondPart: {
    event: string;
    categoryId: string | null;
    tagId?: string;
    output?: string;
    note?: string;
  }
): LedgerEntry[] {
  const target = entries.find((e) => e.id === entryId);
  if (!target) return entries;
  const startMs = new Date(target.startedAt).getTime();
  const endMs = target.endedAt ? new Date(target.endedAt).getTime() : Date.now();
  const splitMs = new Date(splitAtIso).getTime();
  if (!Number.isFinite(splitMs) || splitMs <= startMs || splitMs >= endMs) {
    return entries;
  }

  const first: LedgerEntry = {
    ...target,
    endedAt: splitAtIso,
    estimated: true,
    linkedSessionId: undefined,
  };
  const second: LedgerEntry = {
    id: generateLedgerId(),
    settlementDate: target.settlementDate,
    startedAt: splitAtIso,
    endedAt: target.endedAt,
    event: secondPart.event.trim() || target.event,
    categoryId: secondPart.categoryId,
    tagId: secondPart.tagId,
    dungeonId: target.dungeonId,
    output: secondPart.output,
    note: secondPart.note,
    location: target.location,
    estimated: true,
    source: target.source || 'point',
  };

  return sortLedgerEntries(
    entries.flatMap((e) => (e.id === entryId ? [first, second] : [e]))
  );
}

export interface LedgerSplitPart {
  durationMin: number;
  event: string;
  categoryId: string | null;
  tagId?: string;
  output?: string;
  note?: string;
}

/**
 * Splits a mixed interval into two or more contiguous estimated segments.
 * The first segment keeps the original id and ledger-only fields (goal, note,
 * output, location, dungeon) while later segments start clean; all segments
 * detach from any linked session.
 */
export function splitLedgerEntryIntoParts(
  entries: LedgerEntry[],
  entryId: string,
  parts: LedgerSplitPart[],
  timeSettings?: TimeSettings
): LedgerEntry[] {
  const target = entries.find((e) => e.id === entryId);
  if (!target || parts.length < 2) return entries;
  const startMs = new Date(target.startedAt).getTime();
  const endMs = target.endedAt
    ? new Date(target.endedAt).getTime()
    : getOpenLedgerEntryCutoffMs(target, Date.now(), timeSettings);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return entries;

  const durations = parts.map((part) => Math.round(part.durationMin));
  if (durations.some((d) => !Number.isFinite(d) || d < 1)) return entries;
  const totalMinutes = Math.round((endMs - startMs) / 60_000);
  if (durations.reduce((sum, d) => sum + d, 0) !== totalMinutes) return entries;

  const cuts: number[] = [];
  let accumulatedMin = 0;
  for (let i = 0; i < parts.length - 1; i++) {
    accumulatedMin += durations[i];
    const cutMs = startMs + accumulatedMin * 60_000;
    if (!Number.isFinite(cutMs) || cutMs <= startMs || cutMs >= endMs) return entries;
    cuts.push(cutMs);
  }

  const segments: LedgerEntry[] = parts.map((part, index) => {
    const isFirst = index === 0;
    const isLast = index === parts.length - 1;
    const startedAt = isFirst ? target.startedAt : new Date(cuts[index - 1]).toISOString();
    const endedAt = isLast ? target.endedAt : new Date(cuts[index]).toISOString();
    const event = part.event.trim() || target.event;
    if (isFirst) {
      return {
        ...target,
        event,
        categoryId: part.categoryId,
        tagId: part.tagId,
        endedAt,
        estimated: true,
        linkedSessionId: undefined,
        ...(part.output !== undefined ? { output: part.output } : {}),
        ...(part.note !== undefined ? { note: part.note } : {}),
      };
    }
    return {
      id: generateLedgerId(),
      settlementDate: target.settlementDate,
      startedAt,
      endedAt,
      event,
      categoryId: part.categoryId,
      tagId: part.tagId,
      dungeonId: target.dungeonId,
      output: part.output,
      note: part.note,
      location: target.location,
      estimated: true,
      source: target.source || 'point',
    };
  });

  return sortLedgerEntries(
    entries.flatMap((e) => (e.id === entryId ? segments : [e]))
  );
}

/**
 * Parses shorthand text pasted from paper notebooks or phone notes:
 * - Inline stream: "1018 看手机 1200 换被单 1300 收拾出门 1330 吃饭"
 * - Line-by-line:  "10:18 看手机\n12:00 换被单\n13:00 收拾出门"
 * - TSV / CSV rows copied from Excel
 */
export function parseShorthandLedgerText(
  rawText: string,
  defaultDate: string,
  categories: LedgerCategory[],
  tags: Tag[],
  dayStartHour = 4
): LedgerEntry[] {
  const cleaned = (rawText || '').trim();
  if (!cleaned) return [];

  const tokens: Array<{
    date: string;
    hhmm: string;
    event: string;
    categoryRaw?: string;
    note?: string;
    output?: string;
  }> = [];

  const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // Detect TSV with tabs (e.g. direct copy from Excel)
  const hasTabs = lines.some((l) => l.includes('\t'));
  if (hasTabs) {
    let lastDate = defaultDate;
    for (const line of lines) {
      const cols = line.split('\t').map((c) => c.trim());
      if (/日期|date|开始时间|start/i.test(cols.join(' ')) && !/\d{1,2}:\d{2}/.test(cols.join(' '))) {
        continue;
      }
      // Try finding date & time columns
      let dateStr = lastDate;
      let hhmm: string | null = null;
      let eventIdx = -1;

      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(c)) {
          const [yy, mm, dd] = c.split(/[-/.]/).map(Number);
          dateStr = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
          lastDate = dateStr;
        } else if (!hhmm && /^\d{1,2}:\d{2}(:\d{2})?$/.test(c)) {
          hhmm = parseClockInput(c.slice(0, 5));
        }
      }
      if (!hhmm) continue;

      // In standard v9 layout: Date | Weekday | Start | Duration | Event | Category | Note | Output
      if (cols.length >= 5 && /^\d{4}[-/.]/.test(cols[0])) {
        eventIdx = 4;
      } else {
        // First non-date/non-time/non-weekday/non-duration text cell
        eventIdx = cols.findIndex(
          (c) =>
            c &&
            !/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(c) &&
            !/^周[日一二三四五六]$/.test(c) &&
            !/^\d{1,2}:\d{2}/.test(c) &&
            !/^\d+h\s*\d*m$/i.test(c)
        );
      }
      const event = eventIdx >= 0 ? cols[eventIdx] || '' : '';
      const categoryRaw = eventIdx >= 0 ? cols[eventIdx + 1] : undefined;
      const note = eventIdx >= 0 ? cols[eventIdx + 2] : undefined;
      const output = eventIdx >= 0 ? cols[eventIdx + 3] : undefined;
      tokens.push({ date: dateStr, hhmm, event, categoryRaw, note, output });
    }
  } else {
    // Parse inline or multi-line shorthand: "[date?] [HH:mm or HHmm] event text..."
    let currentDate = defaultDate;
    for (const line of lines) {
      const dateHeader = line.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
      if (dateHeader) {
        currentDate = `${dateHeader[1]}-${dateHeader[2].padStart(2, '0')}-${dateHeader[3].padStart(2, '0')}`;
        continue;
      }

      // Match all time anchors inside the line: e.g. "1018 看手机 1200 换被单" or "10:18 看手机"
      const anchorRe = /(?:^|[\s,，;；])(\d{1,2}[:：]\d{2}|(?:[01]\d|2[0-3])[0-5]\d)(?=\s|$|[^\d:：])/g;
      const matches: Array<{ index: number; end: number; hhmm: string }> = [];
      let m: RegExpExecArray | null;
      while ((m = anchorRe.exec(line)) !== null) {
        const parsed = parseClockInput(m[1]);
        if (parsed) {
          matches.push({ index: m.index, end: m.index + m[0].length, hhmm: parsed });
        }
      }

      if (matches.length === 0) continue;
      for (let i = 0; i < matches.length; i++) {
        const cur = matches[i];
        const nextStart = i + 1 < matches.length ? matches[i + 1].index : line.length;
        const body = line.slice(cur.end, nextStart).trim();
        tokens.push({ date: currentDate, hhmm: cur.hhmm, event: body });
      }
    }
  }

  return chainParsedTokensToEntries(tokens, categories, tags, 'paste', dayStartHour);
}

/**
 * Converts ordered raw time-point tokens into properly chained `LedgerEntry[]`,
 * handling cross-midnight progression, trailing anchor rows (blank event closing
 * the previous entry), and preventing multi-day gaps from inflating durations.
 */
export function chainParsedTokensToEntries(
  tokens: Array<{
    date: string;
    hhmm: string;
    event: string;
    categoryRaw?: string;
    note?: string;
    output?: string;
    estimated?: boolean;
  }>,
  categories: LedgerCategory[],
  tags: Tag[],
  source: LedgerEntrySource,
  dayStartHour = 4
): LedgerEntry[] {
  const result: LedgerEntry[] = [];
  let prevIso: string | undefined;
  let prevDate: string | undefined;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    // Reset cross-midnight anchor when calendar settlementDate jumps forward by >1 day
    const dateGapDays = prevDate ? diffCalendarDays(prevDate, tok.date) : 0;
    const effectivePrevIso = dateGapDays === 0 ? prevIso : undefined;

    let startedAt = buildPointIso(tok.date, tok.hhmm, effectivePrevIso, dayStartHour);

    // If next day's early entry is actually contiguous with previous night's sleep/entry
    if (dateGapDays === 1 && prevIso) {
      const prevMs = new Date(prevIso).getTime();
      const curMs = new Date(startedAt).getTime();
      // If previous entry was on `prevDate` after midnight (e.g., 12-09 02:25 -> 12-10 07:21), curMs > prevMs already!
      if (curMs < prevMs) {
        startedAt = new Date(curMs + 86400_000).toISOString();
      }
    }

    // Close previous entry using this timestamp if gap is reasonable (<= 16h, preventing 29h jump over skipped days)
    if (result.length > 0) {
      const prevEntry = result[result.length - 1];
      const deltaMs = new Date(startedAt).getTime() - new Date(prevEntry.startedAt).getTime();
      if (deltaMs >= 0 && deltaMs <= 16 * 3600_000) {
        prevEntry.endedAt = startedAt;
      } else if (deltaMs > 16 * 3600_000 && dateGapDays > 1) {
        // Unrecorded day gap (e.g. 12-06 -> 12-08): cap cleanly at +60m or leave closed without 29h distortion
        const prevStartDate = new Date(prevEntry.startedAt);
        const endOfNight = new Date(prevStartDate.getTime() + 60 * 60_000);
        prevEntry.endedAt = endOfNight.toISOString();
      }
    }

    prevIso = startedAt;
    prevDate = tok.date;

    // A trailing anchor with blank event only serves to close the previous entry!
    if (!tok.event.trim()) {
      continue;
    }

    const explicitCat = matchCategoryByLabel(tok.categoryRaw, categories);
    const inferred = inferCategoryAndTagFromEvent(tok.event, categories, tags);
    const categoryId = explicitCat ?? inferred.categoryId;
    const tagId = inferred.tagId && (!explicitCat || resolveCategoryFromTag(inferred.tagId, tags) === explicitCat)
      ? inferred.tagId
      : undefined;

    result.push({
      id: generateLedgerId(source === 'excel_import' ? 'xls' : 'led'),
      settlementDate: tok.date,
      startedAt,
      endedAt: undefined,
      event: tok.event.trim(),
      categoryId,
      tagId,
      output: tok.output?.trim() || undefined,
      note: tok.note?.trim() || undefined,
      estimated: tok.estimated || undefined,
      source,
    });
  }

  return sortLedgerEntries(result);
}

function diffCalendarDays(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const utcA = Date.UTC(ay, am - 1, ad);
  const utcB = Date.UTC(by, bm - 1, bd);
  return Math.round((utcB - utcA) / 86400_000);
}

/**
 * Merges imported legacy Excel/paste entries into the existing ledger.
 * CONFLICT RULE: For every settlementDate covered by the imported ledger,
 * the imported ledger WINS and replaces conflicting/overlapping records on those dates.
 */
export function mergeImportedLedgerEntries(
  existing: LedgerEntry[],
  imported: LedgerEntry[]
): {
  merged: LedgerEntry[];
  replacedDates: string[];
  replacedCount: number;
  importedCount: number;
} {
  const importedDates = new Set(imported.map((e) => e.settlementDate));
  const kept: LedgerEntry[] = [];
  let replacedCount = 0;

  for (const entry of existing) {
    if (importedDates.has(entry.settlementDate)) {
      replacedCount++;
    } else {
      kept.push(entry);
    }
  }

  return {
    merged: sortLedgerEntries([...kept, ...imported]),
    replacedDates: Array.from(importedDates).sort(),
    replacedCount,
    importedCount: imported.length,
  };
}

/**
 * Bridges non-conflicting legacy StudySession entries (on dates NOT covered by
 * the Lyubishev ledger) into LedgerEntry[]. Dates already present in the ledger
 * are skipped so the imported Lyubishev ledger ALWAYS takes precedence.
 */
export function bridgeNonConflictingLegacySessions(
  history: StudySession[],
  existingLedger: LedgerEntry[],
  dungeons: Dungeon[],
  majorDungeons: MajorDungeon[],
  categories: LedgerCategory[],
  tags: Tag[],
  timeSettings?: TimeSettings
): { bridged: LedgerEntry[]; skippedConflictCount: number } {
  const coveredDates = new Set(existingLedger.map((e) => e.settlementDate));
  const linkedSessionIds = new Set(
    existingLedger.map((e) => e.linkedSessionId).filter((id): id is string => Boolean(id))
  );

  const bridged: LedgerEntry[] = [];
  let skippedConflictCount = 0;

  for (const sess of history) {
    if (linkedSessionIds.has(sess.id)) {
      skippedConflictCount++;
      continue;
    }
    const settlementDate = getSessionSettlementDate(sess, timeSettings);
    if (coveredDates.has(settlementDate)) {
      skippedConflictCount++;
      continue;
    }

    const startIso = getSessionStartTime(sess);
    const endIso = getSessionEndTime(sess);
    const mins = getSessionEffectiveMinutes(sess);
    if (!startIso || !endIso || mins <= 0) continue;

    const dungeon =
      dungeons.find((d) => d.id === sess.dungeonId) ||
      majorDungeons.find((m) => m.id === sess.dungeonId);

    const effTagIds = getSessionEffectiveTagIds(sess, dungeons, majorDungeons);
    const tagId = effTagIds[0];
    const resolvedCat =
      resolveCategoryFromTag(tagId, tags) ||
      (categories.find((c) => c.id === LEDGER_CAT_IDS.work && !c.archived)?.id ?? categories[0]?.id ?? null);

    bridged.push({
      id: generateLedgerId('leg'),
      settlementDate,
      startedAt: startIso,
      endedAt: endIso,
      event: dungeon?.name || 'Focus Session',
      categoryId: resolvedCat,
      tagId,
      dungeonId: sess.dungeonId && sess.dungeonId !== 'free_study' ? sess.dungeonId : undefined,
      note: sess.note?.trim() || undefined,
      location: sess.location,
      source: 'legacy_session',
      linkedSessionId: sess.id,
    });
  }

  return { bridged: sortLedgerEntries(bridged), skippedConflictCount };
}

export interface CategoryBreakdownItem {
  categoryId: string | null;
  name: string;
  color: Tag['color'] | 'slate';
  isSleep: boolean;
  countsAsProductive: boolean;
  minutes: number;
  awakeShare: number;
  tags: Array<{
    tagId: string | null;
    name: string;
    color: Tag['color'] | 'slate';
    minutes: number;
    shareOfCategory: number;
  }>;
}

export interface DayLedgerStats {
  date: string;
  entryCount: number;
  awakeMinutes: number;
  sleepMinutes: number;
  productiveMinutes: number;
  productiveShare: number;
  recordedCoverage: number; // (awake + sleep) / 1440 capped at 1
  unclassifiedCount: number;
  byCategory: Record<string, number>;
  outputs: Array<{ id: string; time: string; event: string; output: string; categoryId: string | null }>;
}

export function computeDayLedgerStats(
  entries: LedgerEntry[],
  categories: LedgerCategory[],
  dateStr: string,
  nowMs = Date.now(),
  timeSettings?: TimeSettings
): DayLedgerStats {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const dayEntries = sortLedgerEntries(
    entries.filter((e) => e.settlementDate === dateStr && !e.isPause)
  );

  let awakeMinutes = 0;
  let sleepMinutes = 0;
  let productiveMinutes = 0;
  let unclassifiedCount = 0;
  const byCategory: Record<string, number> = {};
  const outputs: DayLedgerStats['outputs'] = [];

  for (const e of dayEntries) {
    const mins = getEntryDurationMinutes(e, nowMs, timeSettings);
    const key = e.categoryId || '__unclassified__';
    byCategory[key] = (byCategory[key] || 0) + mins;

    if (!e.categoryId) {
      unclassifiedCount++;
      awakeMinutes += mins;
    } else {
      const cat = catMap.get(e.categoryId);
      if (cat?.isSleep) {
        sleepMinutes += mins;
      } else {
        awakeMinutes += mins;
        if (cat?.countsAsProductive) {
          productiveMinutes += mins;
        }
      }
    }

    if (e.output && e.output.trim()) {
      outputs.push({
        id: e.id,
        time: formatIsoToHHMM(e.startedAt),
        event: e.event,
        output: e.output.trim(),
        categoryId: e.categoryId,
      });
    }
  }

  return {
    date: dateStr,
    entryCount: dayEntries.length,
    awakeMinutes,
    sleepMinutes,
    productiveMinutes,
    productiveShare: awakeMinutes > 0 ? productiveMinutes / awakeMinutes : 0,
    recordedCoverage: Math.min(1, (awakeMinutes + sleepMinutes) / 1440),
    unclassifiedCount,
    byCategory,
    outputs,
  };
}

export function computeCategoryTagBreakdown(
  entries: LedgerEntry[],
  categories: LedgerCategory[],
  tags: Tag[],
  nowMs = Date.now(),
  timeSettings?: TimeSettings
): {
  awakeTotal: number;
  sleepTotal: number;
  productiveTotal: number;
  items: CategoryBreakdownItem[];
} {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const tagMap = new Map(tags.map((t) => [t.id, t]));

  const catTotals = new Map<string, number>();
  const catTagTotals = new Map<string, Map<string, number>>();
  let awakeTotal = 0;
  let sleepTotal = 0;
  let productiveTotal = 0;

  for (const e of entries) {
    if (e.isPause) continue;
    const mins = getEntryDurationMinutes(e, nowMs, timeSettings);
    if (mins <= 0) continue;

    const cKey = e.categoryId || '__unclassified__';
    const cat = e.categoryId ? catMap.get(e.categoryId) : undefined;
    if (cat?.isSleep) {
      sleepTotal += mins;
    } else {
      awakeTotal += mins;
      if (cat?.countsAsProductive) productiveTotal += mins;
    }

    catTotals.set(cKey, (catTotals.get(cKey) || 0) + mins);
    const tKey = e.tagId || '__untagged__';
    if (!catTagTotals.has(cKey)) catTagTotals.set(cKey, new Map());
    const inner = catTagTotals.get(cKey)!;
    inner.set(tKey, (inner.get(tKey) || 0) + mins);
  }

  const orderedKeys = [
    ...categories.filter((c) => !c.archived).sort((a, b) => a.order - b.order).map((c) => c.id),
    ...Array.from(catTotals.keys()).filter((k) => k !== '__unclassified__' && !catMap.has(k)),
    ...(catTotals.has('__unclassified__') ? ['__unclassified__'] : []),
  ];

  const items: CategoryBreakdownItem[] = [];
  for (const cKey of orderedKeys) {
    const mins = catTotals.get(cKey) || 0;
    const cat = cKey === '__unclassified__' ? undefined : catMap.get(cKey);
    const inner = catTagTotals.get(cKey) || new Map<string, number>();
    const tagItems = Array.from(inner.entries())
      .map(([tKey, tMins]) => {
        const tag = tKey === '__untagged__' ? undefined : tagMap.get(tKey);
        return {
          tagId: tag ? tag.id : null,
          name: tag ? tag.name : 'General',
          color: (tag ? tag.color : 'slate') as Tag['color'] | 'slate',
          minutes: tMins,
          shareOfCategory: mins > 0 ? tMins / mins : 0,
        };
      })
      .sort((a, b) => b.minutes - a.minutes);

    items.push({
      categoryId: cat ? cat.id : null,
      name: cat ? cat.name : 'Uncategorized',
      color: (cat ? cat.color : 'slate') as Tag['color'] | 'slate',
      isSleep: Boolean(cat?.isSleep),
      countsAsProductive: Boolean(cat?.countsAsProductive),
      minutes: mins,
      awakeShare: !cat?.isSleep && awakeTotal > 0 ? mins / awakeTotal : 0,
      tags: tagItems,
    });
  }

  return { awakeTotal, sleepTotal, productiveTotal, items };
}

export function getSettlementDayStartHour(timeSettings?: TimeSettings): number {
  return getDayStartHour(timeSettings);
}

export const LIVE_TIMER_ENTRY_PREFIX = '__live_timer_';

/**
 * Returns true if the given LedgerEntry (or entry ID) is an ephemeral live
 * preview generated from an actively running/paused/resting timer.
 */
export function isLiveTimerLedgerEntry(
  entryOrId: Pick<LedgerEntry, 'id'> | string | null | undefined
): boolean {
  if (!entryOrId) return false;
  const id = typeof entryOrId === 'string' ? entryOrId : entryOrId.id;
  return typeof id === 'string' && id.startsWith(LIVE_TIMER_ENTRY_PREFIX);
}

export interface LiveTimerLedgerParams {
  timerMode: 'stopwatch' | 'countdown';
  isTimerActive: boolean;
  isResting: boolean;
  isRestOvertime: boolean;
  activeRestStartMs: number | null;
  stopwatch: {
    isRunning: boolean;
    isPaused: boolean;
    segmentStartMs: number | null;
    pauseStartMs: number | null;
    pauseEvent: string;
    event: string;
    categoryId: string | null;
    tagId?: string;
    expeditionId: string | null;
    uncommittedMs: number;
  };
  runStartTime: number | null;
  pausedAt: number | null;
  currentDungeonId?: string | null;
  studyNote?: string;
  pauseReason?: string;
  sessionNotes?: {
    goal: string;
    think: string;
    output: string;
  };
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  tags: Tag[];
  categories: LedgerCategory[];
  timeSettings?: TimeSettings;
  nowMs?: number;
}

/**
 * Builds ephemeral virtual LedgerEntry items representing the currently active
 * timer (Rest, Stopwatch running/paused, Countdown running/paused) so both
 * Calendar (View 1) and List (View 2) show live progress in real time without
 * mutating persisted state or risking duplicate commits on Stop.
 */
export function buildLiveTimerLedgerEntries(params: LiveTimerLedgerParams): LedgerEntry[] {
  const {
    timerMode,
    isTimerActive,
    isResting,
    isRestOvertime,
    activeRestStartMs,
    stopwatch,
    runStartTime,
    pausedAt,
    currentDungeonId,
    studyNote,
    pauseReason,
    sessionNotes,
    dungeons,
    majorDungeons,
    tags,
    categories,
    timeSettings,
  } = params;

  const nowMs = params.nowMs ?? Date.now();
  const cleanGoal = sessionNotes?.goal?.trim() || undefined;
  const cleanNote = sessionNotes?.think?.trim() || undefined;
  const cleanOutput = sessionNotes?.output?.trim() || undefined;

  const findExpeditionName = (id: string | null | undefined): string | undefined => {
    if (!id) return undefined;
    return (
      dungeons.find((d) => d.id === id)?.name ||
      majorDungeons.find((m) => m.id === id)?.name
    );
  };

  // 1. Active Rest (fixed countdown rest, flexible rest overtime, or open stopwatch rest)
  if (isResting || isRestOvertime) {
    const rawStart =
      activeRestStartMs !== null && Number.isFinite(activeRestStartMs) && activeRestStartMs > 0
        ? activeRestStartMs
        : nowMs;
    const startMs = Math.min(nowMs, rawStart);
    return [
      {
        id: `${LIVE_TIMER_ENTRY_PREFIX}rest__`,
        settlementDate: getSettlementDay(new Date(startMs), timeSettings),
        startedAt: new Date(startMs).toISOString(),
        endedAt: undefined,
        event: 'Rest',
        categoryId: getLeisureCategoryId(categories),
        source: 'rest',
      },
    ];
  }

  // 2. Active Stopwatch (running or paused)
  if (timerMode === 'stopwatch' && stopwatch.isRunning) {
    const expId = stopwatch.expeditionId || null;
    const boundName = findExpeditionName(expId);
    const boundResolved = expId
      ? resolveTagAndCategoryFromDungeon(expId, dungeons, majorDungeons, tags, categories)
      : null;
    const categoryId = expId
      ? (boundResolved?.categoryId ?? stopwatch.categoryId ?? null)
      : (stopwatch.categoryId ?? null);
    const tagId = expId ? boundResolved?.tagId : stopwatch.tagId;
    const eventLabel = boundName || stopwatch.event.trim() || 'Untitled Activity';

    if (stopwatch.isPaused && stopwatch.pauseStartMs !== null && Number.isFinite(stopwatch.pauseStartMs)) {
      const pauseStartMs = Math.min(nowMs, stopwatch.pauseStartMs);
      const uncommittedMs = Math.max(0, stopwatch.uncommittedMs || 0);
      const entries: LedgerEntry[] = [];

      if (uncommittedMs >= 1000) {
        const focusStartMs = Math.max(0, pauseStartMs - uncommittedMs);
        entries.push({
          id: `${LIVE_TIMER_ENTRY_PREFIX}stopwatch_focus__`,
          settlementDate: getSettlementDay(new Date(focusStartMs), timeSettings),
          startedAt: new Date(focusStartMs).toISOString(),
          endedAt: new Date(pauseStartMs).toISOString(),
          event: eventLabel,
          categoryId,
          tagId,
          dungeonId: expId || undefined,
          goal: cleanGoal,
          note: cleanNote,
          output: cleanOutput,
          source: 'stopwatch',
        });
      }

      const pauseLabel = pauseReason?.trim() || stopwatch.pauseEvent?.trim() || 'Paused';
      entries.push({
        id: `${LIVE_TIMER_ENTRY_PREFIX}stopwatch_pause__`,
        settlementDate: getSettlementDay(new Date(pauseStartMs), timeSettings),
        startedAt: new Date(pauseStartMs).toISOString(),
        endedAt: undefined,
        event: pauseLabel,
        categoryId: null,
        isPause: true,
        source: 'pause',
      });
      return entries;
    }

    const uncommittedMs = Math.max(0, stopwatch.uncommittedMs || 0);
    const segStart =
      stopwatch.segmentStartMs !== null && Number.isFinite(stopwatch.segmentStartMs)
        ? stopwatch.segmentStartMs
        : nowMs;
    const startMs = Math.min(nowMs, Math.max(0, segStart - uncommittedMs));
    return [
      {
        id: `${LIVE_TIMER_ENTRY_PREFIX}stopwatch__`,
        settlementDate: getSettlementDay(new Date(startMs), timeSettings),
        startedAt: new Date(startMs).toISOString(),
        endedAt: undefined,
        event: eventLabel,
        categoryId,
        tagId,
        dungeonId: expId || undefined,
        goal: cleanGoal,
        note: cleanNote,
        output: cleanOutput,
        source: 'stopwatch',
      },
    ];
  }

  // 3. Active Countdown (Pomodoro running or paused mid-focus)
  if (
    timerMode === 'countdown' &&
    (isTimerActive || pausedAt !== null) &&
    runStartTime !== null &&
    Number.isFinite(runStartTime)
  ) {
    const expId = currentDungeonId || null;
    const boundName = findExpeditionName(expId);
    const resolved = resolveTagAndCategoryFromDungeon(
      expId,
      dungeons,
      majorDungeons,
      tags,
      categories
    );
    const isBound = Boolean(expId);
    const categoryId = isBound
      ? resolved.categoryId
      : (stopwatch.categoryId ?? resolved.categoryId ?? null);
    const tagId = isBound ? resolved.tagId : (stopwatch.tagId ?? resolved.tagId);
    const customLabel = (studyNote || '').trim() || stopwatch.event.trim();
    const eventLabel = boundName || customLabel || 'Focus Session';

    if (!isTimerActive && pausedAt !== null && Number.isFinite(pausedAt)) {
      const pauseStartMs = Math.min(nowMs, pausedAt);
      const focusStartMs = Math.min(pauseStartMs, runStartTime);
      const entries: LedgerEntry[] = [];

      if (pauseStartMs - focusStartMs >= 1000) {
        entries.push({
          id: `${LIVE_TIMER_ENTRY_PREFIX}countdown_focus__`,
          settlementDate: getSettlementDay(new Date(focusStartMs), timeSettings),
          startedAt: new Date(focusStartMs).toISOString(),
          endedAt: new Date(pauseStartMs).toISOString(),
          event: eventLabel,
          categoryId,
          tagId,
          dungeonId: expId || undefined,
          goal: cleanGoal,
          note: cleanNote,
          output: cleanOutput,
          source: 'countdown',
        });
      }

      const pauseLabel = pauseReason?.trim() || 'Paused';
      entries.push({
        id: `${LIVE_TIMER_ENTRY_PREFIX}countdown_pause__`,
        settlementDate: getSettlementDay(new Date(pauseStartMs), timeSettings),
        startedAt: new Date(pauseStartMs).toISOString(),
        endedAt: undefined,
        event: pauseLabel,
        categoryId: null,
        isPause: true,
        source: 'pause',
      });
      return entries;
    }

    const startMs = Math.min(nowMs, runStartTime);
    return [
      {
        id: `${LIVE_TIMER_ENTRY_PREFIX}countdown__`,
        settlementDate: getSettlementDay(new Date(startMs), timeSettings),
        startedAt: new Date(startMs).toISOString(),
        endedAt: undefined,
        event: eventLabel,
        categoryId,
        tagId,
        dungeonId: expId || undefined,
        goal: cleanGoal,
        note: cleanNote,
        output: cleanOutput,
        source: 'countdown',
      },
    ];
  }

  return [];
}

