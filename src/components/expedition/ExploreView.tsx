import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Timer as TimerIcon, 
  Sword, 
  History, 
  Package, 
  PictureInPicture, 
  Maximize,
  Minimize,
  Layers,
  HelpCircle,
  Zap,
  Coins,
  BarChart3,
  X,
  Settings as SettingsIcon,
  Calendar,
  Sun,
  Check,
  ChevronDown,
  Play,
  Trash2,
  ArrowRightLeft
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { useScrollLock } from '../../hooks/useScrollLock';
import { PageHeader } from '../common/PageHeader';
import { Timer } from '../dashboard/Timer';
import { TimerSettings } from '../dashboard/TimerSettings';
import { useTimerStore } from '../../hooks/useTimerStore';
import { RecentSessions } from '../dashboard/RecentSessions';
import { RewardChestModal } from '../modals/RewardChestModal';
import { TreasureChestIcon } from '../icons/TreasureChestIcon';
import { WorkstationView } from '../workstation/WorkstationView';
import { LocationIcon } from '../workstation/LocationIcon';
import { ManageLocationsModal } from '../workstation/ManageLocationsModal';
import { useWorkstation } from '../../hooks/useWorkstation';
import { getWorkstationLocations, getEffectiveDungeonLocation } from '../../lib/workstationUtils';
import { getEffectiveTimerLocation } from '../../lib/timeBreakdownUtils';
import { cn, getSessionEffectiveMinutes, getSessionSettlementDate, getSettlementDay, getDayStartHour, getDungeonProgress, getSessionEndTime } from '../../lib/utils';
import { playSound } from '../../lib/sound';
import { AppState, Dungeon, MajorDungeon } from '../../types';
import type { BulkCreatePayload } from '../../lib/bulkSessions';
import { DurationText } from '../common/DurationText';
import { StopwatchPanel } from '../ledger/StopwatchPanel';
import { getActiveLedgerCategories } from '../../lib/ledgerUtils';
import { TAG_COLOR_STYLES } from '../../lib/tags';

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
  completeSession: (dungeonId: string | null, duration: number, fDur?: number, rDur?: number, customTimestamp?: number, distractions?: { internal: number; external: number; unavoidable: number }, assignedDateStr?: string, startTimeMs?: number, location?: string) => any;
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
  onSwitchStopwatch?: (next: {
    event: string;
    categoryId: string | null;
    tagId?: string;
    expeditionId?: string | null;
  }) => void;
  onResolveStopwatchIdle?: (action: 'keep' | 'split' | 'discard', idleStartMs: number) => void;
  onLogPauseSegment?: (pauseStartMs: number, pauseEndMs: number, label?: string) => void;
  onLogCountdownSessionToLedger?: (session: any) => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  state,
  dungeons,
  majorDungeons,
  currentDungeon,
  nextSessionStats,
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
  showBuildDetails,
  setShowBuildDetails,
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
  onSwitchStopwatch,
  onResolveStopwatchIdle,
  onLogPauseSegment,
  onLogCountdownSessionToLedger,
}) => {
  const { timerMode, setTimerMode } = useTimerStore();
  const ledgerCategories = React.useMemo(() => getActiveLedgerCategories(state), [state.ledgerCategories]);
  const [showChestModal, setShowChestModal] = React.useState(false);
  const [showLocationMenu, setShowLocationMenu] = React.useState(false);
  const [showManageLocations, setShowManageLocations] = React.useState(false);
  const locPillRef = React.useRef<HTMLDivElement>(null);
  const locMenuRef = React.useRef<HTMLDivElement>(null);
  const [locMenuPos, setLocMenuPos] = React.useState<{ top: number; left: number } | null>(null);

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
  const { switchLocation } = useWorkstation({
    state,
    setState,
    syncToCloud,
    defaultLocation: workstationLocations[0] || 'Home',
  });

  const handleSelectTimerLocation = React.useCallback(
    (loc: string | undefined) => {
      setState((prev) => ({
        ...prev,
        lastSessionLocation: loc,
        lastSessionLocationAt: loc ? new Date().toISOString() : undefined,
      }));
      if (loc && state.activeWorkstationSession && state.activeWorkstationSession.location !== loc) {
        switchLocation(loc);
      } else {
        playSound('click', state.soundVolume, state.soundEnabled);
      }
      setShowLocationMenu(false);
    },
    [setState, state.activeWorkstationSession, state.soundEnabled, state.soundVolume, switchLocation]
  );

  React.useEffect(() => {
    if (!showLocationMenu) return;
    const updatePos = () => {
      if (!locPillRef.current) return;
      const rect = locPillRef.current.getBoundingClientRect();
      const menuW = Math.min(248, window.innerWidth - 24);
      let left = rect.right - menuW;
      if (left < 12) left = 12;
      if (left + menuW > window.innerWidth - 12) left = window.innerWidth - 12 - menuW;
      const top = rect.bottom + 8;
      setLocMenuPos({ top, left });
    };
    updatePos();
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        locPillRef.current &&
        !locPillRef.current.contains(target) &&
        locMenuRef.current &&
        !locMenuRef.current.contains(target)
      ) {
        setShowLocationMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside, true);
    document.addEventListener('touchstart', handleOutside, true);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside, true);
      document.removeEventListener('touchstart', handleOutside, true);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [showLocationMenu]);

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

  const todayEffectiveMinutes = React.useMemo(() => {
    if (!state.history) return 0;
    const now = new Date();
    const todayStr = getSettlementDay(now, state.timeSettings);
    let sum = 0;
    state.history.forEach(s => {
      if (getSessionEndTime(s) && getSessionSettlementDate(s, state.timeSettings) === todayStr) {
        sum += getSessionEffectiveMinutes(s);
      }
    });
    return Math.floor(sum);
  }, [state.history, state.timeSettings]);

  // Same figures the header widget and the floating timer show.
  const currentDungeonProgress = React.useMemo(
    () => getDungeonProgress(currentDungeon, dungeons),
    [
      currentDungeon,
      dungeons,
    ]
  );

  useScrollLock(showBuildDetails || showChestModal || isFullscreenExplore);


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

  const renderTimerContent = () => {
    if (isMentalLimitReached && !isTimerActive) {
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

    const handleTimerStart = () => {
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
        onPauseSegmentClosed={(pauseStartMs, pauseEndMs) => {
          onLogPauseSegment?.(pauseStartMs, pauseEndMs, 'Paused');
        }}
        onComplete={(duration, fDur, rDur, distractions, startTimeMs) => {
          const result = completeSession(state.currentDungeonId || null, duration, fDur, rDur, undefined, distractions, undefined, startTimeMs, effectiveTimerLocation);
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
      />
    );
  };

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

          {/* Top Section: Dungeon Info & Progress Bar */}
          <div className="w-full max-w-sm sm:max-w-md shrink-0 flex items-center justify-center z-30">
            {currentDungeon && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="w-full space-y-2 px-2"
              >
                <div className="flex justify-between items-center px-1">
                  <span className="text-xs sm:text-sm font-black text-indigo-400 uppercase tracking-[0.15em] truncate max-w-[220px]">
                    {currentDungeon.name}
                  </span>
                  {currentDungeonProgress.isOpenEnded ? (
                    <span className="text-xs sm:text-sm font-bold text-slate-400 tabular-nums">
                      <DurationText minutes={currentDungeonProgress.completedMinutes} /> Focused
                    </span>
                  ) : (
                    <span className="text-xs sm:text-sm font-bold text-slate-400 tabular-nums">
                      <DurationText minutes={currentDungeonProgress.completedMinutes} /> <span className="opacity-50 text-[10px] mx-[1px]">/</span> <DurationText minutes={currentDungeonProgress.targetMinutes} />
                    </span>
                  )}
                </div>
                {!currentDungeonProgress.isOpenEnded && (
                  <div className="h-2 flex w-full bg-slate-900 rounded-full border border-slate-800 overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${currentDungeonProgress.percent}%` }}
                      className={cn("h-full", currentDungeonProgress.isComplete ? "bg-emerald-500" : "bg-indigo-500")}
                    />
                  </div>
                )}
              </motion.div>
            )}
          </div>

          {/* Centered Timer Content - Responsive flex layout */}
          <div className="w-full flex-1 min-h-0 flex flex-col items-center justify-center overflow-hidden my-auto">
            {renderTimerContent()}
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
          className="w-full flex-1 min-h-0 flex flex-col p-4 sm:p-6 lg:p-8 space-y-4"
        >
          <PageHeader 
            title="Explore"
            description="Venture into the unknown and sharpen your mind"
            icon={TimerIcon}
          />

        <div className="w-full flex-1 min-h-0 flex flex-col">
          <div className="w-full flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_440px] 2xl:grid-cols-[1fr_500px] gap-6 xl:gap-8 2xl:gap-12 pb-4 lg:pb-0 h-full lg:h-[calc(100dvh-12rem)] lg:min-h-[600px]">
            {/* Left Column: Timer & Timer Settings area */}
            <div className="w-full h-full flex flex-col min-h-0 gap-6">
              <div className="flex flex-col flex-1 min-h-0 bg-slate-900/20 rounded-[2.5rem] border border-slate-800/50 overflow-hidden">
                {/* Top Banner: Navigation & Controls */}
                <div className="flex items-center bg-slate-900/40 border-b border-slate-800/50 p-3 px-5 backdrop-blur-sm shrink-0 justify-between">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <button
                      onClick={openTimerSettings}
                      className="p-2 bg-slate-800/80 hover:bg-indigo-600/30 text-slate-400 hover:text-indigo-400 rounded-xl transition-all border border-slate-700/50 hover:border-indigo-500/30 group"
                      title="Timer Settings"
                    >
                      <SettingsIcon size={16} className="group-hover:rotate-90 transition-transform duration-500" />
                    </button>
                    {!state.timerBannerCompactMode && (
                      <>
                        <div className="w-[1px] h-6 bg-slate-800 mx-1"></div>
                        {(!state.timerBannerShortcuts || state.timerBannerShortcuts.includes('dungeons')) && (
                        <button
                          onClick={() => { setActiveTab('dungeons'); }}
                          className="p-2 bg-slate-800/80 hover:bg-indigo-600/30 text-slate-400 hover:text-indigo-400 rounded-xl transition-all border border-slate-700/50 hover:border-indigo-500/30 group"
                          title="Dungeons"
                        >
                          <Sword size={16} className="group-hover:scale-110 transition-transform" />
                        </button>
                      )}
                      {(!state.timerBannerShortcuts || state.timerBannerShortcuts.includes('dungeons') && (state.timerBannerShortcuts.includes('recent') || state.timerBannerShortcuts.includes('vault'))) && (
                        <div className="w-[1px] h-6 bg-slate-800 mx-1"></div>
                      )}
                      {(!state.timerBannerShortcuts || state.timerBannerShortcuts.includes('recent')) && (
                        <button
                          onClick={() => {
                            // If we are not in explore tab, go to explore first
                            if (activeTab !== 'explore') {
                              setActiveTab('explore');
                              setTimeout(() => document.getElementById('recent-sessions-anchor')?.scrollIntoView({ behavior: 'smooth' }), 100);
                            } else {
                              document.getElementById('recent-sessions-anchor')?.scrollIntoView({ behavior: 'smooth' });
                            }
                          }}
                          className="p-2 bg-slate-800/80 hover:bg-indigo-600/30 text-slate-400 hover:text-indigo-400 rounded-xl transition-all border border-slate-700/50 hover:border-indigo-500/30 group"
                          title="Recent Sessions"
                        >
                          <History size={16} className="group-hover:scale-110 transition-transform" />
                        </button>
                      )}
                      {(!state.timerBannerShortcuts || state.timerBannerShortcuts.includes('vault')) && (
                        <button
                          onClick={() => setActiveTab('vault')}
                          className="p-2 bg-slate-800/80 hover:bg-indigo-600/30 text-slate-400 hover:text-indigo-400 rounded-xl transition-all border border-slate-700/50 hover:border-indigo-500/30 group"
                          title="Vault"
                        >
                          <Package size={16} className="group-hover:scale-110 transition-transform" />
                        </button>
                      )}
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2">
                    {/* Lightweight Session Location Pill (defaults to active check-in or last used; 0 clicks when staying put) */}
                    <div ref={locPillRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setShowLocationMenu((v) => !v)}
                        title={
                          state.activeWorkstationSession
                            ? `Active check-in at ${effectiveTimerLocation} — click to switch location`
                            : effectiveTimerLocation
                              ? `Session location: ${effectiveTimerLocation} — click to switch`
                              : 'No location selected — click to choose a location'
                        }
                        className={cn(
                          'h-8 sm:h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer max-w-[140px] sm:max-w-[172px]',
                          showLocationMenu || state.activeWorkstationSession
                            ? 'bg-indigo-500/15 border-indigo-500/35 text-slate-100'
                            : effectiveTimerLocation
                              ? 'bg-slate-800/80 border-slate-700/50 text-slate-300 hover:border-indigo-500/30 hover:text-slate-100'
                              : 'bg-slate-800/60 border-slate-700/40 text-slate-400 hover:border-indigo-500/30 hover:text-slate-200'
                        )}
                      >
                        <LocationIcon
                          locName={effectiveTimerLocation || 'Other'}
                          customIcons={state.workstationLocationIcons}
                          size={13}
                          className={!effectiveTimerLocation ? 'text-slate-500' : undefined}
                        />
                        <span className="truncate">{effectiveTimerLocation || 'No Location'}</span>
                        {state.activeWorkstationSession && (
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0 animate-pulse" />
                        )}
                        <ChevronDown size={11} className="opacity-60 shrink-0" />
                      </button>

                      {showLocationMenu && locMenuPos && typeof document !== 'undefined' && createPortal(
                        <div
                          ref={locMenuRef}
                          style={{ top: locMenuPos.top, left: locMenuPos.left, width: Math.min(248, window.innerWidth - 24) }}
                          className="fixed z-[9990] rounded-2xl border border-slate-700/80 bg-slate-900 text-slate-100 shadow-2xl p-2.5 space-y-2 tb-pop-enter"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-between px-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Session Location
                            </span>
                            {state.activeWorkstationSession && (
                              <span className="text-[9px] font-mono font-bold text-indigo-400 uppercase">
                                Live Check-In
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                            {workstationLocations.map((loc) => {
                              const active = loc === effectiveTimerLocation;
                              return (
                                <button
                                  key={loc}
                                  type="button"
                                  onClick={() => handleSelectTimerLocation(loc)}
                                  className={cn(
                                    'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                                    active
                                      ? 'bg-indigo-500/20 border-indigo-500/60 text-slate-100'
                                      : 'bg-slate-800/60 border-slate-700/50 text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                                  )}
                                >
                                  <LocationIcon
                                    locName={loc}
                                    customIcons={state.workstationLocationIcons}
                                    size={12}
                                  />
                                  <span>{loc}</span>
                                  {active && <Check size={11} className="text-indigo-400 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                          <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between gap-2">
                            {!state.activeWorkstationSession && effectiveTimerLocation && !taskBoundLocation ? (
                              <button
                                type="button"
                                onClick={() => handleSelectTimerLocation(undefined)}
                                className="text-[11px] font-semibold text-slate-400 hover:text-slate-200 px-1 cursor-pointer"
                              >
                                Clear
                              </button>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setShowLocationMenu(false);
                                setShowManageLocations(true);
                              }}
                              className="text-[11px] font-bold text-indigo-400 hover:underline px-1 cursor-pointer"
                            >
                              + Manage Locations
                            </button>
                          </div>
                        </div>,
                        document.body
                      )}
                    </div>

                    {state.pendingRewardChest && state.pendingRewardChest.length > 0 && (
                      <button 
                        onClick={() => setShowChestModal(true)}
                        className="relative p-2 bg-slate-800/80 hover:bg-slate-700/80 text-amber-500 hover:text-amber-400 rounded-xl transition-all border border-slate-700/50 hover:border-amber-500/30 group"
                        title="Reward Chest"
                      >
                        <TreasureChestIcon size={20} className="group-hover:scale-110 transition-transform" />
                        <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-red-500 rounded-full border border-slate-900"></span>
                      </button>
                    )}
                    {canPip && typeof window !== 'undefined' && /Win|Mac/i.test(navigator.userAgent || navigator.platform) && (
                      <button 
                        onClick={togglePip}
                        className="p-2 bg-slate-800/80 hover:bg-indigo-600/30 text-slate-400 hover:text-indigo-400 rounded-xl transition-all border border-slate-700/50 hover:border-indigo-500/30 group"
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
                      className="p-2 bg-slate-800/80 hover:bg-indigo-600/30 text-slate-400 hover:text-indigo-400 rounded-xl transition-all border border-slate-700/50 hover:border-indigo-500/30 group"
                      title="Fullscreen Mode"
                    >
                      <Maximize size={16} className="group-hover:scale-110 transition-transform" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 relative py-2 sm:py-6 flex flex-col items-center justify-center min-h-0 w-full h-full gap-5">
                  {!isFullscreenExplore && (
                    <div className="inline-flex rounded-xl bg-slate-800/60 border border-slate-700/60 p-1 gap-1">
                      <button
                        type="button"
                        onClick={() => setTimerMode('stopwatch')}
                        className={cn(
                          'px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                          timerMode === 'stopwatch'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-slate-100'
                        )}
                      >
                        Stopwatch (Count-Up)
                      </button>
                      <button
                        type="button"
                        onClick={() => setTimerMode('countdown')}
                        className={cn(
                          'px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                          timerMode === 'countdown'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-slate-100'
                        )}
                      >
                        Countdown (Pomodoro)
                      </button>
                    </div>
                  )}
                  {!isFullscreenExplore &&
                    (timerMode === 'stopwatch' ? (
                      <div className="w-full px-2 sm:px-4">
                        <StopwatchPanel
                          categories={ledgerCategories}
                          tags={state.tags || []}
                          dungeons={dungeons}
                          majorDungeons={majorDungeons}
                          favorites={state.ledgerFavorites || []}
                          onUpdateFavorites={(nextFavs) =>
                            setState((prev) => ({
                              ...prev,
                              ledgerFavorites: nextFavs,
                              lastUpdated: new Date().toISOString(),
                            }))
                          }
                          onStart={() => onStartStopwatch?.()}
                          onPause={() => onPauseStopwatch?.()}
                          onResume={() => onResumeStopwatch?.()}
                          onStop={() => onStopStopwatch?.()}
                          onSelectExpedition={(dungeonId) =>
                            setState((prev) => ({ ...prev, currentDungeonId: dungeonId }))
                          }
                          onResolveIdle={onResolveStopwatchIdle}
                        />
                      </div>
                    ) : (
                      renderTimerContent()
                    ))}
                </div>
              </div>
            </div>

            {/* Right Column: Active Talents & Current Build */}
            <div className="w-full h-full flex flex-col gap-6 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar pr-1">
              {timerMode === 'stopwatch' ? (
                <div className="bg-slate-900/50 rounded-3xl border border-slate-800 p-6 backdrop-blur-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                      <ArrowRightLeft size={14} className="text-indigo-500" />
                      Quick Switch
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-500">
                      One-tap log & switch
                    </span>
                  </div>
                  {(state.ledgerFavorites || []).length === 0 ? (
                    <div className="p-4 rounded-2xl bg-slate-950/50 border border-dashed border-slate-800 text-xs text-slate-400 text-center">
                      Type an activity and click Pin to add quick-switch shortcuts here.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto custom-scrollbar pr-1">
                      {(state.ledgerFavorites || []).map((fav) => {
                        const cat = ledgerCategories.find((c) => c.id === fav.categoryId);
                        const st = cat ? TAG_COLOR_STYLES[cat.color] : null;
                        return (
                          <div
                            key={fav.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-950/55 border border-slate-800/80 hover:border-indigo-500/45 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onSwitchStopwatch?.({
                                  event: fav.event,
                                  categoryId: fav.categoryId,
                                  tagId: fav.tagId,
                                  expeditionId: fav.dungeonId || null,
                                })
                              }
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                            >
                              <span
                                className={cn(
                                  'w-2.5 h-2.5 rounded-full shrink-0',
                                  st ? st.dot : 'bg-slate-500'
                                )}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-slate-100 group-hover:text-indigo-400 truncate">
                                  {fav.event}
                                </div>
                                {cat && (
                                  <div className="text-[10px] font-semibold text-slate-400 truncate">
                                    {cat.name}
                                  </div>
                                )}
                              </div>
                              <Play size={13} className="text-indigo-500 shrink-0 opacity-80 group-hover:opacity-100" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setState((prev) => ({
                                  ...prev,
                                  ledgerFavorites: (prev.ledgerFavorites || []).filter((f) => f.id !== fav.id),
                                  lastUpdated: new Date().toISOString(),
                                }))
                              }
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500 transition-colors cursor-pointer shrink-0"
                              aria-label={`Remove ${fav.event}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <TimerSettings
                  focusDuration={focusDuration}
                  _setFocusDuration={setFocusDuration}
                  restDuration={restDuration}
                  _setRestDuration={setRestDuration}
                  enableRest={enableRest}
                  setEnableRest={setEnableRest}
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
              )}

              {/* Current Build */}
              <div className="bg-slate-900/50 rounded-3xl border border-slate-800 p-6 backdrop-blur-sm shrink-0 lg:shrink lg:flex-1 min-h-0 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                      <Layers size={14} className="text-indigo-400" />
                      Current Build
                    </h3>
                    <button 
                      onClick={() => setShowBuildDetails(true)}
                      className="p-1 text-slate-500 hover:text-white transition-colors rounded-full hover:bg-slate-800"
                      title="View Reward Breakdown"
                    >
                      <HelpCircle size={16} />
                    </button>
                  </div>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-400">Next XP Gain</span>
                      <span className="text-sm font-bold text-emerald-400">+{nextSessionStats.xp}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-400">Next Gold Gain</span>
                      <span className="text-sm font-bold text-amber-400">
                        +{nextSessionStats.minCoins === nextSessionStats.maxCoins 
                          ? nextSessionStats.minCoins 
                          : `${nextSessionStats.minCoins}-${nextSessionStats.maxCoins}`}
                      </span>
                    </div>
                    <div className="h-px bg-slate-800" />
                  </div>
                </div>
                <div className="space-y-4 mt-6">
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-slate-400">Focus Today</span>
                    <span className="text-sm text-white">
                      <DurationText minutes={todayEffectiveMinutes} />
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-slate-400">No-Damage Streak</span>
                    <span className="text-sm font-bold text-indigo-400">{state.streak}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div id="recent-sessions-anchor" className="mt-8 shrink-0 w-full">
          <RecentSessions 
            history={state.history}
            liveSession={!isResting && liveRunStartTime ? {
              startTime: liveRunStartTime,
              focusDuration,
              restDuration: enableRest ? restDuration : 0,
              dungeonId: state.currentDungeonId || null,
            } : null}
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

      {createPortal(
        <AnimatePresence>
          {showBuildDetails && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm border-0 m-0">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-slate-900 w-full max-w-md rounded-3xl border border-slate-700 overflow-hidden shadow-2xl relative z-10"
              >
                <div className="p-6 border-b border-slate-800 flex justify-between items-center">
                  <h3 className="text-xl font-bold text-white flex items-center gap-2">
                    <BarChart3 className="text-indigo-400" />
                    Reward Breakdown
                  </h3>
                  <button 
                    onClick={() => setShowBuildDetails(false)}
                    className="p-2 text-slate-400 hover:text-white rounded-full hover:bg-slate-800 transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>
                <div className="p-6 space-y-6 max-h-[60vh] overflow-y-auto custom-scrollbar">
                  <div className="space-y-3">
                    {nextSessionStats.breakdown.map((item: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-slate-800/50 rounded-xl border border-slate-700/50">
                        <span className="text-sm font-medium text-slate-300">{item.source}</span>
                        <div className="flex items-center gap-3">
                          {item.xpEffect && (
                            <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                              <Zap size={12} /> {item.xpEffect}
                            </span>
                          )}
                          {item.coinEffect && (
                            <span className="text-xs font-bold text-amber-400 flex items-center gap-1">
                              <Coins size={12} /> {item.coinEffect}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  
                  <div className="pt-4 border-t border-slate-800 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-bold text-slate-400">Total Expected XP</span>
                      <span className="text-lg font-black text-emerald-400">+{nextSessionStats.xp}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-bold text-slate-400">Total Expected Gold</span>
                      <span className="text-lg font-black text-amber-400">
                        +{nextSessionStats.minCoins === nextSessionStats.maxCoins 
                          ? nextSessionStats.minCoins 
                          : `${nextSessionStats.minCoins}-${nextSessionStats.maxCoins}`}
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
      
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
    <ManageLocationsModal
      isOpen={showManageLocations}
      onClose={() => setShowManageLocations(false)}
      state={state}
      setState={setState}
      syncToCloud={syncToCloud}
    />
  </>
  );
};
