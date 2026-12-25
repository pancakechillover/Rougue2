import type { StopwatchDraft } from '../hooks/useTimerStore';

export const PAUSE_LOG_THRESHOLD_MS = 60_000;
export const MIN_COMMIT_DURATION_MS = 30_000;
export const DEFAULT_LONG_TIMER_AUTO_PAUSE_MINUTES = 120;
export const MIN_LONG_TIMER_AUTO_PAUSE_MINUTES = 15;
export const MAX_LONG_TIMER_AUTO_PAUSE_MINUTES = 480;
export const LONG_TIMER_WARNING_LEAD_MS = 10 * 60_000;
export const LONG_TIMER_AUTO_PAUSE_MS = DEFAULT_LONG_TIMER_AUTO_PAUSE_MINUTES * 60_000;

export interface TimeSpan {
  startMs: number;
  endMs: number;
}

export interface FocusSpan extends TimeSpan {
  focusMinutes: number;
}

/**
 * Compute integer focus minutes strictly from wall-clock `[startMs, endMs]`.
 * Guarantees every committed session satisfies `focusDuration === round((end - start) / 60s)`.
 */
export function computeSpanFocusMinutes(startMs: number, endMs: number, minMinutes = 0): number {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return Math.max(0, minMinutes);
  }
  return Math.max(minMinutes, Math.round((endMs - startMs) / 60_000));
}

/**
 * Resolve exact remaining milliseconds for a Countdown (Pomodoro) timer.
 * When actively ticking (`isActive && endTime !== null`), derives directly from
 * wall-clock `endTime - nowMs` so background tab throttling or unmounted views
 * never cause drift. When paused, prefers sub-second `remainingMs` over integer
 * `timeLeft * 1000`.
 */
export function resolveCountdownRemainingMs(params: {
  isActive: boolean;
  endTime: number | null;
  remainingMs: number | null;
  timeLeft: number;
  nowMs: number;
}): number {
  const { isActive, endTime, remainingMs, timeLeft, nowMs } = params;
  if (isActive && endTime !== null && Number.isFinite(endTime)) {
    return Math.max(0, endTime - nowMs);
  }
  if (remainingMs !== null && Number.isFinite(remainingMs)) {
    return Math.max(0, remainingMs);
  }
  return Math.max(0, Math.floor(timeLeft) * 1000);
}

/**
 * Convert remaining milliseconds to the integer seconds displayed on the clock.
 */
export function remainingMsToDisplaySeconds(remainingMs: number): number {
  return Math.max(0, Math.ceil(Math.max(0, remainingMs) / 1000));
}

/**
 * Compute exact total elapsed milliseconds for a Stopwatch session.
 */
export function getStopwatchElapsedMs(sw: StopwatchDraft, nowMs: number): number {
  if (!sw.isRunning) return 0;
  const baseMs =
    typeof sw.accumulatedMs === 'number' && Number.isFinite(sw.accumulatedMs)
      ? Math.max(0, sw.accumulatedMs)
      : Math.max(0, (sw.accumulatedSec || 0) * 1000);
  if (sw.isPaused) return baseMs;
  const liveSegMs =
    sw.segmentStartMs !== null && Number.isFinite(sw.segmentStartMs)
      ? Math.max(0, nowMs - sw.segmentStartMs)
      : 0;
  return baseMs + liveSegMs;
}

/**
 * Compute exact uncommitted milliseconds since the last committed Ledger segment.
 */
export function getStopwatchUncommittedMs(sw: StopwatchDraft, nowMs: number): number {
  if (!sw.isRunning) return 0;
  const storedUncommitted =
    typeof sw.uncommittedMs === 'number' && Number.isFinite(sw.uncommittedMs)
      ? Math.max(0, sw.uncommittedMs)
      : 0;
  if (sw.isPaused) return storedUncommitted;
  const liveSegMs =
    sw.segmentStartMs !== null && Number.isFinite(sw.segmentStartMs)
      ? Math.max(0, nowMs - sw.segmentStartMs)
      : 0;
  return storedUncommitted + liveSegMs;
}

/**
 * Compute exact pause duration in milliseconds while Stopwatch is paused.
 */
