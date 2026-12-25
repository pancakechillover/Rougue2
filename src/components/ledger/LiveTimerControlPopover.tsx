import React, { useEffect, useMemo, useState } from 'react';
import { Play, Pause, Square, X, Sword, Coffee, Clock, Hourglass } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import type { Dungeon, MajorDungeon } from '../../types';
import { useTimerStore } from '../../hooks/useTimerStore';
import { getStopwatchElapsedMs, getStopwatchPauseMs } from '../../lib/timerMath';
import { PopoverPortal } from '../common/PopoverPortal';
import { cn } from '../../lib/utils';

interface LiveTimerControlPopoverProps {
  anchorElement: HTMLElement | null;
  onRequestClose: () => void;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  currentDungeonId?: string | null;
  isCountdownActive: boolean;
  isResting: boolean;
  isRestOvertime: boolean;
  activeRestStartMs: number | null;
  willStopwatchRestContinue: boolean;
  onPauseStopwatch?: () => void;
  onResumeStopwatch?: () => void;
  onStopStopwatch?: () => void;
  onStopwatchRestEnd?: () => void;
  onToggleCountdown?: () => void;
}

function formatClock(totalSec: number, alwaysShowHours = false): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (alwaysShowHours || h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const LiveTimerControlPopover: React.FC<LiveTimerControlPopoverProps> = ({
  anchorElement,
  onRequestClose,
  dungeons,
  majorDungeons,
  currentDungeonId = null,
  isCountdownActive,
  isResting,
  isRestOvertime,
  activeRestStartMs,
  willStopwatchRestContinue,
  onPauseStopwatch,
  onResumeStopwatch,
  onStopStopwatch,
  onStopwatchRestEnd,
  onToggleCountdown,
}) => {
  const {
    timerMode,
    stopwatch,
    patchStopwatch,
    timeLeft,
    pausedAt,
    runStartTime,
    studyNote,
    setStudyNote,
    sessionNotes,
    patchSessionNotes,
    pauseReason,
    setPauseReason,
  } = useTimerStore(
    useShallow((s) => ({
      timerMode: s.timerMode,
      stopwatch: s.stopwatch,
      patchStopwatch: s.patchStopwatch,
      timeLeft: s.timeLeft,
      pausedAt: s.pausedAt,
      runStartTime: s.runStartTime,
      studyNote: s.studyNote,
      setStudyNote: s.setStudyNote,
      sessionNotes: s.sessionNotes,
      patchSessionNotes: s.patchSessionNotes,
      pauseReason: s.pauseReason,
      setPauseReason: s.setPauseReason,
    }))
  );

  const [nowMs, setNowMs] = useState(() => Date.now());

  const isCountdown = timerMode === 'countdown';
  const isStopwatchResting = !isCountdown && isResting;
  const isStopwatchRunning = !isCountdown && stopwatch.isRunning;
  const isStopwatchPaused = isStopwatchRunning && stopwatch.isPaused;
  const isCountdownPaused = isCountdown && !isCountdownActive && !isResting && pausedAt !== null;
  const isLiveSession =
    isStopwatchRunning ||
    isStopwatchResting ||
    (isCountdown && (isCountdownActive || isResting || isCountdownPaused || runStartTime !== null));

  // Auto-close popover if the active timer stops while open
  useEffect(() => {
    if (anchorElement && !isLiveSession) {
      onRequestClose();
    }
  }, [anchorElement, isLiveSession, onRequestClose]);

  // Tick 1/sec only while this popover is open
  useEffect(() => {
    if (!anchorElement || !isLiveSession) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [anchorElement, isLiveSession]);

  const boundName = useMemo(() => {
    const id = isCountdown ? currentDungeonId : stopwatch.expeditionId;
    if (!id) return null;
    return (
      dungeons.find((d) => d.id === id)?.name ||
      majorDungeons.find((m) => m.id === id)?.name ||
      null
    );
  }, [isCountdown, currentDungeonId, stopwatch.expeditionId, dungeons, majorDungeons]);

  if (!anchorElement || !isLiveSession) return null;

  const stopwatchElapsedSec = Math.floor(getStopwatchElapsedMs(stopwatch, nowMs) / 1000);
  const pauseElapsedSec = isStopwatchPaused
    ? Math.floor(getStopwatchPauseMs(stopwatch, nowMs) / 1000)
    : isCountdownPaused && pausedAt
      ? Math.max(0, Math.floor((nowMs - pausedAt) / 1000))
      : 0;
  const stopwatchRestSec =
    isStopwatchResting && activeRestStartMs
      ? Math.max(0, Math.floor((nowMs - activeRestStartMs) / 1000))
      : timeLeft;

  const displayClock = isStopwatchResting
    ? formatClock(stopwatchRestSec)
    : isCountdown
      ? formatClock(timeLeft)
      : formatClock(stopwatchElapsedSec, true);

  const isPaused = isStopwatchPaused || isCountdownPaused;
  const statusLabel = isResting
    ? isRestOvertime && isCountdown
      ? 'Rest Overtime'
      : 'Resting'
    : isPaused
      ? `Paused · ${formatClock(pauseElapsedSec)}`
      : isCountdown
        ? 'Pomodoro Focus'
        : 'Stopwatch Focus';

  const canEditFreeTitle = !isCountdown && !isResting && !boundName;

  return (
    <PopoverPortal
      anchorElement={anchorElement}
      onRequestClose={onRequestClose}
      preferPlacement="below"
      showArrow={false}
    >
      <div className="w-[310px] max-w-[calc(100vw-24px)] rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-800/80 bg-slate-950/35">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                'w-2 h-2 rounded-full shrink-0',
                isResting
                  ? 'bg-emerald-500 animate-pulse'
                  : isPaused
                    ? 'bg-amber-500'
                    : 'bg-indigo-500 animate-pulse'
              )}
            />
            <span
              className={cn(
                'text-[11px] font-bold uppercase tracking-wider truncate',
                isResting ? 'ld-emerald' : isPaused ? 'text-amber-500' : 'ld-indigo'
              )}
            >
              {statusLabel}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-xs font-black text-slate-100 tabular-nums">
              {displayClock}
            </span>
            <button
              type="button"
              onClick={onRequestClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
              aria-label="Close live timer controls"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        {/* Body: Live title + quick notes */}
        <div className="p-3.5 space-y-2.5">
          {/* Active Task / Expedition */}
          {boundName ? (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-xs font-semibold text-slate-100">
              <Sword size={12} className="text-indigo-500 shrink-0" />
              <span className="truncate">{boundName}</span>
            </div>
          ) : canEditFreeTitle ? (
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Clock size={10} />
                <span>Activity</span>
              </label>
              <input
                type="text"
                value={stopwatch.event || studyNote}
                onChange={(e) => {
                  const val = e.target.value;
                  setStudyNote(val);
                  patchStopwatch({ event: val });
                }}
                placeholder="What are you working on?"
                className="w-full bg-slate-950/70 border border-slate-800 focus:border-indigo-500 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none theme-caret"
              />
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950/50 border border-slate-800/80 text-xs font-semibold text-slate-200">
              {isResting ? (
                <Coffee size={12} className="text-emerald-500 shrink-0" />
              ) : (
                <Hourglass size={12} className="text-indigo-500 shrink-0" />
              )}
              <span className="truncate">
                {isResting ? 'Rest Break' : studyNote.trim() || 'Active Focus Session'}
              </span>
            </div>
          )}

          {/* Pause Reason (only when paused) */}
          {isPaused && (
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-amber-500">
                Pause Reason
              </label>
              <input
                type="text"
                value={pauseReason || stopwatch.pauseEvent}
                onChange={(e) => {
                  setPauseReason(e.target.value);
                  if (!isCountdown) {
                    patchStopwatch({ pauseEvent: e.target.value });
                  }
                }}
                placeholder="Why did you pause? (logged if >= 1m)"
                className="w-full bg-slate-950/70 border border-amber-500/40 focus:border-amber-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none theme-caret"
              />
            </div>
          )}

          {/* Live Session Notes (Goal / Think / Output) */}
          {!isResting && (
            <div className="space-y-2 pt-0.5">
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Goal
                </label>
                <input
                  type="text"
                  value={sessionNotes.goal}
                  onChange={(e) => patchSessionNotes({ goal: e.target.value })}
                  placeholder="Target for this session..."
                  className="w-full bg-slate-950/70 border border-slate-800 focus:border-indigo-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none theme-caret"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Think / Notes
                </label>
                <input
                  type="text"
                  value={sessionNotes.think}
                  onChange={(e) => patchSessionNotes({ think: e.target.value })}
                  placeholder="Quick thoughts or progress..."
                  className="w-full bg-slate-950/70 border border-slate-800 focus:border-indigo-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none theme-caret"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Output
                </label>
                <input
                  type="text"
                  value={sessionNotes.output}
                  onChange={(e) => patchSessionNotes({ output: e.target.value })}
                  placeholder="Deliverable or outcome..."
                  className="w-full bg-slate-950/70 border border-slate-800 focus:border-indigo-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none theme-caret"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer: Quick Timer Controls */}
        <div className="flex items-center justify-end gap-2 px-3.5 py-2.5 border-t border-slate-800/80 bg-slate-950/35">
          {isStopwatchResting ? (
            <button
              type="button"
              onClick={() => {
                onStopwatchRestEnd?.();
                onRequestClose();
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {willStopwatchRestContinue ? (
                <>
                  <Play size={12} className="fill-current" />
                  <span>Start Next Task</span>
                </>
              ) : (
                <>
                  <Square size={10} className="fill-current" />
                  <span>Finish Rest</span>
                </>
              )}
            </button>
          ) : isStopwatchRunning ? (
            <>
              {isStopwatchPaused ? (
                <button
                  type="button"
                  onClick={() => onResumeStopwatch?.()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Play size={12} className="fill-current" />
                  <span>Resume</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onPauseStopwatch?.()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-500/45 bg-indigo-500/12 hover:bg-indigo-500/20 ld-indigo text-xs font-bold transition-colors cursor-pointer"
                >
                  <Pause size={12} />
                  <span>Pause</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onStopStopwatch?.();
                  onRequestClose();
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Square size={10} className="fill-current" />
                <span>Finish & Save</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                onToggleCountdown?.();
                if (isResting && isRestOvertime) onRequestClose();
              }}
              className={cn(
                'flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer',
                isResting && isRestOvertime
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : isCountdownActive
                    ? 'border border-indigo-500/45 bg-indigo-500/12 hover:bg-indigo-500/20 ld-indigo'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white'
              )}
            >
              {isCountdownActive ? (
                <>
                  <Pause size={12} />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play size={12} className="fill-current" />
                  <span>{isResting && isRestOvertime ? 'Start Focus' : 'Resume'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </PopoverPortal>
  );
};
