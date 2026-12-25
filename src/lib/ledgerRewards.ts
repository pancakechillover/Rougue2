import type { LedgerCategory, LedgerEntry, StudySession } from '../types';
import { getSessionRateAmount, type MinuteRateConfig } from './rewardLogic';

export interface LedgerRewardSettings {
  coinRate: MinuteRateConfig;
  xpRate: MinuteRateConfig;
}

export interface LedgerEligibilityTarget {
  dungeonId?: string;
  minutes: number;
}

export interface LedgerSettlementReconciliation {
  entries: LedgerEntry[];
  entriesChanged: boolean;
  coinsDelta: number;
  xpDelta: number;
  linkedSessionRewards: Map<string, { coins: number; xp: number }>;
}

const normalizeDungeonRef = (dungeonId?: string | null): string | undefined =>
  dungeonId && dungeonId !== 'free_study' ? dungeonId : undefined;

export type LedgerEntryKind = 'focus' | 'rest' | 'pause';

export function getLedgerEntryKind(
  entry: Pick<LedgerEntry, 'isPause' | 'source'>
): LedgerEntryKind {
  if (entry.isPause || entry.source === 'pause') return 'pause';
  if (entry.source === 'rest') return 'rest';
  return 'focus';
}

export function buildLedgerEntryKindPatch(
  entry: Pick<LedgerEntry, 'isPause' | 'source' | 'dungeonId' | 'linkedSessionId'>,
  kind: LedgerEntryKind
): Partial<LedgerEntry> {
  if (kind === 'pause') {
    return {
      isPause: true,
      source: 'pause',
      dungeonId: undefined,
      linkedSessionId: undefined,
    };
  }
  if (kind === 'rest') {
    return {
      isPause: undefined,
      source: 'rest',
      dungeonId: undefined,
      linkedSessionId: undefined,
    };
  }
  const nextSource =
    !entry.source || entry.source === 'rest' || entry.source === 'pause'
      ? 'point'
      : entry.source;
  return {
    isPause: undefined,
    source: nextSource,
  };
}

export function isLedgerEntrySleep(entry: LedgerEntry, categories: LedgerCategory[]): boolean {
  if (!entry.categoryId) return false;
  return Boolean(categories.find((c) => c.id === entry.categoryId)?.isSleep);
}

export function isLedgerEntryBindingAllowed(
  entry: Pick<LedgerEntry, 'isPause' | 'source' | 'categoryId'>,
  categories: LedgerCategory[]
): boolean {
  if (getLedgerEntryKind(entry) !== 'focus') return false;
  if (entry.categoryId) {
    const category = categories.find((c) => c.id === entry.categoryId);
    if (category?.isSleep) return false;
  }
  return true;
}

export function getClosedLedgerEntryMinutes(entry: LedgerEntry): number {
  if (!entry.endedAt) return 0;
  const startMs = new Date(entry.startedAt).getTime();
  const endMs = new Date(entry.endedAt).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0;
  return Math.max(0, Math.round((endMs - startMs) / 60_000));
}

export function getLedgerEligibilityTarget(
  entry: LedgerEntry,
  categories: LedgerCategory[]
): LedgerEligibilityTarget {
  if (!isLedgerEntryBindingAllowed(entry, categories)) {
    return { minutes: 0 };
  }
  const dungeonId = normalizeDungeonRef(entry.dungeonId);
  if (!dungeonId) return { minutes: 0 };
  const minutes = getClosedLedgerEntryMinutes(entry);
  if (minutes <= 0) return { minutes: 0 };
  return { dungeonId, minutes };
}

export function isLedgerEntryExpeditionFocus(
  entry: LedgerEntry,
  categories: LedgerCategory[]
): boolean {
  const target = getLedgerEligibilityTarget(entry, categories);
  return Boolean(target.dungeonId && target.minutes > 0);
}

export function calculateLedgerReward(
  minutes: number,
  settings: LedgerRewardSettings
): { coins: number; xp: number } {
  if (!Number.isFinite(minutes) || minutes <= 0) return { coins: 0, xp: 0 };
  const coins = Math.ceil(getSessionRateAmount(minutes, settings.coinRate, 1));
  const xp = Math.floor(getSessionRateAmount(minutes, settings.xpRate, 1));
  return { coins: Math.max(0, coins), xp: Math.max(0, xp) };
}

