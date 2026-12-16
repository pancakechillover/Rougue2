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

export interface StopwatchDraft {
  isRunning: boolean;
  isPaused: boolean;
  segmentStartMs: number | null;
  pauseStartMs: number | null;
  pauseEvent: string;
  event: string;
  categoryId: string | null;
  tagId?: string;
  /** Bound Expedition (Dungeon) ID; null means general/misc activity (0 coins). */
  expeditionId: string | null;
  accumulatedSec: number;
}

interface TimerStore {
  timeLeft: number;
  runStartTime: number | null;
  pausedAt: number | null;
  distractions: DistractionsState;
  activeRewardSession: ActiveRewardSession | null;
  showFocusPrompt: boolean;
  studyNote: string;
  lastCompletedSession: LastCompletedSessionInfo | null;
  // 3.0 Dual-mode Timer + Universal Stopwatch
  timerMode: TimerMode;
  stopwatch: StopwatchDraft;
  setTimeLeft: (time: number) => void;
  setRunStartTime: (ms: number | null) => void;
  setPausedAt: (ms: number | null) => void;
  _setDistractions: (distractions: DistractionsState | ((prev: DistractionsState) => DistractionsState)) => void;
  setActiveRewardSession: (session: ActiveRewardSession | null) => void;
  setShowFocusPrompt: (show: boolean) => void;
  setStudyNote: (note: string) => void;
  setLastCompletedSession: (session: LastCompletedSessionInfo | null) => void;
  setTimerMode: (mode: TimerMode) => void;
  patchStopwatch: (patch: Partial<StopwatchDraft>) => void;
  resetStopwatch: () => void;
}

const defaultDistractions = { internal: 0, external: 0, unavoidable: 0 };

const DEFAULT_STOPWATCH: StopwatchDraft = {
  isRunning: false,
  isPaused: false,
  segmentStartMs: null,
  pauseStartMs: null,
  pauseEvent: 'Paused',
  event: '',
  categoryId: null,
  tagId: undefined,
  expeditionId: null,
  accumulatedSec: 0,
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

const loadRunStartTime = (): number | null => loadTimestamp('timer_runStartTime');

const loadLastCompletedSession = (): LastCompletedSessionInfo | null => {
  try {
    const raw = localStorage.getItem('timer_lastCompletedSession');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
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
        return { ...DEFAULT_STOPWATCH, ...parsed };
      }
    }
  } catch {}
  return { ...DEFAULT_STOPWATCH };
};

export const useTimerStore = create<TimerStore>((set) => ({
  timeLeft: parseInt(localStorage.getItem('timer_timeLeft') || '1500', 10),
  runStartTime: loadRunStartTime(),
  pausedAt: loadTimestamp('timer_pausedAt'),
  distractions: JSON.parse(localStorage.getItem('timer_distractions') || JSON.stringify(defaultDistractions)),
  activeRewardSession: null,
  showFocusPrompt: false,
  studyNote: localStorage.getItem('timer_studyNote') || '',
  lastCompletedSession: loadLastCompletedSession(),
  timerMode: loadTimerMode(),
  stopwatch: loadStopwatch(),
  setTimeLeft: (time) => {
    localStorage.setItem('timer_timeLeft', time.toString());
    set({ timeLeft: time });
  },
  setRunStartTime: (ms) => {
    if (ms !== null && Number.isFinite(ms)) {
      localStorage.setItem('timer_runStartTime', Math.floor(ms).toString());
      set({ runStartTime: Math.floor(ms) });
    } else {
      localStorage.removeItem('timer_runStartTime');
      set({ runStartTime: null });
    }
  },
  setPausedAt: (ms) => {
    if (ms !== null && Number.isFinite(ms)) {
      localStorage.setItem('timer_pausedAt', Math.floor(ms).toString());
      set({ pausedAt: Math.floor(ms) });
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
    localStorage.setItem('timer_studyNote', note);
    set({ studyNote: note });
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
    try {
      localStorage.setItem('timer_mode', mode);
    } catch {}
    set({ timerMode: mode });
  },
  patchStopwatch: (patch) =>
    set((state) => {
      const next = { ...state.stopwatch, ...patch };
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
