import React, { useState, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { History, Clock, Trophy, Edit2, Trash2, Filter, Search, X, SearchX, Calendar, Sword, ChevronUp, ChevronDown, Zap, Layers, Download, Brain, Wind, Sunrise, Sun, Moon, Star } from 'lucide-react';
import { StudySession, Dungeon, MajorDungeon, RewardCard, TimeSettings } from '../../types';
import { cn, getSessionEffectiveMinutes, getSessionStartTime, getSessionEndTime } from '../../lib/utils';
import { format, parseISO } from 'date-fns';
import {
  filterRecentSessionsList,
  getSessionsForRecentExport,
  hasActiveRecentSessionFilter,
  RecentSessionFilterCriteria,
  resolveMatchingDungeonIds,
} from '../../lib/recentSessionsFilter';
export {
  filterRecentSessionsList,
  getSessionsForRecentExport,
  hasActiveRecentSessionFilter,
  resolveMatchingDungeonIds,
};
export type { RecentSessionFilterCriteria };
import { SpinnerInput } from '../common/SpinnerInput';
import { DatePicker } from '../common/DatePicker';
import { BulkSessionModal } from '../modals/BulkSessionModal';
import type { BulkCreatePayload } from '../../lib/bulkSessions';
import { ConfirmModal } from '../modals/ConfirmModal';
import { EditSessionModal } from '../modals/EditSessionModal';
import { ExpeditionSelect } from '../common/ExpeditionSelect';

function formatSessionSpan(session: StudySession): string {
  const start = new Date(getSessionStartTime(session));
  const end = new Date(getSessionEndTime(session));
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    const fallback = getSessionEndTime(session);
    return fallback ? format(parseISO(fallback), 'MM/dd HH:mm') : '—';
  }
  const sameDay = format(start, 'yyyy-MM-dd') === format(end, 'yyyy-MM-dd');
  return sameDay
    ? `${format(start, 'MM/dd HH:mm')}–${format(end, 'HH:mm')}`
    : `${format(start, 'MM/dd HH:mm')}–${format(end, 'MM/dd HH:mm')}`;
}

export interface LiveSessionInfo {
  startTime: number;
  focusDuration: number;
  restDuration: number;
  dungeonId: string | null;
  mode?: 'countdown' | 'stopwatch';
  activityName?: string;
  isPaused?: boolean;
}

interface RecentSessionsProps {
  history: StudySession[];
  liveSession?: LiveSessionInfo | null;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  updateSession: (id: string, updates: Partial<StudySession>) => void;
  deleteSession: (id: string) => void;
  bulkCreateSessions?: (data: BulkCreatePayload) => void;
  bulkDeleteSessions?: (data: { startTime?: string, endTime?: string, sessionIds?: string[] }) => void;
  bulkUpdateSessions?: (sessionIds: string[], updates: Partial<StudySession> | ((session: StudySession) => Partial<StudySession>)) => void;
  rewardPool: RewardCard[];
  timeSettings?: TimeSettings;
  locations?: string[];
  locationIcons?: Record<string, string>;
}

const RECENT_SESSIONS_PREFS_KEY = 'scholars_dungeon_recent_sessions_prefs';

interface RecentSessionsPrefs {
  searchTerm: string;
  filterDungeon: string;
  showFilters: boolean;
  dateRange: { start: string; end: string };
  durationRange: { min: string; max: string };
  sortConfig: {
    key: keyof StudySession | 'dungeon' | 'date';
    direction: 'asc' | 'desc' | null;
  };
  showAll: boolean;
}

const DEFAULT_PREFS: RecentSessionsPrefs = {
  searchTerm: '',
  filterDungeon: 'all',
  showFilters: false,
  dateRange: { start: '', end: '' },
  durationRange: { min: '', max: '' },
  sortConfig: { key: 'date', direction: 'desc' },
  showAll: false,
};

