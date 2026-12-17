import React, { useEffect, useState } from 'react';
import { CheckCircle2, MessageSquareText, NotebookPen, Pause, RotateCcw, Target } from 'lucide-react';
import { useTimerStore } from '../../hooks/useTimerStore';

interface SessionNotesCardProps {
  isPaused: boolean;
  pauseStartMs: number | null;
}

function formatPauseClock(elapsedSeconds: number): string {
  const s = Math.max(0, Math.floor(elapsedSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export const SessionNotesCard: React.FC<SessionNotesCardProps> = ({
  isPaused,
  pauseStartMs,
}) => {
  const sessionNotes = useTimerStore((s) => s.sessionNotes);
  const patchSessionNotes = useTimerStore((s) => s.patchSessionNotes);
  const clearSessionNotes = useTimerStore((s) => s.clearSessionNotes);
  const pauseReason = useTimerStore((s) => s.pauseReason);
  const setPauseReason = useTimerStore((s) => s.setPauseReason);

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isPaused || !pauseStartMs) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isPaused, pauseStartMs]);

  const pauseElapsedSeconds =
    isPaused && pauseStartMs ? Math.max(0, Math.floor((nowMs - pauseStartMs) / 1000)) : 0;

  const hasAnySessionNote = Boolean(
    sessionNotes.goal.trim() || sessionNotes.think.trim() || sessionNotes.output.trim()
  );

  return (
    <div className="bg-slate-900/45 rounded-3xl border border-slate-800/80 p-3.5 backdrop-blur-sm h-full min-h-0 flex flex-col gap-2.5 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        {isPaused ? (
          <>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-[0.16em] flex items-center gap-2">
              <Pause size={13} className="text-slate-400" />
              Pause Note
            </h3>
            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
              Paused · {formatPauseClock(pauseElapsedSeconds)}
            </span>
          </>
        ) : (
          <>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-[0.16em] flex items-center gap-2">
              <NotebookPen size={13} className="text-indigo-500" />
              Session Notes
            </h3>
            {hasAnySessionNote ? (
              <button
                type="button"
                onClick={clearSessionNotes}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-500 transition-colors cursor-pointer"
                title="Clear session notes"
              >
                <RotateCcw size={11} />
                <span>Clear</span>
              </button>
            ) : (
              <span className="text-[11px] font-medium text-slate-500">Ledger</span>
            )}
          </>
        )}
      </div>

      {/* Body */}
      {isPaused ? (
        <div className="flex-1 min-h-0 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <label
              htmlFor="session-pause-reason"
              className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 leading-normal"
            >
              Pause Reason
            </label>
            <span className="text-[10px] font-medium text-slate-500 leading-normal">
              Logged if ≥ 1m
            </span>
          </div>
          <textarea
            id="session-pause-reason"
            value={pauseReason}
            onChange={(e) => setPauseReason(e.target.value)}
            placeholder="Why are you pausing? (e.g., coffee break, phone call, stretch...)"
            className="flex-1 min-h-[120px] w-full resize-none rounded-lg bg-slate-950/50 border border-slate-800/90 focus:border-indigo-500/60 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 outline-none theme-caret leading-relaxed custom-scrollbar transition-colors"
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          {/* Goal */}
          <div className="shrink-0 flex flex-col gap-1">
            <label
              htmlFor="session-note-goal"
              className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 flex items-center gap-1.5 leading-normal"
            >
              <Target size={11.5} className="text-indigo-500 shrink-0" />
              <span>Goal</span>
            </label>
            <input
              id="session-note-goal"
              type="text"
              value={sessionNotes.goal}
              onChange={(e) => patchSessionNotes({ goal: e.target.value })}
              placeholder="Target for this session..."
              className="h-8 w-full rounded-lg bg-slate-950/50 border border-slate-800/90 focus:border-indigo-500/60 px-2.5 text-xs leading-normal text-slate-100 placeholder:text-slate-500 outline-none theme-caret transition-colors"
            />
          </div>

          {/* Think */}
          <div className="flex-1 min-h-0 flex flex-col gap-1">
            <label
              htmlFor="session-note-think"
              className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 flex items-center gap-1.5 shrink-0 leading-normal"
            >
              <MessageSquareText size={11.5} className="text-sky-500 shrink-0" />
              <span>Think</span>
            </label>
            <textarea
              id="session-note-think"
              value={sessionNotes.think}
              onChange={(e) => patchSessionNotes({ think: e.target.value })}
              placeholder="Stray thoughts, ideas, or quick notes..."
              className="flex-1 min-h-[72px] w-full resize-none rounded-lg bg-slate-950/50 border border-slate-800/90 focus:border-indigo-500/60 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none theme-caret leading-relaxed custom-scrollbar transition-colors"
            />
          </div>

          {/* Output */}
          <div className="shrink-0 flex flex-col gap-1">
            <label
              htmlFor="session-note-output"
              className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 flex items-center gap-1.5 leading-normal"
            >
              <CheckCircle2 size={11.5} className="text-emerald-500 shrink-0" />
              <span>Output</span>
            </label>
            <textarea
              id="session-note-output"
              rows={3}
              value={sessionNotes.output}
              onChange={(e) => patchSessionNotes({ output: e.target.value })}
              placeholder="Result or deliverable produced..."
              className="h-[68px] w-full resize-none rounded-lg bg-slate-950/50 border border-slate-800/90 focus:border-indigo-500/60 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none theme-caret leading-relaxed custom-scrollbar transition-colors"
            />
          </div>
        </div>
      )}
    </div>
  );
};
