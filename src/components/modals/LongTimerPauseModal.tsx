import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Play } from 'lucide-react';

interface LongTimerPauseModalProps {
  mode: 'stopwatch' | 'countdown';
  onContinue: () => void;
  onKeepPaused: () => void;
}

export const LongTimerPauseModal: React.FC<LongTimerPauseModalProps> = ({
  mode,
  onContinue,
  onKeepPaused,
}) => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onKeepPaused();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onKeepPaused]);

  const timerLabel = mode === 'stopwatch' ? 'Stopwatch' : 'Focus timer';

  return createPortal(
    <div
      className="fixed inset-0 z-[10020] flex items-center justify-center p-4 isolate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="long-timer-pause-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-md"
        onClick={onKeepPaused}
      />
      <div className="relative w-full max-w-sm bg-slate-900 border border-slate-800 rounded-[2rem] shadow-2xl p-6 z-10">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shrink-0">
            <Clock size={20} />
          </div>
          <div className="min-w-0">
            <h3 id="long-timer-pause-title" className="text-base font-bold text-white tracking-tight">
              Timer Auto-Paused
            </h3>
            <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 uppercase tracking-wider">
              4-Hour Limit
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed mb-5">
          Your {timerLabel} has reached 4 hours and was paused automatically.
          Do you want to continue timing?
        </p>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onKeepPaused}
            className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 border border-slate-700/60 transition-colors cursor-pointer"
          >
            Keep Paused
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 transition-all shadow-lg shadow-indigo-600/20 active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Play size={13} className="fill-current" />
            <span>Continue</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
