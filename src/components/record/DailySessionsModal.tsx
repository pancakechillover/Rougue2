import React, { useState, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Calendar, 
  Trophy, 
  Zap, 
  Edit2, 
  Trash2, 
  SearchX,
  Sunrise,
  Sun,
  Moon,
  Star,
  Brain,
  Wind
} from 'lucide-react';
import { StudySession, Dungeon, MajorDungeon, RewardCard, AppState, Tag } from '../../types';
import { cn, getSessionEffectiveMinutes, getSessionStartTime, getSessionEndTime } from '../../lib/utils';
import { format, parseISO } from 'date-fns';
import { createPortal } from 'react-dom';
import { ConfirmModal } from '../modals/ConfirmModal';
import { EditSessionModal } from '../modals/EditSessionModal';
import { TagBadge } from '../common/TagBadge';
import { DurationText } from '../common/DurationText';
import { getSessionEffectiveTagIds } from '../../lib/tags';

function formatDailySessionSpan(session: StudySession): string {
  const start = new Date(getSessionStartTime(session));
  const end = new Date(getSessionEndTime(session));
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    const fallback = getSessionEndTime(session);
    return fallback ? format(parseISO(fallback), 'HH:mm') : '—';
  }
  const sameDay = format(start, 'yyyy-MM-dd') === format(end, 'yyyy-MM-dd');
  return sameDay
    ? `${format(start, 'HH:mm')}–${format(end, 'HH:mm')}`
    : `${format(start, 'MM/dd HH:mm')}–${format(end, 'HH:mm')}`;
}

export interface SessionSubsetFilter {
  sessionIds: string[];
  title: string;
  subtitle?: string;
}

interface DailySessionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  date?: Date | null;
  sessionFilter?: SessionSubsetFilter | null;
  history: StudySession[];
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  updateSession: (id: string, updates: Partial<StudySession>) => void;
  deleteSession: (id: string) => void;
  rewardPool: RewardCard[];
  timeSettings: AppState['timeSettings'];
  period?: string;
  tags?: Tag[];
  onUpdateTags?: (tags: Tag[]) => void;
  locations?: string[];
  locationIcons?: Record<string, string>;
}

