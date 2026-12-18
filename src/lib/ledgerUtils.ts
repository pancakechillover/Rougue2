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
  const text = (eventText || '').trim().toLowerCase();
  if (!text) return { categoryId: null };

  // 1. Check user tags (name + keywords)
  for (const tag of tags) {
    if (tag.archived) continue;
    const needles = [tag.name.toLowerCase(), ...(tag.keywords || []).map((k) => k.toLowerCase())];
    if (needles.some((k) => k && text.includes(k))) {
      const catId = tag.categoryId && categories.some((c) => c.id === tag.categoryId && !c.archived)
        ? tag.categoryId
        : null;
      return { categoryId: catId, tagId: tag.id };
    }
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

export function getEntryDurationMinutes(entry: LedgerEntry, nowMs = Date.now()): number {
  const s = new Date(entry.startedAt).getTime();
  const e = entry.endedAt ? new Date(entry.endedAt).getTime() : nowMs;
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
 * Inserts a new time-point entry into a settlement day and auto-chains the
 * surrounding points so `prev.endedAt = new.startedAt` and `new.endedAt = next.startedAt`
 * (when a later point already exists on that day).
 */
export function insertPointEntry(
  entries: LedgerEntry[],
  draft: Omit<LedgerEntry, 'id'> & { id?: string }
): { entries: LedgerEntry[]; created: LedgerEntry } {
  const newEntry: LedgerEntry = {
    ...draft,
    id: draft.id || generateLedgerId(),
  };

  const sameDay = sortLedgerEntries(
    entries.filter((e) => e.settlementDate === newEntry.settlementDate)
  );
  const others = entries.filter((e) => e.settlementDate !== newEntry.settlementDate);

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
  newStartedAtIso: string
): LedgerEntry[] {
  const target = entries.find((e) => e.id === entryId);
  if (!target) return entries;

  const sameDay = sortLedgerEntries(
    entries.filter((e) => e.settlementDate === target.settlementDate)
  );
  const others = entries.filter((e) => e.settlementDate !== target.settlementDate);
  const oldIdx = sameDay.findIndex((e) => e.id === entryId);

  const updatedDay = sameDay.map((e, i) => {
    if (e.id === entryId) {
      return { ...e, startedAt: newStartedAtIso };
    }
    if (oldIdx > 0 && i === oldIdx - 1 && e.endedAt === target.startedAt) {
      // Ripple boundary seamlessly if prev ended exactly at old start
      const prevStart = new Date(e.startedAt).getTime();
      if (new Date(newStartedAtIso).getTime() >= prevStart) {
        return { ...e, endedAt: newStartedAtIso };
      }
    }
    return e;
  });

  // Re-sort and ensure no inverted endedAt after reorder
  const resorted = sortLedgerEntries(updatedDay);
  for (let i = 0; i < resorted.length; i++) {
    const cur = resorted[i];
    const next = resorted[i + 1];
    if (cur.endedAt && new Date(cur.endedAt).getTime() < new Date(cur.startedAt).getTime()) {
      resorted[i] = { ...cur, endedAt: next ? next.startedAt : undefined };
    }
  }

  return sortLedgerEntries([...others, ...resorted]);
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
  };
  const second: LedgerEntry = {
    id: generateLedgerId(),
    settlementDate: target.settlementDate,
    startedAt: splitAtIso,
    endedAt: target.endedAt,
    event: secondPart.event.trim() || target.event,
    categoryId: secondPart.categoryId,
    tagId: secondPart.tagId,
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
  nowMs = Date.now()
): DayLedgerStats {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const dayEntries = sortLedgerEntries(entries.filter((e) => e.settlementDate === dateStr));

  let awakeMinutes = 0;
  let sleepMinutes = 0;
  let productiveMinutes = 0;
  let unclassifiedCount = 0;
  const byCategory: Record<string, number> = {};
  const outputs: DayLedgerStats['outputs'] = [];

  for (const e of dayEntries) {
    const mins = getEntryDurationMinutes(e, nowMs);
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
  nowMs = Date.now()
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
    const mins = getEntryDurationMinutes(e, nowMs);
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
