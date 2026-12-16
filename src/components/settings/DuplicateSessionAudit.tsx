import React, { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { AlertTriangle, CheckCircle2, Clock, CopyX, FileText, ScanSearch, Trash2 } from 'lucide-react';
import type { StudySession } from '../../types';
import { cn, getSessionEndTime } from '../../lib/utils';
import { findDuplicateSessionGroups, planTimeAdjustments, type TimeAdjustment } from '../../lib/duplicateSessions';
import { ConfirmModal } from '../modals/ConfirmModal';

interface DuplicateSessionAuditProps {
  history: StudySession[];
  /** Resolves a dungeon id to the name the user knows it by. */
  dungeonNameOf: (dungeonId: string) => string;
  /** Deletes in one go: reversing the counters session by session would drift. */
  onDeleteSessions: (sessionIds: string[]) => void;
  /** Rewrites only session times, leaving XP, gold, dungeon and day untouched. */
  onAdjustSessions?: (updates: TimeAdjustment[]) => void;
}

/** The seconds are the whole point on a duplicate pair. */
const clockOf = (session: StudySession, pattern = 'HH:mm:ss'): string => {
  const endIso = getSessionEndTime(session);
  const d = parseISO(endIso);
  return Number.isNaN(d.getTime()) ? endIso : format(d, pattern);
};

const noteOf = (session: StudySession): string => (session.note || '').trim();

/** Long lists turn the panel into a wall; the summary still counts everything. */
const GROUPS_SHOWN_AT_ONCE = 8;

export const DuplicateSessionAudit: React.FC<DuplicateSessionAuditProps> = ({
  history,
  dungeonNameOf,
  onDeleteSessions,
  onAdjustSessions,
}) => {
  const [hasScanned, setHasScanned] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
  const [pendingAdjust, setPendingAdjust] = useState<boolean | null>(null);
  /** group id → the session the user chose to keep. Absent means the default. */
  const [keptByGroup, setKeptByGroup] = useState<Record<string, string>>({});

  // Re-runs after a delete, so the list always describes the current save
  // instead of the save as it looked when the button was pressed.
  const report = useMemo(
    () => (hasScanned ? findDuplicateSessionGroups(history, dungeonNameOf) : null),
    [hasScanned, history, dungeonNameOf]
  );

  const keepIdOf = (groupId: string, defaultKeepId: string) => keptByGroup[groupId] || defaultKeepId;

  const extrasOf = (group: { id: string; defaultKeepId: string; sessions: StudySession[] }) => {
    const keepId = keepIdOf(group.id, group.defaultKeepId);
    return group.sessions.filter((session) => session.id !== keepId);
  };

  const allExtras = report ? report.groups.flatMap((group) => extrasOf(group)) : [];

  const confirmDelete = () => {
    if (!pendingDelete || pendingDelete.length === 0) return;
    onDeleteSessions(pendingDelete);
    setPendingDelete(null);
  };

  const confirmAdjust = () => {
    if (!report || !onAdjustSessions) return;
    const updates = planTimeAdjustments(report.groups);
    if (updates.length === 0) return;
    onAdjustSessions(updates);
    setPendingAdjust(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-400 leading-relaxed max-w-lg">
          Sessions of the same dungeon and the same study block, recorded seconds apart, are one
          session the timer finished twice. Pick the copy worth keeping — the one holding a study
          note is picked for you — and the rest are removed, taking their XP, gold and dungeon
          progress with them. If the records are two real sessions you backfilled onto the same
          minute instead, keep them and spread their times out.
        </p>
        <button
          onClick={() => setHasScanned(true)}
          className="shrink-0 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-black uppercase tracking-widest transition-all"
        >
          <ScanSearch size={14} />
          {hasScanned ? 'Scan Again' : 'Scan Now'}
        </button>
      </div>

      {report && report.groups.length === 0 && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3">
          <CopyX size={15} className="text-emerald-400 shrink-0" />
          <p className="text-xs text-emerald-300/90">
            No duplicates in {report.scanned} sessions.
          </p>
        </div>
      )}

      {report && report.groups.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/5 px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle size={15} className="text-amber-400 shrink-0" />
              <p className="text-xs text-amber-200/90">
                <span className="font-bold">{report.groups.length}</span> duplicate
                {report.groups.length === 1 ? ' group' : ' groups'} —{' '}
                <span className="font-bold">{allExtras.length}</span> record
                {allExtras.length === 1 ? '' : 's'} would be removed out of {report.scanned}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onAdjustSessions && (
                <button
                  onClick={() => setPendingAdjust(true)}
                  disabled={allExtras.length === 0}
                  className="shrink-0 flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 disabled:opacity-40 text-indigo-300 border border-indigo-500/30 text-[11px] font-black uppercase tracking-widest transition-all"
                >
                  <Clock size={13} />
                  Adjust Times
                </button>
              )}
              <button
                onClick={() => setPendingDelete(allExtras.map((s) => s.id))}
                disabled={allExtras.length === 0}
                className="shrink-0 flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 disabled:opacity-40 text-red-300 border border-red-500/30 text-[11px] font-black uppercase tracking-widest transition-all"
              >
                <Trash2 size={13} />
                Remove All {allExtras.length}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {(showAll ? report.groups : report.groups.slice(0, GROUPS_SHOWN_AT_ONCE)).map((group) => {
              const keepId = keepIdOf(group.id, group.defaultKeepId);
              const extras = extrasOf(group);

              return (
                <div
                  key={group.id}
                  className="rounded-2xl border border-slate-800 bg-slate-950/60 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 border-b border-slate-800/70">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{group.dungeonName}</p>
                      <p className="text-[10px] font-mono text-slate-500">
                        {clockOf(group.sessions[0], 'MM/dd HH:mm')} · {group.focusMinutes} min ·{' '}
                        {group.sessions.length} copies · {Math.round(group.spanMs / 1000)}s apart
                      </p>
                    </div>
                    <button
                      onClick={() => setPendingDelete(extras.map((s) => s.id))}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-red-500/15 text-slate-300 hover:text-red-300 border border-slate-700 hover:border-red-500/40 text-[10px] font-bold transition-colors"
                    >
                      Remove {extras.length}
                    </button>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label={`Copy of ${group.dungeonName} to keep`}
                    className="divide-y divide-slate-800/50"
                  >
                    {group.sessions.map((session) => {
                      const isKeep = session.id === keepId;
                      const note = noteOf(session);

                      return (
                        <button
                          key={session.id}
                          type="button"
                          role="radio"
                          aria-checked={isKeep}
                          onClick={() =>
                            setKeptByGroup((prev) => ({ ...prev, [group.id]: session.id }))
                          }
                          className={cn(
                            'w-full text-left px-3.5 py-2 flex items-start gap-2.5 transition-colors',
                            isKeep ? 'bg-emerald-500/5' : 'hover:bg-slate-800/40'
                          )}
                        >
                          <span
                            className={cn(
                              'mt-0.5 shrink-0 w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center',
                              isKeep
                                ? 'border-emerald-400 bg-emerald-400/20'
                                : 'border-slate-600 bg-transparent'
                            )}
                          >
                            {isKeep && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                          </span>

                          <span className="min-w-0 flex-1 space-y-0.5">
                            <span className="flex items-center gap-2 flex-wrap text-[11px]">
                              <span
                                className={cn(
                                  'font-mono tabular-nums',
                                  isKeep ? 'text-slate-200' : 'text-slate-500'
                                )}
                              >
                                {clockOf(session)}
                              </span>
                              <span className="font-mono tabular-nums text-emerald-400/90">
                                +{session.xpEarned || 0}X
                              </span>
                              <span className="font-mono tabular-nums text-amber-400/90">
                                +{session.coinsEarned || 0}G
                              </span>
                              <span className="text-slate-500 truncate">
                                {session.rewardName || 'No reward'}
                              </span>
                            </span>
                            <span
                              className={cn(
                                'flex items-center gap-1 text-[10px] truncate',
                                note ? 'text-slate-400 italic' : 'text-slate-600'
                              )}
                              title={note || undefined}
                            >
                              {note ? (
                                <>
                                  <FileText size={9} className="shrink-0 text-indigo-400/70" />
                                  <span className="truncate pr-1">{note}</span>
                                </>
                              ) : (
                                <>
                                  <FileText size={9} className="shrink-0 text-slate-700" />
                                  <span>No study note</span>
                                </>
                              )}
                            </span>
                          </span>

                          <span
                            className={cn(
                              'shrink-0 px-1.5 py-0.5 rounded font-black text-[9px] uppercase tracking-wider border',
                              isKeep
                                ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10'
                                : 'text-red-300/80 border-red-500/25 bg-red-500/5'
                            )}
                          >
                            {isKeep ? 'Keep' : 'Delete'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {report.groups.length > GROUPS_SHOWN_AT_ONCE && !showAll && (
            <button
              onClick={() => setShowAll(true)}
              className="w-full py-2.5 rounded-xl bg-slate-800/50 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-[10px] font-bold uppercase tracking-widest transition-colors"
            >
              Show all {report.groups.length} groups
            </button>
          )}

          <p className="flex items-center gap-1.5 text-[10px] text-slate-500">
            <CheckCircle2 size={11} className="text-slate-600 shrink-0" />
            Tap any copy to keep it instead. The ticked copy — and its study note — stays.
          </p>
        </div>
      )}

      <ConfirmModal
        isOpen={!!pendingDelete && pendingDelete.length > 0}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        title="Delete Duplicate Sessions"
        message={
          pendingDelete && pendingDelete.length > 0
            ? `Remove ${pendingDelete.length} duplicate record${
                pendingDelete.length === 1 ? '' : 's'
              }? Their XP, gold and dungeon progress are reversed. The copy you kept — and its study note — stays.`
            : ''
        }
        confirmText="Delete Duplicates"
        type="danger"
      />

      <ConfirmModal
        isOpen={pendingAdjust === true}
        onClose={() => setPendingAdjust(null)}
        onConfirm={confirmAdjust}
        title="Adjust Session Times"
        message={
          report
            ? `Nothing is deleted. ${report.groups.length} group${
                report.groups.length === 1 ? '' : 's'
              } of backfilled records will be spread out — the earliest copy of each keeps its time, and the rest move a minute apart so they stop reading as duplicates. XP, gold, dungeon progress and study notes all stay.`
            : ''
        }
        confirmText="Adjust Times"
        type="info"
      />
    </div>
  );
};
