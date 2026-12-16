/**
 * Auto-sync preference resolver.
 *
 * `autoSyncMode` is optional on the save format because it was added after the
 * sync system shipped, so every older save carries no value at all. The loops
 * in App compared it against 'manual' and then branched on 'debounce' or
 * 'interval' — `undefined` matched neither branch, so nothing was ever
 * scheduled, while Settings displayed the blank value as "Manual". Every save
 * stayed dirty forever and the Passport modal reopened on each launch.
 *
 * One resolver for the sync loops, the start-of-day gate and the settings UI,
 * so the label and the behaviour can never disagree again.
 */
export type AutoSyncMode = 'manual' | 'debounce' | 'interval';

export const DEFAULT_AUTO_SYNC_MODE: AutoSyncMode = 'debounce';

export function resolveAutoSyncMode(state?: { autoSyncMode?: string } | null): AutoSyncMode {
  const mode = state?.autoSyncMode;
  if (mode === 'manual' || mode === 'debounce' || mode === 'interval') return mode;
  return DEFAULT_AUTO_SYNC_MODE;
}