export function getStopwatchPauseMs(sw: StopwatchDraft, nowMs: number): number {
  if (!sw.isRunning || !sw.isPaused || !sw.pauseStartMs) return 0;
  return Math.max(0, nowMs - sw.pauseStartMs);
}

export interface CountdownPausePlan {
  changed: boolean;
  remainingMs: number;
  timeLeftSec: number;
  pausedAtMs: number | null;
  runStartTimeMs: number | null;
}

/**
 * Plan pausing an active Countdown (Pomodoro) timer.
 * - Captures sub-second `remainingMs` from wall-clock `endTime`.
 * - During Focus, pins `pausedAtMs = nowMs` and ensures `runStartTimeMs` is initialized.
 * - During Rest, keeps `pausedAtMs = null` so resting pauses never trigger Focus pause logs or splits.
 */
export function planCountdownPause(params: {
  isActive: boolean;
  isResting: boolean;
  durationMinutes: number;
  endTime: number | null;
  remainingMs: number | null;
  timeLeft: number;
  runStartTime: number | null;
  nowMs: number;
}): CountdownPausePlan {
  const { isActive, isResting, durationMinutes, endTime, remainingMs, timeLeft, runStartTime, nowMs } = params;
  if (!isActive) {
    const curRemaining = resolveCountdownRemainingMs({ isActive: false, endTime: null, remainingMs, timeLeft, nowMs });
    return {
      changed: false,
      remainingMs: curRemaining,
      timeLeftSec: remainingMsToDisplaySeconds(curRemaining),
      pausedAtMs: null,
      runStartTimeMs: runStartTime,
    };
  }

  const exactRemainingMs = resolveCountdownRemainingMs({
    isActive: true,
    endTime,
    remainingMs,
    timeLeft,
    nowMs,
  });
  const timeLeftSec = remainingMsToDisplaySeconds(exactRemainingMs);

  if (isResting) {
    return {
      changed: true,
      remainingMs: exactRemainingMs,
      timeLeftSec,
      pausedAtMs: null,
      runStartTimeMs: runStartTime,
    };
  }

  const totalTargetMs = Math.max(1, durationMinutes) * 60_000;
  const fallbackRunStart = nowMs - Math.max(0, totalTargetMs - exactRemainingMs);
  const nextRunStartTimeMs =
    runStartTime !== null && Number.isFinite(runStartTime) && runStartTime <= nowMs
      ? runStartTime
      : fallbackRunStart;

  return {
    changed: true,
    remainingMs: exactRemainingMs,
    timeLeftSec,
    pausedAtMs: nowMs,
    runStartTimeMs: nextRunStartTimeMs,
  };
}

export interface CountdownResumePlan {
  changed: boolean;
  resumeMs: number;
  nextEndTimeMs: number;
  nextRunStartTimeMs: number | null;
  /** Non-null when a Focus pause >= 1m splits out the pre-pause Focus segment (>= 30s). */
  commitFocusSpan: FocusSpan | null;
  /** Non-null when a Focus pause >= 1m should be logged to the Ledger. */
  pauseSpan: TimeSpan | null;
}

/**
 * Plan starting or resuming a Countdown (Pomodoro) timer.
 * - Rest phase never splits focus or logs Pause segments.
 * - Focus pause >= 1m commits `[runStartTime, pausedAt]` (if >= 30s), logs Pause `[pausedAt, nowMs]`,
 *   and starts a clean post-resume segment at `nextRunStartTimeMs = nowMs` (zero overlap, zero double-count).
 * - Focus pause < 1m shifts `runStartTime` forward by `pausedFor` so `endTime - startTime === focusDuration`.
 */
