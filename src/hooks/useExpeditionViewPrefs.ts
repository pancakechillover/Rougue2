import { useSyncExternalStore } from 'react';

/**
 * Display preferences for the Expedition list.
 *
 * These live in localStorage rather than AppState on purpose: they are a
 * per-device view preference, not part of the save file. Two of them reach
 * outside the Expedition page (the Agenda reads `hideTags`), so the store is
 * shared through a window event instead of prop drilling.
 */
export interface ExpeditionViewPrefs {
  hideTags: boolean;
  hideCompleted: boolean;
}

const STORAGE_KEY = 'expedition_view_prefs';
const CHANGE_EVENT = 'expedition-view-prefs-change';
const DEFAULTS: ExpeditionViewPrefs = { hideTags: false, hideCompleted: false };

let cached: ExpeditionViewPrefs | null = null;

function parse(raw: string | null): ExpeditionViewPrefs {
  if (!raw) return DEFAULTS;
  try {
    const value = JSON.parse(raw);
    return {
      hideTags: value?.hideTags === true,
      hideCompleted: value?.hideCompleted === true,
    };
  } catch {
    return DEFAULTS;
  }
}

export function getExpeditionViewPrefs(): ExpeditionViewPrefs {
  if (!cached) {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {
      /* private mode / storage disabled */
    }
    cached = parse(raw);
  }
  return cached;
}

export function setExpeditionViewPrefs(patch: Partial<ExpeditionViewPrefs>): ExpeditionViewPrefs {
  const next = { ...getExpeditionViewPrefs(), ...patch };
  cached = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* private mode / storage disabled */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
  return next;
}

function subscribe(onChange: () => void): () => void {
  const onLocal = () => onChange();
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    cached = null;
    onChange();
  };
  window.addEventListener(CHANGE_EVENT, onLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onLocal);
    window.removeEventListener('storage', onStorage);
  };
}

export function useExpeditionViewPrefs(): ExpeditionViewPrefs {
  return useSyncExternalStore(subscribe, getExpeditionViewPrefs, getExpeditionViewPrefs);
}
