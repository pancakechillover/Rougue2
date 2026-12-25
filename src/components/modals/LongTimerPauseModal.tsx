import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { format } from 'date-fns';
import {
  ArrowRight,
  Check,
  Clock,
  Coffee,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import { TimePicker } from '../common/TimePicker';
import { formatMinutesCompact } from '../../lib/ledgerUtils';
import {
  MIN_COMMIT_DURATION_MS,
  type LongTimerTailMode,
} from '../../lib/timerMath';
import { cn } from '../../lib/utils';

export interface LongTimerPauseModalProps {
  mode: 'stopwatch' | 'countdown';
  activityLabel?: string;
  limitMinutes: number;
  segmentStartMs: number;
  pausedAtMs: number;
  elapsedMs: number;
  onContinue: () => void;
  onKeepPaused: () => void;
  onTrimAndFinish: (trimmedEndMs: number, tailMode: LongTimerTailMode) => void;
  onDiscard: () => void;
}

function formatClockHHMM(ms: number): string {
  return format(new Date(ms), 'HH:mm');
}

function resolveClockHHMMWithinSpan(
  hhmm: string,
  startMs: number,
  endMs: number
): number | null {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }

  const baseDays = [new Date(startMs), new Date(endMs)];
  const candidates: number[] = [];
  for (const d of baseDays) {
    for (const dayOffset of [-1, 0, 1]) {
      const c = new Date(
        d.getFullYear(),
        d.getMonth(),
        d.getDate() + dayOffset,
        h,
        m,
        0,
        0
      ).getTime();
      if (!candidates.includes(c)) candidates.push(c);
    }
  }

  const inRange = candidates.filter((c) => c >= startMs && c <= endMs);
  if (inRange.length > 0) {
    // Prefer the latest valid occurrence inside [startMs, endMs]
    return Math.max(...inRange);
  }
  // Otherwise clamp the closest candidate into [startMs, endMs]
  let closest = candidates[0];
  let bestDist = Math.abs(closest - endMs);
  for (const c of candidates) {
    const dist = Math.abs(c - endMs);
    if (dist < bestDist) {
      bestDist = dist;
      closest = c;
    }
  }
  return Math.max(startMs, Math.min(endMs, closest));
}