export function planCountdownResume(params: {
  isActive: boolean;
  isResting: boolean;
  durationMinutes: number;
  remainingMs: number | null;
  timeLeft: number;
  runStartTime: number | null;
  pausedAt: number | null;
  nowMs: number;
}): CountdownResumePlan {
  const { isActive, isResting, durationMinutes, remainingMs, timeLeft, runStartTime, pausedAt, nowMs } = params;
  const fallbackMs = Math.max(1, durationMinutes) * 60_000;
  const rawResumeMs = resolveCountdownRemainingMs({
    isActive: false,
    endTime: null,
    remainingMs,
    timeLeft,
    nowMs,
  });
  const resumeMs = rawResumeMs > 0 ? rawResumeMs : fallbackMs;

  if (isActive) {
    return {
      changed: false,
      resumeMs,
      nextEndTimeMs: nowMs + resumeMs,
      nextRunStartTimeMs: runStartTime,
      commitFocusSpan: null,
      pauseSpan: null,
    };
  }

  if (isResting) {
    return {
      changed: true,
      resumeMs,
      nextEndTimeMs: nowMs + resumeMs,
      nextRunStartTimeMs: runStartTime,
      commitFocusSpan: null,
      pauseSpan: null,
    };
  }

  let commitFocusSpan: FocusSpan | null = null;
  let pauseSpan: TimeSpan | null = null;
  let nextRunStartTimeMs: number;

  if (pausedAt !== null && Number.isFinite(pausedAt)) {
    const pausedFor = Math.max(0, nowMs - pausedAt);
    if (pausedFor >= PAUSE_LOG_THRESHOLD_MS) {
      if (runStartTime !== null && Number.isFinite(runStartTime) && pausedAt > runStartTime) {
        const prePauseMs = pausedAt - runStartTime;
        if (prePauseMs >= MIN_COMMIT_DURATION_MS) {
          commitFocusSpan = {
            startMs: runStartTime,
            endMs: pausedAt,
            focusMinutes: computeSpanFocusMinutes(runStartTime, pausedAt, 1),
          };
        }
      }
      pauseSpan = { startMs: pausedAt, endMs: nowMs };
      nextRunStartTimeMs = nowMs;
    } else {
      // Brief pause (< 1m): no Pause entry logged; shift runStartTime forward so
      // [runStartTime, endTime] matches exact active focus time without overlapping earlier entries.
      nextRunStartTimeMs =
        runStartTime !== null && Number.isFinite(runStartTime)
          ? Math.min(nowMs, runStartTime + pausedFor)
          : nowMs;
    }
  } else {
    nextRunStartTimeMs =
      runStartTime !== null && Number.isFinite(runStartTime) && runStartTime <= nowMs
        ? runStartTime
        : nowMs;
  }

  return {
    changed: true,
    resumeMs,
    nextEndTimeMs: nowMs + resumeMs,
    nextRunStartTimeMs,
    commitFocusSpan,
    pauseSpan,
  };
}

export interface CountdownCompletePlan {
  focusSpan: FocusSpan | null;
  pauseSpan: TimeSpan | null;
}

/**
 * Plan completing a Focus Countdown via natural 00:00 finish, hold-3s partial skip,
 * or short-click full skip. Guarantees every committed span satisfies:
 * `focusMinutes === Math.round((endMs - startMs) / 60_000)` and never overlaps an active pause.
 */
