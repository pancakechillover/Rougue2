import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  AlertCircle,
  Brain,
  Wind,
  Zap,
} from 'lucide-react';
import { useTimerStore } from '../../hooks/useTimerStore';
import { useDistractionButton } from '../../hooks/useLongPress';
import { getStopwatchElapsedMs, getStopwatchPauseMs } from '../../lib/timerMath';
import { cn } from '../../lib/utils';
import { TimerStatusWave } from '../dashboard/TimerStatusWave';

interface StopwatchPanelProps {
  isFullscreen?: boolean;
  isResting?: boolean;
  restStartMs?: number | null;
  onEndRest?: () => void;
  onResetRest?: () => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onResolveIdle?: (action: 'keep' | 'split' | 'discard', idleStartMs: number) => void;
}

const IDLE_THRESHOLD_MS = 20 * 60_000;
const RING_RADIUS = 148;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatStopwatchReadout(totalSec: number): { text: string; hasHours: boolean } {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return {
      text: `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`,
      hasHours: true,
    };
  }
  return {
    text: `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`,
    hasHours: false,
  };
}

function formatCompactPause(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const StopwatchPanel: React.FC<StopwatchPanelProps> = ({
  isFullscreen = false,
  isResting = false,
  restStartMs = null,
  onEndRest,
  onResetRest,
  onStart,
  onPause,
  onResume,
  onStop,
  onResolveIdle,
}) => {
  const { stopwatch, patchStopwatch, distractions, _setDistractions, setPauseReason } = useTimerStore();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [idleAlert, setIdleAlert] = useState<{ awayMs: number; leftAtMs: number } | null>(null);

  const hiddenAtRef = useRef<number | null>(null);

  const internalDistraction = useDistractionButton('internal', 'click');
  const externalDistraction = useDistractionButton('external', 'pop');
  const unavoidableDistraction = useDistractionButton('unavoidable', 'error');

  useEffect(() => {
    if (!stopwatch.isRunning && !isResting) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [stopwatch.isRunning, stopwatch.isPaused, stopwatch.segmentStartMs, stopwatch.pauseStartMs, isResting, restStartMs]);

  useEffect(() => {
    const onVisChange = () => {
      if (document.hidden) {
        if (stopwatch.isRunning && !stopwatch.isPaused) {
          hiddenAtRef.current = Date.now();
        }
      } else if (hiddenAtRef.current && stopwatch.isRunning && !stopwatch.isPaused) {
        const away = Date.now() - hiddenAtRef.current;
        if (away >= IDLE_THRESHOLD_MS) {
          setIdleAlert({ awayMs: away, leftAtMs: hiddenAtRef.current });
        }
        hiddenAtRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [stopwatch.isRunning, stopwatch.isPaused]);

  const restElapsedMs = isResting && restStartMs ? Math.max(0, nowMs - restStartMs) : 0;
  const activeElapsedMs = isResting ? restElapsedMs : getStopwatchElapsedMs(stopwatch, nowMs);
  const activeElapsedSec = Math.floor(activeElapsedMs / 1000);

  const pauseElapsedSec = useMemo(
    () => Math.floor(getStopwatchPauseMs(stopwatch, nowMs) / 1000),
    [stopwatch, nowMs]
  );

  // Smooth 60-second sweep progress around the circular ring while running/paused/resting
  const sweepFraction = stopwatch.isRunning || isResting
    ? Math.max(0.018, (activeElapsedMs % 60_000) / 60_000)
    : 0;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - sweepFraction);

  const { text: clockText, hasHours } = formatStopwatchReadout(activeElapsedSec);

  const handlePrimaryToggle = () => {
    if (isResting) {
      onEndRest?.();
      return;
    }
    if (!stopwatch.isRunning) {
      onStart();
    } else if (stopwatch.isPaused) {
      onResume();
    } else {
      onPause();
    }
  };

  const handleReset = () => {
    if (isResting) {
      onResetRest?.();
      setIdleAlert(null);
      return;
    }
    patchStopwatch({
      isRunning: false,
      isPaused: false,
      segmentStartMs: null,
      pauseStartMs: null,
      pauseEvent: '',
      accumulatedSec: 0,
      accumulatedMs: 0,
      uncommittedMs: 0,
    });
    setPauseReason('');
    _setDistractions({ internal: 0, external: 0, unavoidable: 0 });
    setIdleAlert(null);
  };

  const isActivelyRunning = stopwatch.isRunning && !stopwatch.isPaused;

  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center w-full h-full min-h-0 flex-1 select-none',
        isFullscreen ? 'gap-4 sm:gap-6 max-h-full py-0' : 'gap-3 sm:gap-3.5 lg:gap-4'
      )}
    >
      {/* Idle Detection Banner */}
      {idleAlert && (
        <div className="w-full max-w-lg px-3.5 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-700/80 flex flex-wrap items-center justify-between gap-2 text-xs z-30">
          <div className="flex items-center gap-2 text-slate-100">
            <AlertCircle size={15} className="shrink-0 ld-indigo" />
            <span>
              Away for <strong className="tabular-nums">{Math.round(idleAlert.awayMs / 60_000)}m</strong> while exploring.
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                onResolveIdle?.('keep', idleAlert.leftAtMs);
                setIdleAlert(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 font-bold cursor-pointer"
            >
              Keep All
            </button>
            <button
              type="button"
              onClick={() => {
                onResolveIdle?.('split', idleAlert.leftAtMs);
                setIdleAlert(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
            >
              Split Idle
            </button>
            <button
              type="button"
              onClick={() => {
                onResolveIdle?.('discard', idleAlert.leftAtMs);
                setIdleAlert(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Circular Ring Display (100% Isomorphic Diameter & Stroke with Timer.tsx) */}
      <div
        className={cn(
          'relative flex-1 min-h-0 w-full flex items-center justify-center',
          isFullscreen
            ? 'h-full max-h-[min(46vh,460px)]'
            : 'h-[248px] sm:h-[280px] lg:h-full max-h-[288px] xl:max-h-[304px]'
        )}
      >
        <div className="relative h-full w-auto max-w-full aspect-square">
          <svg viewBox="0 0 320 320" className="w-full h-full transform -rotate-90">
            <circle
              cx="160"
              cy="160"
              r={RING_RADIUS}
              stroke="currentColor"
              strokeWidth="12"
              fill="transparent"
              className="text-slate-800"
            />
            {(stopwatch.isRunning || isResting) && (
              <motion.circle
                cx="160"
                cy="160"
                r={RING_RADIUS}
                stroke="currentColor"
                strokeWidth="12"
                strokeLinecap="round"
                fill="transparent"
                strokeDasharray={RING_CIRCUMFERENCE}
                initial={{ strokeDashoffset }}
                animate={{ strokeDashoffset }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className={isResting ? 'text-emerald-500' : stopwatch.isPaused ? 'text-indigo-500/40' : 'text-indigo-500'}
              />
            )}
          </svg>

          {/* Center Monospace Clock + Status */}
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
            <div
              className={cn(
                'font-black font-mono tracking-tight tabular-nums leading-none flex items-center justify-center transition-colors',
                stopwatch.isPaused && !isResting ? 'text-slate-300' : 'text-white',
                hasHours
                  ? isFullscreen
                    ? 'text-5xl sm:text-6xl md:text-7xl'
                    : 'text-3xl sm:text-4xl xl:text-[2.75rem]'
                  : isFullscreen
                  ? 'text-6xl sm:text-7xl md:text-8xl'
                  : 'text-[2.75rem] sm:text-5xl xl:text-[3.35rem]'
              )}
            >
              {clockText}
            </div>

            <div
              className={cn(
                'font-bold uppercase tracking-widest text-xs sm:text-sm mt-2 sm:mt-3 flex items-center gap-1 tabular-nums transition-colors',
                isResting ? 'text-emerald-500' : isActivelyRunning ? 'ld-indigo' : 'text-slate-400'
              )}
            >
              <TimerStatusWave
                text={
                  isResting
                    ? 'Resting...'
                    : stopwatch.isPaused
                    ? `Paused · ${formatCompactPause(pauseElapsedSec)}`
                    : isActivelyRunning
                    ? 'Exploring...'
                    : 'Ready to Delve'
                }
                icon={isResting ? 'coffee' : stopwatch.isPaused ? 'pause' : 'sword'}
                isActive={isResting || isActivelyRunning}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Primary Circular Controls (100% Unified Scale & Palette with Timer.tsx) */}
      <div
        className={cn(
          'flex items-center justify-center shrink-0',
          isFullscreen ? 'space-x-6 sm:space-x-8' : 'space-x-5 sm:space-x-6'
        )}
      >
        {/* Left Satellite: Reset Timer */}
        <button
          type="button"
          onClick={handleReset}
          className="w-12 h-12 rounded-full bg-slate-900/80 text-slate-400 hover:text-slate-100 hover:border-slate-700 border border-slate-800 flex items-center justify-center transition-all cursor-pointer active:scale-95"
          title="Reset Timer"
          aria-label="Reset Timer"
        >
          <RotateCcw size={18} />
        </button>

        {/* Center Hero Circle: Start / Pause / Resume */}
        <button
          type="button"
          onClick={handlePrimaryToggle}
          className={cn(
            'rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95',
            isFullscreen ? 'w-20 h-20 sm:w-22 sm:h-22' : 'w-[68px] h-[68px] sm:w-[72px] sm:h-[72px]',
            isResting
              ? 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-lg shadow-emerald-500/20'
              : isActivelyRunning
              ? 'bg-slate-900/90 text-indigo-500 border-2 border-indigo-500 hover:bg-indigo-500/10 shadow-lg'
              : 'bg-indigo-600 text-white hover:bg-indigo-500 shadow-lg shadow-indigo-500/20'
          )}
          title={
            isResting
              ? 'Start Task'
              : !stopwatch.isRunning
              ? 'Start'
              : stopwatch.isPaused
              ? 'Resume'
              : 'Pause'
          }
          aria-label={
            isResting
              ? 'Start Task'
              : !stopwatch.isRunning
              ? 'Start'
              : stopwatch.isPaused
              ? 'Resume'
              : 'Pause'
          }
        >
          {isActivelyRunning ? (
            <Pause size={isFullscreen ? 32 : 28} fill="currentColor" />
          ) : (
            <Play size={isFullscreen ? 32 : 28} fill="currentColor" className="ml-1" />
          )}
        </button>

        {/* Right Satellite: Finish & Save */}
        <button
          type="button"
          onClick={isResting ? onEndRest : onStop}
          disabled={!isResting && !stopwatch.isRunning}
          className="w-12 h-12 rounded-full bg-slate-900/80 text-slate-400 hover:text-slate-100 hover:border-slate-700 border border-slate-800 flex items-center justify-center transition-all cursor-pointer active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:text-slate-400 disabled:hover:border-slate-800"
          title={isResting ? 'Finish Rest' : stopwatch.isRunning ? 'Finish & Save' : 'Finish (Start timer first)'}
          aria-label={isResting ? 'Finish Rest' : 'Finish Session'}
        >
          <Square size={16} fill="currentColor" />
        </button>
      </div>

      {/* Fixed Distraction Controls */}
      <div className="flex flex-col items-center shrink-0 z-20 gap-1">
        <span className="text-[9px] uppercase tracking-[0.18em] font-bold text-slate-500">
          Distractions
        </span>
        <div className="flex items-center gap-1 bg-slate-900/50 p-1 rounded-2xl border border-slate-800/80 select-none transition-all">
          <button
            type="button"
            {...internalDistraction}
            className={cn(
              'px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none cursor-pointer touch-manipulation',
              distractions.internal > 0
                ? 'bg-indigo-500/15 ld-indigo'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
            )}
            title="Internal: Distracted by your own thoughts (Hold 0.8s to decrease)"
          >
            <Brain size={12.5} className="shrink-0" />
            <span>Internal</span>
            {distractions.internal > 0 && (
              <span className="min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full text-[9px] font-black shrink-0 bg-indigo-500 text-white-pure tabular-nums">
                {distractions.internal}
              </span>
            )}
          </button>
          <button
            type="button"
            {...externalDistraction}
            className={cn(
              'px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none cursor-pointer touch-manipulation',
              distractions.external > 0
                ? 'bg-amber-500/15 ld-amber'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
            )}
            title="External: Interrupted by environment (Hold 0.8s to decrease)"
          >
            <Wind size={12.5} className="shrink-0" />
            <span>External</span>
            {distractions.external > 0 && (
              <span className="min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full text-[9px] font-black shrink-0 bg-amber-500 text-white-pure tabular-nums">
                {distractions.external}
              </span>
            )}
          </button>
          <button
            type="button"
            {...unavoidableDistraction}
            className={cn(
              'px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none cursor-pointer touch-manipulation',
              distractions.unavoidable > 0
                ? 'bg-rose-500/15 ld-rose'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
            )}
            title="Unavoidable: Forced to interrupt (Hold 0.8s to decrease)"
          >
            <Zap size={12.5} className="shrink-0" />
            <span>Unavoidable</span>
            {distractions.unavoidable > 0 && (
              <span className="min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full text-[9px] font-black shrink-0 bg-rose-500 text-white-pure tabular-nums">
                {distractions.unavoidable}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
