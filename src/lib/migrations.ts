/**
 * Save-format versioning.
 *
 * Every persisted `AppState` carries `schemaVersion`. When the shape of the
 * state changes, bump CURRENT_SCHEMA_VERSION and add a step in
 * `applyLegacyMigrations` (useGameState.ts). Saves without a version are
 * treated as v0 and upgraded on read.
 */

export const CURRENT_SCHEMA_VERSION = 5;

const MAIN_KEY = 'scholars_dungeon_state';

/** Snapshot taken right before a migration rewrites the save. */
export const PRE_MIGRATION_BACKUP_KEY = `${MAIN_KEY}__backup_raw`;

/** Raw payload preserved when the stored JSON cannot be parsed at all. */
export const CORRUPT_BACKUP_KEY = `${MAIN_KEY}__corrupt_raw`;

export function isPlainObject(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function backupRaw(raw: string, key: string): string | null {
  try {
    localStorage.setItem(key, raw);
    return key;
  } catch {
    return null;
  }
}

/**
 * Parse a persisted save. Never throws.
 * A corrupt payload is copied to CORRUPT_BACKUP_KEY before being discarded, so
 * the user's data can still be recovered by hand.
 */
export function parseSave(raw: string | null): {
  parsed: Record<string, any> | null;
  corrupt: boolean;
} {
  if (!raw) return { parsed: null, corrupt: false };

  try {
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
      backupRaw(raw, CORRUPT_BACKUP_KEY);
      return { parsed: null, corrupt: true };
    }
    return { parsed, corrupt: false };
  } catch {
    backupRaw(raw, CORRUPT_BACKUP_KEY);
    return { parsed: null, corrupt: true };
  }
}

/** Missing or malformed version counts as v0 (pre-versioning save). */
export function getSaveVersion(parsed: Record<string, any> | null): number {
  const value = parsed?.schemaVersion;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

/** Take a snapshot before rewriting an old save. No-op when there is nothing to back up. */
export function backupBeforeMigration(raw: string | null, fromVersion: number): string | null {
  if (!raw) return null;
  if (fromVersion >= CURRENT_SCHEMA_VERSION) return null;
  return backupRaw(raw, PRE_MIGRATION_BACKUP_KEY);
}

/** A save written by a newer build. We keep the data but must not silently downgrade it. */
export function isFutureSave(fromVersion: number): boolean {
  return fromVersion > CURRENT_SCHEMA_VERSION;
}

/**
 * Fill in the minutes fields on stored dungeons.
 *
 * Dungeons live in their own localStorage key and were never versioned, so they
 * are normalised on every read instead of in a one-off migration. Before v1.0.0
 * they tracked progress as `completedSessions` (a count of 25-minute sessions)
 * and the target as `totalSessions`. The minutes fields are preferred by every
 * reader, which means a legacy task would lose its history the moment it gained
 * one new session: `totalFocusTime` would go from "missing" to `25` and the
 * reader would stop looking at the count.
 *
 * The legacy keys are deliberately left in place, so rolling back to an older
 * build still finds its data. Nothing writes them any more.
 */
export function normalizeStoredDungeons<T extends Record<string, any>>(list: unknown, minutesPerRoom = 25): T[] {
  if (!Array.isArray(list)) return [];
  return list.map((dungeon) => {
    if (!isPlainObject(dungeon)) return dungeon as T;
    let next = dungeon;

    const hasFocusTime = typeof dungeon.totalFocusTime === 'number' && Number.isFinite(dungeon.totalFocusTime);
    if (!hasFocusTime) {
      const legacySessions = Number(dungeon.completedSessions);
      const minutes = Number.isFinite(legacySessions) && legacySessions > 0
        ? Math.max(0, Math.round(legacySessions * minutesPerRoom))
        : 0;
      next = { ...next, totalFocusTime: minutes };
    }

    const hasTarget = typeof dungeon.targetMinutes === 'number' && Number.isFinite(dungeon.targetMinutes);
    if (!hasTarget && !dungeon.isOpenEnded) {
      const legacyTarget = Number(dungeon.totalSessions);
      if (Number.isFinite(legacyTarget) && legacyTarget > 0) {
        next = { ...next, targetMinutes: Math.max(1, Math.round(legacyTarget * minutesPerRoom)) };
      }
    }

    return next as T;
  });
}

/**
 * The `inventory` array holds reward-card ids picked out of chests, and the
 * only thing that reads it resolves those ids against the live pools. An id
 * whose card no longer exists — a retired coin card, or any card deleted in
 * the pool editor — is dead weight that every cloud sync then carries around
 * forever, so it is stripped on load.
 *
 * This runs on every load rather than behind a version gate: orphaning an id
 * is something the pool editor can do on any day, not just during a schema
 * upgrade. When the save carries no pool array at all the check is skipped,
 * because there is nothing to verify ids against — the default pool takes
 * over in the merge and inventories built against it should stay untouched.
 */
export function sanitizeInventory(inventory: unknown, pools: unknown[]): string[] {
  const known = new Set<string>();
  let sawAnyPool = false;
  for (const pool of pools) {
    if (!Array.isArray(pool)) continue;
    sawAnyPool = true;
    for (const card of pool) {
      if (isPlainObject(card) && typeof card.id === 'string') known.add(card.id);
    }
  }
  if (!sawAnyPool) return Array.isArray(inventory) ? inventory.filter((id): id is string => typeof id === 'string') : [];
  if (!Array.isArray(inventory)) return [];
  return inventory.filter((id) => typeof id === 'string' && known.has(id));
}