export function planCountdownComplete(params: {
  kind: 'natural' | 'partial_skip' | 'full_skip';
  focusDurationMinutes: number;
  durationMinutes: number;
  isActive: boolean;
  endTime: number | null;
  remainingMs: number | null;
  timeLeft: number;
  runStartTime: number | null;
  pausedAt: number | null;
  nowMs: number;
}): CountdownCompletePlan {
  const {
    kind,
    focusDurationMinutes,
    durationMinutes,
    isActive,
    endTime,
    remainingMs,
    timeLeft,
    runStartTime,
    pausedAt,
    nowMs,
  } = params;

  const hasValidPause = !isActive && pausedAt !== null && Number.isFinite(pausedAt);
  const pauseSpan: TimeSpan | null =
    hasValidPause && nowMs - pausedAt >= PAUSE_LOG_THRESHOLD_MS
      ? { startMs: pausedAt, endMs: nowMs }
      : null;

  const safeFocusMins = Math.max(1, Math.round(focusDurationMinutes) || 1);

  if (kind === 'natural') {
    const hasStoredEnd =
      endTime !== null && Number.isFinite(endTime) && endTime > 0 && endTime <= nowMs;
    const endMs = hasStoredEnd ? endTime : nowMs;
    if (runStartTime !== null && Number.isFinite(runStartTime) && runStartTime < endMs) {
      const spanMs = endMs - runStartTime;
      if (spanMs < MIN_COMMIT_DURATION_MS) {
        return { focusSpan: null, pauseSpan };
      }
      return {
        focusSpan: {
          startMs: runStartTime,
          endMs,
          focusMinutes: computeSpanFocusMinutes(runStartTime, endMs, 1),
        },
        pauseSpan,
      };
    }
    return {
      focusSpan: {
        startMs: endMs - safeFocusMins * 60_000,
        endMs,
        focusMinutes: safeFocusMins,
      },
      pauseSpan,
    };
  }

  const curRemainingMs = resolveCountdownRemainingMs({
    isActive,
    endTime,
    remainingMs,
    timeLeft,
    nowMs,
  });

  if (kind === 'partial_skip') {
    const endMs = hasValidPause ? pausedAt : nowMs;
    const totalTargetMs = Math.max(1, durationMinutes) * 60_000;
    const fallbackStartMs = endMs - Math.max(0, totalTargetMs - curRemainingMs);
    const startMs =
      runStartTime !== null && Number.isFinite(runStartTime) && runStartTime < endMs
        ? runStartTime
        : fallbackStartMs;
    const spanMs = endMs - startMs;
    if (spanMs < MIN_COMMIT_DURATION_MS) {
      return { focusSpan: null, pauseSpan };
    }
    return {
      focusSpan: {
        startMs,
        endMs,
        focusMinutes: computeSpanFocusMinutes(startMs, endMs, 1),
      },
      pauseSpan,
    };
  }

  // kind === 'full_skip'
  const anchorEndMs = hasValidPause ? pausedAt : nowMs;
  if (runStartTime !== null && Number.isFinite(runStartTime) && runStartTime <= anchorEndMs) {
    const blockMs = Math.max(0, anchorEndMs - runStartTime) + curRemainingMs;
    const blockMins = Math.max(1, Math.round(blockMs / 60_000));
    const candidateStartMs = anchorEndMs - blockMins * 60_000;
    // If this segment started after a prior >= 1m pause split (`blockMins < safeFocusMins`),
    // never push startMs backward into the prior pause; anchor at runStartTime instead.
    if (candidateStartMs < runStartTime && blockMins < safeFocusMins) {
      return {
        focusSpan: {
          startMs: runStartTime,
          endMs: runStartTime + blockMins * 60_000,
          focusMinutes: blockMins,
        },
        pauseSpan,
      };
    }
    return {
      focusSpan: {
        startMs: candidateStartMs,
        endMs: anchorEndMs,
        focusMinutes: blockMins,
      },
      pauseSpan,
    };
  }

  return {
    focusSpan: {
      startMs: anchorEndMs - safeFocusMins * 60_000,
      endMs: anchorEndMs,
      focusMinutes: safeFocusMins,
    },
    pauseSpan,
  };
}

export interface StopwatchPausePlan {
  changed: boolean;
  nextPatch: Partial<StopwatchDraft>;
}

/**
 * Plan pausing a running Stopwatch with exact millisecond snapshots.
 */
export function planStopwatchPause(sw: StopwatchDraft, nowMs: number): StopwatchPausePlan {
  if (!sw.isRunning || sw.isPaused) {
    return { changed: false, nextPatch: {} };
  }
  const nextAccumulatedMs = getStopwatchElapsedMs(sw, nowMs);
  const nextUncommittedMs = getStopwatchUncommittedMs(sw, nowMs);
  return {
    changed: true,
    nextPatch: {
      isPaused: true,
      segmentStartMs: null,
      pauseStartMs: nowMs,
      pauseEvent: '',
      accumulatedMs: nextAccumulatedMs,
      accumulatedSec: Math.floor(nextAccumulatedMs / 1000),
      uncommittedMs: nextUncommittedMs,
    },
  };
}

export interface StopwatchResumePlan {
  changed: boolean;
  commitFocusSpan: FocusSpan | null;
  pauseSpan: TimeSpan | null;
  nextPatch: Partial<StopwatchDraft>;
}

