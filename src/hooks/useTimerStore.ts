import { create } from 'zustand';
import { StudySession, RewardCard } from '../types';

export interface DistractionsState {
  internal: number;
  external: number;
  unavoidable: number;
}

export interface ActiveRewardSession {
  session: StudySession;
  choices: RewardCard[];
}

export interface LastCompletedSessionInfo {
  id: string;
  timestamp: number;
  duration: number;
  dungeonName: string;
}

export type TimerMode = 'countdown' | 'stopwatch';

export interface SessionNoteDraft {
  goal: string;
  think: string;
  output: string;
}

export interface StopwatchDraft {
  isRunning: boolean;
  isPaused: boolean;
  segmentStartMs: number | null;
  pauseStartMs: number | null;
  pauseEvent: string;
  event: string;
  categoryId: string | null;
  tagId?: string;
  /** True while categoryId/tagId are owned by activity-name keyword auto-tagging. */
  tagAutoAssigned?: boolean;
  /** Bound Expedition (Dungeon) ID; null means general/misc activity (0 coins). */
  expeditionId: string | null;
  accumulatedSec: number;
  /** Millisecond-accurate accumulated elapsed time for zero-drift pause/resume. */
  accumulatedMs: number;
  /** Uncommitted elapsed focus milliseconds since the last committed Ledger segment. */
  uncommittedMs: number;
}

interface TimerStore {
  timeLeft: number;
  /** Exact sub-second remaining milliseconds captured when pausing Countdown. */
  remainingMs: number | null;
  runStartTime: number | null;
  pausedAt: number | null;
  distractions: DistractionsState;
  activeRewardSession: ActiveRewardSession | null;
  showFocusPrompt: boolean;
  studyNote: string;
  /** Structured session notes synced to Ledger (Goal / Think / Output). */
  sessionNotes: SessionNoteDraft;
  /** Shared pause reason across Stopwatch & Pomodoro (logged to Ledger if >= 1m). */
  pauseReason: string;
  lastCompletedSession: LastCompletedSessionInfo | null;
  // 3.0 Dual-mode Timer + Universal Stopwatch
  timerMode: TimerMode;
  stopwatch: StopwatchDraft;
  setTimeLeft: (time: number) => void;
  setRemainingMs: (ms: number | null) => void;
  setRunStartTime: (ms: number | null) => void;
  setPausedAt: (ms: number | null) => void;
  _setDistractions: (distractions: DistractionsState | ((prev: DistractionsState) => DistractionsState)) => void;
  setActiveRewardSession: (session: ActiveRewardSession | null) => void;
  setShowFocusPrompt: (show: boolean) => void;
  setStudyNote: (note: string) => void;
  patchSessionNotes: (patch: Partial<SessionNoteDraft>) => void;
  clearSessionNotes: () => void;
  setPauseReason: (reason: string) => void;
  setLastCompletedSession: (session: LastCompletedSessionInfo | null) => void;
  setTimerMode: (mode: TimerMode) => void;
  patchStopwatch: (patch: Partial<StopwatchDraft>) => void;
  resetStopwatch: () => void;
}

const defaultDistractions = { internal: 0, external: 0, unavoidable: 0 };

const DEFAULT_SESSION_NOTES: SessionNoteDraft = {
  goal: '',
  think: '',
  output: '',
};

const DEFAULT_STOPWATCH: StopwatchDraft = {
  isRunning: false,
  isPaused: false,
  segmentStartMs: null,
  pauseStartMs: null,
  pauseEvent: '',
  event: '',
  categoryId: null,
  tagId: undefined,
  tagAutoAssigned: false,
  expeditionId: null,
  accumulatedSec: 0,
  accumulatedMs: 0,
  uncommittedMs: 0,
};

const loadTimestamp = (key: string): number | null => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
};

const loadNonNegativeNumber = (key: string): number | null => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
};

const loadRunStartTime = (): number | null => loadTimestamp('timer_runStartTime');

const loadLastCompletedSession = (): LastCompletedSessionInfo | null => {
  try {
    const raw = localStorage.getItem('timer_lastCompletedSession');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const loadSessionNotes = (): SessionNoteDraft => {
  try {
    const raw = localStorage.getItem('timer_sessionNotes');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          goal: typeof parsed.goal === 'string' ? parsed.goal : '',
          think: typeof parsed.think === 'string' ? parsed.think : '',
          output: typeof parsed.output === 'string' ? parsed.output : '',
        };
      }
    }
  } catch {}
  return { ...DEFAULT_SESSION_NOTES };
};

const loadPauseReason = (): string => {
  try {
    return localStorage.getItem('timer_pauseReason') || '';
  } catch {
    return '';
  }
};

const loadTimerMode = (): TimerMode => {
  try {
    const raw = localStorage.getItem('timer_mode');
    if (raw === 'stopwatch' || raw === 'countdown') return raw;
  } catch {}
  return 'stopwatch';
};

const loadStopwatch = (): StopwatchDraft => {
  try {
    const raw = localStorage.getItem('timer_stopwatch_state');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const merged = { ...DEFAULT_STOPWATCH, ...parsed };
        if (typeof parsed.accumulatedMs !== 'number' || !Number.isFinite(parsed.accumulatedMs)) {
          merged.accumulatedMs = Math.max(0, (Number(merged.accumulatedSec) || 0) * 1000);
        }
        if (typeof parsed.uncommittedMs !== 'number' || !Number.isFinite(parsed.uncommittedMs)) {
          merged.uncommittedMs = 0;
        }
        return merged;
      }
    }
  } catch {}
  return { ...DEFAULT_STOPWATCH };
};