export interface LedgerEntryRewardSource {
  /** True when the time came from the game timer and already paid its session reward. */
  timerBacked?: boolean;
  coinsEarned?: number;
  xpEarned?: number;
}

/**
 * Seeds settlement baselines for entries saved before per-entry settlement
 * existed. Timer-backed entries inherit the reward already issued by their
 * session, so loading the app never re-pays old history.
 */
export function migrateLedgerSettlement(
  entries: LedgerEntry[] | undefined,
  history: StudySession[] | undefined,
  categories: LedgerCategory[]
): LedgerEntry[] | undefined {
  if (!Array.isArray(entries) || entries.length === 0) return entries;
  const sessionsById = new Map((history || []).map((session) => [session.id, session]));
  let changed = false;
  const next = entries.map((entry) => {
    if (entry.settledMinutes !== undefined) return entry;
    changed = true;
    const target = getLedgerEligibilityTarget(entry, categories);
    const linked = entry.linkedSessionId ? sessionsById.get(entry.linkedSessionId) : undefined;
    const timerBacked =
      entry.source === 'stopwatch' ||
      entry.source === 'countdown' ||
      entry.source === 'legacy_session' ||
      Boolean(linked);
    return {
      ...entry,
      settledDungeonId: target.dungeonId,
      settledMinutes: target.minutes,
      settledCoins: timerBacked ? linked?.coinsEarned || 0 : 0,
      settledXp: timerBacked ? linked?.xpEarned || 0 : 0,
    };
  });
  return changed ? next : entries;
}

function sameSettlementSignature(
  entry: LedgerEntry,
  target: LedgerEligibilityTarget
): boolean {
  if (entry.settledMinutes === undefined) return false;
  const settledDungeonId = normalizeDungeonRef(entry.settledDungeonId);
  return settledDungeonId === target.dungeonId && entry.settledMinutes === target.minutes;
}

/**
 * Reconciles changed/removed Ledger entries against their saved settlement
 * baseline. Only entries whose bound-expedition duration signature changed pay
 * out or claw back; unrelated edits never re-price history or touch rates.
 */
export function reconcileLedgerSettlement(
  prevEntries: LedgerEntry[],
  nextEntries: LedgerEntry[],
  categories: LedgerCategory[],
  settings: LedgerRewardSettings
): LedgerSettlementReconciliation {
  const result: LedgerSettlementReconciliation = {
    entries: nextEntries,
    entriesChanged: false,
    coinsDelta: 0,
    xpDelta: 0,
    linkedSessionRewards: new Map(),
  };
  if (prevEntries === nextEntries) return result;

  const nextIds = new Set(nextEntries.map((entry) => entry.id));

  for (const prev of prevEntries) {
    if (nextIds.has(prev.id)) continue;
    // Session deletion/update paths already reverse timer-backed rewards.
    if (prev.linkedSessionId) continue;
    result.coinsDelta -= prev.settledCoins || 0;
    result.xpDelta -= prev.settledXp || 0;
  }

  let changed = false;
  const updated = nextEntries.map((entry) => {
    const target = getLedgerEligibilityTarget(entry, categories);
    if (sameSettlementSignature(entry, target)) return entry;

    const hasBaseline = entry.settledMinutes !== undefined;
    const prevCoins = hasBaseline ? entry.settledCoins || 0 : 0;
    const prevXp = hasBaseline ? entry.settledXp || 0 : 0;
    const reward = target.dungeonId
      ? calculateLedgerReward(target.minutes, settings)
      : { coins: 0, xp: 0 };

    result.coinsDelta += reward.coins - prevCoins;
    result.xpDelta += reward.xp - prevXp;

    const linkedSessionId = entry.linkedSessionId;
    if (linkedSessionId) {
      result.linkedSessionRewards.set(linkedSessionId, {
        coins: reward.coins,
        xp: reward.xp,
      });
    }

    changed = true;
    return {
      ...entry,
      settledDungeonId: target.dungeonId,
      settledMinutes: target.minutes,
      settledCoins: reward.coins,
      settledXp: reward.xp,
    };
  });

  result.entries = changed ? updated : nextEntries;
  result.entriesChanged = changed;
  return result;
}