/**
 * Plan resuming a paused Stopwatch.
 * - Pause >= 1m commits the pre-pause segment (if >= 30s), logs Pause `[pauseStartMs, nowMs]`,
 *   and resets both `accumulatedMs` and `uncommittedMs` to 0 so the clock and uncommitted log stay 1:1.
 * - Pause < 1m resumes seamlessly without splitting or resetting.
 */
export function planStopwatchResume(sw: StopwatchDraft, nowMs: number): StopwatchResumePlan {
  if (!sw.isRunning || !sw.isPaused) {
    return { changed: false, commitFocusSpan: null, pauseSpan: null, nextPatch: {} };
  }

  let commitFocusSpan: FocusSpan | null = null;
  let pauseSpan: TimeSpan | null = null;
  let nextAccumulatedMs =
    typeof sw.accumulatedMs === 'number' && Number.isFinite(sw.accumulatedMs)
      ? Math.max(0, sw.accumulatedMs)
      : Math.max(0, (sw.accumulatedSec || 0) * 1000);
  let nextUncommittedMs =
    typeof sw.uncommittedMs === 'number' && Number.isFinite(sw.uncommittedMs)
      ? Math.max(0, sw.uncommittedMs)
      : 0;

  if (sw.pauseStartMs !== null && Number.isFinite(sw.pauseStartMs) && nowMs - sw.pauseStartMs >= PAUSE_LOG_THRESHOLD_MS) {
    if (nextUncommittedMs >= MIN_COMMIT_DURATION_MS) {
      const startMs = sw.pauseStartMs - nextUncommittedMs;
      const endMs = sw.pauseStartMs;
      commitFocusSpan = {
        startMs,
        endMs,
        focusMinutes: computeSpanFocusMinutes(startMs, endMs, 1),
      };
    }
    pauseSpan = { startMs: sw.pauseStartMs, endMs: nowMs };
    nextAccumulatedMs = 0;
    nextUncommittedMs = 0;
  }

  return {
    changed: true,
    commitFocusSpan,
    pauseSpan,
    nextPatch: {
      isPaused: false,
      segmentStartMs: nowMs,
      pauseStartMs: null,
      pauseEvent: '',
      accumulatedMs: nextAccumulatedMs,
      accumulatedSec: Math.floor(nextAccumulatedMs / 1000),
      uncommittedMs: nextUncommittedMs,
    },
  };
}

export interface StopwatchStopPlan {
  changed: boolean;
  commitFocusSpan: FocusSpan | null;
  pauseSpan: TimeSpan | null;
}

/**
 * Plan stopping (or switching away from) a running/paused Stopwatch.
 */
export function planStopwatchStop(sw: StopwatchDraft, nowMs: number): StopwatchStopPlan {
  if (!sw.isRunning) {
    return { changed: false, commitFocusSpan: null, pauseSpan: null };
  }

  if (sw.isPaused && sw.pauseStartMs !== null && Number.isFinite(sw.pauseStartMs)) {
    const pendingMs = Math.max(0, sw.uncommittedMs || 0);
    const commitFocusSpan: FocusSpan | null =
      pendingMs >= MIN_COMMIT_DURATION_MS
        ? {
            startMs: sw.pauseStartMs - pendingMs,
            endMs: sw.pauseStartMs,
            focusMinutes: computeSpanFocusMinutes(sw.pauseStartMs - pendingMs, sw.pauseStartMs, 1),
          }
        : null;
    const pauseSpan: TimeSpan | null =
      nowMs - sw.pauseStartMs >= PAUSE_LOG_THRESHOLD_MS
        ? { startMs: sw.pauseStartMs, endMs: nowMs }
        : null;
    return { changed: true, commitFocusSpan, pauseSpan };
  }

  const pendingMs = getStopwatchUncommittedMs(sw, nowMs);
  const commitFocusSpan: FocusSpan | null =
    pendingMs >= MIN_COMMIT_DURATION_MS
      ? {
          startMs: nowMs - pendingMs,
          endMs: nowMs,
          focusMinutes: computeSpanFocusMinutes(nowMs - pendingMs, nowMs, 1),
        }
      : null;

  return { changed: true, commitFocusSpan, pauseSpan: null };
}