export const useTimerStore = create<TimerStore>((set, get) => ({
  timeLeft: parseInt(localStorage.getItem('timer_timeLeft') || '1500', 10),
  remainingMs: loadNonNegativeNumber('timer_remainingMs'),
  runStartTime: loadRunStartTime(),
  pausedAt: loadTimestamp('timer_pausedAt'),
  distractions: JSON.parse(localStorage.getItem('timer_distractions') || JSON.stringify(defaultDistractions)),
  activeRewardSession: null,
  showFocusPrompt: false,
  studyNote: localStorage.getItem('timer_studyNote') || '',
  sessionNotes: loadSessionNotes(),
  pauseReason: loadPauseReason(),
  lastCompletedSession: loadLastCompletedSession(),
  timerMode: loadTimerMode(),
  stopwatch: loadStopwatch(),
  setTimeLeft: (time) => {
    if (get().timeLeft === time) return;
    set({ timeLeft: time });
  },
  setRemainingMs: (ms) => {
    const next = ms !== null && Number.isFinite(ms) ? Math.max(0, Math.floor(ms)) : null;
    if (get().remainingMs === next) return;
    if (next !== null) {
      localStorage.setItem('timer_remainingMs', next.toString());
      localStorage.setItem('timer_timeLeft', Math.ceil(next / 1000).toString());
      set({ remainingMs: next });
    } else {
      localStorage.removeItem('timer_remainingMs');
      set({ remainingMs: null });
    }
  },
  setRunStartTime: (ms) => {
    const next = ms !== null && Number.isFinite(ms) ? Math.floor(ms) : null;
    if (get().runStartTime === next) return;
    if (next !== null) {
      localStorage.setItem('timer_runStartTime', next.toString());
      set({ runStartTime: next });
    } else {
      localStorage.removeItem('timer_runStartTime');
      try {
        localStorage.setItem('timer_timeLeft', get().timeLeft.toString());
      } catch {}
      set({ runStartTime: null });
    }
  },
  setPausedAt: (ms) => {
    const next = ms !== null && Number.isFinite(ms) ? Math.floor(ms) : null;
    if (get().pausedAt === next) return;
    if (next !== null) {
      localStorage.setItem('timer_pausedAt', next.toString());
      try {
        localStorage.setItem('timer_timeLeft', get().timeLeft.toString());
      } catch {}
      set({ pausedAt: next });
    } else {
      localStorage.removeItem('timer_pausedAt');
      set({ pausedAt: null });
    }
  },
  _setDistractions: (newDistractions) => set((state) => {
    const value = typeof newDistractions === 'function' ? newDistractions(state.distractions) : newDistractions;
    localStorage.setItem('timer_distractions', JSON.stringify(value));
    return { distractions: value };
  }),
  setActiveRewardSession: (session) => set({ activeRewardSession: session }),
  setShowFocusPrompt: (show) => set({ showFocusPrompt: show }),
  setStudyNote: (note) => {
    if (get().studyNote === note) return;
    localStorage.setItem('timer_studyNote', note);
    set({ studyNote: note });
  },
  patchSessionNotes: (patch) =>
    set((state) => {
      const next = { ...state.sessionNotes, ...patch };
      try {
        localStorage.setItem('timer_sessionNotes', JSON.stringify(next));
      } catch {}
      return { sessionNotes: next };
    }),
  clearSessionNotes: () =>
    set(() => {
      const next = { ...DEFAULT_SESSION_NOTES };
      try {
        localStorage.setItem('timer_sessionNotes', JSON.stringify(next));
      } catch {}
      return { sessionNotes: next };
    }),
  setPauseReason: (reason) => {
    if (get().pauseReason === reason) return;
    try {
      localStorage.setItem('timer_pauseReason', reason);
    } catch {}
    set({ pauseReason: reason });
  },
  setLastCompletedSession: (session) => {
    if (session) {
      localStorage.setItem('timer_lastCompletedSession', JSON.stringify(session));
    } else {
      localStorage.removeItem('timer_lastCompletedSession');
    }
    set({ lastCompletedSession: session });
  },
  setTimerMode: (mode) => {
    if (get().timerMode === mode) return;
    try {
      localStorage.setItem('timer_mode', mode);
    } catch {}
    set({ timerMode: mode });
  },
  patchStopwatch: (patch) =>
    set((state) => {
      const next = { ...state.stopwatch, ...patch };
      if (patch.accumulatedMs !== undefined && patch.accumulatedSec === undefined) {
        next.accumulatedSec = Math.floor(Math.max(0, patch.accumulatedMs) / 1000);
      } else if (patch.accumulatedSec !== undefined && patch.accumulatedMs === undefined) {
        next.accumulatedMs = Math.max(0, patch.accumulatedSec) * 1000;
      }
      try {
        localStorage.setItem('timer_stopwatch_state', JSON.stringify(next));
      } catch {}
      return { stopwatch: next };
    }),
  resetStopwatch: () =>
    set(() => {
      const next = { ...DEFAULT_STOPWATCH };
      try {
        localStorage.setItem('timer_stopwatch_state', JSON.stringify(next));
      } catch {}
      return { stopwatch: next };
    }),
}));

if (typeof window !== 'undefined') {
  const flushTimeLeft = () => {
    try {
      localStorage.setItem('timer_timeLeft', useTimerStore.getState().timeLeft.toString());
    } catch {}
  };
  window.addEventListener('pagehide', flushTimeLeft);
  window.addEventListener('beforeunload', flushTimeLeft);
}

