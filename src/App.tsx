import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Sword, 
  ShoppingBag, 
  BarChart3, 
  Timer as TimerIcon, 
  ChevronRight, 
  LayoutDashboard,
  Settings as SettingsIcon,
  Coins,
  Scroll,
  RefreshCw,
  Flame,
  Clock
} from 'lucide-react';
import { AppIcon } from './components/icons/AppIcon';
import { LedgerView } from './components/ledger/LedgerView';
import { HeaderTimerBar } from './components/ledger/HeaderTimerBar';
import {
  buildPointIso,
  generateLedgerId,
  getActiveLedgerCategories,
  getSettlementDayStartHour,
  insertPointEntry,
  LEDGER_CAT_IDS,
  resolveTagAndCategoryFromDungeon,
  sortLedgerEntries,
} from './lib/ledgerUtils';
import { DailySummaryView } from './components/record/DailySummaryView';
import { StartOfDayView } from './components/dashboard/StartOfDayView';
import { CoinRain } from './components/dashboard/CoinRain';
import { DashboardView } from './components/dashboard/DashboardView';
import { ExploreView } from './components/expedition/ExploreView';
import { WorkstationStatusChip } from './components/workstation/WorkstationStatusChip';
import { DungeonsView } from './components/dungeons/DungeonsView';
import { ShopView } from './components/shop/ShopView';
import { JournalView } from './components/journal/JournalView';
import { StatsView } from './components/record/StatsView';
import { SettingsView } from './components/settings/SettingsView';
import { ProfileModal } from './components/settings/ProfileModal';
import { StreakRecordModal } from './components/record/StreakRecordModal';
import { GuideBookModal } from './components/modals/GuideModals';
import { LevelUpModal } from './components/modals/LevelUpModal';
import { RewardCompletionModal } from './components/modals/RewardCompletionModal';
import { GachaResultModal } from './components/shop/GachaResultModal';
import { useGameState } from './hooks/useGameState';
import { useCloudSync } from './hooks/useCloudSync';
import { useAuth } from './hooks/useAuth';
import { useWorkstation } from './hooks/useWorkstation';
import { triggerSimpleConfetti } from './lib/effects';
import { cn, getXPForLevel, getSettlementDay, getTitleForLevel, getDungeonProgress, recomputeDungeonCompletion, getSessionUnitMinutes, shouldRoutineReset, isDungeonRoutinePaused, getDescendantDungeonIds } from './lib/utils';
import { playSound } from './lib/sound';
import { getSessionRateAmount } from './lib/rewardLogic';
import { getTierTargetMinutes } from './lib/expeditionPlan';
import { Dungeon, MajorDungeon, DungeonReward, AppState, ActiveWorkstationSession } from './types';
import { CloudSyncModal } from './components/settings/CloudSyncModal';
import { ScholarPassportModal } from './components/settings/ScholarPassportModal';
import { SplashScreen } from './components/common/SplashScreen';
import { CompactTimer } from './components/dashboard/CompactTimer';
import { PipDutyRail } from './components/workstation/PipDutyRail';
import { UpdateChecker } from './components/common/UpdateChecker';
import { useHistoryRoute } from './hooks/useHistoryRoute';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { useTimerStore } from './hooks/useTimerStore';
import { resolveAutoSyncMode } from './utils/syncMode';
import { renderAvatar } from './components/guild/TeamModule';
import { WorkstationTimeoutModal, WorkstationTimeoutInfo } from './components/modals/WorkstationTimeoutModal';
import {
  evaluateForgottenWorkstationCheckout,
  getEffectiveDungeonLocation,
  getMaxWorkstationSessionMinutes,
  getWorkstationLocations,
} from './lib/workstationUtils';
import { parseISO, isValid } from 'date-fns';

const isTalentLevel = (lvl: number) => {
  if (lvl <= 4) return true;
  if (lvl <= 16) return (lvl - 4) % 2 === 0;
  if (lvl <= 43) return (lvl - 16) % 3 === 0;
  return (lvl - 43) % 5 === 0;
};

const getNextTalentLevel = (currentLvl: number, levelRewards?: any[]) => {
  let nextLvl = currentLvl + 1;
  while (true) {
    const customReward = levelRewards?.find(r => r.level === nextLvl);
    if (customReward) {
      const subRewards = customReward.rewards && customReward.rewards.length > 0
        ? customReward.rewards
        : [{ type: customReward.type, amount: customReward.amount }];
      const hasTalent = subRewards.some((sub: any) => sub.type === 'talentPoint');
      if (hasTalent) return nextLvl;
    } else {
      if (isTalentLevel(nextLvl)) return nextLvl;
    }
    nextLvl++;
    if (nextLvl > 1000) return nextLvl;
  }
};

/** Settings sub-pages live in the URL as /settings/<id>. */
const SETTINGS_SECTIONS = [
  'menu', 'general', 'cloud', 'timer', 'rewards', 'shop', 'gacha', 'dev',
  'levelRewards', 'about', 'level', 'merchant', 'calculator', 'sage', 'vault',
] as const;
type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

const readSettingsSectionFromUrl = (): SettingsSection => {
  const segments = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/');
  if (segments[0] !== 'settings' || !segments[1]) return 'menu';
  return (SETTINGS_SECTIONS as readonly string[]).includes(segments[1])
    ? (segments[1] as SettingsSection)
    : 'menu';
};

/** Settlement day on which the archive comparison was last offered. */
const ARCHIVE_PROMPT_DAY_KEY = 'scholars_dungeon_archive_prompt_day';

/** How long the start-of-day gate waits for the silent startup sync check. */
const START_OF_DAY_SYNC_WAIT_MS = 5000;