export const DailySessionsModal: React.FC<DailySessionsModalProps> = ({
  isOpen,
  onClose,
  date,
  sessionFilter,
  history,
  dungeons,
  majorDungeons,
  updateSession,
  deleteSession,
  rewardPool,
  timeSettings,
  period,
  tags = [],
  onUpdateTags: _onUpdateTags,
  locations,
  locationIcons
}) => {
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);
  const [viewingRewardName, setViewingRewardName] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean; title: string; message: string; type?: 'danger'|'warning'|'info'; isAlert?: boolean; onConfirm?: () => void;
  }>({ isOpen: false, title: '', message: '' });

  const customConfirm = (message: string, onConfirm: () => void, title = 'Confirm', type: 'danger' | 'warning' | 'info' = 'warning') => {
    setConfirmDialog({ isOpen: true, title, message, isAlert: false, type, onConfirm });
  };

  const getPeriod = useCallback((timestamp: string) => {
    if (!timeSettings) return { name: 'Other' };
    const dateObj = parseISO(timestamp);
    const hour = dateObj.getHours();
    const { morning, afternoon, night } = timeSettings;

    const isInRange = (h: number, start: number, end: number) => {
      if (start <= end) return h >= start && h < end;
      return h >= start || h < end;
    };

    let pName = 'Other';
    if (isInRange(hour, morning.start, morning.end)) pName = 'Morning';
    else if (isInRange(hour, afternoon.start, afternoon.end)) pName = 'Afternoon';
    else if (isInRange(hour, night.start, night.end)) pName = 'Night';
    
    return { name: pName };
  }, [timeSettings]);

  const dailyHistory = useMemo(() => {
    if (sessionFilter) {
      const idSet = new Set(sessionFilter.sessionIds);
      return history
        .filter((s) => idSet.has(s.id))
        .sort((a, b) => new Date(getSessionEndTime(a)).getTime() - new Date(getSessionEndTime(b)).getTime());
    }
    if (!date) return [];
    const dateStr = format(date, 'yyyy-MM-dd');
    let filtered = history.filter(session => {
      // Use assignedDateStr if available (from processedHistory), fallback to endTime
      const endIso = getSessionEndTime(session);
      const sDateStr = session.assignedDateStr || (endIso ? format(parseISO(endIso), 'yyyy-MM-dd') : '');
      return sDateStr === dateStr;
    });
    
    if (period && period !== 'total') {
      filtered = filtered.filter(s => {
        const p = s.period || getPeriod(getSessionEndTime(s)).name;
        return p === period;
      });
    }

    return filtered.sort((a, b) => new Date(getSessionEndTime(a)).getTime() - new Date(getSessionEndTime(b)).getTime());
  }, [history, date, period, getPeriod, sessionFilter]);

  const spansMultipleDates = useMemo(() => {
    const dates = new Set(
      dailyHistory.map((s) => {
        const endIso = getSessionEndTime(s);
        return s.assignedDateStr || (endIso ? format(parseISO(endIso), 'yyyy-MM-dd') : '');
      })
    );
    return dates.size > 1;
  }, [dailyHistory]);

  const rowSegments = useMemo(() => {
    const segments: (
      | { type: 'separator'; period: string; isDateGroup?: boolean; key: string; bgVariant: number }
      | { type: 'session'; session: StudySession; key: string; bgVariant: number }
    )[] = [];

    let currentBgVariant = 0;
    const showSections = Boolean(sessionFilter) || !period || period === 'total';

    dailyHistory.forEach((session, index, array) => {
      const getGroupLabel = (s: StudySession) => {
        if (spansMultipleDates) {
          const endIso = getSessionEndTime(s);
          const dStr = s.assignedDateStr || (endIso ? format(parseISO(endIso), 'yyyy-MM-dd') : '');
          return dStr ? format(parseISO(dStr), 'EEE, MMM d, yyyy') : 'Other';
        }
        return s.period || getPeriod(getSessionEndTime(s)).name;
      };
      const sPeriod = getGroupLabel(session);
      const prevSession = index > 0 ? array[index - 1] : null;
      const prevPeriodName = prevSession ? getGroupLabel(prevSession) : null;
      
      if (showSections && (index === 0 || sPeriod !== prevPeriodName)) {
        currentBgVariant = index === 0 ? 0 : (currentBgVariant + 1) % 2;
        segments.push({ 
          type: 'separator', 
          period: sPeriod,
          isDateGroup: spansMultipleDates,
          key: `sep-${session.id}`,
          bgVariant: currentBgVariant
        });
      }
      segments.push({ type: 'session', session, key: session.id, bgVariant: currentBgVariant });
    });

    return segments;
  }, [dailyHistory, getPeriod, period, sessionFilter, spansMultipleDates]);

  if (!isOpen) return null;

  const getPeriodIcon = (p: string) => {
    switch(p) {
      case 'Morning': return Sunrise;
      case 'Afternoon': return Sun;
      case 'Night': return Moon;
      default: return Star;
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6 md:p-8">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-md"
      />
      
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative w-full max-w-4xl bg-slate-900 border border-slate-700/50 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-900/50 backdrop-blur-sm sticky top-0 z-10">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 border border-indigo-500/20 shadow-lg shadow-indigo-500/5">
              <Calendar size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-bold text-slate-100 leading-none">
                  {sessionFilter ? sessionFilter.title : 'Daily Sessions'}
                </h3>
                {!sessionFilter && period && period !== 'total' && (
                  <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400 text-[10px] font-black uppercase tracking-widest border border-indigo-500/30">
                    {period}
                  </span>
                )}
              </div>
              <p className="text-slate-400 text-sm mt-1.5 font-medium">
                {sessionFilter
                  ? sessionFilter.subtitle || `${dailyHistory.length} sessions`
                  : date
                    ? format(date, 'MMM do, yyyy')
                    : ''}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 hover:bg-slate-800 rounded-xl text-slate-500 hover:text-slate-100 transition-all active:scale-95 cursor-pointer"
          >
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-grow overflow-y-auto overflow-x-auto p-4 sm:p-6 custom-scrollbar scroll-smooth overscroll-contain">
          {dailyHistory.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-20 grayscale opacity-60">
              <div className="w-20 h-20 rounded-full bg-slate-800 flex items-center justify-center mb-6">
                <SearchX size={40} className="text-slate-600" />
              </div>
              <h4 className="text-slate-100 font-bold text-lg">No sessions found</h4>
              <p className="text-slate-500 text-sm mt-2 max-w-xs mx-auto">No mystical progress was recorded on this day of your journey.</p>
            </div>
          ) : (
            <div className="border border-slate-800/50 rounded-2xl overflow-hidden bg-slate-800/20">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-800/40 border-b border-slate-700/50">
                    <th className="px-5 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-center w-[150px]">Time</th>
                    <th className="px-5 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Dungeon Goal</th>
                    <th className="px-5 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-center w-[160px]">Duration</th>
                    <th className="px-5 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-center">Reward</th>
                    <th className="px-5 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-center w-[120px]">Gains</th>
                    <th className="px-5 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-center w-[100px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {rowSegments.map((segment) => {
                    if (segment.type === 'separator') {
                      const Icon = segment.isDateGroup ? Calendar : getPeriodIcon(segment.period);
                      const colors = segment.isDateGroup
                        ? 'text-indigo-400 bg-indigo-500/10 border-indigo-500/25'
                        : {
                            Morning: 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20',
                            Afternoon: 'text-orange-400 bg-orange-400/10 border-orange-400/20',
                            Night: 'text-indigo-400 bg-indigo-400/10 border-indigo-400/20',
                            Other: 'text-slate-400 bg-slate-400/10 border-slate-400/20'
                          }[segment.period as keyof Record<string, string>] || 'text-slate-400 bg-slate-400/10 border-slate-400/20';

                      return (
                        <tr key={segment.key} className={cn("relative z-10 transition-colors duration-300", segment.bgVariant === 0 ? "bg-transparent" : "bg-indigo-500/5")}>
                          <td colSpan={6} className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              <div className={cn("flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase tracking-widest", colors)}>
                                <Icon size={12} className="shrink-0" />
                                {segment.period}
                              </div>
                              <div className="h-px flex-grow bg-gradient-to-r from-slate-700/50 to-transparent" />
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    const session = segment.session;
                    const dungeon = dungeons.find(d => d.id === session.dungeonId);
                    const directMajor = !dungeon ? majorDungeons.find(m => m.id === session.dungeonId) : null;
                    const majorDungeon = dungeon?.parentId ? majorDungeons.find(m => m.id === dungeon.parentId) : null;
                    
                    return (
                      <tr key={session.id} className={cn("group transition-colors", segment.bgVariant === 0 ? "hover:bg-slate-800/30" : "bg-indigo-500/5 hover:bg-indigo-500/10")}>
                        <td className="px-5 py-4 font-bold text-slate-400 tabular-nums text-center whitespace-nowrap">
                          {formatDailySessionSpan(session)}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-col min-w-0">
                            {majorDungeon && (
                              <span className="text-[10px] font-bold text-indigo-400/70 uppercase tracking-wider mb-0.5 truncate italic pr-1">
                                {majorDungeon.name}
                              </span>
                            )}
                            <span className="text-slate-100 font-bold truncate">
                              {dungeon?.name || directMajor?.name || 'Free Study'}
                            </span>
                            {(() => {
                              const effectiveIds = getSessionEffectiveTagIds(session, dungeons, majorDungeons);
                              const sessionTags = effectiveIds
                                .map(id => tags.find(t => t.id === id))
                                .filter((t): t is Tag => !!t);
                              if (sessionTags.length === 0) return null;
                              return (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {sessionTags.map(tag => (
                                    <TagBadge key={tag.id} tag={tag} size="xs" />
                                  ))}
                                </div>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-center whitespace-nowrap">
                          <div className="flex flex-col items-center">
                            <div className="text-[11px] font-bold">
                              <span className="text-indigo-400"><DurationText minutes={session.focusDuration || session.duration || 0} /></span>
                              <span className="text-slate-600 mx-1">+</span>
                              <span className="text-emerald-400"><DurationText minutes={session.restDuration || 0} /></span>
                            </div>
                            <div className="text-[9px] text-slate-500 uppercase tracking-tighter mt-0.5">Total: <DurationText minutes={getSessionEffectiveMinutes(session)} /></div>
                            {session.distractions && (
                              (typeof session.distractions === 'number' && session.distractions > 0) ||
                              (typeof session.distractions === 'object' && ((session.distractions.internal || 0) > 0 || (session.distractions.external || 0) > 0 || (session.distractions.unavoidable || 0) > 0))
                            ) && (
                              <div className="mt-1 flex items-center justify-center gap-1 opacity-90" title={`Total Distractions: ${typeof session.distractions === 'number' ? session.distractions : ((session.distractions.internal || 0) + (session.distractions.external || 0) + (session.distractions.unavoidable || 0))}`}>
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 flex items-center gap-0.5 font-bold font-mono">
                                  <span className="text-rose-400">{(() => {
                                    const totalDist = typeof session.distractions === 'number'
                                      ? session.distractions
                                      : (session.distractions.internal || 0) + (session.distractions.external || 0) + (session.distractions.unavoidable || 0);
                                    const durMins = Math.max(1, (session.focusDuration || session.duration || 1));
                                    const rate = totalDist / durMins;
                                    return rate < 0.1 ? rate.toFixed(2) : (rate >= 10 ? Math.round(rate).toString() : rate.toFixed(1));
                                  })()}</span>
                                  <span className="text-slate-400 font-sans font-normal text-[8.5px]">/min</span>
                                </span>
                                {typeof session.distractions === 'object' && (
                                  <div className="flex items-center gap-0.5 ml-1">
                                    {session.distractions.internal > 0 && <span className="flex items-center gap-0.5 text-[9px] text-indigo-400 bg-indigo-500/10 px-1 py-0.5 rounded" title="Internal"><Brain size={10} />{session.distractions.internal}</span>}
                                    {session.distractions.external > 0 && <span className="flex items-center gap-0.5 text-[9px] text-orange-400 bg-orange-500/10 px-1 py-0.5 rounded" title="External"><Wind size={10} />{session.distractions.external}</span>}
                                    {session.distractions.unavoidable > 0 && <span className="flex items-center gap-0.5 text-[9px] text-rose-400 bg-rose-500/10 px-1 py-0.5 rounded" title="Unavoidable"><Zap size={10} />{session.distractions.unavoidable}</span>}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-center">
                          {session.rewardName ? (
                            <button 
                              onClick={() => setViewingRewardName(session.rewardName || null)}
                              className="text-amber-500 hover:text-amber-400 font-bold transition-colors underline decoration-amber-500/20 underline-offset-4 cursor-pointer text-xs"
                            >
                              {session.rewardName}
                            </button>
                          ) : (
                            <span className="text-slate-600 italic text-xs pr-1">None</span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-center whitespace-nowrap">
                          <div className="flex flex-col items-center gap-0.5 font-bold text-[10px]">
                            <span className="text-emerald-400">+{session.xpEarned} XP</span>
                            <span className="text-amber-500">+{session.coinsEarned} GOLD</span>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-center">
                          <div className="flex items-center justify-center gap-1 transition-opacity">
                            <button
                              onClick={() => setEditingSession(session)}
                              className="p-1.5 text-slate-500 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-all cursor-pointer"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              onClick={() => {
                                customConfirm('Erase this record from time? Progress will be lost.', () => {
                                  deleteSession(session.id);
                                }, "Erase Record", "danger");
                              }}
                              className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="p-4 bg-slate-900 border-t border-slate-800 text-[10px] text-slate-600 text-center font-bold uppercase tracking-widest">
          {dailyHistory.length} Sessions Recorded • Total Focus: {dailyHistory.reduce((acc, s) => acc + getSessionEffectiveMinutes(s), 0)}m
        </div>
      </motion.div>

      {/* Unified Full-Screen Edit Session Modal */}
      <EditSessionModal
        isOpen={!!editingSession}
        session={editingSession}
        onClose={() => setEditingSession(null)}
        onSave={(id, updates) => updateSession(id, updates)}
        dungeons={dungeons}
        majorDungeons={majorDungeons}
        locations={locations}
        locationIcons={locationIcons}
      />

      {/* Reward Detail Over Modal */}
      <AnimatePresence>
        {viewingRewardName && (
          <div className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md" onClick={() => setViewingRewardName(null)}>
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 w-full max-w-sm rounded-[2.5rem] border border-amber-500/30 shadow-2xl p-8 relative"
            >
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-full bg-amber-500/10 flex items-center justify-center mb-6 border border-amber-500/20">
                  <Trophy size={32} className="text-amber-500 shadow-amber-500/50" />
                </div>
                
                <h4 className="text-xl font-black text-white mb-2">{viewingRewardName}</h4>
                
                {(() => {
                  const reward = rewardPool.find(r => r.name === viewingRewardName);
                  return reward ? (
                    <p className="text-slate-400 text-sm leading-relaxed mb-6 italic pr-1">
                      {reward.description}
                    </p>
                  ) : (
                    <p className="text-slate-600 text-sm italic mb-6">Details not found.</p>
                  );
                })()}

                <button 
                  onClick={() => setViewingRewardName(null)}
                  className="w-full py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl font-bold transition-all"
                >
                  Confirm
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {isOpen && modalContent}
        </AnimatePresence>,
        document.body
      )}
      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog(d => ({ ...d, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        type={confirmDialog.type}
        isAlert={confirmDialog.isAlert}
      />
    </>
  );
};