export const LongTimerPauseModal: React.FC<LongTimerPauseModalProps> = ({
  mode,
  activityLabel,
  limitMinutes,
  segmentStartMs,
  pausedAtMs,
  elapsedMs,
  onContinue,
  onKeepPaused,
  onTrimAndFinish,
  onDiscard,
}) => {
  const safeStartMs = Math.min(segmentStartMs, pausedAtMs);
  const spanMs = Math.max(0, pausedAtMs - safeStartMs);
  const totalElapsedMin = Math.max(1, Math.round(elapsedMs / 60_000));
  const limitCapEndMs = Math.min(pausedAtMs, safeStartMs + limitMinutes * 60_000);
  const exceededLimitSignificantly = spanMs > (limitMinutes + 5) * 60_000;

  // When the timer ran significantly past the limit (e.g. laptop slept or tab closed),
  // pre-cap the suggested end time to the safety limit so 1-click recovery is instant.
  const [trimmedEndMs, setTrimmedEndMs] = useState<number>(() =>
    exceededLimitSignificantly ? limitCapEndMs : pausedAtMs
  );
  const [tailMode, setTailMode] = useState<LongTimerTailMode>('none');
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onKeepPaused();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onKeepPaused]);

  const keptMs = Math.max(0, trimmedEndMs - safeStartMs);
  const trimmedMs = Math.max(0, pausedAtMs - trimmedEndMs);
  const keptMin = Math.round(keptMs / 60_000);
  const trimmedMin = Math.round(trimmedMs / 60_000);
  const isTrimmed = trimmedMs >= 30_000;
  const canSaveFocus = keptMs >= MIN_COMMIT_DURATION_MS;
  const canSaveTailOnly = !canSaveFocus && tailMode !== 'none' && trimmedMs >= 60_000;

  const limitLabel = useMemo(() => formatMinutesCompact(limitMinutes), [limitMinutes]);
  const timerLabel = mode === 'stopwatch' ? 'Stopwatch' : 'Focus timer';

  const applyNudgeMinutes = (deltaMin: number) => {
    setTrimmedEndMs((prev) =>
      Math.max(safeStartMs, Math.min(pausedAtMs, prev + deltaMin * 60_000))
    );
  };

  const handleClockChange = (nextHHMM: string) => {
    const resolved = resolveClockHHMMWithinSpan(nextHHMM, safeStartMs, pausedAtMs);
    if (resolved !== null) {
      setTrimmedEndMs(resolved);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10020] flex items-center justify-center p-4 isolate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="long-timer-pause-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm"
        onClick={onKeepPaused}
      />
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-5 z-10 space-y-4 max-h-[calc(100dvh-24px)] overflow-y-auto custom-scrollbar">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500 shrink-0 mt-0.5">
              <Clock size={18} />
            </div>
            <div className="min-w-0">
              <h3
                id="long-timer-pause-title"
                className="text-[15px] font-bold text-slate-100 tracking-tight leading-snug"
              >
                Timer Auto-Paused
              </h3>
              <p className="text-[11px] font-medium text-slate-500 mt-0.5 truncate">
                {limitLabel} safety limit
                {activityLabel ? ` · ${activityLabel}` : ` · ${timerLabel}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onKeepPaused}
            aria-label="Keep paused and close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {/* Elapsed Span Summary */}
        <div className="flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs">
          <div className="flex items-center gap-1.5 font-mono text-slate-300 tabular-nums min-w-0">
            <span>{formatClockHHMM(safeStartMs)}</span>
            <ArrowRight size={12} className="text-slate-500 shrink-0" />
            <span>{formatClockHHMM(pausedAtMs)}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono font-bold text-slate-100 tabular-nums">
              {formatMinutesCompact(totalElapsedMin)}
            </span>
            {exceededLimitSignificantly && (
              <span className="text-[10.5px] font-semibold text-amber-500 tabular-nums">
                +{formatMinutesCompact(Math.max(1, Math.round((spanMs - limitMinutes * 60_000) / 60_000)))} over
              </span>
            )}
          </div>
        </div>

        {/* Recovery & Trim Controls */}
        <div className="space-y-2.5 pt-1 border-t border-slate-800/70">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Scissors size={13} className="text-indigo-500 shrink-0" />
              <span>Forgot to stop? Trim end time</span>
            </div>
            {isTrimmed && (
              <button
                type="button"
                onClick={() => {
                  setTrimmedEndMs(pausedAtMs);
                  setTailMode('none');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
              >
                <RotateCcw size={11} />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="w-32 shrink-0">
              <TimePicker
                value={formatClockHHMM(trimmedEndMs)}
                minuteStep={1}
                onChange={handleClockChange}
                className="h-9 text-xs font-semibold"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 flex-1 justify-end">
              {[
                { delta: -15, label: '-15m' },
                { delta: -30, label: '-30m' },
                { delta: -60, label: '-1h' },
              ].map((btn) => (
                <button
                  key={btn.delta}
                  type="button"
                  onClick={() => applyNudgeMinutes(btn.delta)}
                  disabled={keptMs <= 0}
                  className="h-7 px-2 rounded-md bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-[11px] font-mono font-semibold text-slate-300 hover:text-slate-100 disabled:opacity-40 transition-colors cursor-pointer tabular-nums"
                >
                  {btn.label}
                </button>
              ))}
              {spanMs > limitMinutes * 60_000 && (
                <button
                  type="button"
                  onClick={() => setTrimmedEndMs(limitCapEndMs)}
                  className={cn(
                    'h-7 px-2 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer tabular-nums',
                    Math.abs(trimmedEndMs - limitCapEndMs) < 60_000
                      ? 'bg-indigo-500/15 border-indigo-500/40 ld-indigo'
                      : 'bg-slate-950/70 hover:bg-slate-800 border-slate-800 text-slate-300 hover:text-slate-100'
                  )}
                >
                  Cap {limitLabel}
                </button>
              )}
            </div>
          </div>

          {/* Live Keep / Trim Preview */}
          <div className="flex items-center justify-between text-[11px] tabular-nums px-0.5">
            <span className="text-slate-400">
              Save focus:{' '}
              <strong className="text-slate-100 font-mono">
                {canSaveFocus ? formatMinutesCompact(Math.max(1, keptMin)) : '0m'}
              </strong>
            </span>
            {isTrimmed && (
              <span className="text-amber-500 font-medium font-mono">
                Trim {formatMinutesCompact(Math.max(1, trimmedMin))}
              </span>
            )}
          </div>

          {/* Optional Ledger Tail Recording (only when trimmed >= 1m) */}
          {trimmedMs >= 60_000 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[10.5px] font-semibold text-slate-500">
                Trimmed time ({formatClockHHMM(trimmedEndMs)}–{formatClockHHMM(pausedAtMs)}) in Ledger
              </div>
              <div
                role="radiogroup"
                aria-label="Trimmed time handling"
                className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-slate-950/70 border border-slate-800"
              >
                {(
                  [
                    { key: 'none', label: 'Discard', Icon: X, tone: 'text-slate-400' },
                    { key: 'rest', label: 'Log Rest', Icon: Coffee, tone: 'text-emerald-500' },
                    { key: 'pause', label: 'Log Pause', Icon: Pause, tone: 'text-amber-500' },
                  ] as const
                ).map(({ key, label, Icon, tone }) => {
                  const active = tailMode === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setTailMode(key)}
                      className={cn(
                        'h-7 rounded-md inline-flex items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer',
                        active
                          ? 'bg-slate-800 text-slate-100 ring-1 ring-slate-700/80'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                      )}
                    >
                      <Icon
                        size={11}
                        className={cn('shrink-0', active ? tone : 'text-slate-500')}
                      />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-2">
          {confirmDiscard ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onDiscard}
                className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold transition-colors cursor-pointer"
              >
                Confirm Discard
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="h-8 px-2 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDiscard(true)}
              className="h-8 px-2 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Discard this entire run without saving"
            >
              <Trash2 size={13} />
              <span>Discard</span>
            </button>
          )}

          <div className="flex items-center gap-2 ml-auto">
            {isTrimmed ? (
              <>
                <button
                  type="button"
                  onClick={onContinue}
                  className="h-9 px-3 rounded-lg text-xs font-semibold text-slate-300 hover:text-slate-100 hover:bg-slate-800/70 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play size={12} className="fill-current" />
                  <span>Continue</span>
                </button>
                <button
                  type="button"
                  disabled={!canSaveFocus && !canSaveTailOnly}
                  onClick={() => onTrimAndFinish(trimmedEndMs, tailMode)}
                  className="h-9 px-3.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Check size={13} />
                  <span>
                    {canSaveFocus
                      ? `Save ${formatMinutesCompact(Math.max(1, keptMin))}`
                      : `Log ${tailMode === 'rest' ? 'Rest' : 'Pause'}`}
                  </span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={!canSaveFocus}
                  onClick={() => onTrimAndFinish(pausedAtMs, 'none')}
                  className="h-9 px-3 rounded-lg text-xs font-semibold text-slate-300 hover:text-slate-100 hover:bg-slate-800/70 disabled:opacity-45 transition-colors cursor-pointer"
                >
                  Finish
                </button>
                <button
                  type="button"
                  onClick={onContinue}
                  className="h-9 px-4 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play size={12.5} className="fill-current" />
                  <span>Continue</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