function loadRecentSessionsPrefs(): RecentSessionsPrefs {
  try {
    const raw = sessionStorage.getItem(RECENT_SESSIONS_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      dateRange: { ...DEFAULT_PREFS.dateRange, ...(parsed?.dateRange || {}) },
      durationRange: { ...DEFAULT_PREFS.durationRange, ...(parsed?.durationRange || {}) },
      sortConfig: { ...DEFAULT_PREFS.sortConfig, ...(parsed?.sortConfig || {}) },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export const RecentSessions: React.FC<RecentSessionsProps> = ({
  history,
  liveSession,
  dungeons,
  majorDungeons,
  updateSession,
  deleteSession,
  bulkCreateSessions,
  bulkDeleteSessions,
  bulkUpdateSessions,
  rewardPool,
  timeSettings,
  locations,
  locationIcons
}) => {
  const initialPrefs = useMemo(() => loadRecentSessionsPrefs(), []);
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);
  const [sessionToDelete, setSessionToDelete] = useState<StudySession | null>(null);
  const [viewingRewardName, setViewingRewardName] = useState<string | null>(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState(initialPrefs.searchTerm);
  const [filterDungeon, setFilterDungeon] = useState<string>(initialPrefs.filterDungeon);
  const [showFilters, setShowFilters] = useState(initialPrefs.showFilters);
  const [dateRange, setDateRange] = useState(initialPrefs.dateRange);
  const [durationRange, setDurationRange] = useState(initialPrefs.durationRange);
  const [sortConfig, setSortConfig] = useState<RecentSessionsPrefs['sortConfig']>(initialPrefs.sortConfig);
  const [showAll, setShowAll] = useState(initialPrefs.showAll);

  React.useEffect(() => {
    try {
      const prefs: RecentSessionsPrefs = {
        searchTerm,
        filterDungeon,
        showFilters,
        dateRange,
        durationRange,
        sortConfig,
        showAll,
      };
      sessionStorage.setItem(RECENT_SESSIONS_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage quota errors
    }
  }, [searchTerm, filterDungeon, showFilters, dateRange, durationRange, sortConfig, showAll]);

  // Extract all hashtags from history
  const allHashtags = useMemo(() => {
    const tags = new Set<string>();
    history.forEach(session => {
      if (session.note) {
        const matches = session.note.match(/#[\w\u4e00-\u9fa5]+/g);
        if (matches) {
          matches.forEach(tag => tags.add(tag));
        }
      }
    });
    return Array.from(tags).sort();
  }, [history]);

  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(() => {
    const saved = localStorage.getItem('scholars_dungeon_column_widths');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse column widths', e);
      }
    }
    return {
      date: 160,
      dungeon: 220,
      duration: 140,
      reward: 140,
      gains: 110,
      actions: 90
    };
  });

  const handleResize = (column: string, width: number) => {
    setColumnWidths(prev => {
      const updated = { ...prev, [column]: Math.max(width, 60) };
      localStorage.setItem('scholars_dungeon_column_widths', JSON.stringify(updated));
      return updated;
    });
  };

  // Handle jump from Stats
  React.useEffect(() => {
    const handleJump = (e: any) => {
      const timestamp = e.detail;
      const dateStr = format(new Date(timestamp), 'yyyy-MM-dd');
      setDateRange({ start: dateStr, end: dateStr });
      setShowFilters(true);
      setSearchTerm('');
      setFilterDungeon('all');
      setDurationRange({ min: '', max: '' });
    };

    window.addEventListener('recentSessionsJumpToDate', handleJump);
    return () => window.removeEventListener('recentSessionsJumpToDate', handleJump);
  }, []);

  const handleSort = (key: typeof sortConfig.key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key ? (prev.direction === 'desc' ? 'asc' : 'desc') : 'desc'
    }));
  };

  // Sorting Logic
  const sortedSessions = useMemo(() => {
    const sessions = [...history];
    if (!sortConfig.direction) return sessions;

    return sessions.sort((a, b) => {
      let valA: any;
      let valB: any;

      if (sortConfig.key === 'date') {
        valA = new Date(getSessionEndTime(a)).getTime();
        valB = new Date(getSessionEndTime(b)).getTime();
      } else if (sortConfig.key === 'dungeon') {
        const dA =
          dungeons.find(d => d.id === a.dungeonId)?.name ||
          majorDungeons.find(m => m.id === a.dungeonId)?.name ||
          a.activityName ||
          'Free Study';
        const dB =
          dungeons.find(d => d.id === b.dungeonId)?.name ||
          majorDungeons.find(m => m.id === b.dungeonId)?.name ||
          b.activityName ||
          'Free Study';
        valA = dA.toLowerCase();
        valB = dB.toLowerCase();
      } else {
        valA = a[sortConfig.key as keyof StudySession] || 0;
        valB = b[sortConfig.key as keyof StudySession] || 0;
      }

      if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [history, sortConfig, dungeons, majorDungeons]);

  const getPeriod = useCallback((timestamp: string) => {
    if (!timeSettings) return { name: 'Other', date: '', fullKey: 'Other' };
    const dateObj = parseISO(timestamp);
    const hour = dateObj.getHours();
    const dateStr = format(dateObj, 'MMM dd');
    const { morning, afternoon, night } = timeSettings;

    const isInRange = (h: number, start: number, end: number) => {
      if (start <= end) return h >= start && h < end;
      return h >= start || h < end; // spans across midnight
    };

    let pName = 'Other';
    if (isInRange(hour, morning.start, morning.end)) pName = 'Morning';
    else if (isInRange(hour, afternoon.start, afternoon.end)) pName = 'Afternoon';
    else if (isInRange(hour, night.start, night.end)) pName = 'Night';
    
    return { name: pName, date: dateStr, fullKey: `${dateStr}-${pName}` };
  }, [timeSettings]);

  const filterCriteria = useMemo<RecentSessionFilterCriteria>(
    () => ({
      searchTerm,
      filterDungeon,
      dateRange,
      durationRange,
    }),
    [searchTerm, filterDungeon, dateRange, durationRange]
  );

  const isFilterActive = useMemo(
    () => hasActiveRecentSessionFilter(filterCriteria),
    [filterCriteria]
  );

  const filteredSessions = useMemo(
    () =>
      filterRecentSessionsList({
        sessions: sortedSessions,
        criteria: filterCriteria,
        dungeons,
        majorDungeons,
        timeSettings,
      }),
    [sortedSessions, filterCriteria, dungeons, majorDungeons, timeSettings]
  );

  const rowSegments = useMemo(() => {
    const segments: (
      | { type: 'separator'; period: string; date: string; key: string; bgVariant: number }
      | { type: 'session'; session: StudySession; key: string; bgVariant: number }
    )[] = [];

    let currentBgVariant = 0;

    const visibleSessions = showAll ? filteredSessions : filteredSessions.slice(0, 50);

    visibleSessions.forEach((session, index, array) => {
      const period = getPeriod(getSessionEndTime(session));
      const prevSession = index > 0 ? array[index - 1] : null;
      const prevPeriod = prevSession ? getPeriod(getSessionEndTime(prevSession)) : null;
      
      if (prevPeriod && period.fullKey !== prevPeriod.fullKey) {
        currentBgVariant = (currentBgVariant + 1) % 2;
        segments.push({ 
          type: 'separator', 
          period: period.name, 
          date: period.date, 
          key: `sep-${session.id}`,
          bgVariant: currentBgVariant
        });
      }
      segments.push({ type: 'session', session, key: session.id, bgVariant: currentBgVariant });
    });

    return segments;
  }, [filteredSessions, getPeriod, showAll]);

  const liveSessionDungeon = useMemo(() => {
    if (!liveSession) return null;
    const dungeon = dungeons.find(d => d.id === liveSession.dungeonId);
    const directMajor = !dungeon ? majorDungeons.find(m => m.id === liveSession.dungeonId) : null;
    const majorDungeon = dungeon?.parentId
      ? majorDungeons.find(m => m.id === dungeon.parentId)
      : null;
    return { dungeon, directMajor, majorDungeon };
  }, [liveSession, dungeons, majorDungeons]);

useMemo(() => {
    return {
      totalTime: history.reduce((acc, s) => acc + getSessionEffectiveMinutes(s), 0),
      totalGold: history.reduce((acc, s) => acc + s.coinsEarned, 0),
      totalXP: history.reduce((acc, s) => acc + s.xpEarned, 0),
    };
  }, [history]);;
  const exportToCSV = useCallback(() => {
    const { sessions: targetSessions, isFiltered } = getSessionsForRecentExport({
      allSessions: sortedSessions,
      criteria: filterCriteria,
      dungeons,
      majorDungeons,
      timeSettings,
    });

    // CSV Header
    const headers = ['Start Time', 'End Time', 'Major Dungeon', 'Dungeon Goal', 'Location', 'Focus (min)', 'Rest (min)', 'Total (min)', 'Reward', 'XP Earned', 'Gold Earned', 'Note'];
    
    // Data Rows
    const rows = targetSessions.map(session => {
      const dungeon = dungeons.find(d => d.id === session.dungeonId);
      const directMajor = !dungeon ? majorDungeons.find(m => m.id === session.dungeonId) : null;
      const majorDungeon = dungeon?.parentId ? majorDungeons.find(m => m.id === dungeon.parentId) : null;
      const startIso = getSessionStartTime(session);
      const endIso = getSessionEndTime(session);
      
      return [
        startIso ? format(parseISO(startIso), 'yyyy-MM-dd HH:mm') : '',
        endIso ? format(parseISO(endIso), 'yyyy-MM-dd HH:mm') : '',
        majorDungeon?.name || directMajor?.name || '',
        dungeon?.name || directMajor?.name || session.activityName || 'Free Study',
        session.location || '',
        session.focusDuration || session.duration || 0,
        session.restDuration || 0,
        getSessionEffectiveMinutes(session),
        session.rewardName || 'None',
        session.xpEarned,
        session.coinsEarned,
        session.note || ''
      ];
    });

    // Combine headers and rows (with UTF-8 BOM so Excel opens CJK text cleanly)
    const csvContent =
      '\uFEFF' +
      [
        headers.join(','),
        ...rows.map(r => r.map(field => `"${String(field).replace(/"/g, '""')}"`).join(','))
      ].join('\n');

    // Create and trigger download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    const suffix = isFiltered ? 'filtered_' : '';
    link.setAttribute('href', url);
    link.setAttribute('download', `recent_sessions_${suffix}${format(new Date(), 'yyyyMMdd_HHmm')}.csv`);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [sortedSessions, filterCriteria, dungeons, majorDungeons, timeSettings]);

  return (
    <div className="w-full space-y-6 mt-12 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-2">
        <h3 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <History className="text-indigo-400" />
          Recent Sessions
        </h3>
        
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-xl border transition-all text-sm font-bold",
              showFilters || isFilterActive
                ? "bg-indigo-600 border-indigo-500 text-white" 
                : "bg-slate-900/50 border-slate-800 text-slate-400 hover:border-slate-700"
            )}
          >
            <Filter size={16} />
            Filter
            {isFilterActive && (
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            )}
          </button>

          <button
            onClick={exportToCSV}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-xl border transition-all text-sm font-bold active:scale-95 shadow-lg shadow-amber-500/5",
              isFilterActive
                ? "bg-amber-500/10 border-amber-500/40 text-amber-400 hover:bg-amber-500/20"
                : "bg-slate-900/50 border-slate-800 text-slate-400 hover:border-amber-500/50 hover:text-amber-400"
            )}
            title={
              isFilterActive
                ? `Export ${filteredSessions.length} filtered sessions as CSV`
                : `Export all ${sortedSessions.length} sessions as CSV`
            }
          >
            <Download size={16} />
            <span>{isFilterActive ? `CSV (${filteredSessions.length})` : 'CSV'}</span>
          </button>

          <button
            onClick={() => setShowBulkModal(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900/50 border border-slate-800 text-slate-400 hover:border-indigo-500/50 hover:text-indigo-400 transition-all text-sm font-bold active:scale-95 shadow-lg shadow-indigo-500/5"
          >
            <Layers size={16} />
            Bulk Manage
          </button>
        </div>
      </div>

      <BulkSessionModal
        isOpen={showBulkModal}
        onClose={() => setShowBulkModal(false)}
        onBulkCreate={(data) => bulkCreateSessions?.(data)}
        onBulkDelete={(data) => bulkDeleteSessions?.(data)}
        onBulkUpdate={bulkUpdateSessions}
        onEditSession={(session) => setEditingSession(session)}
        dungeons={dungeons}
        majorDungeons={majorDungeons}
        history={history}
        timeSettings={timeSettings}
        locations={locations}
        locationIcons={locationIcons}
      />

      <AnimatePresence>
        {showFilters && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 space-y-4">
              <div className="flex flex-col md:flex-row gap-4">
                <div className="flex-2 relative flex flex-col gap-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
                    <input
                      type="text"
                      placeholder="Search goal, reward, or #hashtags..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full bg-slate-800 border-none rounded-xl py-2 pl-10 pr-4 text-sm text-white focus:ring-2 focus:ring-indigo-500 transition-all outline-none"
                    />
                  </div>
                  {allHashtags.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {allHashtags.map(tag => (
                        <button
                          key={tag}
                          onClick={() => {
                            if (searchTerm.includes(tag)) {
                              setSearchTerm(searchTerm.replace(tag, '').trim());
                            } else {
                              setSearchTerm((searchTerm + ' ' + tag).trim());
                            }
                          }}
                          className={cn(
                            "px-2 py-1 text-xs rounded-md transition-colors",
                            searchTerm.includes(tag)
                              ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/30"
                              : "bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white"
                          )}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex-1 flex items-start gap-1.5 min-w-0">
                  <div className="flex-1 min-w-0">
                    <ExpeditionSelect
                      dungeons={dungeons}
                      majorDungeons={majorDungeons}
                      selectedId={filterDungeon === 'all' ? undefined : filterDungeon}
                      includeCompleted
                      allowFreeStudy
                      matchTriggerWidth
                      onSelect={(item) => setFilterDungeon(item.id)}
                      renderTrigger={({ open, toggle, triggerRef }) => {
                        const selectedName =
                          filterDungeon === 'all'
                            ? 'All Dungeons'
                            : filterDungeon === 'free_study'
                              ? 'Free Study'
                              : dungeons.find((d) => d.id === filterDungeon)?.name ||
                                majorDungeons.find((m) => m.id === filterDungeon)?.name ||
                                'All Dungeons';
                        return (
                          <button
                            ref={triggerRef}
                            type="button"
                            onClick={toggle}
                            className={cn(
                              'w-full bg-slate-800 rounded-xl py-2 px-4 text-sm text-left flex items-center justify-between transition-all outline-none',
                              open
                                ? 'ring-2 ring-indigo-500 text-white'
                                : 'text-white hover:bg-slate-700/80'
                            )}
                          >
                            <span className={cn('truncate', filterDungeon === 'all' ? 'text-slate-300' : 'font-semibold')}>
                              {selectedName}
                            </span>
                            <ChevronDown
                              size={15}
                              className={cn(
                                'text-slate-400 transition-transform duration-200 shrink-0 ml-2',
                                open && 'rotate-180'
                              )}
                            />
                          </button>
                        );
                      }}
                    />
                  </div>
                  {filterDungeon !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setFilterDungeon('all')}
                      className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors shrink-0"
                      title="Reset to All Dungeons"
                      aria-label="Reset dungeon filter"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Start Date</label>
                  <DatePicker 
                    value={dateRange.start}
                    onChange={(val) => setDateRange(prev => ({ ...prev, start: val }))}
                    className="w-full bg-slate-800 border-none text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">End Date</label>
                  <DatePicker 
                    value={dateRange.end}
                    onChange={(val) => setDateRange(prev => ({ ...prev, end: val }))}
                    className="w-full bg-slate-800 border-none text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Min Duration (m)</label>
                  <SpinnerInput 
                    placeholder="Min"
                    value={durationRange.min}
                    onChange={(val) => setDurationRange(prev => ({ ...prev, min: val as string }))}
                    className="w-full bg-slate-800"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Max Duration (m)</label>
                  <SpinnerInput 
                    placeholder="Max"
                    value={durationRange.max}
                    onChange={(val) => setDurationRange(prev => ({ ...prev, max: val as string }))}
                    className="w-full bg-slate-800"
                  />
                </div>
              </div>

              {isFilterActive && (
                <div className="flex justify-end">
                  <button 
                    onClick={() => {
                      setSearchTerm('');
                      setFilterDungeon('all');
                      setDateRange({ start: '', end: '' });
                      setDurationRange({ min: '', max: '' });
                    }}
                    className="text-[10px] font-black text-indigo-400 uppercase tracking-widest hover:text-indigo-300 transition-colors flex items-center gap-1"
                  >
                    <X size={10} />
                    Reset All Filters
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="overflow-hidden border border-slate-800 rounded-3xl bg-slate-900/40 backdrop-blur-sm">
        <div className="overflow-x-auto">
          {filteredSessions.length === 0 && !liveSession ? (
            <div className="p-12 flex flex-col items-center text-center">
              <SearchX size={48} className="text-slate-700 mb-4" />
              <h4 className="text-slate-500 font-bold">No sessions found</h4>
              <p className="text-slate-600 text-sm mt-1">Try adjusting your filters or record a new session!</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/50">
                  <th className="relative px-6 py-5 text-center" style={{ width: columnWidths.date }}>
                    <button 
                      onClick={() => handleSort('date')}
                      className="flex items-center justify-center gap-2.5 text-[11px] font-black text-slate-500 uppercase tracking-widest hover:text-indigo-400 transition-colors w-full"
                    >
                      <Calendar size={16} className="shrink-0" />
                      <span className="whitespace-nowrap">Date</span>
                      {sortConfig.key === 'date' && (
                        sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                      )}
                    </button>
                    <div 
                      className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-indigo-500/50"
                      onMouseDown={(e) => {
                        const startX = e.pageX;
                        const startWidth = columnWidths.date;
                        const moveHandler = (moveEvent: MouseEvent) => {
                          handleResize('date', startWidth + (moveEvent.pageX - startX));
                        };
                        const upHandler = () => {
                          window.removeEventListener('mousemove', moveHandler);
                          window.removeEventListener('mouseup', upHandler);
                        };
                        window.addEventListener('mousemove', moveHandler);
                        window.addEventListener('mouseup', upHandler);
                      }}
                    />
                  </th>
                  <th className="relative px-6 py-5 text-center" style={{ width: columnWidths.dungeon }}>
                    <button 
                      onClick={() => handleSort('dungeon')}
                      className="flex items-center justify-center gap-2.5 text-[11px] font-black text-slate-500 uppercase tracking-widest hover:text-indigo-400 transition-colors w-full"
                    >
                      <Sword size={16} className="shrink-0" />
                      <span className="whitespace-nowrap">Dungeon Goal</span>
                      {sortConfig.key === 'dungeon' && (
                        sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                      )}
                    </button>
                    <div 
                      className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-indigo-500/50"
                      onMouseDown={(e) => {
                        const startX = e.pageX;
                        const startWidth = columnWidths.dungeon;
                        const moveHandler = (moveEvent: MouseEvent) => {
                          handleResize('dungeon', startWidth + (moveEvent.pageX - startX));
                        };
                        const upHandler = () => {
                          window.removeEventListener('mousemove', moveHandler);
                          window.removeEventListener('mouseup', upHandler);
                        };
                        window.addEventListener('mousemove', moveHandler);
                        window.addEventListener('mouseup', upHandler);
                      }}
                    />
                  </th>
                  <th className="relative px-6 py-5 text-center" style={{ width: columnWidths.duration }}>
                    <button 
                      onClick={() => handleSort('duration')}
                      className="flex items-center justify-center gap-2.5 text-[11px] font-black text-slate-500 uppercase tracking-widest hover:text-indigo-400 transition-colors w-full"
                    >
                      <Clock size={16} className="shrink-0" />
                      <span className="whitespace-nowrap">Duration</span>
                      {sortConfig.key === 'duration' && (
                        sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                      )}
                    </button>
                    <div 
                      className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-indigo-500/50"
                      onMouseDown={(e) => {
                        const startX = e.pageX;
                        const startWidth = columnWidths.duration;
                        const moveHandler = (moveEvent: MouseEvent) => {
                          handleResize('duration', startWidth + (moveEvent.pageX - startX));
                        };
                        const upHandler = () => {
                          window.removeEventListener('mousemove', moveHandler);
                          window.removeEventListener('mouseup', upHandler);
                        };
                        window.addEventListener('mousemove', moveHandler);
                        window.addEventListener('mouseup', upHandler);
                      }}
                    />
                  </th>
                  <th className="relative px-6 py-5 text-center" style={{ width: columnWidths.reward }}>
                    <div className="flex items-center justify-center gap-2.5 text-[11px] font-black text-slate-500 uppercase tracking-widest">
                      <Trophy size={16} className="shrink-0" />
                      <span className="whitespace-nowrap">Reward</span>
                    </div>
                    <div 
                      className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-indigo-500/50"
                      onMouseDown={(e) => {
                        const startX = e.pageX;
                        const startWidth = columnWidths.reward;
                        const moveHandler = (moveEvent: MouseEvent) => {
                          handleResize('reward', startWidth + (moveEvent.pageX - startX));
                        };
                        const upHandler = () => {
                          window.removeEventListener('mousemove', moveHandler);
                          window.removeEventListener('mouseup', upHandler);
                        };
                        window.addEventListener('mousemove', moveHandler);
                        window.addEventListener('mouseup', upHandler);
                      }}
                    />
                  </th>
                  <th className="relative px-6 py-5 text-center" style={{ width: columnWidths.gains }}>
                    <div className="flex items-center justify-center gap-2.5 text-[11px] font-black text-slate-500 uppercase tracking-widest">
                      <Zap size={16} className="shrink-0" />
                      <span className="whitespace-nowrap">Gains</span>
                    </div>
                    <div 
                      className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-indigo-500/50"
                      onMouseDown={(e) => {
                        const startX = e.pageX;
                        const startWidth = columnWidths.gains;
                        const moveHandler = (moveEvent: MouseEvent) => {
                          handleResize('gains', startWidth + (moveEvent.pageX - startX));
                        };
                        const upHandler = () => {
                          window.removeEventListener('mousemove', moveHandler);
                          window.removeEventListener('mouseup', upHandler);
                        };
                        window.addEventListener('mousemove', moveHandler);
                        window.addEventListener('mouseup', upHandler);
                      }}
                    />
                  </th>
                  <th className="px-6 py-5 text-center" style={{ width: columnWidths.actions }}>
                    <div className="flex items-center justify-center text-[11px] font-black text-slate-500 uppercase tracking-widest">
                      <span className="whitespace-nowrap">Actions</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {liveSession && (
                  <tr className="bg-indigo-500/[0.06]">
                    <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-center">
                      <div className={cn(
                        'text-[10px] sm:text-xs font-bold',
                        liveSession.isPaused ? 'text-slate-400' : 'ld-indigo'
                      )}>
                        {format(new Date(liveSession.startTime), 'MM/dd HH:mm')} → {liveSession.isPaused ? 'PAUSED' : 'LIVE'}
                      </div>
                    </td>
                    <td className="px-3 sm:px-6 py-4">
                      <div className="flex flex-col min-w-0">
                        {liveSessionDungeon?.majorDungeon && (
                          <span className="text-[9px] sm:text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5 truncate">
                            {liveSessionDungeon.majorDungeon.name}
                          </span>
                        )}
                        <span className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                          {liveSessionDungeon?.dungeon?.name ||
                            liveSessionDungeon?.directMajor?.name ||
                            liveSession.activityName ||
                            'Free Study'}
                        </span>
                        {(liveSessionDungeon?.dungeon || liveSessionDungeon?.directMajor) &&
                          liveSession.activityName &&
                          liveSession.activityName.toLowerCase() !==
                            (liveSessionDungeon.dungeon?.name || liveSessionDungeon.directMajor?.name || '').toLowerCase() && (
                            <span className="text-[10px] text-slate-400 truncate mt-0.5">
                              {liveSession.activityName}
                            </span>
                          )}
                      </div>
                    </td>
                    <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-center">
                      {liveSession.mode === 'stopwatch' ? (
                        <span className="text-[10px] sm:text-xs font-bold text-indigo-400">
                          Stopwatch
                        </span>
                      ) : (
                        <div className="text-[10px] sm:text-xs font-bold text-slate-300">
                          <span className="text-indigo-400">{liveSession.focusDuration} min</span>
                          <span className="text-slate-500"> + </span>
                          <span className="text-emerald-400">{liveSession.restDuration} min</span>
                        </div>
                      )}
                    </td>
                    <td className="px-3 sm:px-6 py-4 text-center">
                      <span className="text-[10px] sm:text-xs text-slate-500 italic">Pending</span>
                    </td>
                    <td className="px-3 sm:px-6 py-4 text-center">
                      <span className="text-[10px] text-slate-600">—</span>
                    </td>
                    <td className="px-3 sm:px-6 py-3 whitespace-nowrap text-center">
                      <span className={cn(
                        'inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest',
                        liveSession.isPaused ? 'text-slate-400' : 'ld-indigo'
                      )}>
                        <Clock size={11} />
                        {liveSession.isPaused ? 'Paused' : 'Running'}
                      </span>
                    </td>
                  </tr>
                )}
                <AnimatePresence initial={false}>
                  {rowSegments.map((segment) => {
                    const getBgStyle = (variant: number) => ({
                      bg: variant === 0 ? 'bg-transparent' : 'bg-indigo-500/5',
                      hover: variant === 0 ? 'hover:bg-indigo-500/5' : 'hover:bg-indigo-500/10',
                    });

                    const getPeriodIcon = (p: string) => {
                      switch(p) {
                        case 'Morning': return Sunrise;
                        case 'Afternoon': return Sun;
                        case 'Night': return Moon;
                        default: return Star;
                      }
                    };

                    const getLabelStyle = (period: string) => {
                      const styles: Record<string, string> = {
                        'Morning': 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20',
                        'Afternoon': 'text-orange-400 bg-orange-400/10 border-orange-400/20',
                        'Night': 'text-indigo-400 bg-indigo-400/10 border-indigo-400/20',
                        'Other': 'text-slate-400 bg-slate-400/10 border-slate-400/20'
                      };
                      return styles[period] || styles['Other'];
                    };

                    const bg = getBgStyle(segment.bgVariant);
                    const rowBg = bg.bg;
                    const rowHover = bg.hover;

                    if (segment.type === 'separator') {
                      const Icon = getPeriodIcon(segment.period);
                      const colorClass = getLabelStyle(segment.period);

                      return (
                        <motion.tr 
                          layout="position" 
                          key={segment.key}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0, transition: { duration: 0.15 } }}
                          className={cn("relative z-10 transition-colors duration-200", rowBg)}
                        >
                          <td colSpan={6} className="px-5 sm:px-6 py-3">
                            <div className="flex items-center gap-3">
                              <div className={cn(
                                "flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase tracking-widest",
                                colorClass
                              )}>
                                <Icon size={12} className="shrink-0" />
                                <span>{segment.date} • {segment.period}</span>
                              </div>
                              <div className="h-px flex-grow bg-gradient-to-r from-slate-700/50 to-transparent" />
                            </div>
                          </td>
                        </motion.tr>
                      );
                    }

                    const { session } = segment;
                    const dungeon = dungeons.find(d => d.id === session.dungeonId);
                    const directMajor = !dungeon ? majorDungeons.find(m => m.id === session.dungeonId) : null;
                    const majorDungeon = dungeon?.parentId ? majorDungeons.find(m => m.id === dungeon.parentId) : null;
                    
                    return (
                      <React.Fragment key={segment.key}>
                      <motion.tr
                        layout="position"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0, transition: { duration: 0.15 } }}
                        className={cn(
                          "group transition-colors duration-200",
                          rowBg,
                          rowHover
                        )}
                      >
                      <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-center">
                          <div className="text-[10px] sm:text-xs font-bold text-slate-400">
                            {formatSessionSpan(session)}
                          </div>
                        </td>
                        <td className="px-3 sm:px-6 py-4">
                          <div className="flex items-center gap-2 sm:gap-3 overflow-hidden">
                             <div className="flex flex-col min-w-0">
                               {majorDungeon && (
                                 <span className="text-[9px] sm:text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5 truncate">
                                   {majorDungeon.name}
                                 </span>
                               )}
                               <span className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                                 {dungeon?.name || directMajor?.name || session.activityName || 'Free Study'}
                               </span>
                               {(dungeon || directMajor) &&
                                 session.activityName &&
                                 session.activityName.toLowerCase() !==
                                   (dungeon?.name || directMajor?.name || '').toLowerCase() && (
                                   <span className="text-[10px] text-slate-400 truncate max-w-[220px] mt-0.5">
                                     {session.activityName}
                                   </span>
                                 )}
                               {session.note && (
                                 <span className="text-[10px] text-slate-400 italic truncate max-w-[200px] mt-0.5 pr-1.5" title={session.note}>
                                   {session.note}
                                 </span>
                               )}
                             </div>
                           </div>
                        </td>
                        <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-center">
                          <div className="flex flex-col items-center">
                             {session.source === 'stopwatch' && (session.restDuration || 0) === 0 ? (
                               <div className="flex flex-col items-center gap-0.5">
                                 <span className="text-[10px] sm:text-xs font-bold text-indigo-400">
                                   {session.focusDuration || session.duration || 0} min
                                 </span>
                                 <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                                   Stopwatch
                                 </span>
                               </div>
                             ) : (
                               <div className="text-[10px] sm:text-xs font-bold text-slate-300">
                                 <span className="text-indigo-400">{session.focusDuration || session.duration || 0} min</span>
                                 <span className="text-slate-500"> + </span>
                                 <span className="text-emerald-400">{session.restDuration || 0} min</span>
                               </div>
                             )}
                              {session.distractions && (session.distractions.internal > 0 || session.distractions.external > 0 || session.distractions.unavoidable > 0) && (
                                <div className="mt-1 flex items-center justify-center gap-1 opacity-80" title={`Total Distractions: ${(session.distractions.internal || 0) + (session.distractions.external || 0) + (session.distractions.unavoidable || 0)}`}>
                                 <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 flex items-center gap-0.5 font-bold font-mono">
                                   <span className="text-rose-400">{(() => {
                                     const totalDist = (session.distractions.internal || 0) + (session.distractions.external || 0) + (session.distractions.unavoidable || 0);
                                     const durMins = Math.max(1, (session.focusDuration || session.duration || 1));
                                     const rate = totalDist / durMins;
                                     return rate < 0.1 ? rate.toFixed(2) : (rate >= 10 ? Math.round(rate).toString() : rate.toFixed(1));
                                   })()}</span>
                                   <span className="text-slate-400 font-sans font-normal text-[8.5px]">/min</span>
                                 </span>
                                 <div className="flex items-center gap-0.5 ml-1">
                                   {session.distractions.internal > 0 && <span className="flex items-center gap-0.5 text-[9px] text-indigo-400 bg-indigo-500/10 px-1 py-0.5 rounded" title="Internal"><Brain size={10} />{session.distractions.internal}</span>}
                                   {session.distractions.external > 0 && <span className="flex items-center gap-0.5 text-[9px] text-orange-400 bg-orange-500/10 px-1 py-0.5 rounded" title="External"><Wind size={10} />{session.distractions.external}</span>}
                                   {session.distractions.unavoidable > 0 && <span className="flex items-center gap-0.5 text-[9px] text-rose-400 bg-rose-500/10 px-1 py-0.5 rounded" title="Unavoidable"><Zap size={10} />{session.distractions.unavoidable}</span>}
                                 </div>
                               </div>
                             )}
                           </div>
                        </td>
                        <td className="px-3 sm:px-6 py-4 text-center">
                          {session.rewardName ? (
                            <div className="flex items-center justify-center gap-2 overflow-hidden">
                              <button 
                                onClick={() => setViewingRewardName(session.rewardName || null)}
                                className="text-[10px] sm:text-xs font-bold text-amber-500/90 hover:text-amber-400 truncate underline decoration-amber-500/30 underline-offset-2 transition-colors cursor-pointer"
                                title="Click to view details"
                              >
                                {session.rewardName}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] sm:text-xs text-slate-600 italic pr-1">None</span>
                          )}
                        </td>
                        <td className="px-3 sm:px-6 py-4 whitespace-nowrap text-center text-[9px] sm:text-[10px]">
                          {(session.xpEarned || 0) === 0 && (session.coinsEarned || 0) === 0 ? (
                            <span className="text-[10px] text-slate-600">—</span>
                          ) : (
                            <div className="flex flex-col items-center">
                              <span className="font-black text-emerald-400">+{session.xpEarned}X</span>
                              <span className="font-black text-amber-400">+{session.coinsEarned}G</span>
                            </div>
                          )}
                        </td>
                        <td className="px-3 sm:px-6 py-3 whitespace-nowrap text-center">
                          <div className="flex items-center justify-center gap-1 sm:gap-1.5">
                            <button
                              onClick={() => setEditingSession(session)}
                              className="p-1.5 sm:p-2 text-slate-400 hover:text-indigo-300 hover:bg-indigo-500/10 rounded-lg transition-all"
                              title="Edit Session (Details, Note, Distractions)"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              onClick={() => {
                                setSessionToDelete(session);
                              }}
                              className="p-1.5 sm:p-2 text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                              title="Delete Session"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    </React.Fragment>
                    );
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          )}
          {filteredSessions.length > 50 && (
            <div className="px-4 py-3.5 border-t border-slate-800/60 flex items-center justify-center bg-slate-900/30">
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="px-4 py-2 rounded-xl bg-slate-800/80 hover:bg-indigo-500/15 border border-slate-700/70 hover:border-indigo-500/40 text-xs font-bold text-slate-300 hover:text-indigo-400 transition-all flex items-center gap-2"
              >
                {showAll ? (
                  <>
                    <ChevronUp size={14} />
                    Show Top 50 Only
                  </>
                ) : (
                  <>
                    <ChevronDown size={14} />
                    Show All ({filteredSessions.length} Sessions)
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Edit Session Modal */}
      <EditSessionModal
        isOpen={!!editingSession}
        session={editingSession}
        onClose={() => setEditingSession(null)}
        onSave={(id, updates) => updateSession(id, updates)}
        dungeons={dungeons}
        majorDungeons={majorDungeons}
        allHashtags={allHashtags}
        locations={locations}
        locationIcons={locationIcons}
      />
      {/* Reward Details Modal */}
      <AnimatePresence>
        {viewingRewardName && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
               onClick={() => setViewingRewardName(null)}>
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 w-full max-w-sm rounded-3xl border border-amber-500/20 overflow-hidden shadow-2xl relative"
            >
              {(() => {
                const reward = rewardPool.find(r => r.name === viewingRewardName);
                
                return (
                  <>
                    <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-800/30">
                      <h3 className="text-xl font-bold text-amber-500 flex items-center gap-2">
                        <Trophy size={20} />
                        Reward Details
                      </h3>
                      <button onClick={() => setViewingRewardName(null)} className="text-slate-500 hover:text-white transition-colors">
                        <X size={20} />
                      </button>
                    </div>
                    
                    <div className="p-6 space-y-4">
                      <div className="text-center">
                        <h4 className="text-lg font-black text-white mb-2">{viewingRewardName}</h4>
                        {reward ? (
                          <p className="text-slate-300 text-sm leading-relaxed bg-slate-800/50 p-4 rounded-xl border border-slate-700/50">
                            {reward.description}
                          </p>
                        ) : (
                          <div className="text-slate-400 text-sm italic py-4">
                            This reward is no longer in your active Loot Pool, or it is a custom item.
                          </div>
                        )}
                      </div>
                      
                      {reward && (
                        <div className="flex gap-2 justify-center pt-2">
                          <span className={cn(
                            "text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded",
                            reward.rarity === 'legendary' ? "bg-amber-500/10 text-amber-400 border border-amber-500/20" :
                            reward.rarity === 'epic' ? "bg-purple-500/10 text-purple-400 border border-purple-500/20" :
                            reward.rarity === 'rare' ? "bg-blue-500/10 text-blue-400 border border-blue-500/20" :
                            "bg-slate-500/10 text-slate-400 border border-slate-500/20"
                          )}>
                            {reward.rarity}
                          </span>
                          <span className="bg-slate-800 text-slate-400 text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded border border-slate-700">
                            {reward.type === 'coins' ? 'Gold Coins' : 
                             reward.type === 'xp' ? 'Experience' : 
                             reward.type === 'item' ? 'Functional Item' : 'Text Entry'}
                          </span>
                        </div>
                      )}
                      
                      <button 
                        onClick={() => setViewingRewardName(null)}
                        className="w-full mt-4 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold transition-colors"
                      >
                        Close
                      </button>
                    </div>
                  </>
                );
              })()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      
      <ConfirmModal 
        isOpen={!!sessionToDelete}
        onClose={() => setSessionToDelete(null)}
        onConfirm={() => {
          if (sessionToDelete) {
            deleteSession(sessionToDelete.id);
            setSessionToDelete(null);
          }
        }}
        title="Delete Session"
        message="Are you sure you want to delete this session? This will revert dungeon progress, XP, and Gold."
        confirmText="Delete Session"
        type="danger"
      />
    </div>
  );
};
