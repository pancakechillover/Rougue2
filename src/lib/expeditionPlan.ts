/**
 * Expedition plans coming out of the Sage (and out of older saves).
 *
 * A tier's target used to be a session count — `sessions: 14`, i.e. "14 rooms".
 * The economy is per-minute now, so the field became `targetMinutes`. Both are
 * accepted on the way in (a plan can arrive from a prompt template written
 * before the change, or from a save), but only minutes are ever produced.
 */

import { LEGACY_MINUTES_PER_SESSION } from './utils';

export interface ExpeditionPlanTier {
  name: string;
  requirement: string;
  reward: {
    amount: number;
    xp: number;
  };
  /** Canonical: focused minutes required. */
  targetMinutes?: number;
  /** Legacy session/room count. Converted to minutes on load, never edited. */
  sessions?: number;
  deadline?: string;
}

export interface ExpeditionPlan {
  title: string;
  description: string;
  reward: {
    amount: number;
    xp: number;
  };
  tiers: ExpeditionPlanTier[];
}

/**
 * Legacy save compatibility only: a tier that still carries `sessions` is
 * converted at 25 minutes each. Aliased to the one constant so the number is
 * written down exactly once.
 */
export const MINUTES_PER_SESSION = LEGACY_MINUTES_PER_SESSION;

/** Default target for a tier that arrives without one, so it is never zero. */
export const DEFAULT_TIER_MINUTES = 60;

/**
 * Target length of a tier, in minutes.
 *
 * `targetMinutes` wins; a legacy `sessions` count is converted at the fixed
 * 25-minute unit; anything else falls back to a sane default.
 */
export function getTierTargetMinutes(tier: ExpeditionPlanTier | null | undefined): number {
  if (!tier) return DEFAULT_TIER_MINUTES;
  const minutes = tier.targetMinutes;
  if (typeof minutes === 'number' && Number.isFinite(minutes) && minutes > 0) {
    return Math.round(minutes);
  }
  const sessions = tier.sessions;
  if (typeof sessions === 'number' && Number.isFinite(sessions) && sessions > 0) {
    return Math.max(1, Math.round(sessions * MINUTES_PER_SESSION));
  }
  return DEFAULT_TIER_MINUTES;
}

/**
 * Rewrite every tier into the minutes-only shape.
 *
 * Used on the way into the plan editor so the UI can bind an input to
 * `targetMinutes` without also having to render a legacy count.
 */
export function normalizePlan(plan: ExpeditionPlan): ExpeditionPlan {
  const tiers = Array.isArray(plan?.tiers) ? plan.tiers : [];
  return {
    ...plan,
    tiers: tiers.map((tier) => {
      const { sessions: _legacySessions, ...rest } = tier;
      const hasExplicitMinutes =
        typeof tier.targetMinutes === 'number' && Number.isFinite(tier.targetMinutes);
      if (hasExplicitMinutes) {
        return { ...rest, targetMinutes: Math.max(0, Math.round(tier.targetMinutes as number)) };
      }
      if (typeof tier.sessions === 'number' && Number.isFinite(tier.sessions)) {
        return { ...rest, targetMinutes: Math.max(0, Math.round(tier.sessions * MINUTES_PER_SESSION)) };
      }
      return rest;
    }),
  };
}
