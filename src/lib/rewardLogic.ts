import { RewardCard, StudySession } from '../types';

/**
 * Gold for one session: coins per focused minute, rounded to the nearest.
 *
 * Rest minutes are not part of the argument list on purpose — passing focus and
 * rest together is how rest used to sneak into the payout. Nothing else
 * multiplies this: no crit, no block count, no buffs.
 */
export function getSessionGold(focusMinutes: number, coinsPerMinute = 1): number {
  const minutes = Number.isFinite(focusMinutes) ? Math.max(0, focusMinutes) : 0;
  const rate = Number.isFinite(coinsPerMinute) ? Math.max(0, coinsPerMinute) : 0;
  return Math.round(minutes * rate);
}

export interface MinuteRateConfig {
  mode?: 'fixed' | 'random';
  /** Per-minute value used in fixed mode. */
  value?: number;
  min?: number;
  max?: number;
}

/** One per-minute rate, resolved to the number this session should use. */
function resolveMinuteRate(cfg: MinuteRateConfig | undefined, fallback: number): number {
  const clean = (n: unknown, fb: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : fb;
  if (cfg?.mode === 'random') {
    const lo = clean(cfg.min, fallback);
    const hi = clean(cfg.max, Math.max(lo, fallback));
    const low = Math.min(lo, hi);
    const high = Math.max(lo, hi);
    return low + Math.random() * (high - low);
  }
  return clean(cfg?.value, fallback);
}

/**
 * XP or gold for one session, strictly proportional to focused minutes.
 *
 * There is no block multiplier any more: a session pays
 * `focused minutes × rate`, so a 50-minute session is exactly twice a
 * 25-minute one instead of `floor(50/25)` blocks of a fixed 100 XP.
 */
export function getSessionRateAmount(focusMinutes: number, cfg: MinuteRateConfig | undefined, fallbackRate: number): number {
  const minutes = Number.isFinite(focusMinutes) ? Math.max(0, focusMinutes) : 0;
  const resolved = resolveMinuteRate(cfg, Number.isFinite(fallbackRate) ? Math.max(0, fallbackRate) : 0);
  const rate = Number.isFinite(resolved) ? Math.max(0, resolved) : 0;
  return Math.round(minutes * rate);
}

export function getSessionXP(focusMinutes: number, cfg?: MinuteRateConfig): number {
  return getSessionRateAmount(focusMinutes, cfg, 1);
}

/**
 * How many focused minutes buy one reward chest.
 *
 * This is a *pace* setting, not a payout rate: gold and XP are already linear in
 * minutes, so the interval only decides how often the chest opens. Shorter means
 * more, smaller choices; longer means fewer, bigger hauls. 25 keeps the historic
 * rhythm, where a 25-minute block and a chest were the same unit.
 */
export const DEFAULT_CHEST_INTERVAL_MINUTES = 25;

/** Shortest interval the settings UI will accept, so nobody opens 12 chests per hour by typo. */
export const MIN_CHEST_INTERVAL_MINUTES = 5;

/** Chests one session opens: `floor(focus minutes / interval)`, never fewer than one. */
export function getChestDrawCount(focusMinutes: number, intervalMinutes: number = DEFAULT_CHEST_INTERVAL_MINUTES): number {
  const minutes = Number.isFinite(focusMinutes) ? Math.max(0, focusMinutes) : 0;
  const interval =
    Number.isFinite(intervalMinutes) && intervalMinutes >= 1
      ? intervalMinutes
      : DEFAULT_CHEST_INTERVAL_MINUTES;
  return Math.max(1, Math.floor(minutes / interval));
}

interface GenerationContext {
  rewardPool: RewardCard[];
  pendingRewardChest?: { session: StudySession; choices: RewardCard[] }[];
  /** Focused minutes per chest. Defaults to 25 when a caller does not pass state. */
  chestIntervalMinutes?: number;
}

export function generateRewardChoicesForSession(
  session: StudySession,
  ctx: GenerationContext,
  existingChoicesList: { session: StudySession; choices: RewardCard[] }[] = []
): { session: StudySession; choices: RewardCard[] }[] {
  const actualDur = session.focusDuration || session.duration;
  let drawCount = getChestDrawCount(actualDur, ctx.chestIntervalMinutes);

  const now = Date.now();
  const choicesList = [...existingChoicesList];
  const count = 3;

  for (let d = 0; d < drawCount; d++) {
    const pseudoSession = d === 0 ? session : { ...session, id: `${session.id}-${d}` };
    const choices: RewardCard[] = [];
    
    // Re-evaluate pool for each chest to account for limits
    const selectedPool = (ctx.rewardPool || []).filter(card => {
      if (card.limitCount && card.limitPeriodDays) {
        const periodMs = card.limitPeriodDays * 24 * 60 * 60 * 1000;
        const claimsInPeriod = (card.claimHistory || []).filter(ts => (now - new Date(ts).getTime()) < periodMs).length;
        
        let pendingOccurrences = 0;
        if (ctx.pendingRewardChest) {
          for (const chest of ctx.pendingRewardChest) {
            // Do not count the choices from the chest we are currently generating/rerolling for
            if (chest.session.id !== pseudoSession.id) {
              if (chest.choices.some(c => c.name === card.name)) pendingOccurrences++;
            }
          }
        }
        
        let drawnOccurrences = 0;
        for (const currentChest of choicesList) {
          if (currentChest.choices.some(c => c.name === card.name)) drawnOccurrences++;
        }
        
        return (claimsInPeriod + pendingOccurrences + drawnOccurrences) < card.limitCount;
      }
      return true;
    });

    const poolSize = selectedPool.length;
    const itemsToDraw = Math.min(count, poolSize);
    for (let i = 0; i < itemsToDraw; i++) {
      const totalWeight = selectedPool.reduce((acc, r) => acc + r.weight, 0);
      let rand = Math.random() * totalWeight;
      for (let j = 0; j < selectedPool.length; j++) {
        rand -= selectedPool[j].weight;
        if (rand <= 0) {
          choices.push(selectedPool[j]);
          selectedPool.splice(j, 1);
          break;
        }
      }
    }
    choicesList.push({ session: pseudoSession, choices });
  }

  // Return the newly created choices (the ones added in this call)
  // Or just return the whole updated choices list if we pass an accumulator.
  // We'll just return the newly generated ones and the caller can append.
  return choicesList.slice(existingChoicesList.length);
}