export interface CountdownToStopwatchResult {
  kind: 'idle' | 'transfer';
  isRunning: boolean;
  isPaused: boolean;
  elapsedMs: number;
  pauseStartMs: number | null;
}

/**
 * Plan a seamless switch from Countdown (Pomodoro) -> Stopwatch (Count-up).
 * - If resting or untouched at full duration while idle, switches cleanly to an idle Stopwatch.
 * - If running or paused mid-focus, transfers ONLY the uncommitted elapsed focus milliseconds
 *   (derived from `runStartTime` when available) so already-committed pre-pause segments are
 *   never double-counted.
 */
export function planCountdownToStopwatch(params: {
  isActive: boolean;
  isResting: boolean;
  durationMinutes: number;
  endTime: number | null;
  remainingMs: number | null;
  timeLeft: number;
  pausedAt: number | null;
  runStartTime?: number | null;
  nowMs: number;
}): CountdownToStopwatchResult {
  const {
    isActive,
    isResting,
    durationMinutes,
    endTime,
    remainingMs,
    timeLeft,
    pausedAt,
    runStartTime,
    nowMs,
  } = params;

  if (isResting) {
    return {
      kind: 'idle',
      isRunning: false,
      isPaused: false,
      elapsedMs: 0,
      pauseStartMs: null,
    };
  }

  const totalTargetMs = Math.max(1, durationMinutes) * 60_000;
  const currentRemainingMs = resolveCountdownRemainingMs({
    isActive,
    endTime,
    remainingMs,
    timeLeft,
    nowMs,
  });

  const anchorMs = isActive ? nowMs : (pausedAt ?? nowMs);
  const elapsedMs =
    runStartTime !== undefined && runStartTime !== null && Number.isFinite(runStartTime)
      ? Math.max(0, anchorMs - runStartTime)
      : Math.max(0, totalTargetMs - currentRemainingMs);

  const hasMidSessionProgress = isActive || pausedAt !== null || (elapsedMs > 0 && currentRemainingMs > 0);
  if (!hasMidSessionProgress) {
    return {
      kind: 'idle',
      isRunning: false,
      isPaused: false,
      elapsedMs: 0,
      pauseStartMs: null,
    };
  }

  return {
    kind: 'transfer',
    isRunning: true,
    isPaused: !isActive,
    elapsedMs,
    pauseStartMs: isActive ? null : (pausedAt ?? nowMs),
  };
}

export interface StopwatchToCountdownResult {
  kind: 'idle' | 'transfer' | 'commit_and_fresh';
  /** If true, the caller should commit the Stopwatch's uncommitted work before resetting Stopwatch. */
  shouldCommitStopwatchFirst: boolean;
  /** If true, Countdown should start running immediately. */
  countdownActive: boolean;
  /** Target duration in minutes for the Countdown. */
  durationMinutes: number;
  /** Exact remaining milliseconds for the Countdown. */
  remainingMs: number;
  /** Display timeLeft in seconds. */
  timeLeftSec: number;
  /** Run start timestamp (ms) so completed session spans the true focus duration. */
  runStartTimeMs: number | null;
  /** Pause timestamp (ms) if transferring while paused. */
  pausedAtMs: number | null;
  /** End timestamp (ms) if starting active immediately. */
  endTimeMs: number | null;
}

/**
 * Plan a seamless switch from Stopwatch (Count-up) -> Countdown (Pomodoro).
 * - If Stopwatch is idle, leaves Countdown idle at `focusDuration`.
 * - If Stopwatch is running or paused and uncommitted focus time `< focusDuration`,
 *   transfers exact elapsed time into Countdown (`remaining = focusDuration - uncommitted`).
 * - If uncommitted focus time `>= focusDuration`, commits the completed Stopwatch work first
 *   and seamlessly starts (or stages if paused) a fresh `focusDuration` Countdown so nothing is lost.
 */
