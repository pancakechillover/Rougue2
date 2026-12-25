import React from 'react';
import { motion } from 'motion/react';
import { 
  Timer as TimerIcon, 
  Sword, 
  History, 
  Package, 
  PictureInPicture, 
  Maximize,
  Minimize,
  Settings as SettingsIcon,
  Calendar,
  Sun,
  Clock,
  Hourglass,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { useScrollLock } from '../../hooks/useScrollLock';
import { PageHeader } from '../common/PageHeader';
import { Timer } from '../dashboard/Timer';
import { TimerSettings } from '../dashboard/TimerSettings';
import { useShallow } from 'zustand/react/shallow';
import { useTimerStore } from '../../hooks/useTimerStore';
import { RecentSessions } from '../dashboard/RecentSessions';
import { RewardChestModal } from '../modals/RewardChestModal';
import { TreasureChestIcon } from '../icons/TreasureChestIcon';
import { WorkstationView } from '../workstation/WorkstationView';
import { getWorkstationLocations, getEffectiveDungeonLocation } from '../../lib/workstationUtils';
import { getEffectiveTimerLocation } from '../../lib/timeBreakdownUtils';
import { cn, getDayStartHour, getDungeonProgress } from '../../lib/utils';
import { playSound } from '../../lib/sound';
import { AppState, Dungeon, MajorDungeon, Tag, TagColor } from '../../types';
import type { BulkCreatePayload } from '../../lib/bulkSessions';
import { DurationText } from '../common/DurationText';
import { StopwatchPanel } from '../ledger/StopwatchPanel';
import { getActiveLedgerCategories } from '../../lib/ledgerUtils';
import { planStopwatchRestEnd } from '../../lib/timerMath';
import { TAG_COLOR_STYLES, buildTagNodes } from '../../lib/tags';
import { SessionNotesCard } from './SessionNotesCard';

interface ExploreViewProps {
  state: AppState;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  currentDungeon: Dungeon | null;
  nextSessionStats: any;
  isTimerActive: boolean;
  setIsTimerActive: (active: boolean) => void;
  isResting: boolean;
  setIsResting: (resting: boolean) => void;
  duration: number;
  setDuration: (dur: number) => void;
  endTime: number | null;
  setEndTime: (time: number | null) => void;
  focusDuration: number;
  setFocusDuration: (dur: number) => void;
  restDuration: number;
  setRestDuration: (dur: number) => void;
  enableRest: boolean;
  setEnableRest: (enable: boolean) => void;
  flexibleRest: boolean;
  setFlexibleRest: (flexible: boolean) => void;
  stopwatchRestReminderEnabled?: boolean;
  setStopwatchRestReminderEnabled?: (enabled: boolean) => void;
  stopwatchRestReminderMinutes?: number;
  setStopwatchRestReminderMinutes?: (minutes: number) => void;
  isRestOvertime: boolean;
  restOvertimeStartMs?: number | null;
  onClearRestOvertime?: () => void;
  onResetStopwatchRest?: () => void;
  isLooping: boolean;
  setIsLooping: (loop: boolean) => void;
  loopTarget: number;
  setLoopTarget: (val: number) => void;
  loopCount: number;
  setLoopCount: (val: number) => void;
  timerPresets: {focus: number, rest: number}[];
  addTimerPreset: (focus: number, rest: number) => void;
  removeTimerPreset: (focus: number, rest: number) => void;
  applyTimerPreset: (focus: number, rest: number) => void;
  handleTimerCustomChange: (focus: number, rest: number) => void;
  activeTab: string;
  setActiveTab: (tab: any) => void;
  isFullscreenExplore: boolean;
  setIsFullscreenExplore: (full: boolean) => void;
  _showCoinRain: boolean;
  setShowCoinRain: (show: boolean) => void;
  showBuildDetails: boolean;
  setShowBuildDetails: (show: boolean) => void;
  completeSession: (dungeonId: string | null, duration: number, fDur?: number, rDur?: number, customTimestamp?: number, distractions?: { internal: number; external: number; unavoidable: number }, assignedDateStr?: string, startTimeMs?: number, location?: string, note?: string, options?: { source?: 'countdown' | 'stopwatch'; activityName?: string; extraTagIds?: string[]; skipRewards?: boolean; endTimeMs?: number; isLiveSession?: boolean }) => any;
  selectReward: (reward: any, sessionId: string) => void;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  syncToCloud: (forceOverwrite?: boolean, specificState?: AppState, syncMethod?: 'Manual' | 'Immediate' | 'Interval polling' | 'Visibility API Active') => void;
  updateSession: (id: string, updates: any) => void;
  deleteSession: (id: string) => void;
  bulkCreateSessions: (data: BulkCreatePayload) => void;
  bulkDeleteSessions: (data: { startTime?: string, endTime?: string, sessionIds?: string[] }) => void;
  bulkUpdateSessions?: (sessionIds: string[], updates: any) => void;
  setPipVictorySummary: (val: { xp: number, coins: number, ts: number } | null) => void;
  togglePip: () => void;
  pipWindow?: Window | null;
  canPip: boolean;
  _isPWA: boolean;
  _isDesktop: boolean;
  openTimerSettings: () => void;
  setShowDailySummary: (show: boolean) => void;
  setShowStartOfDayModal: (val: string | boolean) => void;
  onStartStopwatch?: () => void;
  onPauseStopwatch?: () => void;
  onResumeStopwatch?: () => void;
  onStopStopwatch?: () => void;
  onStopwatchRestEnd?: () => void;
  onSwitchStopwatch?: (next: {
    event: string;
    categoryId: string | null;
    tagId?: string;
    expeditionId?: string | null;
  }) => void;
  onSwitchTimerMode?: (mode: 'countdown' | 'stopwatch') => void;
  onLogPauseSegment?: (pauseStartMs: number, pauseEndMs: number, label?: string) => void;
  onLogCountdownSessionToLedger?: (session: any) => void;
  onToggleCountdown?: () => boolean;
  onBindTagToExpedition?: (expeditionId: string, tagId: string | undefined) => void;
  onCreateTag?: (name: string, color: TagColor, categoryId?: string | null) => Tag | null;
  timePerRoom?: number;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  state,
  dungeons,
  majorDungeons,
  currentDungeon,
  nextSessionStats: _nextSessionStats,
  isTimerActive,
  setIsTimerActive,
  isResting,
  setIsResting,
  duration,
  setDuration,
  endTime,
  setEndTime,
  focusDuration,
  setFocusDuration,
  restDuration,
  setRestDuration,
  enableRest,
  setEnableRest,
  flexibleRest,
  setFlexibleRest,
  stopwatchRestReminderEnabled = false,
  setStopwatchRestReminderEnabled,
  stopwatchRestReminderMinutes = 5,
  setStopwatchRestReminderMinutes,
  isRestOvertime,
  restOvertimeStartMs,
  onClearRestOvertime,
  onResetStopwatchRest,
  isLooping,
  setIsLooping,
  loopTarget,
  setLoopTarget,
  loopCount,
  setLoopCount,
  timerPresets,
  addTimerPreset,
  removeTimerPreset,
  applyTimerPreset,
  handleTimerCustomChange,
  activeTab,
  setActiveTab,
  isFullscreenExplore,
  setIsFullscreenExplore,
  _showCoinRain: __showCoinRain,
  setShowCoinRain,
  showBuildDetails: _showBuildDetails,
  setShowBuildDetails: _setShowBuildDetails,
  completeSession,
  selectReward,
  setState,
  syncToCloud,
  updateSession,
  deleteSession,
  bulkCreateSessions,
  bulkDeleteSessions,
  bulkUpdateSessions,
  setPipVictorySummary,
  togglePip,
  pipWindow,
  canPip,
  _isPWA: __isPWA,
  _isDesktop: __isDesktop,
  openTimerSettings,
  setShowDailySummary,
  setShowStartOfDayModal,
  onStartStopwatch,
  onPauseStopwatch,
  onResumeStopwatch,
  onStopStopwatch,
  onStopwatchRestEnd,
  onSwitchStopwatch: _onSwitchStopwatch,
  onSwitchTimerMode,
  onLogPauseSegment,
  onLogCountdownSessionToLedger,
  onToggleCountdown,
  onBindTagToExpedition,
  onCreateTag,
  timePerRoom = 25,
}) => {
  const { timerMode, setTimerMode, stopwatch, pausedAt } = useTimerStore(
    useShallow((s) => ({
      timerMode: s.timerMode,
      setTimerMode: s.setTimerMode,
      stopwatch: s.stopwatch,
      pausedAt: s.pausedAt,
    }))
  );
  const ledgerCategories = React.useMemo(() => getActiveLedgerCategories(state), [state.ledgerCategories]);
  const [showChestModal, setShowChestModal] = React.useState(false);

  const isSessionPaused =
    timerMode === 'stopwatch'
      ? stopwatch.isRunning && stopwatch.isPaused
      : !isTimerActive && !isResting && pausedAt !== null;
  const activePauseStartMs =
    timerMode === 'stopwatch' ? stopwatch.pauseStartMs : pausedAt;

  const workstationLocations = React.useMemo(
    () => getWorkstationLocations(state),
    [state.workstationLocations]
  );
  const taskBoundLocation = React.useMemo(
    () => getEffectiveDungeonLocation(state.currentDungeonId, dungeons, majorDungeons),
    [state.currentDungeonId, dungeons, majorDungeons]
  );
  const effectiveTimerLocation = React.useMemo(
    () => getEffectiveTimerLocation(state, taskBoundLocation),
    [
      state.activeWorkstationSession,
      state.lastSessionLocation,
      state.lastSessionLocationAt,
      state.workstationLocations,
      state.timeSettings,
      taskBoundLocation,
    ]
  );

  // Hover opens after a short dwell, the pointer may travel onto the card, and
  // a click pins it. Same contract as every other card on the stats page.
  const [showWorkstationLogView, setShowWorkstationLogView] = React.useState<boolean>(() => {
    try {
      return localStorage.getItem('explore_showWorkstationLogView') === 'true';
    } catch {
      return false;
    }
  });

  React.useEffect(() => {
    try {
      localStorage.setItem('explore_showWorkstationLogView', String(showWorkstationLogView));
    } catch {}
  }, [showWorkstationLogView]);

  const liveRunStartTime = useTimerStore((s) => s.runStartTime);

  // Same figures the header widget and the floating timer show.
  const currentDungeonProgress = React.useMemo(
    () => getDungeonProgress(currentDungeon, dungeons),
    [
      currentDungeon,
      dungeons,
    ]
  );

  const stopwatchBoundDungeon = React.useMemo(
    () =>
      stopwatch.expeditionId
        ? dungeons.find((d) => d.id === stopwatch.expeditionId) || null
        : null,
    [stopwatch.expeditionId, dungeons]
  );

  const stopwatchBoundMajor = React.useMemo(
    () =>
      !stopwatchBoundDungeon && stopwatch.expeditionId
        ? majorDungeons.find((m) => m.id === stopwatch.expeditionId) || null
        : null,
    [stopwatchBoundDungeon, stopwatch.expeditionId, majorDungeons]
  );

  const stopwatchBoundProgress = React.useMemo(
    () => (stopwatchBoundDungeon ? getDungeonProgress(stopwatchBoundDungeon, dungeons) : null),
    [stopwatchBoundDungeon, dungeons]
  );

  const stopwatchActiveCategory = React.useMemo(
    () => ledgerCategories.find((c) => c.id === stopwatch.categoryId) || null,
    [ledgerCategories, stopwatch.categoryId]
  );

  const stopwatchActiveTag = React.useMemo(
    () => (stopwatch.tagId
      ? buildTagNodes(state.tags || [], ledgerCategories).find((t) => t.id === stopwatch.tagId) || null
      : null),
    [state.tags, ledgerCategories, stopwatch.tagId]
  );

  const handleModeSwitch = React.useCallback(
    (nextMode: 'countdown' | 'stopwatch') => {
      if (onSwitchTimerMode) {
        onSwitchTimerMode(nextMode);
      } else {
        setTimerMode(nextMode);
      }
    },
    [onSwitchTimerMode, setTimerMode]
  );

  useScrollLock(showChestModal || isFullscreenExplore);


  // Handle WakeLock and orientation in fullscreen mode
  React.useEffect(() => {
    let wakeLockSentinel: any = null;

    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator) {
          wakeLockSentinel = await (navigator as any).wakeLock.request('screen');
        }
      } catch (err: any) {
        console.warn(`WakeLock error: ${err.message}`);
      }
    };

    if (isFullscreenExplore) {
      // 1. Keep screen on
      requestWakeLock();
      
      // 2. Allow orientation change in fullscreen (unlock)
      try {
        if (window.screen && window.screen.orientation && window.screen.orientation.unlock) {
          window.screen.orientation.unlock();
        }
      } catch(e) {}
    }

    return () => {
      if (wakeLockSentinel !== null) {
        wakeLockSentinel.release().catch(() => {});
      }
    };
  }, [isFullscreenExplore]);

  // Jump to recent sessions from Stats
  const handleSaveNote = React.useCallback((sessionId: string, _timestamp: number, _duration: number, _dungeonName: string, noteText: string) => {
    // `updateSession` owns the session ↔ journal mirror (lib/sessionJournalSync),
    // so writing the note here is enough for the Daily Record to follow.
    updateSession(sessionId, { note: noteText.trim() });
  }, [updateSession]);

  React.useEffect(() => {
    const handleJump = (e: any) => {
      const timestamp = e.detail;
      // 1. If we are not in explore tab, go to explore first
      if (activeTab !== 'explore') {
        setActiveTab('explore');
      }
      
      // 2. Clear fullscreen if active
      if (isFullscreenExplore) {
        setIsFullscreenExplore(false);
      }

      // 3. Defer scroll and date jump logic to allow tab/view switches to settle
      setTimeout(() => {
        const anchor = document.getElementById('recent-sessions-anchor');
        if (anchor) {
          anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        window.dispatchEvent(new CustomEvent('recentSessionsJumpToDate', { detail: timestamp }));
      }, 200);
    };

    window.addEventListener('statsJumpToRecentSessions', handleJump);
    return () => window.removeEventListener('statsJumpToRecentSessions', handleJump);
  }, [activeTab, isFullscreenExplore, setActiveTab, setIsFullscreenExplore]);
  
  const isMentalLimitReached = React.useMemo(() => {
    if (!state.limitedMentalEffort) return false;
    const timezone = state.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    let now = new Date();
    if (timezone) {
      try {
        const str = now.toLocaleString('en-US', { timeZone: timezone });
        now = new Date(str);
      } catch (e) {}
    }
    if (now.getHours() < getDayStartHour(state.timeSettings)) {
      now.setDate(now.getDate() - 1);
    }
    const day = now.getDay();
    const dailyGoal = state.useSameDailyProgressGoalEveryDay ?? true 
      ? (state.dailyProgressGoal ?? 200) 
      : (state.dailyProgressGoalConfig?.[day] ?? 200);
    
    return state.dailyFocusMinutes >= dailyGoal;
  }, [state]);

  const triggerStartAutoAction = () => {
    if (isFullscreenExplore) return;
    const isTouchOrMobile = ('ontouchstart' in window) || (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 768px)').matches) || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

    if (isTouchOrMobile) {
      const autoFullscreen = state.timerMobileAutoFullscreen !== false; // Default is true
      if (autoFullscreen && !isFullscreenExplore) {
        setIsFullscreenExplore(true);
        if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {});
        }
      }
    } else {
      const desktopAction = state.timerDesktopAutoAction || 'pip'; // Default is 'pip'
      if (desktopAction === 'pip') {
        if (!pipWindow && canPip) {
          togglePip();
        }
      } else if (desktopAction === 'fullscreen') {
        if (!isFullscreenExplore) {
          setIsFullscreenExplore(true);
          if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(() => {});
          }
        }
      }
    }
  };

  const renderTimerContent = () => {
    if (isMentalLimitReached && !isTimerActive && !isRestOvertime) {
      return (
        <div className="flex flex-col items-center justify-center p-8 bg-slate-900/50 rounded-3xl border border-slate-800/50 backdrop-blur-sm text-center max-w-sm mx-auto shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-emerald-500/10 flex items-center justify-center mb-4">
            <Calendar size={32} className="text-emerald-500" />
          </div>
          <h3 className="text-xl font-bold text-slate-50 mb-2">Goal Reached</h3>
          <p className="text-sm text-slate-400 mb-6 leading-relaxed">
            You've completed your daily progress goal. Limited Mental Effort mode is enabled, so it's time to rest and recharge.
          </p>
          <div className="w-full flex gap-2">
            <button
              onClick={() => {
                setShowStartOfDayModal(true);
              }}
              className="flex-1 py-4 bg-slate-800 hover:bg-slate-700 text-amber-400 rounded-2xl font-black uppercase tracking-widest text-[10px] sm:text-xs transition-all shadow-lg active:scale-95 flex items-center justify-center gap-2"
            >
              <Sun size={14} fill="currentColor" />
              Start Day
            </button>
            <button
              onClick={() => {
                setShowDailySummary(true);
                playSound('success', state.soundVolume, state.soundEnabled);
              }}
              className="flex-1 py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-black uppercase tracking-widest text-[10px] sm:text-xs transition-all shadow-lg shadow-emerald-500/20 active:scale-95 flex items-center justify-center gap-2"
            >
              <Calendar size={14} fill="currentColor" />
              End Day
            </button>
          </div>
        </div>
      );
    }

    const handleTimerStart = triggerStartAutoAction;

    return (
      <Timer 
        currentDungeon={currentDungeon || null}
        rewardPool={state.rewardPool || []}
        timerSkipVictoryMode={state.timerSkipVictoryMode}
        _dailyRerollUsed={state.dailyRerollUsed}
        _history={state.history}
        pendingRewardChest={state.pendingRewardChest}
        rewardChestIntervalMinutes={state.rewardChestIntervalMinutes}
        onTimerStart={handleTimerStart}
        onToggleCountdown={onToggleCountdown}
        onPauseSegmentClosed={(pauseStartMs, pauseEndMs, label) => {
          onLogPauseSegment?.(pauseStartMs, pauseEndMs, label || 'Paused');
        }}
        onComplete={(duration, fDur, rDur, distractions, startTimeMs, endTimeMs) => {
          const notes = useTimerStore.getState().sessionNotes;
          const sessionNote =
            [
              notes.goal.trim() ? `Goal: ${notes.goal.trim()}` : '',
              notes.think.trim(),
              notes.output.trim() ? `Output: ${notes.output.trim()}` : '',
            ]
              .filter(Boolean)
              .join(' · ') || undefined;
          const manualTagId = state.currentDungeonId
            ? undefined
            : useTimerStore.getState().stopwatch.tagId;
          const result = completeSession(
            state.currentDungeonId || null,
            duration,
            fDur,
            rDur,
            undefined,
            distractions,
            undefined,
            startTimeMs,
            effectiveTimerLocation,
            sessionNote,
            {
              source: 'countdown',
              endTimeMs,
              isLiveSession: true,
              extraTagIds: manualTagId ? [manualTagId] : undefined,
              skipRewards: !state.currentDungeonId,
            }
          );
          if (result) {
            onLogCountdownSessionToLedger?.(result);
          }
          playSound('success', state.soundVolume, state.soundEnabled);
          if (result && (state.account?.token || state.secretCode)) {
            syncToCloud(false, undefined, 'Manual');
          }
          
          if (result) {
            setPipVictorySummary({
              xp: result.xpEarned,
              coins: result.coinsEarned,
              ts: Date.now()
            });
          }
          
          return result;
        }}
        onRestComplete={() => {
          // Rest is not part of the recorded focus block; keep the session's
          // endTime at startTime + focusDuration instead of extending it here.
          playSound('success', state.soundVolume, state.soundEnabled);
        }}
        onInventoryAdd={(id) => setState(prev => ({ ...prev, inventory: [...prev.inventory, id] }))}
        _onReroll={() => setState(prev => ({ ...prev, dailyRerollUsed: true }))}
        onRewardSelect={(reward, sessionId) => {
          useTimerStore.getState().setActiveRewardSession(null);
          selectReward(reward, sessionId);
          playSound('reward', state.soundVolume, state.soundEnabled);
          if (state.account?.token || state.secretCode) {
            syncToCloud(false, undefined, 'Manual');
          }
          setState(prev => ({
            ...prev,
            pendingRewardChest: prev.pendingRewardChest?.filter(item => item.session.id !== sessionId) || []
          }));
        }}
        onDeferReward={(session, choices) => {
          useTimerStore.getState().setActiveRewardSession(null);
          setState(prev => ({
            ...prev,
            pendingRewardChest: [...(prev.pendingRewardChest || []), { session, choices }]
          }));
        }}
        onSaveNote={handleSaveNote}
        setShowCoinRain={setShowCoinRain}
        isFullscreen={isFullscreenExplore}
        _pipWindow={pipWindow}
        authToken={state.account?.token}
        userName={state.userName}
        pushEnabled={state.pushEnabled}
        _onTogglePip={togglePip}
        requireFocusConfirmation={state.requireFocusConfirmation}
        focusDuration={focusDuration}
        restDuration={restDuration}
        enableRest={enableRest}
        flexibleRest={flexibleRest}
        isRestOvertime={timerMode === 'countdown' && isRestOvertime}
        onClearRestOvertime={onClearRestOvertime}
        isLooping={isLooping}
        loopTarget={loopTarget}
        loopCount={loopCount}
        setLoopCount={setLoopCount}
        setIsResting={setIsResting}
        isResting={isResting}
        setDuration={setDuration}
        duration={duration}
        setIsActive={setIsTimerActive}
        isActive={isTimerActive}
        setEndTime={setEndTime}
        endTime={endTime}
        isStopwatchRest={timerMode === 'stopwatch' && isResting}
        onStopwatchRestEnd={onStopwatchRestEnd}
      />
    );
  };

  const renderStopwatchContent = (fullscreen = false) => (
    <StopwatchPanel
      isFullscreen={fullscreen}
      isResting={isResting}
      restStartMs={restOvertimeStartMs}
      isLooping={isLooping}
      loopTarget={loopTarget}
      loopCount={loopCount}
      willContinueAfterRest={
        planStopwatchRestEnd({ isLooping, loopTarget, loopCount }).shouldStartNextStopwatch
      }
      onEndRest={onStopwatchRestEnd}
      onResetRest={onResetStopwatchRest}
      onStart={() => {
        onStartStopwatch?.();
        triggerStartAutoAction();
      }}
      onPause={() => onPauseStopwatch?.()}
      onResume={() => onResumeStopwatch?.()}
      onStop={() => onStopStopwatch?.()}
    />
  );

  const handleSelectExpedition = React.useCallback(
    (dungeonId: string | null) => {
      setState((prev) => ({ ...prev, currentDungeonId: dungeonId }));
    },
    [setState]
  );

  const fullscreenDungeon = timerMode === 'stopwatch' ? stopwatchBoundDungeon : currentDungeon;
  const fullscreenProgress = timerMode === 'stopwatch' ? stopwatchBoundProgress : currentDungeonProgress;
  const fullscreenFallbackTitle =
    timerMode === 'stopwatch'
      ? stopwatch.event.trim() || stopwatchBoundMajor?.name || 'Stopwatch'
      : null;

  return (
    <>
      {/* Fullscreen Focus Portal */}
      {isFullscreenExplore && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] w-full h-[100dvh] flex flex-col items-center justify-between py-6 sm:py-8 md:py-10 px-4 sm:px-6 overflow-hidden bg-slate-950 select-none">
          {/* Exit Fullscreen Button */}
          <button
            onClick={() => {
              setIsFullscreenExplore(false);
              if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
              }
            }}
            className="fixed top-5 sm:top-7 md:top-9 right-5 sm:right-7 md:right-9 z-50 p-2.5 bg-slate-900/80 backdrop-blur-md border border-slate-800 rounded-xl text-slate-400 hover:text-indigo-400 hover:bg-slate-800 transition-all shadow-lg cursor-pointer"
            title="Exit Fullscreen"
          >
            <Minimize size={18} className="sm:w-5 sm:h-5" />
          </button>

          {/* Top Section: Active Expedition / Stopwatch Activity Header */}
          <div className="w-full max-w-sm sm:max-w-md shrink-0 flex items-center justify-center z-30">
            {fullscreenDungeon && fullscreenProgress ? (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="w-full space-y-2 px-2"
              >
                <div className="flex justify-between items-center px-1 gap-3">
                  <span className="text-xs sm:text-sm font-black text-indigo-400 uppercase tracking-[0.15em] truncate max-w-[240px]">
                    {timerMode === 'stopwatch' && stopwatch.event.trim()
                      ? stopwatch.event.trim()
                      : fullscreenDungeon.name}
                  </span>
                  {fullscreenProgress.isOpenEnded ? (
                    <span className="text-xs sm:text-sm font-bold text-slate-400 tabular-nums shrink-0">
                      <DurationText minutes={fullscreenProgress.completedMinutes} /> Focused
                    </span>
                  ) : (
                    <span className="text-xs sm:text-sm font-bold text-slate-400 tabular-nums shrink-0">
                      <DurationText minutes={fullscreenProgress.completedMinutes} /> <span className="opacity-50 text-[10px] mx-[1px]">/</span> <DurationText minutes={fullscreenProgress.targetMinutes} />
                    </span>
                  )}
                </div>
                {!fullscreenProgress.isOpenEnded && (
                  <div className="h-2 flex w-full bg-slate-900 rounded-full border border-slate-800 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${fullscreenProgress.percent}%` }}
                      className={cn("h-full", fullscreenProgress.isComplete ? "bg-emerald-500" : "bg-indigo-500")}
                    />
                  </div>
                )}
              </motion.div>
            ) : fullscreenFallbackTitle ? (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col items-center gap-1 px-2 text-center"
              >
                <span className="text-xs sm:text-sm font-black text-slate-100 uppercase tracking-[0.14em] truncate max-w-[280px]">
                  {fullscreenFallbackTitle}
                </span>
                {(stopwatchActiveCategory || stopwatchActiveTag) && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                    {stopwatchActiveCategory && (
                      <>
                        <span
                          className={cn(
                            'w-2 h-2 rounded-full',
                            TAG_COLOR_STYLES[stopwatchActiveCategory.color].dot
                          )}
                        />
                        <span>{stopwatchActiveCategory.name}</span>
                      </>
                    )}
                    {stopwatchActiveCategory && stopwatchActiveTag && (
                      <span className="text-slate-600">·</span>
                    )}
                    {stopwatchActiveTag && <span>{stopwatchActiveTag.name}</span>}
                  </div>
                )}
              </motion.div>
            ) : null}
          </div>

          {/* Centered Timer Content - Responsive flex layout */}
          <div className="w-full flex-1 min-h-0 flex flex-col items-center justify-center overflow-hidden my-auto">
            {timerMode === 'stopwatch' ? renderStopwatchContent(true) : renderTimerContent()}
          </div>
        </div>,
        document.body
      )}

      {/* Workstation Log Subview or Standard Explore View */}
      {showWorkstationLogView ? (
        <motion.div
          key="workstation-view"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -15 }}
          className="w-full flex-1 min-h-0 flex flex-col p-4 sm:p-6 lg:p-8"
        >
          <WorkstationView
            state={state}
            setState={setState}
            syncToCloud={syncToCloud}
            onBack={() => {
              setShowWorkstationLogView(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </motion.div>
      ) : (
        /* Standard Explore View */
        <motion.div
          key="explore"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="w-full flex-1 min-h-0 flex flex-col px-4 sm:px-6 lg:px-8 pt-3.5 sm:pt-4 lg:pt-5 pb-6 gap-3"
        >
          <PageHeader 
            title="Explore"
            description="Venture into the unknown and sharpen your mind"
            icon={TimerIcon}
            className="mb-0"
          />

        <div className="w-full shrink-0 flex flex-col @container">
          <div className="w-full grid grid-cols-1 md:grid-cols-2 @[920px]:grid-cols-[minmax(0,4.6fr)_minmax(244px,2.7fr)_minmax(244px,2.7fr)] gap-4 pb-2 @[920px]:pb-0 @[920px]:h-[calc(100dvh-9.75rem)] @[920px]:min-h-[468px] @[920px]:max-h-[760px]">
            {/* Left Column: Main Timer Stage Card */}
            <div className="w-full h-full flex flex-col min-h-0 md:col-span-2 @[920px]:col-span-1">
              <div className="flex flex-col flex-1 min-h-0 bg-slate-900/35 rounded-3xl border border-slate-800/80 overflow-hidden">
                {/* Top Banner: Minimal Ghost Navigation, Centered Mode Switch & Utilities */}
                <div className="flex items-center bg-slate-900/45 border-b border-slate-800/60 py-2 px-3.5 sm:px-4 backdrop-blur-sm shrink-0 justify-between gap-2">
                  {/* Left: Settings & Quick Shortcuts */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={openTimerSettings}
                      className="h-8 w-8 flex items-center justify-center text-slate-400 hover:text-indigo-400 hover:bg-slate-800/75 rounded-xl transition-colors group cursor-pointer"
                      title="Timer Settings"
                    >
                      <SettingsIcon size={16} className="group-hover:rotate-90 transition-transform duration-500" />
                    </button>
                    {!state.timerBannerCompactMode && (
                      <>
                        {(!state.timerBannerShortcuts || state.timerBannerShortcuts.includes('dungeons')) && (
                          <button
                            onClick={() => { setActiveTab('dungeons'); }}
                            className="hidden sm:flex h-8 w-8 items-center justify-center text-slate-400 hover:text-indigo-400 hover:bg-slate-800/75 rounded-xl transition-colors group cursor-pointer"
                            title="Expeditions"
                          >
                            <Sword size={16} className="group-hover:scale-110 transition-transform" />
                          </button>
                        )}
                        {(!state.timerBannerShortcuts || state.timerBannerShortcuts.includes('recent')) && (
                          <button
                            onClick={() => {
                              if (activeTab !== 'explore') {
                                setActiveTab('explore');
                                setTimeout(() => document.getElementById('recent-sessions-anchor')?.scrollIntoView({ behavior: 'smooth' }), 100);
                              } else {
                                document.getElementById('recent-sessions-anchor')?.scrollIntoView({ behavior: 'smooth' });
                              }
                            }}
                            className="hidden xl:flex h-8 w-8 items-center justify-center text-slate-400 hover:text-indigo-400 hover:bg-slate-800/75 rounded-xl transition-colors group cursor-pointer"
                            title="Recent Sessions"
                          >
                            <History size={16} className="group-hover:scale-110 transition-transform" />
                          </button>
                        )}
                        {(!state.timerBannerShortcuts || state.timerBannerShortcuts.includes('vault')) && (
                          <button
                            onClick={() => setActiveTab('vault')}
                            className="hidden xl:flex h-8 w-8 items-center justify-center text-slate-400 hover:text-indigo-400 hover:bg-slate-800/75 rounded-xl transition-colors group cursor-pointer"
                            title="Vault"
                          >
                            <Package size={16} className="group-hover:scale-110 transition-transform" />
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {/* Center: Mode Switcher (Stopwatch / Pomodoro) */}
                  <div
                    role="tablist"
                    aria-label="Timer Mode"
                    className="inline-flex items-center h-8 rounded-xl bg-slate-950/60 border border-slate-800/90 p-0.5 gap-0.5 shrink-0"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={timerMode === 'stopwatch'}
                      onClick={() => handleModeSwitch('stopwatch')}
                      className={cn(
                        'relative h-full px-3 rounded-[9px] text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap',
                        timerMode === 'stopwatch'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-400 hover:text-slate-100'
                      )}
                      title="Count-up Stopwatch (seamless switch)"
                    >
                      <Clock size={12} className="shrink-0" />
                      <span>Stopwatch</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={timerMode === 'countdown'}
                      onClick={() => handleModeSwitch('countdown')}
                      className={cn(
                        'relative h-full px-3 rounded-[9px] text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap',
                        timerMode === 'countdown'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-400 hover:text-slate-100'
                      )}
                      title="Countdown Pomodoro (seamless switch)"
                    >
                      <Hourglass size={12} className="shrink-0" />
                      <span>Pomodoro</span>
                    </button>
                  </div>

                  {/* Right: Chest, PiP, Fullscreen */}
                  <div className="flex items-center gap-1 shrink-0">
                    {state.pendingRewardChest && state.pendingRewardChest.length > 0 && (
                      <button
                        onClick={() => setShowChestModal(true)}
                        className="relative h-8 w-8 flex items-center justify-center text-amber-500 hover:bg-slate-800/75 rounded-xl transition-colors group cursor-pointer"
                        title="Reward Chest"
                      >
                        <TreasureChestIcon size={18} className="group-hover:scale-110 transition-transform" />
                        <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-red-500 rounded-full border border-slate-900"></span>
                      </button>
                    )}
                    {canPip && typeof window !== 'undefined' && /Win|Mac/i.test(navigator.userAgent || navigator.platform) && (
                      <button
                        onClick={togglePip}
                        className="h-8 w-8 flex items-center justify-center text-slate-400 hover:text-indigo-400 hover:bg-slate-800/75 rounded-xl transition-colors group cursor-pointer"
                        title="Floating Mini Timer (Always on Top)"
                      >
                        <PictureInPicture size={16} className="group-hover:scale-110 transition-transform" />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setIsFullscreenExplore(true);
                        if (document.documentElement.requestFullscreen) {
                          document.documentElement.requestFullscreen().catch(() => {});
                        }
                      }}
                      className="h-8 w-8 flex items-center justify-center text-slate-400 hover:text-indigo-400 hover:bg-slate-800/75 rounded-xl transition-colors group cursor-pointer"
                      title="Fullscreen Mode"
                    >
                      <Maximize size={16} className="group-hover:scale-110 transition-transform" />
                    </button>
                  </div>
                </div>

                {/* Main Circular Timer Stage (Clean Isomorphic Geometry in Both Modes) */}
                <div className="flex-1 relative py-3 sm:py-4 px-3 sm:px-5 flex flex-col items-center justify-center min-h-0 w-full h-full overflow-hidden">
                  {!isFullscreenExplore &&
                    (timerMode === 'stopwatch'
                      ? renderStopwatchContent(false)
                      : renderTimerContent())}
                </div>
              </div>
            </div>

            {/* Middle Column: Timer Settings (Both Stopwatch & Pomodoro) */}
            <div className="w-full h-full min-h-0">
              <TimerSettings
                timerMode={timerMode}
                dungeons={dungeons}
                majorDungeons={majorDungeons}
                currentDungeon={currentDungeon}
                categories={ledgerCategories}
                tags={state.tags || []}
                timePerRoom={timePerRoom}
                onSelectExpedition={handleSelectExpedition}
                onBindTagToExpedition={onBindTagToExpedition}
                onCreateTag={onCreateTag}
                focusDuration={focusDuration}
                _setFocusDuration={setFocusDuration}
                restDuration={restDuration}
                _setRestDuration={setRestDuration}
                enableRest={enableRest}
                setEnableRest={setEnableRest}
                flexibleRest={flexibleRest}
                setFlexibleRest={setFlexibleRest}
                stopwatchRestReminderEnabled={stopwatchRestReminderEnabled}
                setStopwatchRestReminderEnabled={setStopwatchRestReminderEnabled}
                stopwatchRestReminderMinutes={stopwatchRestReminderMinutes}
                setStopwatchRestReminderMinutes={setStopwatchRestReminderMinutes}
                isLooping={isLooping}
                setIsLooping={setIsLooping}
                loopTarget={loopTarget}
                setLoopTarget={setLoopTarget}
                _loopCount={loopCount}
                setLoopCount={setLoopCount}
                _isActive={isTimerActive}
                _isResting={isResting}
                applyPreset={applyTimerPreset}
                handleCustomChange={handleTimerCustomChange}
                presets={timerPresets}
                addPreset={addTimerPreset}
                removePreset={removeTimerPreset}
              />
            </div>

            {/* Right Column: Session Notes / Pause Note */}
            <div className="w-full h-full min-h-0">
              <SessionNotesCard
                isPaused={isSessionPaused}
                pauseStartMs={activePauseStartMs}
              />
            </div>
          </div>
        </div>

        <div id="recent-sessions-anchor" className="mt-8 shrink-0 w-full">
          <RecentSessions 
            history={state.history}
            liveSession={
              timerMode === 'stopwatch' && stopwatch.isRunning
                ? {
                    startTime:
                      stopwatch.isPaused && stopwatch.pauseStartMs
                        ? stopwatch.pauseStartMs - (stopwatch.uncommittedMs || 0)
                        : (stopwatch.segmentStartMs ?? Date.now()) - (stopwatch.uncommittedMs || 0),
                    focusDuration: 0,
                    restDuration: 0,
                    dungeonId: stopwatch.expeditionId || null,
                    mode: 'stopwatch',
                    activityName: stopwatch.event.trim() || undefined,
                    isPaused: stopwatch.isPaused,
                  }
                : !isResting && liveRunStartTime
                ? {
                    startTime: liveRunStartTime,
                    focusDuration,
                    restDuration: enableRest ? restDuration : 0,
                    dungeonId: state.currentDungeonId || null,
                    mode: 'countdown',
                    isPaused: !isTimerActive && pausedAt !== null,
                  }
                : null
            }
            dungeons={dungeons}
            majorDungeons={majorDungeons}
            updateSession={updateSession}
            deleteSession={deleteSession}
            bulkCreateSessions={bulkCreateSessions}
            bulkDeleteSessions={bulkDeleteSessions}
            bulkUpdateSessions={bulkUpdateSessions}
            rewardPool={state.rewardPool}
            timeSettings={state.timeSettings}
            locations={workstationLocations}
            locationIcons={state.workstationLocationIcons}
          />
        </div>

      {showChestModal && state.pendingRewardChest && (
        <RewardChestModal
          chest={state.pendingRewardChest}
          getDungeonName={(dlId) => {
             return dungeons.find(d => d.id === dlId)?.name || 'Free Study';
          }}
          onSelect={(reward, sessionId, isAutoPick) => {
            if (reward) {
              selectReward(reward, sessionId);
              if (reward.type === 'item' && reward.itemType !== 'death_defying_medal') {
                setState(prev => ({ ...prev, inventory: [...(prev.inventory || []), reward.id] }));
              }
            }
            // remove this session from pending chest
            setState(prev => ({
              ...prev,
              pendingRewardChest: prev.pendingRewardChest?.filter(item => item.session.id !== sessionId) || []
            }));
            
            // if empty, close it ONLY IF NOT AUTOPICK
            const wasEmptyAfterSelect = state.pendingRewardChest?.filter(item => item.session.id !== sessionId).length === 0;
            if (wasEmptyAfterSelect && !isAutoPick) {
              setShowChestModal(false);
            }
          }}
          onClose={() => setShowChestModal(false)}
          onNavigateToVault={() => {
            setShowChestModal(false);
            setActiveTab('vault');
          }}
        />
      )}
    </motion.div>
    )}
  </>
  );
};