function App() {
  const [appReady, setAppReady] = useState(false);
  // Flips once the start-of-day gate has waited long enough for the silent
  // startup check. A refused or hanging request must not hold the page back.
  const [startOfDaySyncWaitElapsed, setStartOfDaySyncWaitElapsed] = useState(false);
  const [activeTab, setActiveTab] = useHistoryRoute(
    ['dashboard', 'explore', 'ledger', 'dungeons', 'shop', 'stats', 'journal', 'settings', 'vault', 'start-of-day', 'end-of-day'],
    'dashboard'
  );
  const [pipWindow, setPipWindow] = useState<Window | null>(null);

  useEffect(() => {
    const handleNavToExplore = () => {
      setActiveTab('explore');
    };
    window.addEventListener('nav-to-explore', handleNavToExplore);
    return () => window.removeEventListener('nav-to-explore', handleNavToExplore);
  }, []);

  // Sub-page is part of the URL so a refresh (or a shared link) reopens the
  // same compartment instead of dropping back to the menu.
  const [activeSettingsSection, setActiveSettingsSectionState] =
    useState<SettingsSection>(readSettingsSectionFromUrl);

  const setActiveSettingsSection = useCallback((section: string) => {
    const next = (SETTINGS_SECTIONS as readonly string[]).includes(section)
      ? (section as SettingsSection)
      : 'menu';
    setActiveSettingsSectionState(next);
    const target = next === 'menu' ? '/settings' : `/settings/${next}`;
    if (window.location.pathname !== target) {
      window.history.pushState(null, '', target);
    }
  }, []);

  // Vault used to be a top-level tab. Keep old /vault links (and the in-app
  // shortcuts that still call setActiveTab('vault')) working by forwarding them
  // to Settings → Reward Vault.
  useEffect(() => {
    if (activeTab !== 'vault') return;
    setActiveTab('settings');
    setActiveSettingsSection('vault');
  }, [activeTab, setActiveTab, setActiveSettingsSection]);

  // Browser back / forward has to restore the sub-page too.
  useEffect(() => {
    const onPop = () => {
      const first = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0];
      if (first === 'settings') {
        setActiveSettingsSectionState(readSettingsSectionFromUrl());
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const canPip = 'documentPictureInPicture' in window && window.self === window.top;
  const isPWA = window.matchMedia('(display-mode: standalone)').matches;
  const isDesktop = !('ontouchstart' in window);

  // Timer States
  const [focusDuration, setFocusDuration] = useState(() => parseInt(localStorage.getItem('timer_focusDuration') || '25', 10));
  const [restDuration, setRestDuration] = useState(() => parseInt(localStorage.getItem('timer_restDuration') || '5', 10));
  const [enableRest, setEnableRest] = useState(() => localStorage.getItem('timer_enableRest') === 'true');
  const [isLooping, setIsLooping] = useState(() => localStorage.getItem('timer_isLooping') === 'true');
  const [isResting, setIsResting] = useState(() => localStorage.getItem('timer_isResting') === 'true');
  const [duration, setDuration] = useState(() => {
    const saved = localStorage.getItem('timer_duration');
    return saved ? parseInt(saved, 10) : 25;
  });
  const [isTimerActive, setIsTimerActive] = useState(() => localStorage.getItem('timer_isActive') === 'true');
  const [timerEndTime, setTimerEndTime] = useState<number | null>(() => {
    const saved = localStorage.getItem('timer_endTime');
    return saved ? parseInt(saved, 10) : null;
  });

  const [pipVictorySummary, setPipVictorySummary] = useState<{ xp: number, coins: number, ts: number } | null>(null);

  const [loopTarget, setLoopTarget] = useState(() => parseInt(localStorage.getItem('timer_loopTarget') || '0', 10));
  const [loopCount, setLoopCount] = useState(() => parseInt(localStorage.getItem('timer_loopCount') || '0', 10));

  const [timerPresets, setTimerPresets] = useState<{focus: number, rest: number}[]>(() => {
    const saved = localStorage.getItem('timer_presets');
    if (!saved) return [{focus: 25, rest: 5}, {focus: 50, rest: 10}];
    try {
      return JSON.parse(saved);
    } catch (e) {
      console.error('Failed to parse timer presets:', e);
      return [{focus: 25, rest: 5}, {focus: 50, rest: 10}];
    }
  });

  // Timer Sync
  useEffect(() => {
    localStorage.setItem('timer_focusDuration', focusDuration.toString());
    localStorage.setItem('timer_restDuration', restDuration.toString());
    localStorage.setItem('timer_enableRest', enableRest.toString());
    localStorage.setItem('timer_isLooping', isLooping.toString());
    localStorage.setItem('timer_loopTarget', loopTarget.toString());
    localStorage.setItem('timer_loopCount', loopCount.toString());
    localStorage.setItem('timer_isResting', isResting.toString());
    localStorage.setItem('timer_duration', duration.toString());
    localStorage.setItem('timer_isActive', isTimerActive.toString());
    if (timerEndTime) {
      localStorage.setItem('timer_endTime', timerEndTime.toString());
    } else {
      localStorage.removeItem('timer_endTime');
    }
    localStorage.setItem('timer_presets', JSON.stringify(timerPresets));
  }, [focusDuration, restDuration, enableRest, isLooping, loopTarget, loopCount, isResting, duration, isTimerActive, timerEndTime, timerPresets]);

  const addTimerPreset = (focus: number, rest: number) => {
    if (!timerPresets.find(p => p.focus === focus && p.rest === rest)) {
      setTimerPresets(prev => [...prev, { focus, rest }]);
    }
  };

  const removeTimerPreset = (focus: number, rest: number) => {
    setTimerPresets(prev => prev.filter(p => !(p.focus === focus && p.rest === rest)));
  };

  const applyTimerPreset = (focus: number, rest: number) => {
    setFocusDuration(focus);
    setRestDuration(rest);
    setIsResting(false);
    setDuration(focus);
    useTimerStore.getState().setTimeLeft(focus * 60);
    useTimerStore.getState().setRunStartTime(null);
    useTimerStore.getState().setPausedAt(null);
    setIsTimerActive(false);
    setTimerEndTime(null);
  };

  const togglePip = async () => {
    if (pipWindow) {
      pipWindow.close();
      setPipWindow(null);
      return;
    }

    if ('documentPictureInPicture' in window) {
      try {
        // @ts-ignore
        const pip = await window.documentPictureInPicture.requestWindow({
          width: 220,
          height: 300,
        });

        const copyStyles = () => {
          [...document.styleSheets].forEach((styleSheet) => {
            try {
              const cssRules = [...styleSheet.cssRules].map((rule) => rule.cssText).join("");
              const style = document.createElement("style");
              style.textContent = cssRules;
              pip.document.head.appendChild(style);
            } catch (e) {
              const link = document.createElement("link");
              if (styleSheet.href) {
                link.rel = "stylesheet";
                link.href = styleSheet.href;
                pip.document.head.appendChild(link);
              }
            }
          });
        };

        copyStyles();
        pip.document.body.style.backgroundColor = 'var(--color-slate-950, #020617)';
        pip.document.body.style.margin = '0';
        pip.document.body.style.overflow = 'hidden';
        if (document.documentElement.hasAttribute('data-theme')) {
          pip.document.documentElement.setAttribute('data-theme', document.documentElement.getAttribute('data-theme')!);
        }

        pip.addEventListener("pagehide", () => {
             setPipWindow(null);
        });
        setPipWindow(pip);
      } catch (err) {
        console.error('Failed to enter PiP mode:', err);
      }
    }
  };

  const handleTimerCustomChange = (focus: number, rest: number) => {
    const safeFocus = Math.max(1, focus);
    const safeRest = Math.max(1, rest);
    setFocusDuration(safeFocus);
    setRestDuration(safeRest);
    if (!isTimerActive) {
      useTimerStore.getState().setRunStartTime(null);
      useTimerStore.getState().setPausedAt(null);
      if (isResting) {
        setDuration(safeRest);
        useTimerStore.getState().setTimeLeft(safeRest * 60);
      } else {
        setDuration(safeFocus);
        useTimerStore.getState().setTimeLeft(safeFocus * 60);
      }
    }
  };
  const [isAddingMajor, setIsAddingMajor] = useState(false);
  const [isDungeonEditMode, setIsDungeonEditMode] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showTopStreakModal, setShowTopStreakModal] = useState(false);
  const [showXpTooltip, setShowXpTooltip] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    return localStorage.getItem('sidebar_collapsed') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('sidebar_collapsed', isSidebarCollapsed.toString());
  }, [isSidebarCollapsed]);
  const [_isActiveTalentsCollapsed, _setIsActiveTalentsCollapsed] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState('User');
  const [drawResult, setDrawResult] = useState<{item: string, rarity: string, poolType: 'gacha' | 'ichiban', color?: string}[] | null>(null);
  const [showCoinRain, setShowCoinRain] = useState(false);
  const [showBuildDetails, setShowBuildDetails] = useState(false);
  const [showLevelUp, setShowLevelUp] = useState<number[] | null>(null);
  const [showGuideBook, setShowGuideBook] = useState(false);
  const [guideInitialPage, setGuideInitialPage] = useState(0);
  const [journalInitialDate, setJournalInitialDate] = useState<Date | undefined>(undefined);
  const [journalReturnTab, setJournalReturnTab] = useState<string>('stats');

  // Start of the Day and End of the Day are pages, like the journal: they own a
  // URL, they replace the tab instead of covering it, and each remembers where
  // it was opened from so Back / Save lands there rather than on the dashboard.
  const [startOfDayInitialDate, setStartOfDayInitialDate] = useState<string | undefined>(undefined);
  // Where each page goes when it closes, kept in refs so the open/close helpers
  // stay referentially stable. They must: the start-of-day auto-prompt effect
  // lists them as dependencies, and an unstable helper would re-run it the
  // moment you closed the page and bounce you straight back into it.
  const activeTabRef = React.useRef(activeTab);
  activeTabRef.current = activeTab;
  const startOfDayReturnRef = React.useRef<string>('dashboard');
  const endOfDayReturnRef = React.useRef<string>('dashboard');

  const handleOpenJournalPage = useCallback((dateStr?: string, returnTab?: string) => {
    if (dateStr) {
      const parsed = parseISO(dateStr);
      if (isValid(parsed)) {
        setJournalInitialDate(parsed);
      }
    } else {
      setJournalInitialDate(undefined);
    }
    setJournalReturnTab(returnTab ?? (activeTab === 'journal' ? 'stats' : activeTab));
    setActiveTab('journal');
  }, [activeTab, setActiveTab]);

  const openStartOfDayPage = useCallback((val?: string | boolean) => {
    const from = activeTabRef.current;
    startOfDayReturnRef.current = from === 'start-of-day' ? 'dashboard' : from;
    setStartOfDayInitialDate(typeof val === 'string' ? val : undefined);
    setActiveTab('start-of-day');
  }, [setActiveTab]);

  const closeStartOfDayPage = useCallback(() => {
    setActiveTab(startOfDayReturnRef.current || 'dashboard');
  }, [setActiveTab]);

  const openEndOfDayPage = useCallback(() => {
    const from = activeTabRef.current;
    endOfDayReturnRef.current = from === 'end-of-day' ? 'dashboard' : from;
    setActiveTab('end-of-day');
  }, [setActiveTab]);

  const closeEndOfDayPage = useCallback(() => {
    setActiveTab(endOfDayReturnRef.current || 'dashboard');
  }, [setActiveTab]);
  const [showCloudSync, setShowCloudSync] = useState(false);
  const [passportInitialTab, setPassportInitialTab] = useState<'login' | 'register'>('login');
  const [passportPromptMessage, setPassportPromptMessage] = useState<string | null>(null);
  const [showLegacyCloudModal, setShowLegacyCloudModal] = useState(false);
  const [isFullscreenExplore, setIsFullscreenExplore] = useState(false);

  // Global timer check to pop to explore tab and fullscreen when timer completes
  useEffect(() => {
    let interval: any = null;
    if (isTimerActive && timerEndTime) {
      interval = setInterval(() => {
        if (Date.now() >= timerEndTime) {
          if (activeTab !== 'explore') {
            setActiveTab('explore');
          }
          if (!isFullscreenExplore && !isResting) {
            setIsFullscreenExplore(true);
          }
        }
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerActive, timerEndTime, activeTab, isFullscreenExplore, isResting]);

  const [isArchiveView, setIsArchiveView] = useState(false);
  
  const { 
    state, 
    dungeons, 
    setDungeons, 
    majorDungeons,
    setMajorDungeons,
    addXP,
    toggleRewardRedeemed,
    consumeInventoryItem,
    completeSession, 
    drawGacha,
    resetIchibanPool,
    setState,
    reorderMajorDungeon,
    reorderSubDungeon,
    moveDungeonItem,
    finalizeMajorDungeon: finalizeMajorDungeonBase,
    updateSession,
    deleteSession,
    saveDailyLog,
    purchaseShopItem,
    forceCompleteSubDungeon,
    undoDungeonDrag,
    saveDungeonHistory,
    dungeonHistory,
    bulkCreateSessions,
    bulkDeleteSessions,
    bulkUpdateSessions,
    repairStreak,
    selectReward,
    resetLootPool,
    setActivePool,
    getNow
  } = useGameState();

  const {
    authLoading,
    authError,
    setAuthError,
    register,
    login,
    logout
  } = useAuth({
    state,
    onUpdateState: (updates) =>
      setState((prev) => {
        const resolved = typeof updates === 'function' ? updates(prev) : updates;
        return { ...prev, ...resolved };
      })
  });

  const {
    isSyncing,
    isVerifying,
    syncError,
    syncCheckResult,
    syncToCloud: baseSyncToCloud,
    resolveConflict,
    fetchFromCloud,
    unbindFromCloud,
    deleteCloudData,
    setSyncCheckResult,
    setSyncError,
    logSyncEvent,
    checkCloudSync,
    setIsSyncing,
    setIsVerifying,
    isInitialSyncCheckDone
  } = useCloudSync(state, setState, setDungeons, setMajorDungeons);

  const [hasUnreadFellowship, setHasUnreadFellowship] = useState(false);
  const [hasUnsyncedChanges, setHasUnsyncedChanges] = useState(() => {
    return localStorage.getItem('scholars_dungeon_unsynced') === 'true';
  });

  // Resolved once per render: an unset preference must behave like the default
  // auto-sync mode instead of falling through every branch of the sync loops.
  const autoSyncMode = resolveAutoSyncMode(state);

  const localDirtyAtRef = React.useRef<number>(0);

  const syncToCloud = useCallback((forceOverwrite = false, specificState?: AppState, syncMethod: any = 'Manual', options?: any) => {
    return baseSyncToCloud(forceOverwrite, specificState, syncMethod, {
      ...options,
      onSuccess: () => {
        setHasUnsyncedChanges(false);
        localDirtyAtRef.current = 0;
        options?.onSuccess?.();
      }
    });
  }, [baseSyncToCloud]);
  
  const lastTeamDataRef = useRef(state.lastTeamData);
  useEffect(() => {
    lastTeamDataRef.current = state.lastTeamData;
  }, [state.lastTeamData]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    // One guild's members, chat and applicants are behind a session now, so a
    // signed-out visitor has nothing to poll for.
    if (state.teamId && state.account?.token && activeTab !== 'dashboard') {
      const checkTeam = async () => {
        try {
          const res = await fetch(`/api/teams?id=${state.teamId}`, {
            headers: {
              ...(state.account?.token ? { Authorization: `Bearer ${state.account.token}` } : {}),
              'x-user-name': encodeURIComponent(state.userName || 'Scholar'),
              'x-user-level': (state.level || 1).toString(),
              'x-user-avatar': state.userAvatar || '🎓',
              'x-user-bio': encodeURIComponent(state.userBio || ''),
              'x-user-title': encodeURIComponent(state.userTitle || getTitleForLevel(state.level || 1)),
              'x-user-unique-id': state.userUniqueId || ''
            }
          });
          if (res.ok) {
            const data = await res.json();
            if (data.team) {
              const lastData = lastTeamDataRef.current;
              const prevApplicants = lastData?.team?.applicants?.length || 0;
              const newApplicants = data.team.applicants?.length || 0;
              const prevMessages = lastData?.messages?.length || 0;
              const newMessages = data.messages?.length || 0;
              
              if (newApplicants > prevApplicants || newMessages > prevMessages) {
                setHasUnreadFellowship(true);
              }
            }
          }
        } catch (e) {}
      };
      // Only the visible tab needs a badge refreshed; a hidden one can wait.
      const startChecking = () => {
        if (interval) return;
        void checkTeam();
        interval = setInterval(() => { void checkTeam(); }, 60000);
      };
      const stopChecking = () => {
        if (interval) {
          clearInterval(interval);
          interval = null;
        }
      };
      const onVisibility = () => {
        if (document.visibilityState === 'visible') startChecking();
        else stopChecking();
      };

      onVisibility();
      document.addEventListener('visibilitychange', onVisibility);
      return () => {
        document.removeEventListener('visibilitychange', onVisibility);
        stopChecking();
      };
    } else if (activeTab === 'dashboard') {
      setHasUnreadFellowship(false);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [state.teamId, activeTab, state.account?.token, state.userName]);

  // Workstation Active Session Auto-Cutoff Limit Check & State
  const [workstationTimeoutInfo, setWorkstationTimeoutInfo] = useState<WorkstationTimeoutInfo | null>(null);
  const [showLocationCheckInPrompt, setShowLocationCheckInPrompt] = useState(false);
  const isHandlingWorkstationTimeoutRef = useRef(false);
  const timerRunStartTime = useTimerStore((s) => s.runStartTime);
  const prevTimerRunStartRef = useRef<number | null>(timerRunStartTime);

  const { punchIn, switchLocation, closeTimedOutSession, updateIntervalEndTime } = useWorkstation({
    state,
    setState,
    syncToCloud,
  });

  // When a brand-new focus timer starts:
  // - If the selected task (or its parent) has a bound defaultLocation, auto-start/switch top-bar check-in.
  // - Otherwise, if not checked in yet, pop open the top-bar Check-in Location prompt.
  useEffect(() => {
    if (timerRunStartTime === null) {
      prevTimerRunStartRef.current = null;
      setShowLocationCheckInPrompt(false);
      return;
    }

    if (!isTimerActive || isResting) return;
    if (prevTimerRunStartRef.current === timerRunStartTime) return;
    prevTimerRunStartRef.current = timerRunStartTime;

    const boundLocation = getEffectiveDungeonLocation(state.currentDungeonId, dungeons, majorDungeons);
    if (boundLocation) {
      setShowLocationCheckInPrompt(false);
      if (!state.activeWorkstationSession) {
        punchIn({
          location: boundLocation,
          startTime: new Date(timerRunStartTime),
          autoSnap: false,
        });
      } else if (state.activeWorkstationSession.location !== boundLocation) {
        switchLocation(boundLocation);
      }
    } else if (!state.activeWorkstationSession) {
      setShowLocationCheckInPrompt(true);
    }
  }, [
    timerRunStartTime,
    isTimerActive,
    isResting,
    state.currentDungeonId,
    state.activeWorkstationSession,
    dungeons,
    majorDungeons,
    punchIn,
    switchLocation,
  ]);

  // Dismiss check-in prompt automatically once user checks in anywhere
  useEffect(() => {
    if (state.activeWorkstationSession && showLocationCheckInPrompt) {
      setShowLocationCheckInPrompt(false);
    }
  }, [state.activeWorkstationSession, showLocationCheckInPrompt]);

  useEffect(() => {
    const active = state.activeWorkstationSession;
    if (!active || !active.startTime) return;

    const maxSessionMins = getMaxWorkstationSessionMinutes(state);
    const defaultLoc = getWorkstationLocations(state)[0] || 'Home';

    const checkWorkstationTimeout = () => {
      if (isHandlingWorkstationTimeoutRef.current) return;
      const decision = evaluateForgottenWorkstationCheckout({
        activeSession: active,
        history: state.history || [],
        isTimerRunning: isTimerActive && !isResting,
        now: new Date(),
        maxSessionMinutes: maxSessionMins,
        timeSettings: state.timeSettings,
      });

      if (decision) {
        isHandlingWorkstationTimeoutRef.current = true;

        const completed = closeTimedOutSession(defaultLoc, {
          endTime: decision.endTime,
          durationMinutes: decision.durationMinutes,
        });

        if (!completed) {
          isHandlingWorkstationTimeoutRef.current = false;
          return;
        }

        setWorkstationTimeoutInfo({
          id: completed.id,
          dateStr: completed.date,
          location: completed.location || defaultLoc,
          startTime: completed.startTime,
          endTime: completed.endTime,
          durationMinutes: completed.durationMinutes,
          note: completed.note,
          snappedToLastSession: decision.snappedToLastSession,
          reason: decision.reason,
        });

        setTimeout(() => {
          isHandlingWorkstationTimeoutRef.current = false;
        }, 1200);
      }
    };

    checkWorkstationTimeout();
    const interval = setInterval(checkWorkstationTimeout, 5000);
    return () => clearInterval(interval);
  }, [
    state.activeWorkstationSession,
    state.history,
    state.timeSettings,
    state.workstationMaxSessionMinutes,
    state.workstationLocations,
    isTimerActive,
    isResting,
    closeTimedOutSession,
  ]);

  const handleContinueWorkstationSession = (location: string, note?: string) => {
    const startISO = new Date().toISOString();
    const resolvedLoc = location || getWorkstationLocations(state)[0] || 'Home';
    const newSession: ActiveWorkstationSession = {
      id: `ws_${Date.now()}`,
      startTime: startISO,
      location: resolvedLoc,
      note: note || undefined
    };

    setState(prev => {
      const next: AppState = {
        ...prev,
        activeWorkstationSession: newSession,
        lastSessionLocation: resolvedLoc,
        lastSessionLocationAt: startISO,
      };
      if (syncToCloud) setTimeout(() => syncToCloud(false, next, 'Immediate'), 50);
      return next;
    });

    setWorkstationTimeoutInfo(null);
    playSound('click');
  };

  const handleDismissWorkstationTimeout = () => {
    setWorkstationTimeoutInfo(null);
    playSound('click');
  };

  /**
   * Guards the archive comparison so it is offered once per launch, and at most
   * once per settlement day.
   *
   * The day marker is what actually stops the loop: this prompt returns before
   * Start of the Day runs, and `lastStartOfDayPrompt` is only written when the
   * user saves that page — so a single stale unsynced flag made the comparison
   * reappear on every launch, every day, with no way to opt out.
   */
  const archivePromptOfferedRef = React.useRef(false);

  useEffect(() => {
    if (!appReady || isInitialSyncCheckDone) return;
    const timer = setTimeout(() => setStartOfDaySyncWaitElapsed(true), START_OF_DAY_SYNC_WAIT_MS);
    return () => clearTimeout(timer);
  }, [appReady, isInitialSyncCheckDone]);

  // Auto show start of day modal
  useEffect(() => {
    if (!appReady) return;
    if (!state.enableStartOfDayPrompt) return;

    let now = new Date();
    if (state.timezone) {
      try {
        const str = now.toLocaleString('en-US', { timeZone: state.timezone });
        now = new Date(str);
      } catch (e) {}
    }
    const todayStr = getSettlementDay(now, state.timeSettings);
    const dueToday = !state.lastStartOfDayPrompt || state.lastStartOfDayPrompt !== todayStr;
    if (!dueToday) return;

    // Archive comparison comes first: if this device has changes the cloud has
    // not seen, let the user reconcile before the day starts.
    const syncConfigured =
      !!state.account?.token ||
      !!state.secretCode ||
      state.syncProvider === 'WebDAV' ||
      state.syncProvider === 'Google Drive';

    if (syncConfigured) {
      // Wait for the silent startup check so any real cross-device conflict can
      // surface first instead of racing Start of the Day.
      if (!isInitialSyncCheckDone && !startOfDaySyncWaitElapsed) return;

      // If checkCloudSync detected a real conflict (SyncDiffModal is open), hold
      // off on Start of the Day until the user resolves it.
      if (syncCheckResult) return;

      // Only open ScholarPassportModal when auto-sync is explicitly 'manual'.
      // In 'debounce' or 'interval' mode, morning daily/routine settlements mark
      // hasUnsyncedChanges = true immediately and upload silently in the background.
      if (autoSyncMode === 'manual' && hasUnsyncedChanges && !archivePromptOfferedRef.current) {
        if (localStorage.getItem(ARCHIVE_PROMPT_DAY_KEY) !== todayStr) {
          archivePromptOfferedRef.current = true;
          localStorage.setItem(ARCHIVE_PROMPT_DAY_KEY, todayStr);
          setShowCloudSync(true);
          return;
        }
      }
    }

    openStartOfDayPage();
  }, [
    openStartOfDayPage,
    state.lastStartOfDayPrompt,
    state.enableStartOfDayPrompt,
    state.timezone,
    state.timeSettings,
    appReady,
    state.account?.token,
    state.secretCode,
    state.syncProvider,
    autoSyncMode,
    hasUnsyncedChanges,
    isInitialSyncCheckDone,
    startOfDaySyncWaitElapsed,
    syncCheckResult,
    showCloudSync,
  ]);

  React.useEffect(() => {
    localStorage.setItem('scholars_dungeon_unsynced', hasUnsyncedChanges.toString());
  }, [hasUnsyncedChanges]);

  const isInitialMount = React.useRef(true);
  const syncTimeoutRef = React.useRef<any>(null);
  const lastSyncTimeRef = React.useRef<number>(Date.now());
  const prevSyncDataRef = React.useRef<string>("");

  React.useEffect(() => {
    const stripVolatile = (s: typeof state) => {
      // Model keys are stripped for the same reason the session token is: they
      // are credentials for an outside account and never get uploaded, so a
      // change to one must not read as "the save is out of date".
      const { lastUpdated, syncHistory, pushSubscription, account, sageApiKey, sageModels, ...rest } = s as any;
      return rest;
    };
    
    const currentData = JSON.stringify({
      state: stripVolatile(state),
      dungeons,
      majorDungeons
    });

    if (isInitialMount.current) {
      isInitialMount.current = false;
      prevSyncDataRef.current = currentData;
      return;
    }

    if (prevSyncDataRef.current !== currentData) {
      prevSyncDataRef.current = currentData;
      localDirtyAtRef.current = Date.now();
      
      setHasUnsyncedChanges(true);

      const isCloudSyncConfigured = !!state.account?.token || !!state.secretCode || state.syncProvider === 'WebDAV' || state.syncProvider === 'Google Drive';

      if (!isCloudSyncConfigured || autoSyncMode === 'manual' || !isInitialSyncCheckDone) {
        return; // Don't auto-upload yet, but dirty state is saved
      }

      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
      }

      const syncOptions = { 
        localDirtyAt: localDirtyAtRef.current,
        onSuccess: () => {
          setHasUnsyncedChanges(false);
          localDirtyAtRef.current = 0;
        }
      };

      if (autoSyncMode === 'debounce') {
        const delay = (state.autoSyncDebounceSeconds || 10) * 1000;
        syncTimeoutRef.current = setTimeout(() => {
          syncToCloud(false, undefined, 'Immediate', syncOptions);
          lastSyncTimeRef.current = Date.now();
        }, delay);
      } else if (autoSyncMode === 'interval') {
        const interval = (state.autoSyncIntervalMinutes || 1) * 60 * 1000;
        const timeSinceLastSync = Date.now() - lastSyncTimeRef.current;
        const timeToNextSync = Math.max(0, interval - timeSinceLastSync);
        
        syncTimeoutRef.current = setTimeout(() => {
          syncToCloud(false, undefined, 'Interval polling', syncOptions);
          lastSyncTimeRef.current = Date.now();
        }, timeToNextSync);
      }
    }
  }, [state, dungeons, majorDungeons, syncToCloud, isInitialSyncCheckDone]);

  // If initial check completes and we have unsynced changes, run auto-sync
  React.useEffect(() => {
    const isCloudSyncConfigured = !!state.account?.token || !!state.secretCode || state.syncProvider === 'WebDAV' || state.syncProvider === 'Google Drive';
    if (!isCloudSyncConfigured || !isInitialSyncCheckDone || !hasUnsyncedChanges || autoSyncMode === 'manual') {
      return;
    }

    if (syncTimeoutRef.current) {
      return; // Already scheduled by data change effect
    }

    const syncOptions = { 
      localDirtyAt: localDirtyAtRef.current,
      onSuccess: () => {
        setHasUnsyncedChanges(false);
        localDirtyAtRef.current = 0;
      }
    };

    if (autoSyncMode === 'debounce') {
      const delay = (state.autoSyncDebounceSeconds || 10) * 1000;
      syncTimeoutRef.current = setTimeout(() => {
        syncToCloud(false, undefined, 'Immediate', syncOptions);
        lastSyncTimeRef.current = Date.now();
      }, delay);
    } else if (autoSyncMode === 'interval') {
      const interval = (state.autoSyncIntervalMinutes || 1) * 60 * 1000;
      const timeSinceLastSync = Date.now() - lastSyncTimeRef.current;
      const timeToNextSync = Math.max(0, interval - timeSinceLastSync);
      
      syncTimeoutRef.current = setTimeout(() => {
        syncToCloud(false, undefined, 'Interval polling', syncOptions);
        lastSyncTimeRef.current = Date.now();
      }, timeToNextSync);
    }
  }, [isInitialSyncCheckDone]);

  React.useEffect(() => {
    const isCloudSyncConfigured = !!state.account?.token || !!state.secretCode || state.syncProvider === 'WebDAV' || state.syncProvider === 'Google Drive';

    const handleVisibilityChange = () => {
      if (document.hidden && hasUnsyncedChanges && isCloudSyncConfigured && autoSyncMode !== 'manual') {
        if (isInitialSyncCheckDone) {
          syncToCloud(false, undefined, 'Visibility API Active', { 
            localDirtyAt: localDirtyAtRef.current,
            onSuccess: () => {
              setHasUnsyncedChanges(false);
              localDirtyAtRef.current = 0;
            }
          });
        }
      } else if (!document.hidden) {
        // Silent check on return to the page (only if no local unsynced edits are pending)
        if (isCloudSyncConfigured && !hasUnsyncedChanges) {
          if (isInitialSyncCheckDone) {
            checkCloudSync(false, false);
          } else {
            checkCloudSync(false, true);
          }
        }
      }
    };

    const handleBeforeUnload = () => {
      if (hasUnsyncedChanges && isCloudSyncConfigured && autoSyncMode !== 'manual') {
        if (isInitialSyncCheckDone) {
          syncToCloud(false, undefined, 'Visibility API Active', { 
            localDirtyAt: localDirtyAtRef.current,
            onSuccess: () => {
              setHasUnsyncedChanges(false);
              localDirtyAtRef.current = 0;
            }
          });
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsyncedChanges, state.account?.token, state.secretCode, state.syncProvider, syncToCloud, isInitialSyncCheckDone, checkCloudSync, autoSyncMode]);

  React.useEffect(() => {
    const activeTheme = state.theme || 'daylight';
    document.documentElement.setAttribute('data-theme', activeTheme);
    if (pipWindow) {
      pipWindow.document.documentElement.setAttribute('data-theme', activeTheme);
    }
    
    // Dynamically update theme-color meta tag for PWA status bar with raw HEX colors (iOS parses rgb poorly)
    setTimeout(() => {
      const themeColors: Record<string, string> = {
        night: '#020617',
        forest: '#022c22',
        ocean: '#083344',
        daylight: '#f8fafc',
        warm: '#fffbeb',
        candy: '#fdf2f8',
      };
      const hexColor = themeColors[activeTheme] || '#020617';
      
      let metaThemeColor = document.querySelector('meta[name="theme-color"]');
      if (!metaThemeColor) {
        metaThemeColor = document.createElement('meta');
        metaThemeColor.setAttribute('name', 'theme-color');
        document.head.appendChild(metaThemeColor);
      }
      metaThemeColor.setAttribute('content', hexColor);
    }, 50);
  }, [state.theme, pipWindow]);

  React.useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreenExplore(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const [prevLevel, setPrevLevel] = useState(state.level);
  const [isSyncingPush, setIsSyncingPush] = useState(false);
  const wasSyncingRef = React.useRef(false);

  // Track if we were recently syncing to handle React 18 state batching
  useEffect(() => {
    if (isSyncing) {
      wasSyncingRef.current = true;
    } else {
      const timer = setTimeout(() => {
        wasSyncingRef.current = false;
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [isSyncing]);

  // Sync prevLevel with state.level during synchronization to prevent level-up popups
  useEffect(() => {
    if (isSyncing) {
      setPrevLevel(state.level);
    }
  }, [isSyncing, state.level]);

  // Sync Push Subscription to server whenever the session or pushEnabled changes
  useEffect(() => {
    const syncPushSubscription = async () => {
      // Push reminders belong to an account: the server keys them by the
      // session, so there is nothing to sync until you have signed in.
      if (state.pushEnabled && state.account?.token && !isSyncingPush) {
        setIsSyncingPush(true);
        try {
          const registration = await navigator.serviceWorker.getRegistration();
          if (registration) {
            const subscription = await registration.pushManager.getSubscription();
            if (subscription) {
              if (import.meta.env.DEV) console.log('Push sync: Syncing subscription');
              const res = await fetch('/api/push/subscribe', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(state.account?.token ? { Authorization: `Bearer ${state.account.token}` } : {})
                },
                body: JSON.stringify({ subscription })
              });
              if (res.ok) {
                if (import.meta.env.DEV) console.log('Push sync: Success');
              } else {
                console.error('Push sync: Failed with status', res.status);
              }
            } else {
              console.warn('Push sync: No subscription found in browser even though pushEnabled is true. Auto-correcting state.');
              setState(prev => ({ ...prev, pushEnabled: false, pushSubscription: null }));
            }
          }
        } catch (error) {
          console.error('Push sync: Error', error);
        } finally {
          setIsSyncingPush(false);
        }
      }
    };

    if (appReady) {
      syncPushSubscription();
    }
  }, [state.pushEnabled, state.account?.token, appReady]);

  const handlePurchase = useCallback((itemId: string) => {
    if (import.meta.env.DEV) console.log('Purchasing item:', itemId);
    purchaseShopItem(itemId);
    triggerSimpleConfetti();
    playSound('reward', state.soundVolume, state.soundEnabled);
  }, [purchaseShopItem, state.soundVolume, state.soundEnabled]);

  React.useEffect(() => {
    if (state.level > prevLevel) {
      // If we are syncing or just finished syncing, just update the baseline without showing UI
      if (isSyncing || wasSyncingRef.current) {
        setPrevLevel(state.level);
        return;
      }
      const levelsGained = [];
      for (let l = prevLevel + 1; l <= state.level; l++) {
        levelsGained.push(l);
      }
      setShowLevelUp(levelsGained);
      triggerSimpleConfetti();
      playSound('levelUp', state.soundVolume, state.soundEnabled);
      setPrevLevel(state.level);
    }
  }, [state.level, prevLevel, state.soundVolume, state.soundEnabled, isSyncing]);

  const handleDraw = (poolId: string, amount: number) => {
    setDrawResult(null);
    setTimeout(() => {
      const results = drawGacha(poolId, amount);
      if (results && results.length > 0) {
        setDrawResult(results);
        triggerSimpleConfetti();
        playSound('gacha', state.soundVolume, state.soundEnabled);
      }
    }, 50);
  };

  const handleSaveProfile = () => {
    setState(prev => ({
      ...prev,
      userName: editName,
      userBio: editBio,
      userAvatar: editAvatar
    }));
    setIsEditingProfile(false);
  };


  const openProfile = () => {
    setEditName(state.userName || 'Scholar');
    setEditBio(state.userBio || 'Master of the Study Dungeon');
    setEditAvatar(state.userAvatar || 'User');
    setShowProfile(true);
    setIsEditingProfile(false);
  };

  const currentDungeon = useMemo(() => 
    dungeons.find(d => d.id === state.currentDungeonId),
    [dungeons, state.currentDungeonId]
  );

  // The header widget and the floating timer each used to do this arithmetic
  // themselves. Progress is minutes now, so there is one number to agree on.
  const currentDungeonProgress = useMemo(
    () => getDungeonProgress(currentDungeon, dungeons),
    [currentDungeon, dungeons]
  );

  /**
   * Preview of the next session's payout.
   *
   * Everything is per focused minute, so the numbers here are the session
   * length (the timer's current duration) times the configured rate. Inventory
   * buffs still multiply XP, because they are rewards rather than rules.
   */
  const nextSessionStats = useMemo(() => {
    const minutes = Math.max(1, focusDuration || 25);
    const xpCfg = {
      mode: state.xpPerMinuteMode,
      value: state.xpPerMinute ?? 1,
      min: state.xpPerMinuteMin ?? 1,
      max: state.xpPerMinuteMax ?? 3,
    };
    const coinCfg = {
      mode: state.coinPerMinuteMode,
      value: state.coinsPerFocusMinute ?? 1,
      min: state.coinPerMinuteMin ?? 1,
      max: state.coinPerMinuteMax ?? 3,
    };

    const xpBaseMin = getSessionRateAmount(minutes, { ...xpCfg, mode: 'fixed' }, 1);
    const xpBaseMax = xpCfg.mode === 'random' ? getSessionRateAmount(minutes, { ...xpCfg, value: xpCfg.max }, 3) : xpBaseMin;
    const coinBaseMin = getSessionRateAmount(minutes, { ...coinCfg, mode: 'fixed' }, 1);
    const coinBaseMax = coinCfg.mode === 'random' ? getSessionRateAmount(minutes, { ...coinCfg, value: coinCfg.max }, 3) : coinBaseMin;

    let xp = xpBaseMin;
    let minXP = xpBaseMin;
    let maxXP = xpBaseMax;
    let minCoins = coinBaseMin;
    let maxCoins = coinBaseMax;

    const breakdown: { source: string; xpEffect?: string; coinEffect?: string }[] = [];
    breakdown.push({
      source: `Base Reward (${minutes}m)`,
      xpEffect: minXP === maxXP ? `+${minXP}` : `+${minXP}-${maxXP}`,
      coinEffect: minCoins === maxCoins ? `+${minCoins}` : `+${minCoins}-${maxCoins}`
    });

    // Inventory
    (state.inventory || []).forEach(cardId => {
      const card = (state.rewardPool || []).find(c => c.id === cardId);
      if (card && card.type === 'item') {
        if (card.itemType === 'xp_bonus_percent') {
          xp *= (1 + (card.amount || 0) / 100);
          minXP *= (1 + (card.amount || 0) / 100);
          maxXP *= (1 + (card.amount || 0) / 100);
          breakdown.push({ source: `Card: ${card.name}`, xpEffect: `+${card.amount}%` });
        }
        if (card.itemType === 'double_xp') {
          xp *= 2;
          minXP *= 2;
          maxXP *= 2;
          breakdown.push({ source: `Card: ${card.name}`, xpEffect: 'x2' });
        }
      }
    });

    return { xp: Math.floor(xp), minCoins: Math.ceil(minCoins), maxCoins: Math.ceil(maxCoins), breakdown };
  }, [focusDuration, state.xpPerMinuteMode, state.xpPerMinute, state.xpPerMinuteMin, state.xpPerMinuteMax, state.coinPerMinuteMode, state.coinsPerFocusMinute, state.coinPerMinuteMin, state.coinPerMinuteMax, state.dailyFocusMinutes, state.streak, state.inventory, state.rewardPool]);

  const finalizeMajorDungeon = (id: string) => {
    finalizeMajorDungeonBase(id);
    setHasUnsyncedChanges(true);
  };

  /**
   * Dev tool: strip coin rewards from every expedition.
   *
   * New expeditions ship without a default payout, but anything created before
   * v1.0.0 still carries the old 100-coin bonus and any hand-added coin reward.
   * Clearing them one dungeon at a time is tedious, so this sweeps both lists:
   * the structured `rewards` array and the legacy `rewardCoins` field.
   */
  const clearExpeditionCoinRewards = useCallback(() => {
    const keepNonCoin = (rewards?: DungeonReward[]) => (rewards || []).filter((r) => r.type !== 'coins');
    setDungeons((prev) => prev.map((d) => ({
      ...d,
      rewards: keepNonCoin(d.rewards),
      rewardCoins: 0,
    })));
    setMajorDungeons((prev) => prev.map((m) => ({
      ...m,
      rewards: keepNonCoin(m.rewards),
    })));
  }, [setDungeons, setMajorDungeons]);

  const archiveMajorDungeon = useCallback((id: string) => {
    setMajorDungeons(prev => prev.map(m => m.id === id ? { ...m, status: 'archived' } : m));
    // Clear active dungeon if it belongs to the archived major dungeon
    if (state.currentDungeonId) {
      const activeDungeon = dungeons.find(d => d.id === state.currentDungeonId);
      if (activeDungeon && activeDungeon.parentId === id) {
        setState(prev => ({ ...prev, currentDungeonId: null }));
      }
    }
  }, [setMajorDungeons, state.currentDungeonId, dungeons, setState]);

  const handleCreateMajor = (name: string, description: string, rewards?: DungeonReward[], isRoutine?: boolean, routineType?: 'daily' | 'weekly' | 'monthly', deadline?: string, tags?: string[], defaultLocation?: string) => {
    const newMajor: MajorDungeon = {
      id: Math.random().toString(36).substr(2, 9),
      name,
      description,
      status: 'active' as const,
      rewards,
      isRoutine,
      routineType,
      deadline,
      tags,
      defaultLocation: defaultLocation?.trim() || undefined,
      lastRoutineReset: new Date().toISOString()
    };
    setMajorDungeons([...majorDungeons, newMajor]);
  };

  const handleSyncDungeonLocationChange = useCallback(
    (oldName: string, nextName: string | undefined) => {
      setDungeons((prev) =>
        prev.some((d) => d.defaultLocation === oldName)
          ? prev.map((d) =>
              d.defaultLocation === oldName ? { ...d, defaultLocation: nextName } : d
            )
          : prev
      );
      setMajorDungeons((prev) =>
        prev.some((m) => m.defaultLocation === oldName)
          ? prev.map((m) =>
              m.defaultLocation === oldName ? { ...m, defaultLocation: nextName } : m
            )
          : prev
      );
    },
    [setDungeons, setMajorDungeons]
  );

  const purgePausedRoutineTodos = useCallback((pausedTargetId: string) => {
    const affectedIds = new Set<string>([pausedTargetId, ...getDescendantDungeonIds(pausedTargetId, dungeons)]);
    const todayStr = getSettlementDay(new Date(), state.timeSettings);
    setState(prev => {
      const nextTodos = (prev.todayTodos || []).filter(t => {
        if (!t.dungeonId || !affectedIds.has(t.dungeonId)) return true;
        if (t.completed) return true;
        const todoDate = t.date || todayStr;
        return todoDate !== todayStr;
      });
      const clearCurrent = !isTimerActive && prev.currentDungeonId && affectedIds.has(prev.currentDungeonId);
      if (nextTodos.length === (prev.todayTodos || []).length && !clearCurrent) return prev;
      return {
        ...prev,
        todayTodos: nextTodos,
        ...(clearCurrent ? { currentDungeonId: undefined } : {}),
      };
    });
  }, [dungeons, state.timeSettings, isTimerActive, setState]);

  const handleUpdateMajor = (id: string, updates: Partial<MajorDungeon>) => {
    const now = new Date();
    const existing = majorDungeons.find(m => m.id === id);
    const mergedPreview = existing ? { ...existing, ...updates } : undefined;
    const justPaused = Boolean(existing && !existing.isRoutinePaused && mergedPreview?.isRoutine && mergedPreview?.isRoutinePaused);
    const justResumed = Boolean(existing?.isRoutinePaused && mergedPreview?.isRoutine && !mergedPreview?.isRoutinePaused);
    const needsResumeReset = Boolean(
      justResumed && mergedPreview && shouldRoutineReset({ ...mergedPreview, isRoutinePaused: false }, now, state.timeSettings)
    );

    setMajorDungeons(prev => prev.map(m => {
      if (m.id === id) {
        const newMajor: MajorDungeon = { ...m, ...updates };
        if (!newMajor.isRoutine) {
          newMajor.isRoutinePaused = false;
        }
        if (newMajor.isRoutine && !m.isRoutine) {
          newMajor.lastRoutineReset = now.toISOString();
        } else if (needsResumeReset) {
          newMajor.status = 'active';
          newMajor.completedAt = undefined;
          newMajor.lastRoutineReset = now.toISOString();
        }
        return newMajor;
      }
      return m;
    }));

    if (needsResumeReset) {
      const descIds = new Set(getDescendantDungeonIds(id, dungeons));
      if (descIds.size > 0) {
        setDungeons(prev => prev.map(d => descIds.has(d.id) ? {
          ...d,
          totalFocusTime: 0,
          completedSessions: undefined,
          status: 'active' as const,
          completedAt: undefined,
          lastRoutineReset: d.isRoutine ? now.toISOString() : d.lastRoutineReset
        } : d));
      }
    }

    if (justPaused) {
      purgePausedRoutineTodos(id);
    }
  };

  const handleUpdateSub = (id: string, updates: Partial<Dungeon>) => {
    const now = new Date();
    const existing = dungeons.find(d => d.id === id);
    const mergedPreview = existing ? { ...existing, ...updates } : undefined;
    const justPaused = Boolean(existing && !existing.isRoutinePaused && mergedPreview?.isRoutine && mergedPreview?.isRoutinePaused);
    const justResumed = Boolean(existing?.isRoutinePaused && mergedPreview?.isRoutine && !mergedPreview?.isRoutinePaused);
    const needsResumeReset = Boolean(
      justResumed && mergedPreview && shouldRoutineReset({ ...mergedPreview, isRoutinePaused: false }, now, state.timeSettings)
    );
    const resumeCascadeIds = needsResumeReset ? new Set(getDescendantDungeonIds(id, dungeons)) : null;

    setDungeons(prev => prev.map(d => {
      if (d.id === id) {
        const newSub: Dungeon = { ...d, ...updates };
        if (!newSub.isRoutine) {
          newSub.isRoutinePaused = false;
        }
        if (newSub.isRoutine && !d.isRoutine) {
          newSub.lastRoutineReset = now.toISOString();
        } else if (needsResumeReset) {
          newSub.totalFocusTime = 0;
          newSub.completedSessions = undefined;
          newSub.status = 'active';
          newSub.completedAt = undefined;
          newSub.lastRoutineReset = now.toISOString();
        }

        // The completion flag used to be a frozen snapshot: once a dungeon hit
        // its target it stayed "completed" even after the target was raised, so
        // "I need more time" left a green check and a green bar behind. Re-derive
        // it whenever the target length or the open-ended flag changes. Progress
        // is left exactly as it was — only the verdict is recomputed.
        if (!needsResumeReset && (updates.targetMinutes !== undefined || updates.isOpenEnded !== undefined)) {
          const timePerRoom = getSessionUnitMinutes();
          const verdict = recomputeDungeonCompletion(newSub, timePerRoom);
          newSub.status = verdict.status;
          newSub.completedAt = verdict.completedAt;
        }

        return newSub;
      }
      if (resumeCascadeIds?.has(d.id)) {
        return {
          ...d,
          totalFocusTime: 0,
          completedSessions: undefined,
          status: 'active' as const,
          completedAt: undefined,
          lastRoutineReset: d.isRoutine ? now.toISOString() : d.lastRoutineReset
        };
      }
      return d;
    }));

    if (justPaused) {
      purgePausedRoutineTodos(id);
    }
  };

  const handleCreateSub = (dungeon: Omit<Dungeon, 'id' | 'totalSessions' | 'completedSessions' | 'status'>) => {
    const newSub: Dungeon = {
      ...dungeon,
      id: Math.random().toString(36).substr(2, 9),
      totalFocusTime: 0,
      status: 'active',
      lastRoutineReset: new Date().toISOString()
    };
    setDungeons([...dungeons, newSub]);
  };

  const handleDeleteMajor = (id: string) => {
    // Snapshot before mutating so the toolbar's undo can bring it back.
    saveDungeonHistory();
    const dungeonsToDelete = new Set<string>([id]);
    const rootSubs = dungeons.filter(d => d.parentId === id);
    
    const collectAllDescendants = (parentId: string) => {
      dungeonsToDelete.add(parentId);
      dungeons.filter(d => d.parentId === parentId).forEach(child => {
        collectAllDescendants(child.id);
      });
    };

    rootSubs.forEach(sub => collectAllDescendants(sub.id));
    
    setMajorDungeons(majorDungeons.filter(m => m.id !== id));
    setDungeons(dungeons.filter(d => d.parentId !== id && !dungeonsToDelete.has(d.id)));

    setState(prev => {
      const nextTodos = (prev.todayTodos || []).filter(t => !t.dungeonId || !dungeonsToDelete.has(t.dungeonId));
      const nextCurrentDungeonId = prev.currentDungeonId && dungeonsToDelete.has(prev.currentDungeonId) ? null : prev.currentDungeonId;
      const nextHiddenRoutines = (prev.statsViewOpts?.hiddenRoutines || []).filter(rId => !dungeonsToDelete.has(rId));
      return {
        ...prev,
        todayTodos: nextTodos,
        currentDungeonId: nextCurrentDungeonId,
        statsViewOpts: {
          ...prev.statsViewOpts,
          hiddenRoutines: nextHiddenRoutines
        }
      };
    });
  };

  const handleDeleteSub = (id: string) => {
    // Same as above — delete has to be undoable too.
    saveDungeonHistory();
    const dungeonsToDelete = new Set<string>();
    
    const collectAllDescendants = (parentId: string) => {
      dungeonsToDelete.add(parentId);
      dungeons.filter(d => d.parentId === parentId).forEach(child => {
        collectAllDescendants(child.id);
      });
    };

    collectAllDescendants(id);

    setDungeons(dungeons.filter(d => !dungeonsToDelete.has(d.id)));
    
    setState(prev => {
      const nextTodos = (prev.todayTodos || []).filter(t => !t.dungeonId || !dungeonsToDelete.has(t.dungeonId));
      const nextCurrentDungeonId = prev.currentDungeonId && dungeonsToDelete.has(prev.currentDungeonId) ? null : prev.currentDungeonId;
      const nextHiddenRoutines = (prev.statsViewOpts?.hiddenRoutines || []).filter(rId => !dungeonsToDelete.has(rId));
      return {
        ...prev,
        todayTodos: nextTodos,
        currentDungeonId: nextCurrentDungeonId,
        statsViewOpts: {
          ...prev.statsViewOpts,
          hiddenRoutines: nextHiddenRoutines
        }
      };
    });
  };


  // Both Explore and Journal take the whole screen; the global sidebar would
  // otherwise eat 256px of a page that is itself a workspace.
  // Every full-screen page owns the whole viewport; the rail would eat 256px of
  // a page that is itself a workspace.
  const isFullPageTab =
    activeTab === 'journal' || activeTab === 'start-of-day' || activeTab === 'end-of-day';
  const hideSidebar = isFullscreenExplore || isFullPageTab;
  // Writing and planning surfaces do not want the global header (level bar,
  // timer, streaks) — it is noise there. Explore keeps its header.
  const hideHeader = isFullPageTab;

  const navItems = [
    { id: 'dashboard', label: 'Sanctum', icon: LayoutDashboard },
    { id: 'dungeons', label: 'Dungeons', icon: Sword },
    { id: 'explore', label: 'Explore', icon: TimerIcon },
    { id: 'ledger', label: 'Ledger', icon: Clock },
    { id: 'shop', label: 'Merchant', icon: ShoppingBag },
    { id: 'stats', label: 'Record', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  useEffect(() => {
    if (appReady) {
      if (state.syncProvider === 'Google Drive' || state.syncProvider === 'WebDAV' || state.account?.token || state.secretCode) {
        // The unsynced flag is persisted across sessions and the only thing
        // that used to clear it was a successful upload. When the silent check
        // finds the cloud copy identical, there is nothing left to upload, so
        // the flag is stale and has to go — otherwise it survives every launch
        // and keeps offering the archive comparison forever.
        checkCloudSync(false, true, () => setHasUnsyncedChanges(false));
      }
    }
    // secretCode is intentionally not a dependency: it changes as a side effect
    // of resolving a conflict, and re-running the check at that moment reopened
    // the comparison modal right after the user closed it. Whenever a legacy
    // code actually enables sync, syncProvider changes too, which still triggers.
  }, [appReady, state.syncProvider, !!state.account?.token]);

  useEffect(() => {
    // Check and reset routine major dungeons
    const runRoutineResetSweep = () => {
      let hasMajorChanges = false;
      let hasDungeonChanges = false;
      const now = new Date();
      const resetMajorIds = new Set<string>();

      const updatedMajors = majorDungeons.map(major => {
        if (!shouldRoutineReset(major, now, state.timeSettings)) return major;
        hasMajorChanges = true;
        resetMajorIds.add(major.id);
        return {
          ...major,
          status: 'active' as const,
          completedAt: undefined,
          lastRoutineReset: now.toISOString()
        };
      });

      // Collect every descendant of any resetting major OR resetting sub-routine
      const cascadeResetIds = new Set<string>();
      resetMajorIds.forEach(mId => {
        getDescendantDungeonIds(mId, dungeons).forEach(id => cascadeResetIds.add(id));
      });
      dungeons.forEach(d => {
        if (!isDungeonRoutinePaused(d.id, dungeons, majorDungeons) && shouldRoutineReset(d, now, state.timeSettings)) {
          getDescendantDungeonIds(d.id, dungeons).forEach(id => cascadeResetIds.add(id));
        }
      });

      const updatedDungeons = dungeons.map(d => {
        if (!cascadeResetIds.has(d.id)) return d;
        hasDungeonChanges = true;
        return {
          ...d,
          totalFocusTime: 0,
          completedSessions: undefined,
          status: 'active' as const,
          completedAt: undefined,
          lastRoutineReset: d.isRoutine ? now.toISOString() : undefined
        };
      });

      if (hasMajorChanges) {
        setMajorDungeons(updatedMajors);
      }
      if (hasDungeonChanges) {
        setDungeons(updatedDungeons);
      }
    };

    runRoutineResetSweep();
    const intervalId = window.setInterval(runRoutineResetSweep, 60_000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') runRoutineResetSweep();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [appReady, state.timeSettings, majorDungeons, dungeons, setMajorDungeons, setDungeons]); // Keep running across day boundaries

  // Determine if Start of the Day prompt should trigger upon startup
  const shouldShowStartOfDayOnStartup = useMemo(() => {
    if (!state.enableStartOfDayPrompt) return false;
    if (!state.lastStartOfDayPrompt) return true;
    let now = new Date();
    if (state.timezone) {
      try {
        const str = now.toLocaleString('en-US', { timeZone: state.timezone });
        now = new Date(str);
      } catch (e) {}
    }
    const todayStr = getSettlementDay(now, state.timeSettings);
    return state.lastStartOfDayPrompt !== todayStr;
  }, [state.enableStartOfDayPrompt, state.lastStartOfDayPrompt, state.timezone, state.timeSettings]);

  const handleSplashComplete = useCallback(() => {
    setAppReady(true);
    if (shouldShowStartOfDayOnStartup) {
      openStartOfDayPage();
    }
  }, [shouldShowStartOfDayOnStartup, openStartOfDayPage]);

  const isStopwatchRunning = useTimerStore((s) => s.stopwatch.isRunning);
  const ledgerCategories = useMemo(
    () => getActiveLedgerCategories(state),
    [state.ledgerCategories]
  );

  const appendLedgerSegment = useCallback(
    (entry: {
      startMs: number;
      endMs: number;
      event: string;
      categoryId: string | null;
      tagId?: string;
      dungeonId?: string;
      isPause?: boolean;
      source: 'stopwatch' | 'countdown' | 'pause';
      linkedSessionId?: string;
    }) => {
      if (entry.endMs <= entry.startMs) return;
      const settlementDate = getSettlementDay(new Date(entry.startMs), state.timeSettings);
      const startedAt = new Date(entry.startMs).toISOString();
      const endedAt = new Date(entry.endMs).toISOString();
      setState((prev) => ({
        ...prev,
        ledgerEntries: sortLedgerEntries([
          ...(prev.ledgerEntries || []),
          {
            id: generateLedgerId(entry.isPause ? 'pau' : 'tim'),
            settlementDate,
            startedAt,
            endedAt,
            event: entry.event.trim() || (entry.isPause ? 'Paused' : 'Untitled Activity'),
            categoryId: entry.categoryId,
            tagId: entry.tagId,
            dungeonId: entry.dungeonId,
            isPause: entry.isPause || undefined,
            source: entry.source,
            linkedSessionId: entry.linkedSessionId,
          },
        ]),
        lastUpdated: new Date().toISOString(),
      }));
    },
    [state.timeSettings, setState]
  );

  const logLedgerPauseSegment = useCallback(
    (pauseStartMs: number, pauseEndMs: number, label = 'Paused') => {
      // Misclick guard: pauses shorter than 1 minute are not logged as separate entries
      if (pauseEndMs - pauseStartMs < 60_000) return;
      appendLedgerSegment({
        startMs: pauseStartMs,
        endMs: pauseEndMs,
        event: label.trim() || 'Paused',
        categoryId: null,
        isPause: true,
        source: 'pause',
      });
    },
    [appendLedgerSegment]
  );

  const commitStopwatchActiveSegment = useCallback(
    (endMs: number) => {
      const sw = useTimerStore.getState().stopwatch;
      if (!sw.segmentStartMs || endMs <= sw.segmentStartMs) return;
      const durMs = endMs - sw.segmentStartMs;
      const mins = Math.round(durMs / 60_000);
      const expId = sw.expeditionId || null;
      const dungeon = expId ? dungeons.find((d) => d.id === expId) : null;
      const eventLabel = sw.event.trim() || dungeon?.name || 'Untitled Activity';

      // Coins & XP are awarded ONLY when an Expedition focus is active (>= 1 focused min)
      let linkedSessionId: string | undefined;
      if (expId && mins >= 1) {
        const settlementDate = getSettlementDay(new Date(sw.segmentStartMs), state.timeSettings);
        const sess = completeSession(
          expId,
          mins,
          mins,
          0,
          endMs,
          undefined,
          settlementDate,
          sw.segmentStartMs
        );
        if (sess?.id) linkedSessionId = sess.id;
      }

      if (durMs >= 30_000 || mins >= 1) {
        appendLedgerSegment({
          startMs: sw.segmentStartMs,
          endMs,
          event: eventLabel,
          categoryId: sw.categoryId,
          tagId: sw.tagId,
          dungeonId: expId || undefined,
          source: 'stopwatch',
          linkedSessionId,
        });
      }
    },
    [dungeons, state.timeSettings, completeSession, appendLedgerSegment]
  );

  const handleStartStopwatch = useCallback(() => {
    const store = useTimerStore.getState();
    const nowMs = Date.now();
    store.setTimerMode('stopwatch');
    store.patchStopwatch({
      isRunning: true,
      isPaused: false,
      segmentStartMs: nowMs,
      pauseStartMs: null,
      pauseEvent: 'Paused',
      accumulatedSec: 0,
    });
  }, []);

  const handlePauseStopwatch = useCallback(() => {
    const store = useTimerStore.getState();
    const sw = store.stopwatch;
    if (!sw.isRunning || sw.isPaused) return;
    const nowMs = Date.now();
    const segSec = sw.segmentStartMs ? Math.max(0, Math.floor((nowMs - sw.segmentStartMs) / 1000)) : 0;
    commitStopwatchActiveSegment(nowMs);
    store.patchStopwatch({
      isPaused: true,
      segmentStartMs: null,
      pauseStartMs: nowMs,
      pauseEvent: 'Paused',
      accumulatedSec: sw.accumulatedSec + segSec,
    });
  }, [commitStopwatchActiveSegment]);

  const handleResumeStopwatch = useCallback(() => {
    const store = useTimerStore.getState();
    const sw = store.stopwatch;
    if (!sw.isRunning || !sw.isPaused) return;
    const nowMs = Date.now();
    if (sw.pauseStartMs) {
      logLedgerPauseSegment(sw.pauseStartMs, nowMs, sw.pauseEvent || 'Paused');
    }
    store.patchStopwatch({
      isPaused: false,
      segmentStartMs: nowMs,
      pauseStartMs: null,
      pauseEvent: 'Paused',
    });
  }, [logLedgerPauseSegment]);

  const handleStopStopwatch = useCallback(() => {
    const store = useTimerStore.getState();
    const sw = store.stopwatch;
    if (!sw.isRunning) return;
    const nowMs = Date.now();
    if (sw.isPaused && sw.pauseStartMs) {
      logLedgerPauseSegment(sw.pauseStartMs, nowMs, sw.pauseEvent || 'Paused');
    } else if (!sw.isPaused) {
      commitStopwatchActiveSegment(nowMs);
    }
    store.patchStopwatch({
      isRunning: false,
      isPaused: false,
      segmentStartMs: null,
      pauseStartMs: null,
      pauseEvent: 'Paused',
      accumulatedSec: 0,
    });
  }, [commitStopwatchActiveSegment, logLedgerPauseSegment]);

  const handleSwitchStopwatch = useCallback(
    (next: {
      event: string;
      categoryId: string | null;
      tagId?: string;
      expeditionId?: string | null;
    }) => {
      const store = useTimerStore.getState();
      const sw = store.stopwatch;
      const nowMs = Date.now();
      if (sw.isRunning) {
        if (sw.isPaused && sw.pauseStartMs) {
          logLedgerPauseSegment(sw.pauseStartMs, nowMs, sw.pauseEvent || 'Paused');
        } else if (!sw.isPaused) {
          commitStopwatchActiveSegment(nowMs);
        }
      }
      store.setTimerMode('stopwatch');
      store.patchStopwatch({
        isRunning: true,
        isPaused: false,
        segmentStartMs: nowMs,
        pauseStartMs: null,
        pauseEvent: 'Paused',
        event: next.event,
        categoryId: next.categoryId,
        tagId: next.tagId,
        expeditionId: next.expeditionId ?? null,
        accumulatedSec: 0,
      });
      if (next.expeditionId) {
        setState((prev) => ({ ...prev, currentDungeonId: next.expeditionId || null }));
      }
    },
    [commitStopwatchActiveSegment, logLedgerPauseSegment, setState]
  );

  const handleResolveStopwatchIdle = useCallback(
    (action: 'keep' | 'split' | 'discard', idleStartMs: number) => {
      const store = useTimerStore.getState();
      const sw = store.stopwatch;
      if (!sw.isRunning || sw.isPaused || !sw.segmentStartMs) return;
      const nowMs = Date.now();
      if (action === 'keep') return;
      // Commit active work up to idleStartMs
      if (idleStartMs > sw.segmentStartMs) {
        const prevStart = sw.segmentStartMs;
        store.patchStopwatch({ segmentStartMs: prevStart });
        commitStopwatchActiveSegment(idleStartMs);
      }
      if (action === 'split') {
        logLedgerPauseSegment(idleStartMs, nowMs, 'Away / Idle');
      }
      store.patchStopwatch({
        segmentStartMs: nowMs,
        accumulatedSec: 0,
      });
    },
    [commitStopwatchActiveSegment, logLedgerPauseSegment]
  );

  const logCountdownSessionToLedger = useCallback(
    (session: any) => {
      if (!session) return;
      const startIso = session.startTime;
      const endIso = session.endTime || session.timestamp;
      if (!startIso || !endIso) return;
      const startMs = new Date(startIso).getTime();
      const endMs = new Date(endIso).getTime();
      const dungeonId = session.dungeonId && session.dungeonId !== 'free_study' ? session.dungeonId : undefined;
      const dungeon = dungeonId
        ? dungeons.find((d) => d.id === dungeonId) || majorDungeons.find((m) => m.id === dungeonId)
        : null;
      const resolved = resolveTagAndCategoryFromDungeon(
        dungeonId,
        dungeons,
        majorDungeons,
        state.tags || [],
        ledgerCategories
      );
      appendLedgerSegment({
        startMs,
        endMs,
        event: dungeon?.name || 'Countdown Focus',
        categoryId: resolved.categoryId,
        tagId: resolved.tagId,
        dungeonId,
        source: 'countdown',
        linkedSessionId: session.id,
      });
    },
    [dungeons, majorDungeons, state.tags, ledgerCategories, appendLedgerSegment]
  );

  const toggleTimerPip = useCallback(() => {
    const store = useTimerStore.getState();
    if (isTimerActive) {
      store.setPausedAt(Date.now());
      setIsTimerActive(false);
      setTimerEndTime(null);
    } else {
      if (!isResting && isLooping && loopTarget > 0 && loopCount >= loopTarget) {
        setLoopCount(0);
      }
      // Exclude the paused duration from the completed session's start→end span.
      if (store.pausedAt !== null && store.runStartTime !== null) {
        const nowMs = Date.now();
        const pausedFor = Math.max(0, nowMs - store.pausedAt);
        if (pausedFor >= 60_000) {
          logLedgerPauseSegment(store.pausedAt, nowMs, 'Paused');
        }
        if (pausedFor > 0) {
          store.setRunStartTime(store.runStartTime + pausedFor);
        }
      }
      store.setPausedAt(null);
      if (!isResting && useTimerStore.getState().runStartTime === null) {
        useTimerStore.getState().setRunStartTime(Date.now());
      }
      setIsTimerActive(true);
      setTimerEndTime(Date.now() + store.timeLeft * 1000);
    }
  }, [isTimerActive, isResting, isLooping, loopTarget, loopCount, logLedgerPauseSegment]);

  const resetTimerPip = useCallback(() => {
    setIsTimerActive(false);
    setTimerEndTime(null);
    setIsResting(false);
    setDuration(focusDuration);
    useTimerStore.getState().setTimeLeft(focusDuration * 60);
    useTimerStore.getState().setStudyNote('');
    useTimerStore.getState().setRunStartTime(null);
    useTimerStore.getState().setPausedAt(null);
    setLoopCount(0);
  }, [focusDuration]);

  const skipSessionPip = useCallback(() => {
    setIsTimerActive(true);
    setTimerEndTime(Date.now() - 1000);
  }, []);

  /**
   * The timer's note box writes straight through to the session, and
   * `updateSession` mirrors `note` into that day's journal bullet. Keeping the
   * line-building in one place is why this callback no longer touches
   * `dailyLogs` itself — three copies of that logic used to disagree.
   */
  const handleSaveNotePip = useCallback((sessionId: string, _timestamp: number, _duration: number, _dungeonName: string, noteText: string) => {
    updateSession(sessionId, { note: noteText.trim() });
  }, [updateSession]);

  return (
    <>
      <AnimatePresence>
        {!appReady && (
          <SplashScreen 
            key="splash" 
            variant={shouldShowStartOfDayOnStartup ? 'sunrise' : 'default'}
            theme={state.theme}
            onComplete={handleSplashComplete} 
          />
        )}
      </AnimatePresence>

      {pipWindow && createPortal(
        <PipDutyRail
          pipWindow={pipWindow}
          state={state}
          setState={setState}
          syncToCloud={syncToCloud}
        >
        <CompactTimer
          endTime={timerEndTime}
          isActive={isTimerActive}
          isResting={isResting}
          currentDungeon={currentDungeon || null}
          _duration={duration}
          toggleTimer={toggleTimerPip}
          resetTimer={resetTimerPip}
          skipSession={skipSessionPip}
          timerSkipVictoryMode={state.timerSkipVictoryMode}
          _requireFocusConfirmation={state.requireFocusConfirmation}
          lastCompletionRewards={state.lastCompletionRewards}
          pipVictorySummary={pipVictorySummary}
          dungeonProgress={currentDungeonProgress}
          history={state.history}
          onSaveNote={handleSaveNotePip}
          onRewardSelect={(reward, sessionId) => {
            useTimerStore.getState().setActiveRewardSession(null);
            selectReward(reward, sessionId);
            if (state.account?.token || state.secretCode) {
              syncToCloud(false, undefined, 'Manual');
            }
          }}
          onInventoryAdd={(id) => setState(prev => ({ ...prev, inventory: [...(prev.inventory || []), id] }))}
          onDeferReward={(session, choices) => {
            useTimerStore.getState().setActiveRewardSession(null);
            setState(prev => ({
              ...prev,
              pendingRewardChest: [...(prev.pendingRewardChest || []), { session, choices }]
            }));
          }}
          onStartFocus={() => {
            setIsResting(false);
            setDuration(focusDuration);
            useTimerStore.getState().setTimeLeft(focusDuration * 60);
            useTimerStore.getState().setStudyNote('');
            useTimerStore.getState().setRunStartTime(Date.now());
            useTimerStore.getState().setPausedAt(null);
            setIsTimerActive(true);
            setTimerEndTime(Date.now() + focusDuration * 60 * 1000);
          }}
        />,
        </PipDutyRail>,
        pipWindow.document.body
      )}

      <UpdateChecker />

      <div className="min-h-[100dvh] w-full max-w-full bg-slate-950 text-slate-200 font-sans selection:bg-indigo-500/30 relative">
      {/* Sidebar Navigation - Hidden on mobile, visible on tablet/desktop */}
      {!hideSidebar && (
        <nav className={cn(
          "hidden md:flex fixed left-0 top-0 h-[100dvh] bg-slate-900 border-r border-slate-800 z-[70] flex-col transition-all duration-300 pt-[env(safe-area-inset-top)]",
          isSidebarCollapsed ? "w-20" : "w-64"
        )}>
        <div className={cn(
          "p-4 md:px-5 md:py-5 flex items-center",
          isSidebarCollapsed ? "justify-center" : "justify-between"
        )}>
          <div className="flex items-center space-x-3">
            {!isSidebarCollapsed && (
              <div className="w-9 h-9 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20 shrink-0">
                <AppIcon size={24} className="text-[#ffffff]" />
              </div>
            )}
            {!isSidebarCollapsed && (
              <motion.span 
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                className="font-bold text-lg tracking-tight text-white whitespace-nowrap"
              >
                Scholar's Dungeon
              </motion.span>
            )}
          </div>
          <button 
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-500 hover:text-white transition-colors"
          >
            {isSidebarCollapsed ? <ChevronRight size={18} /> : <ChevronRight size={18} className="rotate-180" />}
          </button>
        </div>

        <div className="flex-grow px-3 py-6 space-y-2 overflow-y-auto scrollbar-hide overscroll-contain">
          {navItems.map(item => (
            <NavItem 
              key={item.id}
              active={activeTab === item.id} 
              onClick={() => setActiveTab(item.id as any)} 
              icon={<item.icon size={22} />} 
              label={item.label} 
              collapsed={isSidebarCollapsed}
              showDot={
                (item.id === 'explore' && (isTimerActive || isStopwatchRunning)) ||
                (item.id === 'dashboard' && hasUnreadFellowship)
              }
            />
          ))}
        </div>

        <div className="p-4 border-t border-slate-800">
          <button 
            onClick={openProfile}
            className={cn(
              "w-full flex items-center p-3 rounded-xl hover:bg-slate-800 transition-colors group",
              isSidebarCollapsed ? "justify-center" : "space-x-3"
            )}
          >
            <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-500/20 group-hover:text-indigo-300 transition-all shrink-0 overflow-hidden">
              {renderAvatar(state.userAvatar, 20)}
            </div>
            {!isSidebarCollapsed && (
              <motion.div 
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                className="text-left overflow-hidden"
              >
                <p className="text-sm font-bold text-white truncate">{state.userName || 'Scholar'}</p>
                <p className="text-xs text-slate-500">Lv. {state.level}</p>
              </motion.div>
            )}
          </button>
        </div>
      </nav>
      )}

      {/* Main Content - Adjust margin based on sidebar visibility */}
      <main className={cn(
        "min-h-[100dvh] flex flex-col md:pb-0",
        hideSidebar ? "m-0 p-0" : (isSidebarCollapsed ? "md:ml-20" : "md:ml-64")
      )}>
        {!isFullscreenExplore && !hideHeader && (
          <header className="sticky top-0 z-40 bg-slate-950/80 backdrop-blur-md border-b border-slate-800 px-3 sm:px-6 lg:px-8 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] flex items-center justify-between gap-2 sm:gap-3">
          {/* Persistent Global Toggl-Style Timer Bar (replaces old Focus widget slot) */}
          <HeaderTimerBar
            categories={ledgerCategories}
            tags={state.tags || []}
            dungeons={dungeons}
            majorDungeons={majorDungeons}
            isCountdownActive={isTimerActive}
            isCountdownResting={isResting}
            currentDungeon={currentDungeon || null}
            onStartStopwatch={handleStartStopwatch}
            onPauseStopwatch={handlePauseStopwatch}
            onResumeStopwatch={handleResumeStopwatch}
            onStopStopwatch={handleStopStopwatch}
            onSelectExpedition={(dungeonId) =>
              setState((prev) => ({ ...prev, currentDungeonId: dungeonId }))
            }
            onOpenExplore={() => setActiveTab('explore')}
          />

          <div className="shrink-0">
            <WorkstationStatusChip
              state={state}
              setState={setState}
              syncToCloud={syncToCloud}
              promptOpen={showLocationCheckInPrompt}
              onDismissPrompt={() => setShowLocationCheckInPrompt(false)}
              isTimerRunning={isTimerActive && !isResting}
              onLocationChanged={handleSyncDungeonLocationChange}
              onOpenDeskLog={() => {
                try {
                  localStorage.setItem('record_showJournalView', 'false');
                } catch {}
                const tbVisible =
                  state.statsViewOpts?.showTimeBreakdown ??
                  (state.statsViewOpts?.showTagTracker ?? state.statsViewOpts?.showWorkstationTracker ?? true);
                if (!tbVisible) {
                  setState((prev) => ({
                    ...prev,
                    statsViewOpts: {
                      ...(prev.statsViewOpts || {}),
                      showTimeBreakdown: true,
                      showWorkstationTracker: true,
                      showTagTracker: true,
                    },
                  }));
                }
                setActiveTab('stats');
                setTimeout(() => {
                  const el = document.getElementById('time-breakdown-section');
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    el.classList.add(
                      'ring-2',
                      'ring-indigo-500',
                      'ring-offset-2',
                      'ring-offset-slate-950',
                      'transition-all',
                      'duration-500'
                    );
                    setTimeout(
                      () =>
                        el.classList.remove(
                          'ring-2',
                          'ring-indigo-500',
                          'ring-offset-2',
                          'ring-offset-slate-950'
                        ),
                      1600
                    );
                  }
                }, 220);
              }}
            />
          </div>

          <div className="shrink-0 flex items-center justify-end gap-2 sm:gap-3 lg:gap-4">

            {/* XP Bar */}
            <div 
              className="flex items-center gap-1 sm:gap-2 relative cursor-pointer shrink-0" 
              onClick={() => setShowXpTooltip(!showXpTooltip)}
              title="Experience"
            >
              <span className={cn(
                "text-[11px] sm:text-xs font-black italic pr-1 leading-none shrink-0 shadow-none sm:shadow-lg bg-transparent sm:bg-indigo-600 px-0 sm:px-2 py-0 sm:py-0.5 rounded-none sm:rounded-lg text-white sm:text-white-pure opacity-100",
              )}>
                LV.{state.level}
              </span>
              <div className="hidden sm:flex items-center gap-1.5 sm:gap-2">
                <div className="w-10 sm:w-12 lg:w-16 xl:w-20 h-1 sm:h-2 bg-slate-800/80 rounded-full overflow-hidden border border-slate-700/50 shrink-0">
                  <div 
                    className="h-full bg-gradient-to-r from-indigo-400 to-indigo-600 shadow-[0_0_8px_rgba(99,102,241,0.4)] transition-all duration-700 ease-in-out" 
                    style={{ width: `${(state.xp / getXPForLevel(state.level)) * 100}%` }} 
                  />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[9px] sm:text-[10px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                    {state.xp.toLocaleString()}
                    <span className="text-slate-600 ml-1">/ {getXPForLevel(state.level).toLocaleString()}</span>
                  </span>
                </div>
              </div>

              {/* Tooltip on Click */}
              <div className={cn(
                "absolute top-full left-1/2 -translate-x-1/2 mt-2 px-3 py-2 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-xl shadow-[0_10px_40px_rgba(0,0,0,0.5)] transition-all duration-200 z-50 whitespace-nowrap origin-top",
                showXpTooltip ? "opacity-100 scale-100" : "opacity-0 scale-95 pointer-events-none"
              )}>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-6">
                    <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Progress</span>
                    <span className="text-xs font-bold text-white italic pr-1">{state.xp.toLocaleString()} / {getXPForLevel(state.level).toLocaleString()}</span>
                  </div>
                  <div className="h-[1px] w-full bg-slate-800 my-1" />
                  <div className="flex items-center justify-between gap-6">
                    <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Next Level</span>
                    <span className="text-[10px] font-bold text-slate-500 italic pr-1">{(state.xp / getXPForLevel(state.level) * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-[1px] w-full bg-slate-800 my-1" />
                  <div className="flex items-center justify-between gap-8">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Remaining</span>
                    <span className="text-xs font-black text-white italic pr-1">{(getXPForLevel(state.level) - state.xp).toLocaleString()} XP</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Cloud Status */}
            {(state.account?.token || state.secretCode || state.syncProvider) && (
              <button 
                onClick={() => checkCloudSync(true)}
                disabled={isSyncing || isVerifying}
                className={cn(
                  "hidden md:flex items-center justify-center transition-all group relative shrink-0",
                  hasUnsyncedChanges 
                    ? "text-amber-500 hover:text-amber-400" 
                    : (isSyncing || isVerifying)
                      ? "text-indigo-400"
                      : "text-slate-400 hover:text-indigo-400"
                )}
                title={hasUnsyncedChanges ? "Unsynced Changes - Click to Verify" : "Verify & Compare Archives"}
              >
                <div className={cn("transition-transform group-hover:rotate-180 duration-500 flex items-center")}>
                  <RefreshCw size={14} className={isSyncing || isVerifying ? "animate-spin" : ""} />
                </div>
                {hasUnsyncedChanges && (
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500 border border-slate-900"></span>
                  </span>
                )}
              </button>
            )}


            {/* Talent Scrolls — still granted on level up, no tree to spend them in yet */}
            <div className="flex items-center space-x-1 sm:space-x-1.5 shrink-0" title="Talent Scrolls">
              <Scroll className="text-emerald-400 shrink-0" size={14} />
              <span className="font-bold text-white text-xs sm:text-sm">{state.talentPoints}</span>
            </div>

            {/* Coins */}
            <div className="flex items-center space-x-1 sm:space-x-1.5 shrink-0">
              <Coins className="text-amber-500 shrink-0" size={14} />
              <span className="font-bold text-white text-xs sm:text-sm">{state.coins > 999999 ? '999,999+' : state.coins.toLocaleString()}</span>
            </div>

            {/* Streak */}
            <div 
              className="hidden sm:flex items-center space-x-1 sm:space-x-1.5 shrink-0 cursor-pointer hover:bg-white/5 active:scale-95 transition-all p-1 -m-1 rounded-lg"
              onClick={() => setShowTopStreakModal(true)}
              title="View 7-Day Activity Record"
            >
              <div className="relative flex items-center justify-center">
                <Flame className={cn("shrink-0", state.lastStudyDate === getSettlementDay(getNow(), state.timeSettings) ? "text-orange-500" : "text-rose-500")} size={14} />
              </div>
              <span className={cn("font-bold text-xs sm:text-sm", state.lastStudyDate === getSettlementDay(getNow(), state.timeSettings) ? "text-white" : "text-rose-500")}>
                {state.streak} <span className={cn("hidden lg:inline text-[10px]", state.lastStudyDate === getSettlementDay(getNow(), state.timeSettings) ? "text-slate-500" : "text-rose-500/70")}>{state.streak === 1 ? 'Day' : 'Days'}</span>
              </span>
            </div>
            
            {/* Mobile-only Profile and Settings */}
            <div className="flex items-center space-x-2 md:hidden">
              <div className="relative">
                <button 
                  onClick={openProfile}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-800 flex items-center justify-center text-indigo-400 hover:bg-slate-700 transition-all overflow-hidden"
                >
                  {renderAvatar(state.userAvatar, 16)}
                </button>
                {(state.account?.token || state.secretCode || state.syncProvider) && (hasUnsyncedChanges || isSyncing || isVerifying || syncError) && (
                  <button
                    onClick={(e) => { e.stopPropagation(); checkCloudSync(true); }}
                    disabled={isSyncing || isVerifying}
                    className={cn(
                      "absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center border-2 border-slate-900 z-10 transition-all",
                      hasUnsyncedChanges 
                        ? "bg-amber-500 hover:bg-amber-400 text-slate-900" 
                        : isSyncing || isVerifying 
                          ? "bg-indigo-400 text-white" 
                          : syncError
                            ? "bg-rose-500 hover:bg-rose-400 text-white"
                            : "bg-slate-500 hover:bg-indigo-400 text-white"
                    )}
                  >
                    {(isSyncing || isVerifying) && (
                      <RefreshCw size={8} className="animate-spin" />
                    )}
                    {hasUnsyncedChanges && (
                      <span className="absolute inset-0 rounded-full animate-ping bg-amber-400 opacity-75"></span>
                    )}
                  </button>
                )}
              </div>
              <button 
                onClick={() => setActiveTab('settings')}
                className={cn(
                  "w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center border border-slate-700 transition-all",
                  activeTab === 'settings' ? "bg-indigo-600 text-white border-indigo-500" : "bg-slate-800 text-slate-400 hover:bg-slate-700"
                )}
              >
                <SettingsIcon size={16} />
              </button>
            </div>
          </div>
        </header>
        )}

        <div className={cn("relative max-w-[1600px] mx-auto w-full flex-grow flex flex-col min-h-0 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]", isFullscreenExplore ? "h-[100dvh] justify-center"
          : isFullPageTab ? "h-[100dvh] pb-0 md:pb-0"
          : "pb-[calc(7.5rem+env(safe-area-inset-bottom))] md:pb-8")}>
          <ErrorBoundary key={activeTab} label="This page" onReset={() => setActiveTab('dashboard')}>
          <AnimatePresence mode="popLayout" initial={false}>
            {activeTab === 'dashboard' && (
              <DashboardView 
                state={state}
                setState={setState}
                dungeons={dungeons}
                majorDungeons={majorDungeons}
                _currentDungeon={currentDungeon || null}
                setActiveTab={setActiveTab}
                setShowDailySummary={openEndOfDayPage}
                setShowStartOfDayModal={openStartOfDayPage}
                openGuideBook={(chapter) => {
                  setGuideInitialPage(chapter);
                  setShowGuideBook(true);
                }}
                _saveDailyLog={saveDailyLog}
                applyExpeditionPlan={(plan) => {
                  const generateId = () => Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
                  const majorId = generateId();
                  const newMajor: MajorDungeon = {
                    id: majorId,
                    name: plan.title,
                    description: plan.description,
                    status: 'active',
                    isFinalized: false,
                    rewards: []
                  };
                  
                  if (plan.reward.amount > 0) newMajor.rewards?.push({ type: 'coins', amount: plan.reward.amount });
                  if (plan.reward.xp > 0) newMajor.rewards?.push({ type: 'xp', amount: plan.reward.xp });

                  const newSubs: Dungeon[] = plan.tiers.map(tier => {
                    const subRewards: DungeonReward[] = [];
                    if (tier.reward.amount > 0) subRewards.push({ type: 'coins', amount: tier.reward.amount });
                    if (tier.reward.xp > 0) subRewards.push({ type: 'xp', amount: tier.reward.xp });

                    return {
                      id: generateId(),
                      parentId: majorId,
                      name: tier.name,
                      description: tier.requirement,
                      targetMinutes: getTierTargetMinutes(tier),
                      totalFocusTime: 0,
                      rewardCoins: tier.reward.amount || 0,
                      rewardXP: tier.reward.xp || 0,
                      rewardText: '',
                      rewards: subRewards,
                      isLongTerm: false,
                      status: 'active',
                      deadline: tier.deadline
                    };
                  });

                  setMajorDungeons(prev => [newMajor, ...prev]);
                  setDungeons(prev => [...prev, ...newSubs]);
                  setActiveTab('dungeons');
                }}
                navigateToSettings={(section, settingId) => {
                  setActiveTab('settings');
                  setActiveSettingsSection(section);
                  if (settingId) {
                      setTimeout(() => {
                        const el = document.getElementById(settingId);
                        if (el) {
                          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          el.classList.add('ring-2', 'ring-indigo-500', 'ring-offset-2', 'ring-offset-slate-900', 'transition-all', 'duration-500');
                          setTimeout(() => el.classList.remove('ring-2', 'ring-indigo-500', 'ring-offset-2', 'ring-offset-slate-900'), 1500);
                        }
                      }, 250);
                  }
                }}
                onRequirePassportAuth={(msg) => {
                  setPassportPromptMessage(msg || 'Please sign in to your Scholar Passport first.');
                  setShowCloudSync(true);
                }}
              />
            )}

            {activeTab === 'explore' && (
               <ExploreView 
                 state={state}
                 dungeons={dungeons}
                 majorDungeons={majorDungeons}
                 currentDungeon={currentDungeon || null}
                 nextSessionStats={nextSessionStats}
                 isTimerActive={isTimerActive}
                 setIsTimerActive={setIsTimerActive}
                 isResting={isResting}
                 setIsResting={setIsResting}
                 duration={duration}
                 setDuration={setDuration}
                 endTime={timerEndTime}
                 setEndTime={setTimerEndTime}
                 focusDuration={focusDuration}
                 setFocusDuration={setFocusDuration}
                 restDuration={restDuration}
                 setRestDuration={setRestDuration}
                 enableRest={enableRest}
                 setEnableRest={setEnableRest}
                 isLooping={isLooping}
                 setIsLooping={setIsLooping}
                 loopTarget={loopTarget}
                 setLoopTarget={setLoopTarget}
                 loopCount={loopCount}
                 setLoopCount={setLoopCount}
                 timerPresets={timerPresets}
                 addTimerPreset={addTimerPreset}
                 removeTimerPreset={removeTimerPreset}
                 applyTimerPreset={applyTimerPreset}
                 handleTimerCustomChange={handleTimerCustomChange}
                 activeTab={activeTab}
                 setActiveTab={setActiveTab}
                 isFullscreenExplore={isFullscreenExplore}
                 setIsFullscreenExplore={setIsFullscreenExplore}
                 _showCoinRain={showCoinRain}
                 setShowCoinRain={setShowCoinRain}
                 showBuildDetails={showBuildDetails}
                 setShowBuildDetails={setShowBuildDetails}
                 completeSession={completeSession}
                 selectReward={selectReward}
                 setState={setState}
                 syncToCloud={syncToCloud}
                 updateSession={updateSession}
                 deleteSession={deleteSession}
                 bulkCreateSessions={bulkCreateSessions}
                 bulkDeleteSessions={bulkDeleteSessions}
                 bulkUpdateSessions={bulkUpdateSessions}
                 setPipVictorySummary={setPipVictorySummary}
                 togglePip={togglePip}
                 pipWindow={pipWindow}
                 canPip={canPip}
                 _isPWA={isPWA}
                 _isDesktop={isDesktop}
                   openTimerSettings={() => {
                   setActiveSettingsSection('timer');
                   setActiveTab('settings');
                 }}
                 setShowDailySummary={openEndOfDayPage}
                 setShowStartOfDayModal={openStartOfDayPage}
                 onStartStopwatch={handleStartStopwatch}
                 onPauseStopwatch={handlePauseStopwatch}
                 onResumeStopwatch={handleResumeStopwatch}
                 onStopStopwatch={handleStopStopwatch}
                 onSwitchStopwatch={handleSwitchStopwatch}
                 onResolveStopwatchIdle={handleResolveStopwatchIdle}
                 onLogPauseSegment={logLedgerPauseSegment}
                 onLogCountdownSessionToLedger={logCountdownSessionToLedger}
               />
             )}

            {activeTab === 'ledger' && (
              <LedgerView
                state={state}
                setState={setState}
                dungeons={dungeons}
                majorDungeons={majorDungeons}
                onResumeEntry={(entry) => {
                  handleSwitchStopwatch({
                    event: entry.event,
                    categoryId: entry.categoryId,
                    tagId: entry.tagId,
                    expeditionId: entry.dungeonId || null,
                  });
                }}
              />
            )}

            {activeTab === 'dungeons' && (
              <DungeonsView 
                state={state}
                dungeons={dungeons}
                majorDungeons={majorDungeons}
                isDungeonEditMode={isDungeonEditMode}
                setIsDungeonEditMode={setIsDungeonEditMode}
                isAddingMajor={isAddingMajor}
                setIsAddingMajor={setIsAddingMajor}
                isArchiveView={isArchiveView}
                setIsArchiveView={setIsArchiveView}
                setState={setState}
                handleCreateMajor={handleCreateMajor}
                handleCreateSub={handleCreateSub}
                handleUpdateMajor={handleUpdateMajor}
                handleUpdateSub={handleUpdateSub}
                handleDeleteMajor={handleDeleteMajor}
                handleDeleteSub={handleDeleteSub}
                reorderMajorDungeon={reorderMajorDungeon}
                reorderSubDungeon={reorderSubDungeon}
                onMoveDungeonItem={moveDungeonItem}
                onDragStart={saveDungeonHistory}
                undoDungeonDrag={undoDungeonDrag}
                canUndoDrag={dungeonHistory.length > 0}
                setMajorDungeons={setMajorDungeons}
                setDungeons={setDungeons}
                finalizeMajorDungeon={finalizeMajorDungeon}
                archiveMajorDungeon={archiveMajorDungeon}
                forceCompleteSubDungeon={forceCompleteSubDungeon}
              />
            )}

            {activeTab === 'shop' && (
              <ShopView 
                state={state}
                handlePurchase={handlePurchase}
                handleDraw={handleDraw}
                resetIchibanPool={resetIchibanPool}
                setDrawResult={setDrawResult}
                openGuideBook={(chapter) => {
                  setGuideInitialPage(chapter);
                  setShowGuideBook(true);
                }}
                onSetActivePool={setActivePool}
                onUpdateShopItems={(items) => setState(prev => ({ ...prev, shopItems: items }))}
                onOpenSettings={() => {
                  setActiveTab('settings');
                  setActiveSettingsSection('merchant');
                }}
              />
            )}

            {activeTab === 'stats' && (
              <StatsView 
                state={state} 
                setState={setState}
                syncToCloud={syncToCloud}
                saveDailyLog={saveDailyLog} 
                onUpdateState={(update) => setState(s => ({ ...s, ...update }))}
                updateSession={updateSession}
                deleteSession={deleteSession}
                completeSession={completeSession}
                dungeons={dungeons}
                majorDungeons={majorDungeons}
                setShowStartOfDayModal={openStartOfDayPage}
                onOpenJournalPage={handleOpenJournalPage}
              />
            )}

            {activeTab === 'journal' && (
              <JournalView
                state={state}
                saveDailyLog={saveDailyLog}
                onUpdateState={(update) => setState(prev => ({ ...prev, ...update }))}
                dungeons={dungeons}
                majorDungeons={majorDungeons}
                initialDate={journalInitialDate}
                onBack={() => setActiveTab((journalReturnTab as any) || 'stats')}
              />
            )}

            {activeTab === 'start-of-day' && (
              <StartOfDayView
                state={state}
                dungeons={dungeons}
                majorDungeons={majorDungeons}
                initialDateStr={startOfDayInitialDate}
                repairStreak={repairStreak}
                onUpdateState={(update) => setState(s => ({ ...s, ...update }))}
                onClose={closeStartOfDayPage}
                onOpenJournal={(dateStr) => handleOpenJournalPage(dateStr, startOfDayReturnRef.current)}
                onSave={(dateStr, sleepTime, wakeTime, sleepDurationMin, reflection, mood, title, sleepStatus) => {
                  const logs = state.dailyLogs || {};
                  const current = logs[dateStr] || { rating: 0, reflection: '' };
                  const isNoSleep = sleepStatus === 'allnighter' || sleepStatus === 'insomnia';
                  setState(s => {
                    let nextLedger = s.ledgerEntries || [];
                    const dayStartHr = getSettlementDayStartHour(s.timeSettings);
                    const hasTodayWake = nextLedger.some(
                      (e) => e.settlementDate === dateStr && e.source === 'point'
                    );
                    if (!isNoSleep && wakeTime && !hasTodayWake) {
                      const wakeIso = buildPointIso(dateStr, wakeTime, undefined, dayStartHr);
                      // Close any open sleep entry from last night or insert sleep block if sleepTime provided
                      const openSleepIdx = nextLedger.findIndex(
                        (e) => e.categoryId === LEDGER_CAT_IDS.sleep && !e.endedAt
                      );
                      if (openSleepIdx >= 0) {
                        nextLedger = nextLedger.map((e, idx) =>
                          idx === openSleepIdx ? { ...e, endedAt: wakeIso } : e
                        );
                      } else if (sleepTime && sleepDurationMin > 0) {
                        const wakeMs = new Date(wakeIso).getTime();
                        const sleepStartIso = new Date(wakeMs - sleepDurationMin * 60_000).toISOString();
                        nextLedger = sortLedgerEntries([
                          ...nextLedger,
                          {
                            id: generateLedgerId('slp'),
                            settlementDate: dateStr,
                            startedAt: sleepStartIso,
                            endedAt: wakeIso,
                            event: 'Sleep',
                            categoryId: LEDGER_CAT_IDS.sleep,
                            source: 'point',
                          },
                        ]);
                      }
                      // Drop today's first wake anchor so the day's chain begins cleanly
                      nextLedger = insertPointEntry(nextLedger, {
                        settlementDate: dateStr,
                        startedAt: wakeIso,
                        event: 'Wake up',
                        categoryId: LEDGER_CAT_IDS.life,
                        source: 'point',
                      }).entries;
                    }
                    return {
                      ...s,
                      lastStartOfDayPrompt: dateStr,
                      ledgerEntries: nextLedger,
                      dailyLogs: {
                        ...logs,
                        [dateStr]: {
                          ...current,
                          sleepTime: isNoSleep ? undefined : sleepTime,
                          wakeTime: isNoSleep ? undefined : wakeTime,
                          sleepDurationMin: isNoSleep ? 0 : sleepDurationMin,
                          sleepStatus: sleepStatus || 'slept',
                          reflection,
                          mood: mood || current.mood,
                          ...(title !== undefined ? { title: title.trim() || undefined } : {})
                        }
                      }
                    };
                  });
                }}
              />
            )}

            {activeTab === 'end-of-day' && (
              <DailySummaryView
                state={state}
                dungeons={dungeons}
                majorDungeons={majorDungeons}
                onClose={closeEndOfDayPage}
                onNavigateToStats={() => setActiveTab('stats')}
                onOpenJournal={(dateStr) => handleOpenJournalPage(dateStr, endOfDayReturnRef.current)}
                onSave={saveDailyLog}
                onUpdateState={(update) => setState(s => ({ ...s, ...update }))}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView 
                state={state}
                setState={setState}
                toggleRewardRedeemed={toggleRewardRedeemed}
                consumeInventoryItem={consumeInventoryItem}
                resetLootPool={resetLootPool}
                addXP={addXP}
                getNow={getNow}
                activeSection={activeSettingsSection}
                setActiveSection={setActiveSettingsSection}
                onOpenAstralArchives={() => setShowCloudSync(true)}
                isSyncing={isSyncing}
                hasUnsyncedChanges={hasUnsyncedChanges}
                dungeons={dungeons}
                majorDungeons={majorDungeons}
                onDeleteSessions={(sessionIds) => bulkDeleteSessions({ sessionIds })}
                onAdjustSessions={(updates) =>
                  bulkUpdateSessions(
                    updates.map((u) => u.sessionId),
                    (session) => {
                      const hit = updates.find((u) => u.sessionId === session.id);
                      if (!hit) return {};
                      return {
                        timestamp: hit.timestamp,
                        endTime: hit.endTime,
                        startTime: hit.startTime,
                      };
                    }
                  )
                }
                onClearExpeditionCoinRewards={clearExpeditionCoinRewards}
                triggerSyncCheck={(force) => {
                  if (force) setShowCloudSync(true);
                  checkCloudSync(force);
                }}
              />
            )}
          </AnimatePresence>
          </ErrorBoundary>
        </div>
      </main>

      {/* Profile Modal */}
      <ProfileModal 
        isOpen={showProfile}
        onClose={() => setShowProfile(false)}
        state={state}
        isEditingProfile={isEditingProfile}
        setIsEditingProfile={setIsEditingProfile}
        editName={editName}
        setEditName={setEditName}
        editBio={editBio}
        setEditBio={setEditBio}
        editAvatar={editAvatar}
        setEditAvatar={setEditAvatar}
        handleSaveProfile={handleSaveProfile}
        _setShowCloudSync={setShowCloudSync}
        setActiveTab={setActiveTab}
        isSyncing={isSyncing}
        hasUnsyncedChanges={hasUnsyncedChanges}
        triggerSyncCheck={() => checkCloudSync(true)}
        _isTalentLevel={isTalentLevel}
        _getNextTalentLevel={getNextTalentLevel}
        repairStreak={repairStreak}
        openGuideBook={(chapter) => {
          setGuideInitialPage(chapter);
          setShowGuideBook(true);
        }}
        onOpenPassport={(tab) => {
          setPassportInitialTab(tab);
          setShowCloudSync(true);
        }}
        onLogout={logout}
      />

      <AnimatePresence>
        {showTopStreakModal && (
          <StreakRecordModal
            state={state}
            onClose={() => setShowTopStreakModal(false)}
            repairStreak={repairStreak}
            openGuideBook={(chapter) => {
              setShowTopStreakModal(false);
              setGuideInitialPage(chapter);
              setShowGuideBook(true);
            }}
          />
        )}
      </AnimatePresence>

      {/* Reward Completion Popup */}
      <RewardCompletionModal 
        rewardData={state.lastCompletionRewards}
        onClose={() => setState(s => ({ ...s, lastCompletionRewards: null }))}
        onNavigate={(tab) => {
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
          setIsFullscreenExplore(false);
          setActiveTab(tab as any);
          setState(s => ({ ...s, lastCompletionRewards: null }));
        }}
      />

      {/* Modern Floating Bottom Navigation for Mobile (6 tabs) */}
      {!isFullscreenExplore && !isFullPageTab && (
        <div className="md:hidden fixed bottom-6 left-2.5 right-2.5 z-[90] pb-[env(safe-area-inset-bottom)]">
          <div className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/80 rounded-[2rem] px-1.5 py-2 flex justify-between items-center shadow-[0_20px_40px_-15px_rgba(0,0,0,0.7)] shadow-indigo-500/10 mx-auto max-w-md">
            {navItems.filter(i => i.id !== 'settings').map(item => (
              <MobileNavItem 
                key={item.id}
                active={activeTab === item.id} 
                onClick={() => setActiveTab(item.id as any)} 
                icon={<item.icon size={20} />} 
                label={item.label}
                showDot={
                  (item.id === 'explore' && (isTimerActive || isStopwatchRunning)) ||
                  (item.id === 'dashboard' && hasUnreadFellowship)
                }
              />
            ))}
          </div>
        </div>
      )}
      <CoinRain active={showCoinRain} onComplete={() => setShowCoinRain(false)} />

      {/* Scholar Passport Modal (Primary Unified Account & Cloud Sync UI) */}
      <AnimatePresence>
        {(showCloudSync || (!!syncCheckResult && !showLegacyCloudModal && state.syncProvider !== 'Google Drive' && state.syncProvider !== 'WebDAV')) && (
          <ScholarPassportModal
            isOpen={true}
            onClose={() => {
              setShowCloudSync(false);
              setPassportPromptMessage(null);
              if (syncCheckResult) setSyncCheckResult(null);
              if (syncError) setSyncError(null);
            }}
            state={state}
            authLoading={authLoading}
            authError={authError}
            setAuthError={setAuthError}
            onLogin={login}
            onRegister={register}
            onLogout={logout}
            isSyncing={isSyncing}
            isVerifying={isVerifying}
            syncError={syncError}
            setSyncError={setSyncError}
            syncCheckResult={syncCheckResult}
            onSyncNow={() => syncToCloud(false, undefined, 'Manual')}
            onVerify={() => checkCloudSync(true)}
            onResolveConflict={resolveConflict}
            onCancelConflict={() => setSyncCheckResult(null)}
            onDeleteCloudData={deleteCloudData}
            promptMessage={passportPromptMessage}
            onClearPromptMessage={() => setPassportPromptMessage(null)}
            initialTab={passportInitialTab}
          />
        )}
      </AnimatePresence>

      {/* Legacy Cloud Sync Modal (Google Drive, WebDAV, or raw legacy Secret Code fallback) */}
      {createPortal(
        <AnimatePresence>
          {(showLegacyCloudModal || ((!!syncCheckResult || !!syncError) && (state.syncProvider === 'Google Drive' || state.syncProvider === 'WebDAV'))) && (
            <CloudSyncModal
              isOpen={true}
              onClose={() => {
                setShowLegacyCloudModal(false);
                if (syncCheckResult) setSyncCheckResult(null);
                if (syncError) setSyncError(null);
              }}
              secretCode={state.secretCode}
              isSyncing={isSyncing}
              isVerifying={isVerifying}
              syncError={syncError}
              syncCheckResult={syncCheckResult}
              syncProvider={state.syncProvider}
              onConnect={fetchFromCloud}
              onResolveConflict={resolveConflict}
              onCancelConnect={(code) => {
                setSyncCheckResult(null);
                logSyncEvent('cancel_login', code);
              }}
              onManualSync={() => checkCloudSync(true)}
              onUnbind={unbindFromCloud}
              onDeleteCloudData={deleteCloudData}
              onVerify={() => checkCloudSync(true)}
              onCancelSync={() => {
                setIsSyncing(false);
                setIsVerifying(false);
                setSyncError(null);
                setSyncCheckResult(null);
              }}
              syncHistory={state.syncHistory}
              localState={state}
            />
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Book Guide Modal */}
      <GuideBookModal 
        isOpen={showGuideBook}
        initialPage={guideInitialPage}
        onClose={() => setShowGuideBook(false)}
        soundEnabled={state.soundEnabled}
        soundVolume={state.soundVolume}
        navigateToSettings={(section, settingId) => {
          setActiveTab('settings');
          setActiveSettingsSection(section);
          setShowGuideBook(false);
          if (settingId) {
            setTimeout(() => {
              const el = document.getElementById(settingId);
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.classList.add('ring-2', 'ring-indigo-500', 'ring-offset-2', 'ring-offset-slate-900', 'transition-all', 'duration-500');
                setTimeout(() => el.classList.remove('ring-2', 'ring-indigo-500', 'ring-offset-2', 'ring-offset-slate-900'), 1500);
              }
            }, 250);
          }
        }}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setShowGuideBook(false);
        }}
      />

      {/* Level Up Modal */}
      <LevelUpModal 
        levels={showLevelUp}
        onClose={() => {
          setShowLevelUp(prev => {
            if (!prev || prev.length <= 1) return null;
            return prev.slice(1);
          });
        }}
        state={state}
        openGuideBook={(chapter) => {
          setGuideInitialPage(chapter);
          setShowGuideBook(true);
        }}
        isTalentLevel={isTalentLevel}
        getNextTalentLevel={getNextTalentLevel}
      />

      {/* Workstation Auto-Cutoff Timeout Prompt Modal */}
      <WorkstationTimeoutModal 
        isOpen={!!workstationTimeoutInfo}
        info={workstationTimeoutInfo}
        onContinue={handleContinueWorkstationSession}
        onDismiss={handleDismissWorkstationTimeout}
        onAdjustEndTime={updateIntervalEndTime}
        onOpenSettings={() => {
          setActiveTab('settings');
          setActiveSettingsSection('general');
          setTimeout(() => {
            const el = document.getElementById('setting-workstation');
            if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              el.classList.add('ring-2', 'ring-indigo-500', 'ring-offset-2', 'ring-offset-slate-900', 'transition-all', 'duration-500');
              setTimeout(() => el.classList.remove('ring-2', 'ring-indigo-500', 'ring-offset-2', 'ring-offset-slate-900'), 1500);
            }
          }, 250);
        }}
        theme={state.theme}
      />

      {createPortal(
        <AnimatePresence>
          {drawResult && (
            <GachaResultModal 
              results={drawResult as any} 
              allowOverlap={state.gachaAllowOverlap}
              gachaAnimation={state.gachaAnimation}
              ichibanAnimation={state.ichibanAnimation}
              soundEnabled={state.soundEnabled}
              soundVolume={state.soundVolume}
              onClose={() => setDrawResult(null)} 
            />
          )}

        </AnimatePresence>,
        document.body
      )}
    </div>
    </>
  );
}

function NavItem({ active, onClick, icon, label, collapsed, showDot }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; collapsed?: boolean; showDot?: boolean; key?: string }) {
  return (
    <button
      onClick={onClick}
      title={collapsed ? label : undefined}
      className={cn(
        "flex items-center transition-all group relative rounded-xl",
        collapsed 
          ? "w-12 h-12 justify-center mx-auto" 
          : "w-full p-3 space-x-3",
        active 
          ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/20" 
          : "text-slate-500 hover:bg-slate-800 hover:text-slate-200"
      )}
    >
      <div className={cn("transition-transform group-hover:scale-110 shrink-0 relative", active ? "scale-110" : "")}>
        {icon}
        {showDot && (
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-indigo-500 rounded-full border-2 border-slate-950" />
        )}
      </div>
      {!collapsed && (
        <motion.span 
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          className="font-bold text-sm tracking-wide whitespace-nowrap overflow-hidden"
        >
          {label}
        </motion.span>
      )}
    </button>
  );
}

function MobileNavItem({ active, onClick, icon, label, showDot }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; showDot?: boolean; key?: string }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex flex-col items-center justify-center flex-1 max-w-[56px] min-w-0 sm:min-w-[40px] px-0.5 sm:px-1 h-12 rounded-2xl transition-all relative group",
        active ? "text-indigo-400 bg-indigo-500/10" : "text-slate-500 hover:text-slate-300"
      )}
    >
      <div className={cn("relative transition-transform duration-300", active ? "-translate-y-2 opacity-100 scale-110" : "opacity-80")}>
        {icon}
        {showDot && (
          <span className="absolute -bottom-0 -right-1 w-2.5 h-2.5 bg-indigo-500 rounded-full border-2 border-slate-900" />
        )}
      </div>
      <AnimatePresence>
        {active && (
          <motion.span 
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 5 }}
            className="absolute bottom-1 text-[9px] font-black tracking-wider text-indigo-400"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

export default App;