export function planStopwatchToCountdown(params: {
  stopwatch: StopwatchDraft;
  focusDurationMinutes: number;
  nowMs: number;
}): StopwatchToCountdownResult {
  const { stopwatch, focusDurationMinutes, nowMs } = params;
  const safeFocusMins = Math.max(1, focusDurationMinutes);
  const targetMs = safeFocusMins * 60_000;

  if (!stopwatch.isRunning) {
    return {
      kind: 'idle',
      shouldCommitStopwatchFirst: false,
      countdownActive: false,
      durationMinutes: safeFocusMins,
      remainingMs: targetMs,
      timeLeftSec: safeFocusMins * 60,
      runStartTimeMs: null,
      pausedAtMs: null,
      endTimeMs: null,
    };
  }

  const uncommittedMs = getStopwatchUncommittedMs(stopwatch, nowMs);
  const wasRunning = !stopwatch.isPaused;
  const effectiveAnchorMs = wasRunning ? nowMs : (stopwatch.pauseStartMs ?? nowMs);

  // If already elapsed >= Pomodoro target, safely commit elapsed work first and open a fresh Pomodoro
  if (uncommittedMs >= targetMs) {
    return {
      kind: 'commit_and_fresh',
      shouldCommitStopwatchFirst: true,
      countdownActive: wasRunning,
      durationMinutes: safeFocusMins,
      remainingMs: targetMs,
      timeLeftSec: safeFocusMins * 60,
      runStartTimeMs: wasRunning ? nowMs : null,
      pausedAtMs: null,
      endTimeMs: wasRunning ? nowMs + targetMs : null,
    };
  }

  const nextRemainingMs = Math.max(1000, targetMs - uncommittedMs);
  return {
    kind: 'transfer',
    shouldCommitStopwatchFirst: false,
    countdownActive: wasRunning,
    durationMinutes: safeFocusMins,
    remainingMs: nextRemainingMs,
    timeLeftSec: remainingMsToDisplaySeconds(nextRemainingMs),
    runStartTimeMs: effectiveAnchorMs - uncommittedMs,
    pausedAtMs: wasRunning ? null : (stopwatch.pauseStartMs ?? nowMs),
    endTimeMs: wasRunning ? nowMs + nextRemainingMs : null,
  };
}

/**
 * Resolve the configured auto-pause safety limit in milliseconds.
 * `0` disables auto-pause (`null`); `undefined` uses the 120-minute default.
 */
export function resolveLongTimerAutoPauseMs(minutes?: number): number | null {
  if (minutes === 0) return null;
  if (minutes === undefined || !Number.isFinite(minutes)) {
    return DEFAULT_LONG_TIMER_AUTO_PAUSE_MINUTES * 60_000;
  }
  const clamped = Math.min(
    MAX_LONG_TIMER_AUTO_PAUSE_MINUTES,
    Math.max(MIN_LONG_TIMER_AUTO_PAUSE_MINUTES, Math.round(minutes))
  );
  return clamped * 60_000;
}

/**
 * Returns true when an active timer is inside the 10-minute pre-pause reminder
 * window (only applies when the safety limit is >= 30 minutes and before the
 * limit itself is exceeded).
 */
export function shouldTriggerLongTimerWarning(params: {
  sinceBaselineMs: number;
  limitMs: number | null;
}): boolean {
  const { sinceBaselineMs, limitMs } = params;
  if (limitMs === null || limitMs < 30 * 60_000) return false;
  const remainingBeforePauseMs = limitMs - sinceBaselineMs;
  return remainingBeforePauseMs > 0 && remainingBeforePauseMs <= LONG_TIMER_WARNING_LEAD_MS;
}

export type LongTimerTailMode = 'none' | 'rest' | 'pause';

export interface TrimmedLongTimerStopPlan {
  focusSpan: FocusSpan | null;
  tailSpan: TimeSpan | null;
  tailMode: LongTimerTailMode;
  effectiveEndMs: number;
}

/**
 * Plan finishing an auto-paused timer at a trimmed end timestamp, optionally
 * logging the discarded tail `[effectiveEndMs, pausedAtMs]` as Rest or Pause.
 */
