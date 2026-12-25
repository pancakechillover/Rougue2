import { MarkdownEditor } from "../common/MarkdownEditor";
import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { format, parseISO } from 'date-fns';
import { 

  X, 
  Star, 
  ChevronDown, 
  ChevronUp, 
  Trophy, 
  Coins, 
  Zap, 
  Sword, 
  Target, 
  ShoppingBag, 
  Package,
  Calendar,
  MessageSquare,
  ArrowRight,
  Heart,
  Moon,
  SlidersHorizontal,
  Calculator,
  Clock,
  BookOpenCheck
} from 'lucide-react';
import {
  computeDayLedgerStats,
  formatIsoToHHMM,
  formatMinutesCompact,
  getActiveLedgerCategories,
  insertPointEntry,
  LEDGER_CAT_IDS,
  sortLedgerEntries,
} from '../../lib/ledgerUtils';
import { TAG_COLOR_STYLES } from '../../lib/tags';
import { cn, getSessionEffectiveMinutes, formatDuration, getDayStartHour, getSettlementDay, getSessionEndTime } from '../../lib/utils';
import { getEffectiveTargetFocusMinutes } from '../../lib/workstationUtils';
import { buildRecordFocusHistory } from '../../lib/recordFocus';
import { playSound } from '../../lib/sound';
import { AppState, Dungeon, MajorDungeon, StudySession } from '../../types';
import { useAutosave } from '../../hooks/useAutosave';

import { EfficiencyDetailsModal } from './EfficiencyDetailsModal';
import { MoodSelector } from '../common/MoodSelector';
import { ReflectionHeaderControls } from '../common/ReflectionHeaderControls';
import { StarRating } from '../common/StarRating';
import { useEditorTypography, getTitleFontSize } from '../../hooks/useEditorTypography';
import { DurationText } from '../common/DurationText';

interface DailySummaryViewProps {
  state: AppState;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  onClose: () => void;
  onNavigateToStats: () => void;
  onOpenJournal?: (dateStr: string) => void;
  onSave: (date: string, rating: number, reflection: string, mood?: string, title?: string) => void;
  onUpdateState?: (update: Partial<AppState>) => void;
  onUpdateSession?: (sessionId: string, updates: Partial<StudySession>) => void;
}

export const DailySummaryView: React.FC<DailySummaryViewProps> = ({ state, dungeons, majorDungeons, onClose, onNavigateToStats, onOpenJournal, onSave, onUpdateState, onUpdateSession }) => {
  const [rating, setRating] = useState(0);
  const [reflection, setReflection] = useState('');
  const [mood, setMood] = useState('');
  const [title, setTitle] = useState('');
  const [isStatsExpanded, setIsStatsExpanded] = useState(true);
  const [isLedgerExpanded, setIsLedgerExpanded] = useState(false);

  // Efficiency Calculation State
  const [customTargetHours, setCustomTargetHours] = useState<number | null>(null);
  const [showEfficiencyDetails, setShowEfficiencyDetails] = useState(false);
  const [isCalculating, setIsCalculating] = useState(false);

  const hasInitializedFromLog = useRef(false);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);

  // iOS Safari can leave 100dvh stuck at the keyboard-open height after the
  // keyboard closes, which shows a black band below the page. Follow the
  // visual viewport instead so the page always fills the visible screen.
  useEffect(() => {
    const vv = window.visualViewport;
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setViewportHeight(Math.round(vv?.height ?? window.innerHeight));
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
    };
  }, []);

  // This page owns the whole screen; locking html+body stops iOS from panning
  // the document behind the page when a textarea brings up the keyboard.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevOverscroll = html.style.overscrollBehavior;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevOverscroll;
    };
  }, []);

  // Title follows the entry body size so the heading never ends up smaller.
  const { fontSize: bodyFontSize } = useEditorTypography();
  const titleFontSize = getTitleFontSize(bodyFontSize);

  const today = useMemo(() => {
    const getYMD = (d: Date) => {
      const year = d.getFullYear();
      const month = (d.getMonth() + 1).toString().padStart(2, '0');
      const day = d.getDate().toString().padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    let now = new Date();
    if (state.timezone) {
      try {
        const str = now.toLocaleString('en-US', { timeZone: state.timezone });
        now = new Date(str);
      } catch (e) {
        console.error("Timezone error:", e);
      }
    }

    // Single source of truth: the settlement label decides the day, the border hour decides the window.
    const ts = state.timeSettings;
    const borderHour = getDayStartHour(ts);
    const settlementDay = getSettlementDay(now, ts);
    const [sy, sm, sd] = settlementDay.split('-').map(Number);
    const startDate = new Date(sy, sm - 1, sd, borderHour, 0, 0, 0);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 1);

    const formatDate = (d: Date, asEnd: boolean = false) => {
      // A window ending exactly at midnight reads better as "MM/DD 24:00" than the next day's 00:00
      if (asEnd && d.getHours() === 0 && d.getMinutes() === 0) {
        const prev = new Date(d);
        prev.setDate(prev.getDate() - 1);
        const mo = (prev.getMonth() + 1).toString().padStart(2, '0');
        const da = prev.getDate().toString().padStart(2, '0');
        return `${mo}/${da} 24:00`;
      }
      const mo = (d.getMonth() + 1).toString().padStart(2, '0');
      const da = d.getDate().toString().padStart(2, '0');
      const h = d.getHours().toString().padStart(2, '0');
      const m = d.getMinutes().toString().padStart(2, '0');
      return `${mo}/${da} ${h}:${m}`;
    };

    return {
      dateString: getYMD(startDate),
      settlementPeriod: `${formatDate(startDate)} - ${formatDate(endDate, true)}`
    };
  }, [state.timeSettings, state.timezone]);

  // Remove initial placeholder useEffect here as it is moved below dailyStats declarations

  // End applyFormat

  // Autosave replaces the old per-field draft keys, which were one shared set
  // for every date: yesterday's unsaved text used to open tonight, and the real
  // save only happened on "Save & Rest".
  const { markDirty } = useAutosave(
    [rating, reflection, mood, title],
    () => onSave(today.dateString, rating, reflection, mood, title)
  );

  const ledgerCategories = useMemo(() => getActiveLedgerCategories(state).filter((c) => !c.archived), [state.ledgerCategories]);
  const todayLedgerEntries = useMemo(
    () =>
      sortLedgerEntries(
        (state.ledgerEntries || []).filter(
          (e) => e.settlementDate === today.dateString && !e.isPause
        )
      ),
    [state.ledgerEntries, today.dateString]
  );
  const todayLedgerStats = useMemo(
    () =>
      computeDayLedgerStats(
        state.ledgerEntries || [],
        ledgerCategories,
        today.dateString,
        Date.now(),
        state.timeSettings
      ),
    [state.ledgerEntries, ledgerCategories, state.timeSettings, today.dateString]
  );
  const unclassifiedToday = useMemo(
    () => todayLedgerEntries.filter((e) => !e.categoryId && !e.isPause),
    [todayLedgerEntries]
  );

  const handleQuickClassify = (entryId: string, categoryId: string) => {
    const target = (state.ledgerEntries || []).find((e) => e.id === entryId);
    if (
      target?.linkedSessionId &&
      onUpdateSession &&
      state.history.some((session) => session.id === target.linkedSessionId)
    ) {
      onUpdateSession(target.linkedSessionId, { tags: [categoryId] });
      return;
    }
    const next = (state.ledgerEntries || []).map((e) =>
      e.id === entryId ? { ...e, categoryId } : e
    );
    onUpdateState?.({ ledgerEntries: next, lastUpdated: new Date().toISOString() });
  };

  const handleSaveAndSleepNow = () => {
    onSave(today.dateString, rating, reflection, mood, title);
    const sleepCat =
      ledgerCategories.find((c) => c.isSleep)?.id || LEDGER_CAT_IDS.sleep;
    const { entries: nextEntries } = insertPointEntry(
      state.ledgerEntries || [],
      {
        settlementDate: today.dateString,
        startedAt: new Date().toISOString(),
        event: 'Sleep',
        categoryId: sleepCat,
        source: 'point',
      },
      state.timeSettings
    );
    onUpdateState?.({ ledgerEntries: nextEntries, lastUpdated: new Date().toISOString() });
    onNavigateToStats();
  };

  const dailyStats = useMemo(() => {
    const ts = state.timeSettings || {
      morning: { start: 8, end: 12 },
      afternoon: { start: 14, end: 18 },
      night: { start: 20, end: 24 }
    };

    const getAssignedDate = (date: Date) => getSettlementDay(date, ts);

    const focusHistory = buildRecordFocusHistory({
      history: state.history,
      ledgerEntries: state.ledgerEntries,
      ledgerCategories: state.ledgerCategories,
      timeSettings: state.timeSettings,
      tags: state.tags,
    });
    const sessionsToday = focusHistory.filter(s => {
      const endIso = getSessionEndTime(s);
      return endIso && getAssignedDate(new Date(endIso)) === today.dateString;
    });
    const rewardsToday = state.rewardHistory.filter(r => getAssignedDate(new Date(r.timestamp)) === today.dateString);
    
    const goldEarned = sessionsToday.reduce((sum, s) => sum + s.coinsEarned, 0);
    const xpEarned = sessionsToday.reduce((sum, s) => sum + s.xpEarned, 0);
    const effectiveMinutes = sessionsToday.reduce((sum, s) => sum + getSessionEffectiveMinutes(s), 0);
    
    const levelsGained = rewardsToday.filter(r => r.source === 'LevelUp').length;
    
    const highTierItems = rewardsToday.filter(r => 
      r.type === 'item' && (r.rarity === 'epic' || r.rarity === 'legendary')
    );

    const completedDungeonsCount = dungeons.filter(d => d.status === 'completed' && d.completedAt && getAssignedDate(new Date(d.completedAt)) === today.dateString).length;
    const completedMajorsCount = majorDungeons.filter(m => m.status === 'completed' && m.completedAt && getAssignedDate(new Date(m.completedAt)) === today.dateString).length;

    const itemsBought = rewardsToday.filter(r => r.source === 'Shop');
    const itemsGacha = rewardsToday.filter(r => r.source === 'Gacha');

    const timezone = state.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const dateStr = new Date().toLocaleString("en-US", { weekday: 'long', timeZone: timezone });
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const day = days.indexOf(dateStr);
    
    const dailyGoal = state.useSameDailyProgressGoalEveryDay ?? true 
      ? (state.dailyProgressGoal ?? 200) 
      : (state.dailyProgressGoalConfig?.[day] ?? 200);

    const getSessionDistractionCount = (distractions?: any): number => {
      if (!distractions) return 0;
      if (typeof distractions === 'number') return isNaN(distractions) ? 0 : distractions;
      return (Number(distractions.internal) || 0) + (Number(distractions.external) || 0) + (Number(distractions.unavoidable) || 0);
    };

    const totalDistractions = sessionsToday.reduce((sum, s) => sum + getSessionDistractionCount(s.distractions), 0);

    return {
      sessions: state.dailyFocusMinutes,
      effectiveMinutes,
      totalDistractions,
      gold: goldEarned,
      xp: xpEarned,
      levels: levelsGained,
      highTier: highTierItems,
      streak: state.streak,
      dungeons: completedDungeonsCount + completedMajorsCount,
      bought: itemsBought,
      gacha: itemsGacha,
      dailyGoal
    };
  }, [state, today.dateString, dungeons, majorDungeons]);

  // Default target hours based on Workstation presence or Sanctum daily goal fallback
  const targetFocusStats = useMemo(() => {
    return getEffectiveTargetFocusMinutes(
      today.dateString,
      state,
      dailyStats.effectiveMinutes
    );
  }, [today.dateString, state, dailyStats.effectiveMinutes]);

  const defaultTargetHours = targetFocusStats.targetHours;

  // Efficiency calculation logic
  const calculateEfficiencyRating = useCallback((
    effectiveMinutes: number,
    totalDistractions: number,
    targetH: number,
    maxDist: number,
    compWeight: number,
    focusWeight: number,
    capMetrics: boolean = true
  ) => {
    const actualH = effectiveMinutes / 60;
    if (actualH <= 0) {
      return {
        actualH: 0,
        targetH,
        completionRate: 0,
        totalDistractions: 0,
        distractionsPerHour: 0,
        focusQuality: 0,
        efficiency: 0,
        rawStars: 0,
        calculatedStars: 0
      };
    }
    const completionRate = targetH > 0
      ? (capMetrics ? Math.min(actualH / targetH, 1.0) : (actualH / targetH))
      : 0;
    const distractionsPerHour = totalDistractions / actualH;
    const rawFocusQuality = 1.0 - (distractionsPerHour / (maxDist > 0 ? maxDist : 10));
    const focusQuality = capMetrics ? Math.max(0, rawFocusQuality) : rawFocusQuality;
    const wComp = compWeight / 100;
    const wFocus = focusWeight / 100;
    const efficiency = (wComp * completionRate) + (wFocus * focusQuality);
    const rawStars = efficiency * 5;
    const calculatedStars = capMetrics ? Math.min(5, Math.max(0, rawStars)) : rawStars;

    return {
      actualH,
      targetH,
      completionRate,
      totalDistractions,
      distractionsPerHour,
      focusQuality,
      efficiency,
      rawStars,
      calculatedStars
    };
  }, []);

  const handleAutoCalculate = () => {
    setIsCalculating(true);

    const tHours = customTargetHours !== null ? customTargetHours : defaultTargetHours;
    const maxDist = state.efficiencyRatingConfig?.maxDistractionsPerHour ?? 10;
    const compW = state.efficiencyRatingConfig?.completionRateWeight ?? 70;
    const focusW = state.efficiencyRatingConfig?.focusQualityWeight ?? 30;
    const isCapped = state.efficiencyRatingConfig?.capMetrics !== false;

    const res = calculateEfficiencyRating(
      dailyStats.effectiveMinutes,
      dailyStats.totalDistractions,
      tHours,
      maxDist,
      compW,
      focusW,
      isCapped
    );

    setTimeout(() => {
      setRating(res.calculatedStars);
      setIsCalculating(false);
      playSound('calculate', 0.4);
    }, 450);
  };

  // Load existing log if one exists for today, and auto-calculate rating on open if enabled
  React.useEffect(() => {
    if (!hasInitializedFromLog.current && today.dateString) {
      const existingLog = state.dailyLogs?.[today.dateString];
      if (existingLog?.title) setTitle(existingLog.title);
      if (existingLog && existingLog.reflection?.trim()) {
        setReflection(existingLog.reflection);
        if (existingLog.mood) setMood(existingLog.mood);
      } else {
        // If no existing reflection saved, check auto-load template
        if (state.autoLoadTemplateId && state.reflectionTemplates) {
          const tpl = state.reflectionTemplates.find((t) => t.id === state.autoLoadTemplateId);
          if (tpl) {
            const tplText = (state.autoLoadTemplateMode === 'example' && tpl.exampleContent)
              ? tpl.exampleContent
              : tpl.content;
            if (tplText) {
              setReflection(tplText);
            }
          }
        }
        if (existingLog?.mood) setMood(existingLog.mood);
      }

      // Auto-calculate rating on modal open if enabled (default: true)
      if (state.efficiencyRatingConfig?.autoCalculateOnOpen !== false) {
        const tHours = customTargetHours !== null ? customTargetHours : defaultTargetHours;
        const maxDist = state.efficiencyRatingConfig?.maxDistractionsPerHour ?? 10;
        const compW = state.efficiencyRatingConfig?.completionRateWeight ?? 70;
        const focusW = state.efficiencyRatingConfig?.focusQualityWeight ?? 30;
        const isCapped = state.efficiencyRatingConfig?.capMetrics !== false;

        const res = calculateEfficiencyRating(
          dailyStats.effectiveMinutes,
          dailyStats.totalDistractions,
          tHours,
          maxDist,
          compW,
          focusW,
          isCapped
        );
        setRating(res.calculatedStars);
      } else if (existingLog) {
        // If auto-calculate is disabled, restore previous saved rating
        setRating(existingLog.rating);
      }
      hasInitializedFromLog.current = true;
    }
  }, [state.dailyLogs, today.dateString, state.efficiencyRatingConfig, dailyStats, defaultTargetHours, customTargetHours, calculateEfficiencyRating]);

  // A page, not a dialog — see StartOfDayView. Reached by URL (/end-of-day).
  const page = (
    <div
      className="bg-slate-900 w-full h-[100dvh] overflow-hidden relative flex flex-col"
      style={viewportHeight !== null ? { height: `${viewportHeight}px` } : undefined}
    >
        {/* Header */}
        <div className="py-4 px-6 sm:px-8 border-b border-slate-800 flex justify-between items-start bg-gradient-to-r from-indigo-500/10 to-transparent relative overflow-hidden flex-shrink-0">
          <div className="absolute top-0 right-0 p-4 opacity-[0.03] pointer-events-none z-0">
            <Moon size={80} />
          </div>
          <div className="flex justify-between items-start relative z-10 w-full">
            <div className="flex flex-col sm:flex-row sm:items-center sm:gap-4 md:gap-5">
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tighter uppercase italic pr-1 flex items-center gap-3">
                End of the Day <Moon className="text-indigo-400" size={28} />
              </h2>
              <div className="text-[10px] sm:text-xs font-medium text-slate-500 tracking-wider flex items-center gap-1.5 mt-1.5 sm:mt-1">
                 {(() => {
                   const parts = today.settlementPeriod.split(' - ');
                   if (parts.length !== 2) return <span>{today.settlementPeriod}</span>;
                   const [start, end] = parts;
                   const startParts = start.split(' ');
                   if (startParts.length !== 2) return <span>{today.settlementPeriod}</span>;
                   const [startDatePart, startTimePart] = startParts;
                   return (
                     <>
                       <span className="text-indigo-400 font-bold bg-indigo-500/5 px-1 rounded-sm">{startDatePart}</span>
                       <span className="text-slate-400">{startTimePart}</span>
                       <span className="opacity-40">→</span>
                       <span className="text-slate-500">{end}</span>
                     </>
                   );
                 })()}
              </div>
            </div>
            <button 
              onClick={onClose} 
              title="Back"
              className="w-10 h-10 rounded-2xl bg-slate-800/50 hover:bg-slate-700/50 text-slate-400 hover:text-slate-200 flex items-center justify-center transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-8 overflow-y-auto flex-grow custom-scrollbar lg:flex lg:flex-row lg:items-stretch lg:gap-8 space-y-6 lg:space-y-0 relative min-h-0 overscroll-contain">
          {/* Left Column */}
          <div className="space-y-2.5 sm:space-y-3 flex flex-col lg:w-1/2 lg:flex-1 lg:h-full">
          {/* Daily Progress */}
          <div className="bg-slate-950/50 rounded-2xl border border-slate-800 p-3 sm:p-4">
            {(() => {
              const dailyGoalInMinutes = dailyStats.dailyGoal;
              return (
                <>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-sm font-bold text-slate-300 flex items-center gap-2">
                      <Target size={16} className="text-indigo-400" /> Daily Progress
                    </h3>
                    <span className="text-xs font-bold text-slate-400">
                      <DurationText minutes={dailyStats.effectiveMinutes} /> <span className="text-slate-600">/</span> <DurationText minutes={dailyGoalInMinutes} />
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.3)] transition-all" 
                      style={{ width: `${dailyGoalInMinutes > 0 ? Math.min((dailyStats.effectiveMinutes / dailyGoalInMinutes) * 100, 100) : 0}%` }}
                    />
                  </div>
                </>
              );
            })()}
          </div>

          {/* Summary Stats
              This section sits on the page rather than on a card, so the
              transparent x-borders below stand in for the 1px border that
              offsets the content of every neighbouring card — without them the
              title icon lands a pixel left of the others. */}
          <div className="space-y-2 px-3 sm:px-4 border-x border-transparent">
            <button 
              onClick={() => setIsStatsExpanded(!isStatsExpanded)}
              className="w-full flex items-center justify-between hover:text-white transition-colors group"
            >
              <h3 className="text-sm font-bold text-slate-300 flex items-center gap-2 group-hover:text-white transition-colors">
                <Calendar size={16} className="text-indigo-400" /> Today's Record
              </h3>
              <div className="text-slate-500 group-hover:text-white transition-colors">
                {isStatsExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </div>
            </button>

            <AnimatePresence>
              {isStatsExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
                      <StatCard icon={Sword} label={"Time"} value={formatDuration(dailyStats.effectiveMinutes)} color="text-indigo-400" />
                      <StatCard icon={Coins} label="Gold" value={dailyStats.gold} color="text-amber-400" />
                      <StatCard icon={Zap} label="XP" value={dailyStats.xp} color="text-indigo-400" />
                      <StatCard icon={Calendar} label="Streak" value={`${dailyStats.streak} Days`} color="text-orange-400" />
                    </div>

                    {(dailyStats.levels > 0 || dailyStats.dungeons > 0) && (
                      <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        {dailyStats.levels > 0 && <StatCard icon={Trophy} label="Levels" value={`+${dailyStats.levels}`} color="text-rose-400" />}
                        {dailyStats.dungeons > 0 && (
                          <StatCard 
                            icon={Target} 
                            label="Completed" 
                            value={`${dailyStats.dungeons}`} 
                            color="text-blue-400" 
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {/* High Tier Items & Purchases */}
                  <div className="mt-4 space-y-2">
                    {dailyStats.highTier.length > 0 && (
                      <div className="p-3 bg-slate-800/50 rounded-2xl border border-slate-700 flex items-center gap-3">
                        <Package className="text-purple-400" size={18} />
                        <div className="flex-1">
                          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Legendary Finds</p>
                          <p className="text-sm text-white font-medium">{dailyStats.highTier.map(i => i.name).join(', ')}</p>
                        </div>
                      </div>
                    )}
                    {(dailyStats.bought.length > 0 || dailyStats.gacha.length > 0) && (
                      <div className="p-3 bg-slate-800/50 rounded-2xl border border-slate-700 flex items-center gap-3">
                        <ShoppingBag className="text-amber-400" size={18} />
                        <div className="flex-1">
                          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Acquisitions</p>
                          <p className="text-sm text-white font-medium">
                            {[...dailyStats.bought, ...dailyStats.gacha].map(i => i.name).join(', ')}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Compact Collapsible Lyubishev Ledger Settlement */}
          <div className="bg-slate-800/20 rounded-xl p-3 sm:p-4 border border-slate-700/30 space-y-2">
            <button
              type="button"
              onClick={() => setIsLedgerExpanded(!isLedgerExpanded)}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Clock size={15} className="ld-indigo shrink-0" />
                <span className="text-sm font-bold text-slate-200 truncate">Ledger Settlement</span>
                {unclassifiedToday.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-amber-500/45 text-[10px] font-bold ld-amber shrink-0">
                    {unclassifiedToday.length} to classify
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0 text-[11px] font-semibold text-slate-400 tabular-nums">
                <span>
                  {formatMinutesCompact(todayLedgerStats.awakeMinutes)} ·{' '}
                  <strong className="ld-indigo">
                    {(todayLedgerStats.productiveShare * 100).toFixed(0)}%
                  </strong>
                </span>
                {isLedgerExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </div>
            </button>

            {isLedgerExpanded && (
              <div className="pt-2 border-t border-slate-800/60 space-y-2.5">
                {unclassifiedToday.length > 0 ? (
                  (() => {
                    const currentItem = unclassifiedToday[0];
                    return (
                      <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-mono font-bold text-slate-400 shrink-0">
                            {formatIsoToHHMM(currentItem.startedAt)}
                          </span>
                          <span className="font-bold text-slate-100 truncate flex-1">
                            {currentItem.event}
                          </span>
                          <span className="text-[10px] font-bold ld-amber shrink-0">
                            1 / {unclassifiedToday.length}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {ledgerCategories.map((c) => {
                            const st = TAG_COLOR_STYLES[c.color];
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => handleQuickClassify(currentItem.id, c.id)}
                                className={cn(
                                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer',
                                  st.bg,
                                  st.border,
                                  st.text
                                )}
                              >
                                <span className={cn('w-1.5 h-1.5 rounded-full', st.dot)} />
                                {c.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="text-xs text-slate-400">
                    {todayLedgerEntries.length > 0
                      ? `All ${todayLedgerEntries.length} ledger entries classified cleanly.`
                      : 'No ledger time points logged today yet.'}
                  </div>
                )}

                {todayLedgerStats.outputs.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <BookOpenCheck size={11} className="ld-indigo" />
                      Today&apos;s Outputs
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {todayLedgerStats.outputs.map((o) => (
                        <span
                          key={o.id}
                          className="px-2 py-0.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-[11px] font-semibold ld-indigo"
                        >
                          {o.output}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

        {/* Mood Selection */}
          <div className="bg-slate-800/20 rounded-xl p-3 sm:p-4 border border-slate-700/30 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-300 flex items-center gap-2">
              <Heart size={16} className="text-rose-400" /> Feelings
            </h3>
            <MoodSelector
              value={mood}
              onChange={(m) => { setMood(m || ""); markDirty(); }}
              enabledMoods={state.enabledMoods}
              variant="wrap"
            />
          </div>
          <div className="bg-slate-800/20 rounded-xl p-3 sm:p-4 border border-slate-700/30 space-y-2.5 lg:flex-1 lg:flex lg:flex-col lg:justify-between">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-300 flex items-center gap-2">
                <Star size={16} className="text-amber-400" /> Efficiency
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  id="auto-calculate-rating-button"
                  onClick={handleAutoCalculate}
                  disabled={isCalculating}
                  className={cn(
                    "px-2.5 py-1 bg-slate-800 hover:bg-slate-700/90 border border-slate-700/70 text-slate-300 hover:text-slate-100 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 shadow-sm group",
                    isCalculating && "opacity-80 cursor-wait"
                  )}
                  title="Auto-calculate rating using focus duration & distraction metrics"
                >
                  <Calculator size={13} className={cn("text-indigo-400 group-hover:text-indigo-300", isCalculating && "animate-spin")} />
                  <span>Calculate</span>
                </button>
                <button
                  id="efficiency-formula-details-button"
                  onClick={() => setShowEfficiencyDetails(true)}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700/50 text-slate-400 hover:text-slate-200 rounded-lg transition-colors"
                  title="View formula details, today's metrics, and customize parameters"
                >
                  <SlidersHorizontal size={13} />
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center p-3 sm:p-3.5 bg-slate-950/50 rounded-2xl border border-slate-800 lg:flex-1 relative overflow-hidden">
              <motion.div 
                className="flex justify-center gap-1 sm:gap-1.5"
                animate={isCalculating ? { scale: [1, 1.2, 1], rotate: [0, -3, 3, 0] } : {}}
                transition={{ duration: 0.5, ease: "easeInOut" }}
              >
                {state.efficiencyRatingConfig?.ratingDisplayPreference === 'efficiency' ? (
                  <span className={cn(
                    "text-3xl font-black font-mono",
                    rating > 0 ? "text-indigo-400" : "text-slate-500"
                  )}>
                    {rating > 0 ? `${((rating / 5) * 100).toFixed(1).replace(/\.0$/, '')}%` : 'None'}
                  </span>
                ) : (
                  <StarRating
                    value={rating}
                    onChange={(v) => { setRating(v); markDirty(); }}
                    size="lg"
                  />
                )}
              </motion.div>
            </div>
          </div>
          </div>

          {/* Right Column */}
          <div className="space-y-4 flex flex-col lg:w-1/2 lg:flex-1 min-h-[500px] lg:h-full">
          {/* Daily Reflection */}
          <div className="bg-slate-800/20 rounded-2xl p-4 sm:p-6 border border-slate-700/30 space-y-3 flex flex-col flex-1 min-h-0">
            <div className="flex items-center justify-between pb-2 border-b border-slate-700/40 gap-3 min-w-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <MessageSquare size={15} className="text-sky-400 shrink-0" />
                <div className="flex items-center gap-1 min-w-0 flex-1">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => { setTitle(e.target.value); markDirty(); }}
                    placeholder={format(parseISO(today.dateString), 'MMM dd')}
                    className="w-full bg-transparent font-bold text-slate-200 placeholder:text-slate-300 placeholder:font-bold outline-none hover:bg-slate-800/40 focus:bg-slate-800/60 px-2 py-1 rounded-lg border border-transparent focus:border-indigo-500/50 transition-all truncate"
                    style={{ fontSize: `${titleFontSize}px` }}
                    title="Journal Title (Click to customize)"
                  />
                </div>
              </div>
              <ReflectionHeaderControls
                reflection={reflection}
                onSelectTemplate={(text) => { setReflection(text); markDirty(); }}
                templates={state.reflectionTemplates}
                onUpdateTemplates={(templates) => onUpdateState?.({ reflectionTemplates: templates })}
                autoLoadTemplateId={state.autoLoadTemplateId}
                autoLoadTemplateMode={state.autoLoadTemplateMode}
                onSetAutoLoadTemplate={(templateId, mode) => {
                  onUpdateState?.({
                    autoLoadTemplateId: templateId,
                    autoLoadTemplateMode: mode || 'empty'
                  });
                }}
                onOpenImmersive={() => {
                  onSave(today.dateString, rating, reflection, mood, title);
                  onClose();
                  onOpenJournal?.(today.dateString);
                }}
                showCopy={true}
                showImportExport={true}
                onImportReflection={(text) => { setReflection(text); markDirty(); }}
                exportFileName={`reflection-${today.dateString}.md`}
              />
            </div>
            
            {/* Single Markdown Editor Pane (Regular Modal View) */}
            <MarkdownEditor 
              value={reflection}
              onChange={(v) => { setReflection(v); markDirty(); }}
              placeholder="Write down your thoughts, achievements, or what you learned today... (Markdown shortcuts supported)"
              className="flex-1 min-h-[300px]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-shrink-0">
            <button
              onClick={() => {
                onSave(today.dateString, rating, reflection, mood, title);
                onNavigateToStats();
              }}
              className="w-full py-3.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 rounded-2xl font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition-all"
            >
              <span>Save Reflection</span>
              <ArrowRight size={16} />
            </button>
            <button
              onClick={handleSaveAndSleepNow}
              className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition-all shadow-lg shadow-indigo-500/20 cursor-pointer"
            >
              <Moon size={16} />
              <span>Save & Sleep Now</span>
            </button>
          </div>
          </div>
        </div>
      </div>
  );

  return (
    <>
      {page}
      {showEfficiencyDetails && (
        <EfficiencyDetailsModal
          effectiveMinutes={dailyStats.effectiveMinutes}
          totalDistractions={dailyStats.totalDistractions}
          defaultTargetHours={defaultTargetHours}
          customTargetHours={customTargetHours}
          onUpdateCustomTargetHours={setCustomTargetHours}
          config={state.efficiencyRatingConfig || {}}
          targetSource={targetFocusStats.source}
          workstationPresenceMinutes={targetFocusStats.workstationMinutes}
          workstationIntervalCount={targetFocusStats.intervalCount}
          _conversionRate={targetFocusStats.conversionRate}
          onUpdateConfig={(newConfig) => {
            onUpdateState?.({
              efficiencyRatingConfig: {
                ...(state.efficiencyRatingConfig || {}),
                ...newConfig
              }
            });
          }}
          onApplyRating={(calcRating) => {
            setRating(calcRating);
            setIsCalculating(true);
            playSound('calculate', 0.4);
            setTimeout(() => setIsCalculating(false), 600);
          }}
          onClose={() => setShowEfficiencyDetails(false)}
          state={state}
          onUpdateState={onUpdateState}
        />
      )}
    </>
  );
};

const StatCard: React.FC<{ icon: any, label: string, value: string | number, color: string }> = ({ icon: Icon, label, value, color }) => (
  <div className="bg-slate-800/50 p-2.5 sm:p-3 rounded-xl border border-slate-700 flex items-center gap-2.5 min-w-0">
    <div className={cn("p-1.5 rounded-lg bg-slate-900 flex-shrink-0", color)}>
      <Icon size={16} />
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-[9px] sm:text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate">{label}</p>
      <p className="text-base sm:text-lg font-black text-white leading-none truncate mt-0.5">{value}</p>
    </div>
  </div>
);