export function planTrimmedLongTimerStop(params: {
  startMs: number;
  pausedAtMs: number;
  trimmedEndMs: number;
  tailMode: LongTimerTailMode;
}): TrimmedLongTimerStopPlan {
  const { startMs, pausedAtMs, trimmedEndMs, tailMode } = params;
  if (!Number.isFinite(startMs) || !Number.isFinite(pausedAtMs) || pausedAtMs <= startMs) {
    return {
      focusSpan: null,
      tailSpan: null,
      tailMode,
      effectiveEndMs: startMs,
    };
  }

  const effectiveEndMs = Math.max(startMs, Math.min(pausedAtMs, trimmedEndMs));
  const focusDurationMs = effectiveEndMs - startMs;
  const focusSpan: FocusSpan | null =
    focusDurationMs >= MIN_COMMIT_DURATION_MS
      ? {
          startMs,
          endMs: effectiveEndMs,
          focusMinutes: computeSpanFocusMinutes(startMs, effectiveEndMs, 1),
        }
      : null;

  const tailDurationMs = pausedAtMs - effectiveEndMs;
  const minTailMs = tailMode === 'pause' ? PAUSE_LOG_THRESHOLD_MS : MIN_COMMIT_DURATION_MS;
  const tailSpan: TimeSpan | null =
    tailMode !== 'none' && tailDurationMs >= minTailMs
      ? {
          startMs: effectiveEndMs,
          endMs: pausedAtMs,
        }
      : null;

  return {
    focusSpan,
    tailSpan,
    tailMode,
    effectiveEndMs,
  };
}

export interface StopwatchRestEndPlan {
  nextLoopCount: number;
  shouldStartNextStopwatch: boolean;
}

/**
 * Plan what happens when a Stopwatch Rest phase finishes.
 * - Without Loop (`isLooping === false`): finishes the single Stopwatch -> Rest cycle and stops.
 * - With Loop (`isLooping === true`): increments `loopCount` (wrapping from `>= loopTarget` back to 1)
 *   and starts the next Stopwatch while `loopTarget === 0` (infinite) or `nextLoopCount < loopTarget`;
 *   reaching `loopTarget` stops cleanly with `loopCount === loopTarget`.
 */
export function planStopwatchRestEnd(params: {
  isLooping: boolean;
  loopTarget: number;
  loopCount: number;
}): StopwatchRestEndPlan {
  const { isLooping, loopTarget, loopCount } = params;
  if (!isLooping) {
    return {
      nextLoopCount: 0,
      shouldStartNextStopwatch: false,
    };
  }
  const safeTarget = Number.isFinite(loopTarget) && loopTarget > 0 ? Math.floor(loopTarget) : 0;
  let safeLoopCount = Number.isFinite(loopCount) && loopCount > 0 ? Math.floor(loopCount) : 0;
  if (safeTarget > 0 && safeLoopCount >= safeTarget) {
    safeLoopCount = 0;
  }
  const nextLoopCount = safeLoopCount + 1;
  const shouldStartNextStopwatch = safeTarget === 0 || nextLoopCount < safeTarget;
  return {
    nextLoopCount,
    shouldStartNextStopwatch,
  };
}

/**
 * Returns true once a Stopwatch Rest phase reaches the user's soft reminder target
 * minutes without interrupting Rest itself.
 */
export function shouldTriggerStopwatchRestReminder(params: {
  isStopwatchRest: boolean;
  reminderEnabled: boolean;
  reminderMinutes: number;
  restStartMs: number | null;
  nowMs: number;
  alreadyNotified: boolean;
}): boolean {
  const {
    isStopwatchRest,
    reminderEnabled,
    reminderMinutes,
    restStartMs,
    nowMs,
    alreadyNotified,
  } = params;
  if (!isStopwatchRest || !reminderEnabled || alreadyNotified) return false;
  if (restStartMs === null || !Number.isFinite(restStartMs)) return false;
  const safeMins = Number.isFinite(reminderMinutes)
    ? Math.max(1, Math.min(120, Math.round(reminderMinutes)))
    : 5;
  return nowMs - restStartMs >= safeMins * 60_000;
}



