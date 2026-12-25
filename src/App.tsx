import React, { useState, useMemo, useEffect, useCallback, useRef, Suspense } from 'react';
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
  Flame
} from 'lucide-react';
import { AppIcon } from './components/icons/AppIcon';
import { TimelineIcon } from './components/icons/TimelineIcon';
import { HeaderTimerBar } from './components/ledger/HeaderTimerBar';
import {
  applyStartOfDaySleepEntry,
  closeOpenEntriesBeforeWake,
  formatMinutesCompact,
  generateLedgerId,
  getActiveLedgerCategories,
  getLeisureCategoryId,
  getSettlementDayStartHour,
  getSleepCategoryId,
  resolveTagAndCategoryFromDungeon,
  sortLedgerEntries,
} from './lib/ledgerUtils';
import { CoinRain } from './components/dashboard/CoinRain';
import { WorkstationStatusChip } from './components/workstation/WorkstationStatusChip';
import { useGameState } from './hooks/useGameState';
import { useCloudSync } from './hooks/useCloudSync';
import { useAuth } from './hooks/useAuth';
import { useWorkstation } from './hooks/useWorkstation';
import { triggerSimpleConfetti } from './lib/effects';
import { cn, getXPForLevel, getSettlementDay, getTitleForLevel, getDungeonProgress, recomputeDungeonCompletion, getSessionUnitMinutes, shouldRoutineReset, isDungeonRoutinePaused, getDescendantDungeonIds, getSessionEffectiveMinutes } from './lib/utils';
import { playSound } from './lib/sound';
import { getSessionRateAmount } from './lib/rewardLogic';
import { getTierTargetMinutes } from './lib/expeditionPlan';
import { generateTagId } from './lib/tags';
import { parseSessionNoteToLedgerFields } from './lib/sessionLedgerSync';
import { Dungeon, MajorDungeon, DungeonReward, AppState, ActiveWorkstationSession, Tag, TagColor, StudySession } from './types';
import { SplashScreen } from './components/common/SplashScreen';
import { UpdateChecker } from './components/common/UpdateChecker';
import { useHistoryRoute } from './hooks/useHistoryRoute';
import { createPreloadedComponent } from './lib/preloaded';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { useTimerStore, type TimerMode } from './hooks/useTimerStore';
import {
  computeSpanFocusMinutes,
  DEFAULT_LONG_TIMER_AUTO_PAUSE_MINUTES,
  getStopwatchElapsedMs,
  getStopwatchUncommittedMs,
  planCountdownPause,
  planCountdownResume,
  planCountdownToStopwatch,
  planStopwatchPause,
  planStopwatchRestEnd,
  planStopwatchResume,
  planStopwatchStop,
  planStopwatchToCountdown,
  planTrimmedLongTimerStop,
  remainingMsToDisplaySeconds,
  resolveLongTimerAutoPauseMs,
  shouldTriggerLongTimerWarning,
  shouldTriggerStopwatchRestReminder,
  type LongTimerTailMode,
} from './lib/timerMath';
import { resolveAutoSyncMode } from './utils/syncMode';
import { renderAvatar } from './components/guild/avatarUtils';
import type { WorkstationTimeoutInfo } from './components/modals/WorkstationTimeoutModal';
import { LongTimerPauseModal } from './components/modals/LongTimerPauseModal';

// Lazy-loaded route views & heavy modals to prevent Vite dev-mode burst HTTP
// requests from triggering preview rate limits and to speed up initial boot.
const viewComponents = {
  dashboard: createPreloadedComponent<any>(() => import('./components/dashboard/DashboardView').then(m => ({ default: m.DashboardView }))),
  explore: createPreloadedComponent<any>(() => import('./components/expedition/ExploreView').then(m => ({ default: m.ExploreView }))),
  ledger: createPreloadedComponent<any>(() => import('./components/ledger/LedgerView').then(m => ({ default: m.LedgerView }))),
  dungeons: createPreloadedComponent<any>(() => import('./components/dungeons/DungeonsView').then(m => ({ default: m.DungeonsView }))),
  shop: createPreloadedComponent<any>(() => import('./components/shop/ShopView').then(m => ({ default: m.ShopView }))),
  journal: createPreloadedComponent<any>(() => import('./components/journal/JournalView').then(m => ({ default: m.JournalView }))),
  stats: createPreloadedComponent<any>(() => import('./components/record/StatsView').then(m => ({ default: m.StatsView }))),
  settings: createPreloadedComponent<any>(() => import('./components/settings/SettingsView').then(m => ({ default: m.SettingsView }))),
  'start-of-day': createPreloadedComponent<any>(() => import('./components/dashboard/StartOfDayView').then(m => ({ default: m.StartOfDayView }))),
  'end-of-day': createPreloadedComponent<any>(() => import('./components/record/DailySummaryView').then(m => ({ default: m.DailySummaryView }))),
};

const prefetchView = (id: string) => {
  const comp = (viewComponents as Record<string, { preload: () => void } | undefined>)[id];
  if (comp) comp.preload();
};

const DashboardView = viewComponents.dashboard;
const ExploreView = viewComponents.explore;
const LedgerView = viewComponents.ledger;
const DungeonsView = viewComponents.dungeons;
const ShopView = viewComponents.shop;
const JournalView = viewComponents.journal;
const StatsView = viewComponents.stats;
const SettingsView = viewComponents.settings;
const StartOfDayView = viewComponents['start-of-day'];
const DailySummaryView = viewComponents['end-of-day'];
const ProfileModal = createPreloadedComponent<any>(() => import('./components/settings/ProfileModal').then(m => ({ default: m.ProfileModal })));
const StreakRecordModal = createPreloadedComponent<any>(() => import('./components/record/StreakRecordModal').then(m => ({ default: m.StreakRecordModal })));
const GuideBookModal = createPreloadedComponent<any>(() => import('./components/modals/GuideModals').then(m => ({ default: m.GuideBookModal })));
const LevelUpModal = createPreloadedComponent<any>(() => import('./components/modals/LevelUpModal').then(m => ({ default: m.LevelUpModal })));
const RewardCompletionModal = createPreloadedComponent<any>(() => import('./components/modals/RewardCompletionModal').then(m => ({ default: m.RewardCompletionModal })));
const GachaResultModal = createPreloadedComponent<any>(() => import('./components/shop/GachaResultModal').then(m => ({ default: m.GachaResultModal })));
const CloudSyncModal = createPreloadedComponent<any>(() => import('./components/settings/CloudSyncModal').then(m => ({ default: m.CloudSyncModal })));
const ScholarPassportModal = createPreloadedComponent<any>(() => import('./components/settings/ScholarPassportModal').then(m => ({ default: m.ScholarPassportModal })));
const WorkstationTimeoutModal = createPreloadedComponent<any>(() => import('./components/modals/WorkstationTimeoutModal').then(m => ({ default: m.WorkstationTimeoutModal })));
const CompactTimer = createPreloadedComponent<any>(() => import('./components/dashboard/CompactTimer').then(m => ({ default: m.CompactTimer })));
const PipDutyRail = createPreloadedComponent<any>(() => import('./components/workstation/PipDutyRail').then(m => ({ default: m.PipDutyRail })));
import {
  evaluateForgottenWorkstationCheckout,
  getEffectiveDungeonLocation,
  getMaxWorkstationSessionMinutes,
  getWorkstationLocations,
} from './lib/workstationUtils';
import { getEffectiveTimerLocation } from './lib/timeBreakdownUtils';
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

/** Start timestamp of the active Rest interval, persisted so reloads keep the original start. */
const REST_STARTED_AT_KEY = 'timer_restStartedAt';

/** Open-ended Rest is capped so an abandoned timer can never log an overnight block. */
const MAX_REST_LOG_MS = 2 * 60 * 60_000;

const readStoredRestStartedAt = (): number | null => {
  try {
    const parsed = Number(localStorage.getItem(REST_STARTED_AT_KEY));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
};

/** How long the start-of-day gate waits for the silent startup sync check. */
const START_OF_DAY_SYNC_WAIT_MS = 5000;

function App() {
  const [appReady, setAppReady] = useState(false);

  useEffect(() => {
    const order = ['ledger', 'explore', 'dungeons', 'shop', 'journal', 'stats', 'settings', 'start-of-day', 'end-of-day'];
    for (const id of order) prefetchView(id);
    const modalTimer = window.setTimeout(() => {
      [
        ProfileModal, StreakRecordModal, GuideBookModal, LevelUpModal,
        RewardCompletionModal, GachaResultModal, CloudSyncModal,
        ScholarPassportModal, WorkstationTimeoutModal, CompactTimer, PipDutyRail,
      ].forEach((modal) => modal.preload());
    }, 1500);
    return () => window.clearTimeout(modalTimer);
  }, []);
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
  const [flexibleRest, setFlexibleRest] = useState(() => localStorage.getItem('timer_flexibleRest') === 'true');
  const [stopwatchRestReminderEnabled, setStopwatchRestReminderEnabled] = useState(
    () => localStorage.getItem('timer_stopwatchRestReminderEnabled') === 'true'
  );
  const [stopwatchRestReminderMinutes, setStopwatchRestReminderMinutes] = useState(() => {
    const parsed = parseInt(localStorage.getItem('timer_stopwatchRestReminderMinutes') || '5', 10);
    return Number.isFinite(parsed) && parsed >= 1 && parsed <= 120 ? parsed : 5;
  });
  const stopwatchRestReminderFiredRef = useRef<number | null>(null);
  const [isRestOvertime, setIsRestOvertime] = useState(
    () => localStorage.getItem('timer_isRestOvertime') === 'true' && localStorage.getItem('timer_isResting') === 'true'
  );
  const [restOvertimeStartMs, setRestOvertimeStartMs] = useState<number | null>(() => {
    const saved = localStorage.getItem('timer_restOvertimeStart');
    const parsed = saved ? parseInt(saved, 10) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  });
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
  // Synchronous mirrors prevent stale-closure double-toggles when Pause/Resume is clicked rapidly
  // across HeaderTimerBar, Explore, or PiP before React finishes committing state.
  const countdownActiveRef = useRef(isTimerActive);
  countdownActiveRef.current = isTimerActive;
  const countdownEndTimeRef = useRef(timerEndTime);
  countdownEndTimeRef.current = timerEndTime;
  // Guards the Stopwatch -> Rest -> next task transition against double-firing.
  const stopwatchRestTransitionLockRef = useRef(false);
  // Guards the Flexible Rest overtime -> next Focus transition against double-firing.
  const flexibleRestActionLockRef = useRef(false);
  const prevRestOvertimeRef = useRef(isRestOvertime);
  const restStartedAtRef = useRef<number | null>(readStoredRestStartedAt());
  const [restStartedAtMs, setRestStartedAtMs] = useState<number | null>(() => readStoredRestStartedAt());
  const prevIsRestingRef = useRef(isResting);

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
    localStorage.setItem('timer_flexibleRest', flexibleRest.toString());
    localStorage.setItem('timer_stopwatchRestReminderEnabled', stopwatchRestReminderEnabled.toString());
    localStorage.setItem('timer_stopwatchRestReminderMinutes', stopwatchRestReminderMinutes.toString());
    localStorage.setItem('timer_duration', duration.toString());
    localStorage.setItem('timer_isActive', isTimerActive.toString());
    const overtimePersisted = isRestOvertime && isResting;
    localStorage.setItem('timer_isRestOvertime', overtimePersisted.toString());
    if (overtimePersisted && restOvertimeStartMs !== null) {
      localStorage.setItem('timer_restOvertimeStart', restOvertimeStartMs.toString());
    } else {
      localStorage.removeItem('timer_restOvertimeStart');
    }
    if (timerEndTime) {
      localStorage.setItem('timer_endTime', timerEndTime.toString());
    } else {
      localStorage.removeItem('timer_endTime');
    }
    localStorage.setItem('timer_presets', JSON.stringify(timerPresets));
  }, [focusDuration, restDuration, enableRest, flexibleRest, stopwatchRestReminderEnabled, stopwatchRestReminderMinutes, isLooping, loopTarget, loopCount, isResting, isRestOvertime, restOvertimeStartMs, duration, isTimerActive, timerEndTime, timerPresets]);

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
    flexibleRestActionLockRef.current = false;
    setIsRestOvertime(false);
    setRestOvertimeStartMs(null);
    setDuration(focus);
    useTimerStore.getState().setTimeLeft(focus * 60);
    useTimerStore.getState().setRemainingMs(null);
    useTimerStore.getState().setRunStartTime(null);
    useTimerStore.getState().setPausedAt(null);
    countdownActiveRef.current = false;
    countdownEndTimeRef.current = null;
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
    if (useTimerStore.getState().timerMode === 'stopwatch') {
      return;
    }
    if (isRestOvertime) {
      setDuration(safeRest);
    } else if (!isTimerActive) {
      useTimerStore.getState().setRemainingMs(null);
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

  // Global countdown ticker: keeps HeaderTimerBar live on EVERY tab (even when <Timer /> is unmounted)
  // and brings Explore to the foreground when the countdown finishes.
  useEffect(() => {
    if (!isTimerActive || !timerEndTime) return;

    const syncCountdownTick = () => {
      const now = Date.now();
      const remainingSec = remainingMsToDisplaySeconds(timerEndTime - now);
      const store = useTimerStore.getState();
      if (store.timeLeft !== remainingSec) {
        store.setTimeLeft(remainingSec);
      }
      if (now >= timerEndTime) {
        // Stopwatch rest is completed by its own effect so timerMode stays 'stopwatch'
        // and the next Count-up task starts in place.
        if (isResting && store.timerMode === 'stopwatch') {
          return;
        }
        // Flexible Rest: countdown ends -> switch to overtime count-up until the next Focus starts.
        if (isResting && store.timerMode === 'countdown' && flexibleRest && countdownActiveRef.current) {
          countdownActiveRef.current = false;
          countdownEndTimeRef.current = null;
          flexibleRestActionLockRef.current = false;
          store.setTimeLeft(0);
          store.setRemainingMs(null);
          store.setRunStartTime(null);
          store.setPausedAt(null);
          store.setPauseReason('');
          setIsTimerActive(false);
          setTimerEndTime(null);
          setIsRestOvertime(true);
          setRestOvertimeStartMs(timerEndTime);
          return;
        }
        if (store.timerMode !== 'countdown') {
          store.setTimerMode('countdown');
        }
        if (activeTab !== 'explore') {
          setActiveTab('explore');
        }
        if (!isFullscreenExplore && !isResting) {
          setIsFullscreenExplore(true);
        }
      }
    };

    syncCountdownTick();
    const interval = window.setInterval(syncCountdownTick, 250);
    return () => window.clearInterval(interval);
  }, [isTimerActive, timerEndTime, activeTab, isFullscreenExplore, isResting, flexibleRest, enableRest, setActiveTab]);

  // Flexible Rest overtime ticker: counts up from 0 after the rest countdown finishes.
  useEffect(() => {
    if (!isRestOvertime) return;
    if (restOvertimeStartMs === null) {
      setRestOvertimeStartMs(Date.now());
      return;
    }
    const syncOvertime = () => {
      const elapsedSec = Math.max(0, Math.floor((Date.now() - restOvertimeStartMs) / 1000));
      const store = useTimerStore.getState();
      if (store.timeLeft !== elapsedSec) {
        store.setTimeLeft(elapsedSec);
      }
    };
    syncOvertime();
    const interval = window.setInterval(syncOvertime, 250);
    return () => window.clearInterval(interval);
  }, [isRestOvertime, restOvertimeStartMs]);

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
    replaceLedgerEntriesWithoutSessionSync,
    restoreLedgerUndoSnapshot,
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

  useEffect(() => {
    if (isRestOvertime && !prevRestOvertimeRef.current) {
      if (useTimerStore.getState().timerMode === 'countdown') {
        playSound('success', state.soundVolume, state.soundEnabled);
      }
    }
    prevRestOvertimeRef.current = isRestOvertime;
  }, [isRestOvertime, state.soundVolume, state.soundEnabled]);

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
  const timerPausedAt = useTimerStore((s) => s.pausedAt);
  const isStopwatchRunning = useTimerStore((s) => s.stopwatch.isRunning);
  const isStopwatchPaused = useTimerStore((s) => s.stopwatch.isPaused);
  const prevTimerRunStartRef = useRef<number | null>(timerRunStartTime);
  const [longTimerPausePrompt, setLongTimerPausePrompt] = useState<{
    mode: 'stopwatch' | 'countdown';
    activityLabel?: string;
    limitMinutes: number;
    segmentStartMs: number;
    pausedAtMs: number;
    elapsedMs: number;
  } | null>(null);
  const longTimerBaselineRef = useRef(0);
  const longTimerModeRef = useRef<'stopwatch' | 'countdown' | null>(null);
  const longTimerPromptOpenRef = useRef(false);
  const longTimerWarningBaselineRef = useRef<number | null>(null);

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

    if (!(isTimerActive || (isStopwatchRunning && !isStopwatchPaused)) || isResting) return;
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
    isStopwatchRunning,
    isStopwatchPaused,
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

  const dirtyCheckTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDirtyInputsRef = React.useRef({
    state,
    dungeons,
    majorDungeons,
    syncToCloud,
    isInitialSyncCheckDone,
    autoSyncMode,
  });
  latestDirtyInputsRef.current = {
    state,
    dungeons,
    majorDungeons,
    syncToCloud,
    isInitialSyncCheckDone,
    autoSyncMode,
  };

  const evaluateDirtyCheck = React.useCallback((flushOnly = false) => {
    const {
      state: curState,
      dungeons: curDungeons,
      majorDungeons: curMajorDungeons,
      syncToCloud: curSyncToCloud,
      isInitialSyncCheckDone: curInitialDone,
      autoSyncMode: curAutoSyncMode,
    } = latestDirtyInputsRef.current;

    const stripVolatile = (s: typeof curState) => {
      // Model keys are stripped for the same reason the session token is: they
      // are credentials for an outside account and never get uploaded, so a
      // change to one must not read as "the save is out of date".
      const { lastUpdated, syncHistory, pushSubscription, account, sageApiKey, sageModels, ...rest } = s as any;
      return rest;
    };

    const currentData = JSON.stringify({
      state: stripVolatile(curState),
      dungeons: curDungeons,
      majorDungeons: curMajorDungeons,
    });

    if (isInitialMount.current) {
      isInitialMount.current = false;
      prevSyncDataRef.current = currentData;
      return;
    }

    if (prevSyncDataRef.current !== currentData) {
      prevSyncDataRef.current = currentData;
      localDirtyAtRef.current = Date.now();

      try {
        localStorage.setItem('scholars_dungeon_unsynced', 'true');
      } catch {}
      if (flushOnly) return;

      setHasUnsyncedChanges(true);

      const isCloudSyncConfigured =
        !!curState.account?.token ||
        !!curState.secretCode ||
        curState.syncProvider === 'WebDAV' ||
        curState.syncProvider === 'Google Drive';

      if (!isCloudSyncConfigured || curAutoSyncMode === 'manual' || !curInitialDone) {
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
        },
      };

      if (curAutoSyncMode === 'debounce') {
        const delay = (curState.autoSyncDebounceSeconds || 10) * 1000;
        syncTimeoutRef.current = setTimeout(() => {
          curSyncToCloud(false, undefined, 'Immediate', syncOptions);
          lastSyncTimeRef.current = Date.now();
        }, delay);
      } else if (curAutoSyncMode === 'interval') {
        const interval = (curState.autoSyncIntervalMinutes || 1) * 60 * 1000;
        const timeSinceLastSync = Date.now() - lastSyncTimeRef.current;
        const timeToNextSync = Math.max(0, interval - timeSinceLastSync);

        syncTimeoutRef.current = setTimeout(() => {
          curSyncToCloud(false, undefined, 'Interval polling', syncOptions);
          lastSyncTimeRef.current = Date.now();
        }, timeToNextSync);
      }
    }
  }, []);

  React.useEffect(() => {
    if (isInitialMount.current) {
      evaluateDirtyCheck(false);
      return;
    }
    if (dirtyCheckTimerRef.current) {
      clearTimeout(dirtyCheckTimerRef.current);
    }
    dirtyCheckTimerRef.current = setTimeout(() => {
      dirtyCheckTimerRef.current = null;
      evaluateDirtyCheck(false);
    }, 600);
    return () => {
      if (dirtyCheckTimerRef.current) {
        clearTimeout(dirtyCheckTimerRef.current);
        dirtyCheckTimerRef.current = null;
      }
    };
  }, [state, dungeons, majorDungeons, syncToCloud, isInitialSyncCheckDone, evaluateDirtyCheck]);

  React.useEffect(() => {
    const flushDirtyOnExit = () => {
      if (dirtyCheckTimerRef.current) {
        clearTimeout(dirtyCheckTimerRef.current);
        dirtyCheckTimerRef.current = null;
        evaluateDirtyCheck(true);
      }
    };
    window.addEventListener('pagehide', flushDirtyOnExit);
    window.addEventListener('beforeunload', flushDirtyOnExit);
    return () => {
      window.removeEventListener('pagehide', flushDirtyOnExit);
      window.removeEventListener('beforeunload', flushDirtyOnExit);
    };
  }, [evaluateDirtyCheck]);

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
    { id: 'ledger', label: 'Ledger', icon: TimelineIcon },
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

  const pipTimerMode = useTimerStore((s) => s.timerMode);
  const pipStopwatchExpeditionId = useTimerStore((s) => s.stopwatch.expeditionId);
  const pipStopwatchDungeon = useMemo(() => {
    if (!pipStopwatchExpeditionId) return null;
    return dungeons.find((d) => d.id === pipStopwatchExpeditionId) || null;
  }, [pipStopwatchExpeditionId, dungeons]);
  const pipStopwatchExpedition = useMemo(() => {
    if (!pipStopwatchExpeditionId) return null;
    const dungeon = dungeons.find((d) => d.id === pipStopwatchExpeditionId) || null;
    if (dungeon) {
      return { name: dungeon.name, progress: getDungeonProgress(dungeon, dungeons) };
    }
    const major = majorDungeons.find((m) => m.id === pipStopwatchExpeditionId);
    return major ? { name: major.name, progress: null } : null;
  }, [pipStopwatchExpeditionId, dungeons, majorDungeons]);
  const ledgerCategories = useMemo(
    () => getActiveLedgerCategories(state),
    [state.ledgerCategories]
  );

  // The active task (`currentDungeonId`) is the single source of truth for
  // timer tag/category metadata in both timer modes. Countdown reads the task
  // directly, while Stopwatch, Header/Timer Settings and PiP read the stopwatch
  // draft, so mirror the task's resolved binding into the draft here. Clearing
  // the active task also clears task-derived metadata instead of leaking the
  // previous task's category/tag into unbound sessions.
  useEffect(() => {
    const store = useTimerStore.getState();
    const activeId = state.currentDungeonId || null;
    const sw = store.stopwatch;
    const swExpId = sw.expeditionId || null;
    if (!activeId) {
      if (swExpId) {
        store.patchStopwatch({ expeditionId: null, categoryId: null, tagId: undefined, tagAutoAssigned: false });
      }
      return;
    }
    const resolved = resolveTagAndCategoryFromDungeon(
      activeId,
      dungeons,
      majorDungeons,
      state.tags || [],
      ledgerCategories
    );
    const nextCategoryId = resolved.categoryId ?? null;
    const nextTagId = resolved.tagId;
    if (
      swExpId === activeId &&
      (sw.categoryId ?? null) === nextCategoryId &&
      sw.tagId === nextTagId &&
      !sw.tagAutoAssigned
    ) {
      return;
    }
    store.patchStopwatch({
      expeditionId: activeId,
      ...(swExpId !== activeId ? { event: '' } : {}),
      categoryId: nextCategoryId,
      tagId: nextTagId,
      tagAutoAssigned: false,
    });
  }, [state.currentDungeonId, state.tags, dungeons, majorDungeons, ledgerCategories]);

  const appendLedgerSegment = useCallback(
    (entry: {
      startMs: number;
      endMs: number;
      event: string;
      categoryId: string | null;
      tagId?: string;
      dungeonId?: string;
      goal?: string;
      note?: string;
      output?: string;
      location?: string;
      settlementDate?: string;
      isPause?: boolean;
      source: 'stopwatch' | 'countdown' | 'pause' | 'rest' | 'legacy_session';
      linkedSessionId?: string;
      settledDungeonId?: string;
      settledMinutes?: number;
      settledCoins?: number;
      settledXp?: number;
    }) => {
      if (entry.endMs <= entry.startMs) return;
      const settlementDate =
        entry.settlementDate || getSettlementDay(new Date(entry.startMs), state.timeSettings);
      const startedAt = new Date(entry.startMs).toISOString();
      const endedAt = new Date(entry.endMs).toISOString();
      const cleanGoal = entry.goal?.trim() || undefined;
      const cleanNote = entry.note?.trim() || undefined;
      const cleanOutput = entry.output?.trim() || undefined;
      const cleanLocation = entry.location?.trim() || undefined;
      setState((prev) => ({
        ...prev,
        ledgerEntries: sortLedgerEntries([
          ...(prev.ledgerEntries || []),
          {
            id: generateLedgerId(
              entry.source === 'rest' ? 'rst' : entry.isPause ? 'pau' : 'tim'
            ),
            settlementDate,
            startedAt,
            endedAt,
            event: entry.event.trim() || (entry.isPause ? 'Paused' : 'Untitled Activity'),
            categoryId: entry.categoryId,
            tagId: entry.tagId,
            dungeonId: entry.dungeonId,
            goal: cleanGoal,
            note: cleanNote,
            output: cleanOutput,
            location: cleanLocation,
            isPause: entry.isPause || undefined,
            source: entry.source,
            linkedSessionId: entry.linkedSessionId,
            settledDungeonId: entry.settledDungeonId,
            settledMinutes: entry.settledMinutes,
            settledCoins: entry.settledCoins,
            settledXp: entry.settledXp,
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
      const cleanLabel = label.trim() || 'Paused';
      appendLedgerSegment({
        startMs: pauseStartMs,
        endMs: pauseEndMs,
        event: cleanLabel,
        categoryId: null,
        isPause: true,
        source: 'pause',
      });
    },
    [appendLedgerSegment]
  );

  const logRestSegment = useCallback(
    (restStartMs: number, restEndMs: number) => {
      if (!Number.isFinite(restStartMs) || !Number.isFinite(restEndMs)) return;
      const cappedEndMs = Math.min(restEndMs, restStartMs + MAX_REST_LOG_MS);
      // Ignore skipped/aborted rests under the same threshold as short focus spans
      if (cappedEndMs - restStartMs < 30_000) return;
      appendLedgerSegment({
        startMs: restStartMs,
        endMs: cappedEndMs,
        event: 'Rest',
        categoryId: getLeisureCategoryId(ledgerCategories),
        source: 'rest',
      });
    },
    [appendLedgerSegment, ledgerCategories]
  );

  // Rest intervals live in component state (Countdown fixed/flexible rest and
  // the open-ended Stopwatch rest), so record them centrally when Rest ends:
  // this covers natural completion, skip/reset, mode switches and PiP.
  useEffect(() => {
    const persistStart = (ms: number) => {
      restStartedAtRef.current = ms;
      setRestStartedAtMs(ms);
      try {
        localStorage.setItem(REST_STARTED_AT_KEY, String(ms));
      } catch {}
    };
    const clearStart = () => {
      restStartedAtRef.current = null;
      setRestStartedAtMs(null);
      try {
        localStorage.removeItem(REST_STARTED_AT_KEY);
      } catch {}
    };

    if (isResting) {
      if (restStartedAtRef.current === null) {
        const store = useTimerStore.getState();
        let startMs = Date.now();
        if (isRestOvertime && restOvertimeStartMs !== null) {
          startMs =
            store.timerMode === 'stopwatch'
              ? restOvertimeStartMs
              : restOvertimeStartMs - restDuration * 60_000;
        } else if (timerEndTime !== null) {
          startMs = timerEndTime - restDuration * 60_000;
        }
        if (!Number.isFinite(startMs) || startMs <= 0 || startMs > Date.now()) {
          startMs = Date.now();
        }
        persistStart(startMs);
      }
    } else if (restStartedAtRef.current !== null) {
      const startMs = restStartedAtRef.current;
      const wasResting = prevIsRestingRef.current;
      clearStart();
      if (wasResting) {
        logRestSegment(startMs, Date.now());
      }
    }
    prevIsRestingRef.current = isResting;
  }, [
    isResting,
    isRestOvertime,
    restOvertimeStartMs,
    restDuration,
    timerEndTime,
    logRestSegment,
  ]);

  // Open-ended Rest (Stopwatch Rest and Flexible Rest overtime) auto-ends at
  // the 2h cap and resets to idle so an abandoned session cannot linger overnight.
  useEffect(() => {
    if (!isResting || !isRestOvertime) return;
    const startMs = restStartedAtRef.current;
    if (startMs === null) return;

    const fire = () => {
      if (restStartedAtRef.current === null) return;
      restStartedAtRef.current = null;
      setRestStartedAtMs(null);
      try {
        localStorage.removeItem(REST_STARTED_AT_KEY);
      } catch {}
      prevIsRestingRef.current = false;
      stopwatchRestTransitionLockRef.current = false;
      flexibleRestActionLockRef.current = false;
      countdownActiveRef.current = false;
      countdownEndTimeRef.current = null;
      logRestSegment(startMs, startMs + MAX_REST_LOG_MS);
      const store = useTimerStore.getState();
      const wasStopwatch = store.timerMode === 'stopwatch';
      setIsTimerActive(false);
      setTimerEndTime(null);
      setIsResting(false);
      setIsRestOvertime(false);
      setRestOvertimeStartMs(null);
      setDuration(focusDuration);
      store.setTimeLeft(focusDuration * 60);
      store.setRemainingMs(null);
      store.setRunStartTime(null);
      store.setPausedAt(null);
      store.setPauseReason('');
      if (wasStopwatch) {
        store.patchStopwatch({
          isRunning: false,
          isPaused: false,
          segmentStartMs: null,
          pauseStartMs: null,
          pauseEvent: '',
          accumulatedSec: 0,
          accumulatedMs: 0,
          uncommittedMs: 0,
        });
      } else {
        store.setTimerMode('countdown');
      }
    };

    const remainingMs = startMs + MAX_REST_LOG_MS - Date.now();
    if (remainingMs <= 0) {
      fire();
      return;
    }
    const timeout = window.setTimeout(fire, remainingMs);
    return () => window.clearTimeout(timeout);
  }, [
    isResting,
    isRestOvertime,
    restOvertimeStartMs,
    timerEndTime,
    restDuration,
    logRestSegment,
    focusDuration,
  ]);

  const commitStopwatchSpan = useCallback(
    (startMs: number, endMs: number) => {
      const store = useTimerStore.getState();
      const sw = store.stopwatch;
      const notes = store.sessionNotes;
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return;
      const durMs = endMs - startMs;
      const mins = computeSpanFocusMinutes(startMs, endMs, 0);
      const expId = sw.expeditionId || null;
      const dungeon = expId ? dungeons.find((d) => d.id === expId) : null;
      const majorDungeon = !dungeon && expId ? majorDungeons.find((m) => m.id === expId) : null;
      const boundResolved = expId
        ? resolveTagAndCategoryFromDungeon(
            expId,
            dungeons,
            majorDungeons,
            state.tags || [],
            ledgerCategories
          )
        : null;
      const ledgerCategoryId = expId
        ? (boundResolved?.categoryId ?? sw.categoryId ?? null)
        : (sw.categoryId ?? null);
      const ledgerTagId = expId ? boundResolved?.tagId : sw.tagId;
      const customEvent = sw.event.trim();
      const eventLabel = dungeon?.name || majorDungeon?.name || customEvent || 'Untitled Activity';
      const sessionNote =
        [
          notes.goal.trim() ? `Goal: ${notes.goal.trim()}` : '',
          notes.think.trim(),
          notes.output.trim() ? `Output: ${notes.output.trim()}` : '',
        ]
          .filter(Boolean)
          .join(' · ') || undefined;

      const taskBoundLocation = getEffectiveDungeonLocation(expId, dungeons, majorDungeons);
      const resolvedLocation =
        state.activeWorkstationSession?.location?.trim() ||
        taskBoundLocation ||
        getEffectiveTimerLocation(state, taskBoundLocation, new Date(endMs)) ||
        undefined;

      if (durMs >= 30_000 || mins >= 1) {
        const effectiveMins = Math.max(1, mins);
        const settlementDate = getSettlementDay(new Date(startMs), state.timeSettings);
        const sessionDistractions = {
          internal: store.distractions.internal || 0,
          external: store.distractions.external || 0,
          unavoidable: store.distractions.unavoidable || 0,
        };
        store._setDistractions({ internal: 0, external: 0, unavoidable: 0 });

        // Always record Stopwatch entries into Recent Sessions; Coins & XP accrue only when an Expedition is bound.
        let linkedSessionId: string | undefined;
        const sess = completeSession(
          expId,
          effectiveMins,
          effectiveMins,
          0,
          endMs,
          sessionDistractions,
          settlementDate,
          startMs,
          resolvedLocation,
          sessionNote,
          {
            source: 'stopwatch',
            activityName: customEvent || undefined,
            // Bound tasks use their effective tag inside completeSession; only
            // unbound stopwatch sessions use the manual draft tag.
            extraTagIds: expId ? undefined : (sw.tagId ? [sw.tagId] : undefined),
            skipRewards: !expId,
          }
        );
        if (sess?.id) linkedSessionId = sess.id;

        appendLedgerSegment({
          startMs,
          endMs,
          event: eventLabel,
          categoryId: ledgerCategoryId,
          tagId: ledgerTagId,
          dungeonId: expId || undefined,
          goal: notes.goal,
          note: notes.think,
          output: notes.output,
          location: resolvedLocation,
          source: 'stopwatch',
          linkedSessionId,
          settledDungeonId: expId || undefined,
          settledMinutes: expId ? effectiveMins : 0,
          settledCoins: sess?.coinsEarned || 0,
          settledXp: sess?.xpEarned || 0,
        });
      }
    },
    [dungeons, majorDungeons, state, ledgerCategories, completeSession, appendLedgerSegment]
  );

  const handleStartStopwatch = useCallback(() => {
    const store = useTimerStore.getState();
    const nowMs = Date.now();
    if (isResting || isRestOvertime) {
      stopwatchRestTransitionLockRef.current = false;
      flexibleRestActionLockRef.current = false;
      setIsResting(false);
      setIsRestOvertime(false);
      setRestOvertimeStartMs(null);
    } else if (isLooping && loopTarget > 0 && loopCount >= loopTarget) {
      setLoopCount(0);
    }
    // Ensure Countdown is never left running concurrently
    if (countdownActiveRef.current || store.pausedAt !== null) {
      countdownActiveRef.current = false;
      countdownEndTimeRef.current = null;
      setIsTimerActive(false);
      setTimerEndTime(null);
      setIsResting(false);
      setDuration(focusDuration);
      store.setTimeLeft(focusDuration * 60);
      store.setRemainingMs(null);
      store.setRunStartTime(null);
      store.setPausedAt(null);
    }
    store.setPauseReason('');
    store.setTimerMode('stopwatch');
    store.patchStopwatch({
      isRunning: true,
      isPaused: false,
      segmentStartMs: nowMs,
      pauseStartMs: null,
      pauseEvent: '',
      accumulatedSec: 0,
      accumulatedMs: 0,
      uncommittedMs: 0,
    });
    store.setRunStartTime(nowMs);
  }, [focusDuration, isResting, isRestOvertime, isLooping, loopTarget, loopCount]);

  const handlePauseStopwatch = useCallback(() => {
    const store = useTimerStore.getState();
    const plan = planStopwatchPause(store.stopwatch, Date.now());
    if (!plan.changed) return;
    store.setPauseReason('');
    store.patchStopwatch(plan.nextPatch);
  }, []);

  const handleResumeStopwatch = useCallback(() => {
    const store = useTimerStore.getState();
    const sw = store.stopwatch;
    const nowMs = Date.now();
    const plan = planStopwatchResume(sw, nowMs);
    if (!plan.changed) return;

    const pauseLabel = store.pauseReason.trim() || sw.pauseEvent.trim() || 'Paused';
    // Mutate Zustand synchronously FIRST so rapid double-clicks cannot double-commit the same span.
    store.setPauseReason('');
    store.patchStopwatch(plan.nextPatch);

    if (plan.commitFocusSpan) {
      commitStopwatchSpan(plan.commitFocusSpan.startMs, plan.commitFocusSpan.endMs);
    }
    if (plan.pauseSpan) {
      logLedgerPauseSegment(plan.pauseSpan.startMs, plan.pauseSpan.endMs, pauseLabel);
    }
  }, [commitStopwatchSpan, logLedgerPauseSegment]);

  const handleStopStopwatch = useCallback(() => {
    const store = useTimerStore.getState();
    const sw = store.stopwatch;
    const nowMs = Date.now();
    const plan = planStopwatchStop(sw, nowMs);
    if (!plan.changed) return;

    const pauseLabel = store.pauseReason.trim() || sw.pauseEvent.trim() || 'Paused';
    // Commit before clearing metadata/notes, but mark Stopwatch idle first to prevent double-stop.
    store.patchStopwatch({
      isRunning: false,
      isPaused: false,
      segmentStartMs: null,
      pauseStartMs: null,
      pauseEvent: '',
      accumulatedSec: 0,
      accumulatedMs: 0,
      uncommittedMs: 0,
    });
    if (plan.commitFocusSpan) {
      commitStopwatchSpan(plan.commitFocusSpan.startMs, plan.commitFocusSpan.endMs);
    }
    if (plan.pauseSpan) {
      logLedgerPauseSegment(plan.pauseSpan.startMs, plan.pauseSpan.endMs, pauseLabel);
    }
    store.setRunStartTime(null);
    store.clearSessionNotes();
    store.setPauseReason('');

    if (enableRest) {
      // Stopwatch Rest is open-ended count-up (no time limit); it runs until the next task starts.
      stopwatchRestTransitionLockRef.current = false;
      flexibleRestActionLockRef.current = false;
      countdownActiveRef.current = false;
      countdownEndTimeRef.current = null;
      setIsTimerActive(false);
      setTimerEndTime(null);
      setIsResting(true);
      setIsRestOvertime(true);
      setRestOvertimeStartMs(nowMs);
      store.setTimeLeft(0);
      store.setRemainingMs(null);
      store.setRunStartTime(null);
      store.setPausedAt(null);
    }
  }, [commitStopwatchSpan, logLedgerPauseSegment, enableRest]);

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
      if (countdownActiveRef.current || store.pausedAt !== null) {
        countdownActiveRef.current = false;
        countdownEndTimeRef.current = null;
        setIsTimerActive(false);
        setTimerEndTime(null);
        setIsResting(false);
        setDuration(focusDuration);
        store.setTimeLeft(focusDuration * 60);
        store.setRemainingMs(null);
        store.setRunStartTime(null);
        store.setPausedAt(null);
      }
      const stopPlan = planStopwatchStop(sw, nowMs);
      const pauseLabel = store.pauseReason.trim() || sw.pauseEvent.trim() || 'Paused';
      if (stopPlan.changed) {
        if (stopPlan.commitFocusSpan) {
          commitStopwatchSpan(stopPlan.commitFocusSpan.startMs, stopPlan.commitFocusSpan.endMs);
        }
        if (stopPlan.pauseSpan) {
          logLedgerPauseSegment(stopPlan.pauseSpan.startMs, stopPlan.pauseSpan.endMs, pauseLabel);
        }
      }
      store.clearSessionNotes();
      store.setPauseReason('');
      store.setTimerMode('stopwatch');
      store.patchStopwatch({
        isRunning: true,
        isPaused: false,
        segmentStartMs: nowMs,
        pauseStartMs: null,
        pauseEvent: '',
        event: next.event,
        categoryId: next.categoryId,
        tagId: next.tagId,
        tagAutoAssigned: false,
        expeditionId: next.expeditionId ?? null,
        accumulatedSec: 0,
        accumulatedMs: 0,
        uncommittedMs: 0,
      });
      store.setRunStartTime(nowMs);
      if (next.expeditionId) {
        setState((prev) => ({ ...prev, currentDungeonId: next.expeditionId || null }));
      }
    },
    [focusDuration, commitStopwatchSpan, logLedgerPauseSegment, setState]
  );

  const logCountdownSessionToLedger = useCallback(
    (session: any, options?: { keepNotes?: boolean }) => {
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
      const store = useTimerStore.getState();
      const notes = store.sessionNotes;
      const customNote = store.studyNote.trim() || store.stopwatch.event.trim();
      const isBound = Boolean(dungeonId);
      const ledgerCategoryId = isBound
        ? resolved.categoryId
        : (store.stopwatch.categoryId ?? resolved.categoryId ?? null);
      const ledgerTagId = isBound ? resolved.tagId : (store.stopwatch.tagId ?? resolved.tagId);
      appendLedgerSegment({
        startMs,
        endMs,
        event: dungeon?.name || customNote || 'Countdown Focus',
        categoryId: ledgerCategoryId,
        tagId: ledgerTagId,
        dungeonId,
        goal: notes.goal,
        note: notes.think,
        output: notes.output,
        location: session.location,
        source: 'countdown',
        linkedSessionId: session.id,
        settledDungeonId: dungeonId,
        settledMinutes: dungeonId ? getSessionEffectiveMinutes(session) : 0,
        settledCoins: session.coinsEarned || 0,
        settledXp: session.xpEarned || 0,
      });
      if (!options?.keepNotes) {
        store.clearSessionNotes();
      }
      store.setPauseReason('');
    },
    [dungeons, majorDungeons, state.tags, ledgerCategories, appendLedgerSegment]
  );

  const logBackfilledSessionToLedger = useCallback(
    (session: StudySession | null | undefined) => {
      if (!session) return;
      const startIso = session.startTime;
      const endIso = session.endTime || session.timestamp;
      if (!startIso || !endIso) return;
      const startMs = new Date(startIso).getTime();
      const endMs = new Date(endIso).getTime();
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return;

      const dungeonId =
        session.dungeonId && session.dungeonId !== 'free_study' ? session.dungeonId : undefined;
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
      const parsedNote = parseSessionNoteToLedgerFields(session.note);

      appendLedgerSegment({
        startMs,
        endMs,
        event: dungeon?.name?.trim() || session.activityName?.trim() || 'Routine Backfill',
        categoryId: resolved.categoryId,
        tagId: resolved.tagId,
        dungeonId,
        goal: parsedNote.goal,
        note: parsedNote.note,
        output: parsedNote.output,
        location: session.location,
        settlementDate: session.assignedDateStr,
        source: 'legacy_session',
        linkedSessionId: session.id,
        settledDungeonId: dungeonId,
        settledMinutes: dungeonId ? getSessionEffectiveMinutes(session) : 0,
        settledCoins: session.coinsEarned || 0,
        settledXp: session.xpEarned || 0,
      });
    },
    [dungeons, majorDungeons, state.tags, ledgerCategories, appendLedgerSegment]
  );

  const commitCountdownSplitSpan = useCallback(
    (startMs: number, endMs: number) => {
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return;
      const store = useTimerStore.getState();
      const notes = store.sessionNotes;
      const focusMins = computeSpanFocusMinutes(startMs, endMs, 1);
      const dungeonId = state.currentDungeonId || null;
      const settlementDate = getSettlementDay(new Date(startMs), state.timeSettings);
      const sessionDistractions = {
        internal: store.distractions.internal || 0,
        external: store.distractions.external || 0,
        unavoidable: store.distractions.unavoidable || 0,
      };
      store._setDistractions({ internal: 0, external: 0, unavoidable: 0 });

      const taskBoundLocation = getEffectiveDungeonLocation(dungeonId, dungeons, majorDungeons);
      const resolvedLocation =
        state.activeWorkstationSession?.location?.trim() ||
        taskBoundLocation ||
        getEffectiveTimerLocation(state, taskBoundLocation, new Date(endMs)) ||
        undefined;
      const sessionNote =
        [
          notes.goal.trim() ? `Goal: ${notes.goal.trim()}` : '',
          notes.think.trim(),
          notes.output.trim() ? `Output: ${notes.output.trim()}` : '',
        ]
          .filter(Boolean)
          .join(' · ') || undefined;

      const manualTagId = dungeonId ? undefined : store.stopwatch.tagId;
      const sess = completeSession(
        dungeonId,
        focusMins,
        focusMins,
        0,
        endMs,
        sessionDistractions,
        settlementDate,
        startMs,
        resolvedLocation,
        sessionNote,
        {
          source: 'countdown',
          extraTagIds: manualTagId ? [manualTagId] : undefined,
          skipRewards: !dungeonId,
        }
      );
      if (sess) {
        logCountdownSessionToLedger(sess, { keepNotes: true });
      }
    },
    [state, dungeons, majorDungeons, completeSession, logCountdownSessionToLedger]
  );

  const clearRestOvertime = useCallback(() => {
    flexibleRestActionLockRef.current = false;
    setIsRestOvertime(false);
    setRestOvertimeStartMs(null);
  }, []);

  const startNextFocusFromOvertime = useCallback((): boolean => {
    const store = useTimerStore.getState();
    if (!isResting || !isRestOvertime || store.timerMode !== 'countdown') return false;
    if (flexibleRestActionLockRef.current) return false;
    flexibleRestActionLockRef.current = true;
    const nowMs = Date.now();
    const prevCompleted = store.lastCompletedSession;
    if (prevCompleted) {
      store.setLastCompletedSession({ ...prevCompleted, timestamp: nowMs });
    }
    store.setStudyNote('');
    store.setPauseReason('');
    store.setPausedAt(null);
    store.setRemainingMs(null);
    store.setRunStartTime(nowMs);

    let nextLoopCount = loopCount + 1;
    if (isLooping && loopTarget > 0 && nextLoopCount >= loopTarget) {
      nextLoopCount = 0;
    }
    setLoopCount(nextLoopCount);

    setDuration(focusDuration);
    store.setTimeLeft(focusDuration * 60);
    setIsResting(false);
    setIsRestOvertime(false);
    setRestOvertimeStartMs(null);
    const endMs = nowMs + focusDuration * 60_000;
    setIsTimerActive(true);
    setTimerEndTime(endMs);
    countdownActiveRef.current = true;
    countdownEndTimeRef.current = endMs;
    return true;
  }, [isResting, isRestOvertime, loopCount, isLooping, loopTarget, focusDuration]);

  const toggleTimerPip = useCallback((): boolean => {
    const store = useTimerStore.getState();
    const nowMs = Date.now();
    if (isRestOvertime) {
      return startNextFocusFromOvertime();
    }
    if (countdownActiveRef.current) {
      const plan = planCountdownPause({
        isActive: true,
        isResting,
        durationMinutes: duration,
        endTime: countdownEndTimeRef.current,
        remainingMs: store.remainingMs,
        timeLeft: store.timeLeft,
        runStartTime: store.runStartTime,
        nowMs,
      });
      if (!plan.changed) return false;
      countdownActiveRef.current = false;
      countdownEndTimeRef.current = null;
      store.setRemainingMs(plan.remainingMs);
      store.setTimeLeft(plan.timeLeftSec);
      store.setRunStartTime(plan.runStartTimeMs);
      store.setPausedAt(plan.pausedAtMs);
      store.setPauseReason('');
      setIsTimerActive(false);
      setTimerEndTime(null);
      return false;
    } else {
      const pauseLabel = store.pauseReason.trim() || 'Paused';
      const plan = planCountdownResume({
        isActive: false,
        isResting,
        durationMinutes: duration,
        remainingMs: store.remainingMs,
        timeLeft: store.timeLeft,
        runStartTime: store.runStartTime,
        pausedAt: store.pausedAt,
        nowMs,
      });
      if (!plan.changed) return false;

      if (!isResting && isLooping && loopTarget > 0 && loopCount >= loopTarget) {
        setLoopCount(0);
      }
      // Lock in resumed state synchronously FIRST so rapid clicks cannot double-commit pre-pause segments.
      countdownActiveRef.current = true;
      countdownEndTimeRef.current = plan.nextEndTimeMs;
      store.setPausedAt(null);
      store.setRemainingMs(null);
      store.setPauseReason('');
      store.setRunStartTime(plan.nextRunStartTimeMs);
      setIsTimerActive(true);
      setTimerEndTime(plan.nextEndTimeMs);

      if (plan.commitFocusSpan) {
        commitCountdownSplitSpan(plan.commitFocusSpan.startMs, plan.commitFocusSpan.endMs);
      }
      if (plan.pauseSpan) {
        logLedgerPauseSegment(plan.pauseSpan.startMs, plan.pauseSpan.endMs, pauseLabel);
      }
      return true;
    }
  }, [
    isResting,
    isRestOvertime,
    startNextFocusFromOvertime,
    duration,
    isLooping,
    loopTarget,
    loopCount,
    commitCountdownSplitSpan,
    logLedgerPauseSegment,
  ]);

  const handleSwitchTimerMode = useCallback(
    (targetMode: TimerMode) => {
      const store = useTimerStore.getState();
      if (store.timerMode === targetMode) return;
      flexibleRestActionLockRef.current = false;
      setIsRestOvertime(false);
      setRestOvertimeStartMs(null);
      const nowMs = Date.now();
      const sw = store.stopwatch;

      if (targetMode === 'stopwatch') {
        // Countdown (Pomodoro) -> Stopwatch (Count-up)
        const plan = planCountdownToStopwatch({
          isActive: countdownActiveRef.current,
          isResting,
          durationMinutes: duration,
          endTime: countdownEndTimeRef.current,
          remainingMs: store.remainingMs,
          timeLeft: store.timeLeft,
          pausedAt: store.pausedAt,
          runStartTime: store.runStartTime,
          nowMs,
        });

        // Stop & reset countdown cleanly so both timers never run concurrently
        countdownActiveRef.current = false;
        countdownEndTimeRef.current = null;
        setIsTimerActive(false);
        setTimerEndTime(null);
        setIsResting(false);
        setDuration(focusDuration);
        store.setTimeLeft(focusDuration * 60);
        store.setRemainingMs(null);
        store.setRunStartTime(null);
        store.setPausedAt(null);

        // Carry over shared Expedition, Activity note, and resolved Category/Tag
        const targetExpId = state.currentDungeonId || sw.expeditionId || null;
        const resolved = resolveTagAndCategoryFromDungeon(
          targetExpId || undefined,
          dungeons,
          majorDungeons,
          state.tags || [],
          ledgerCategories
        );
        const syncedEvent = targetExpId
          ? ''
          : store.studyNote.trim() || sw.event.trim();

        store.setTimerMode('stopwatch');
        if (plan.kind === 'transfer') {
          store.patchStopwatch({
            isRunning: true,
            isPaused: plan.isPaused,
            segmentStartMs: plan.isPaused ? null : nowMs,
            pauseStartMs: plan.pauseStartMs,
            pauseEvent: plan.isPaused ? store.pauseReason : '',
            accumulatedMs: plan.elapsedMs,
            accumulatedSec: Math.floor(plan.elapsedMs / 1000),
            uncommittedMs: plan.elapsedMs,
            expeditionId: targetExpId,
            event: syncedEvent,
            categoryId: sw.categoryId ?? resolved.categoryId ?? null,
            tagId: sw.tagId ?? resolved.tagId,
            tagAutoAssigned: targetExpId ? false : sw.tagAutoAssigned,
          });
        } else {
          store.patchStopwatch({
            expeditionId: targetExpId,
            event: syncedEvent,
            categoryId: sw.categoryId ?? resolved.categoryId ?? null,
            tagId: sw.tagId ?? resolved.tagId,
            tagAutoAssigned: targetExpId ? false : sw.tagAutoAssigned,
          });
        }
        if (plan.kind === 'transfer' && plan.isRunning && !plan.isPaused) {
          store.setRunStartTime(nowMs - plan.elapsedMs);
        }
      } else {
        // Stopwatch (Count-up) -> Countdown (Pomodoro)
        const plan = planStopwatchToCountdown({
          stopwatch: sw,
          focusDurationMinutes: focusDuration,
          nowMs,
        });

        if (plan.shouldCommitStopwatchFirst) {
          const stopPlan = planStopwatchStop(sw, nowMs);
          const pauseLabel = store.pauseReason.trim() || sw.pauseEvent.trim() || 'Paused';
          if (stopPlan.commitFocusSpan) {
            commitStopwatchSpan(stopPlan.commitFocusSpan.startMs, stopPlan.commitFocusSpan.endMs);
          }
          if (stopPlan.pauseSpan) {
            logLedgerPauseSegment(stopPlan.pauseSpan.startMs, stopPlan.pauseSpan.endMs, pauseLabel);
          }
          store.clearSessionNotes();
          store.setPauseReason('');
        }

        // Sync Expedition & Activity note into Countdown state
        const targetExpId = sw.expeditionId ?? state.currentDungeonId ?? null;
        if (targetExpId !== state.currentDungeonId) {
          setState((prev) => ({ ...prev, currentDungeonId: targetExpId }));
        }
        if (sw.event.trim()) {
          store.setStudyNote(sw.event.trim());
        }

        // Clear Stopwatch running state (preserve metadata)
        store.patchStopwatch({
          isRunning: false,
          isPaused: false,
          segmentStartMs: null,
          pauseStartMs: null,
          pauseEvent: '',
          accumulatedSec: 0,
          accumulatedMs: 0,
          uncommittedMs: 0,
        });

        store.setTimerMode('countdown');
        setIsResting(false);
        setDuration(plan.durationMinutes);
        store.setTimeLeft(plan.timeLeftSec);
        store.setRemainingMs(plan.countdownActive ? null : plan.remainingMs);
        store.setRunStartTime(plan.runStartTimeMs);
        store.setPausedAt(plan.pausedAtMs);
        countdownActiveRef.current = plan.countdownActive;
        countdownEndTimeRef.current = plan.endTimeMs;
        setIsTimerActive(plan.countdownActive);
        setTimerEndTime(plan.endTimeMs);
      }
    },
    [
      isTimerActive,
      isResting,
      duration,
      timerEndTime,
      focusDuration,
      state.currentDungeonId,
      state.tags,
      dungeons,
      majorDungeons,
      ledgerCategories,
      commitStopwatchSpan,
      logLedgerPauseSegment,
      setState,
    ]
  );

  const handleBindTagToExpedition = useCallback(
    (expeditionId: string, tagId: string | undefined) => {
      if (!expeditionId) return;
      const nextTags = tagId ? [tagId] : [];
      if (dungeons.some((d) => d.id === expeditionId)) {
        setDungeons((prev) =>
          prev.map((d) => (d.id === expeditionId ? { ...d, tags: nextTags } : d))
        );
      } else if (majorDungeons.some((m) => m.id === expeditionId)) {
        setMajorDungeons((prev) =>
          prev.map((m) => (m.id === expeditionId ? { ...m, tags: nextTags } : m))
        );
      } else {
        return;
      }
      setState((prev) => ({ ...prev, lastUpdated: new Date().toISOString() }));
    },
    [dungeons, majorDungeons, setDungeons, setMajorDungeons, setState]
  );

  const resetTimerPip = useCallback(() => {
    countdownActiveRef.current = false;
    countdownEndTimeRef.current = null;
    flexibleRestActionLockRef.current = false;
    setIsTimerActive(false);
    setTimerEndTime(null);
    setIsResting(false);
    setIsRestOvertime(false);
    setRestOvertimeStartMs(null);
    setDuration(focusDuration);
    useTimerStore.getState().setTimeLeft(focusDuration * 60);
    useTimerStore.getState().setRemainingMs(null);
    useTimerStore.getState().setStudyNote('');
    useTimerStore.getState().setRunStartTime(null);
    useTimerStore.getState().setPausedAt(null);
    setLoopCount(0);
  }, [focusDuration]);

  const skipSessionPip = useCallback(() => {
    if (isRestOvertime) {
      startNextFocusFromOvertime();
      return;
    }
    setIsTimerActive(true);
    setTimerEndTime(Date.now() - 1000);
  }, [isRestOvertime, startNextFocusFromOvertime]);

  /**
   * The timer's note box writes straight through to the session, and
   * `updateSession` mirrors `note` into that day's journal bullet. Keeping the
   * line-building in one place is why this callback no longer touches
   * `dailyLogs` itself — three copies of that logic used to disagree.
   */
  const handleSaveNotePip = useCallback((sessionId: string, _timestamp: number, _duration: number, _dungeonName: string, noteText: string) => {
    updateSession(sessionId, { note: noteText.trim() });
  }, [updateSession]);

  const handleResetStopwatch = useCallback(() => {
    stopwatchRestTransitionLockRef.current = false;
    flexibleRestActionLockRef.current = false;
    countdownActiveRef.current = false;
    countdownEndTimeRef.current = null;
    setIsResting(false);
    setIsRestOvertime(false);
    setRestOvertimeStartMs(null);
    setIsTimerActive(false);
    setTimerEndTime(null);
    const store = useTimerStore.getState();
    store.patchStopwatch({
      isRunning: false,
      isPaused: false,
      segmentStartMs: null,
      pauseStartMs: null,
      pauseEvent: '',
      accumulatedSec: 0,
      accumulatedMs: 0,
      uncommittedMs: 0,
    });
    store.setPauseReason('');
    store.setRunStartTime(null);
    store._setDistractions({ internal: 0, external: 0, unavoidable: 0 });
    setLoopCount(0);
  }, []);

  const handleStopwatchRestEnd = useCallback(() => {
    const store = useTimerStore.getState();
    if (store.timerMode !== 'stopwatch') return;
    if (stopwatchRestTransitionLockRef.current) return;
    stopwatchRestTransitionLockRef.current = true;
    flexibleRestActionLockRef.current = false;
    const nowMs = Date.now();
    const restPlan = planStopwatchRestEnd({
      isLooping,
      loopTarget,
      loopCount,
    });
    setLoopCount(restPlan.nextLoopCount);

    countdownActiveRef.current = false;
    countdownEndTimeRef.current = null;
    setIsTimerActive(false);
    setTimerEndTime(null);
    setIsResting(false);
    setIsRestOvertime(false);
    setRestOvertimeStartMs(null);
    setDuration(focusDuration);
    store.setTimeLeft(focusDuration * 60);
    store.setRemainingMs(null);
    store.setPausedAt(null);
    store.setStudyNote('');
    store.setPauseReason('');
    store.setTimerMode('stopwatch');

    if (restPlan.shouldStartNextStopwatch) {
      store.patchStopwatch({
        isRunning: true,
        isPaused: false,
        segmentStartMs: nowMs,
        pauseStartMs: null,
        pauseEvent: '',
        accumulatedSec: 0,
        accumulatedMs: 0,
        uncommittedMs: 0,
      });
      store.setRunStartTime(nowMs);
    } else {
      store.patchStopwatch({
        isRunning: false,
        isPaused: false,
        segmentStartMs: null,
        pauseStartMs: null,
        pauseEvent: '',
        accumulatedSec: 0,
        accumulatedMs: 0,
        uncommittedMs: 0,
      });
      store.setRunStartTime(null);
    }
  }, [focusDuration, isLooping, loopTarget, loopCount]);

  const longTimerAutoPauseMs = resolveLongTimerAutoPauseMs(state.longTimerAutoPauseMinutes);
  const longTimerAutoPauseMinutes =
    longTimerAutoPauseMs !== null
      ? Math.round(longTimerAutoPauseMs / 60_000)
      : DEFAULT_LONG_TIMER_AUTO_PAUSE_MINUTES;
  const longTimerCheckInAlert = state.longTimerCheckInAlert !== false;

  const notifyLongTimerEvent = useCallback(
    (title: string, body: string, tag: string) => {
      if (!longTimerCheckInAlert) return;
      playSound('calculate', state.soundVolume ?? 0.5, state.soundEnabled !== false);
      try {
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
        const options = {
          body,
          icon: '/pwa-icon.svg',
          tag,
          renotify: true,
        };
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready
            .then((reg) => reg.showNotification(title, options))
            .catch(() => {
              try {
                new Notification(title, options);
              } catch {}
            });
        } else {
          new Notification(title, options);
        }
      } catch {}
    },
    [longTimerCheckInAlert, state.soundEnabled, state.soundVolume]
  );

  // Soft reminder during Stopwatch Rest: plays a gentle alert once target minutes are reached
  // while keeping Stopwatch Rest counting up uninterrupted.
  useEffect(() => {
    if (!isResting || !isRestOvertime || restOvertimeStartMs === null) {
      stopwatchRestReminderFiredRef.current = null;
      return;
    }
    if (!stopwatchRestReminderEnabled) return;

    const checkReminder = () => {
      const isStopwatchRest = useTimerStore.getState().timerMode === 'stopwatch' && isResting && isRestOvertime;
      if (
        !shouldTriggerStopwatchRestReminder({
          isStopwatchRest,
          reminderEnabled: stopwatchRestReminderEnabled,
          reminderMinutes: stopwatchRestReminderMinutes,
          restStartMs: restOvertimeStartMs,
          nowMs: Date.now(),
          alreadyNotified: stopwatchRestReminderFiredRef.current === restOvertimeStartMs,
        })
      ) {
        return;
      }
      stopwatchRestReminderFiredRef.current = restOvertimeStartMs;
      playSound('success', state.soundVolume ?? 0.5, state.soundEnabled !== false);
      try {
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
        const willContinue = planStopwatchRestEnd({ isLooping, loopTarget, loopCount }).shouldStartNextStopwatch;
        const title = `Rest Reminder (${stopwatchRestReminderMinutes}m)`;
        const body = willContinue
          ? 'Time to start your next task whenever you are ready. Rest keeps counting.'
          : 'Rest target reached. Finish Rest whenever you are ready.';
        const options = {
          body,
          icon: '/pwa-icon.svg',
          tag: 'stopwatch_rest_reminder',
          renotify: true,
        };
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready
            .then((reg) => reg.showNotification(title, options))
            .catch(() => {
              try {
                new Notification(title, options);
              } catch {}
            });
        } else {
          new Notification(title, options);
        }
      } catch {}
    };

    checkReminder();
    const id = window.setInterval(checkReminder, 1000);
    return () => window.clearInterval(id);
  }, [
    isResting,
    isRestOvertime,
    restOvertimeStartMs,
    stopwatchRestReminderEnabled,
    stopwatchRestReminderMinutes,
    state.soundEnabled,
    state.soundVolume,
    isLooping,
    loopTarget,
    loopCount,
  ]);

  // Pause a focused timer once it reaches the configured safety limit,
  // fire a gentle 10-minute pre-pause reminder when enabled, and offer trim recovery.
  useEffect(() => {
    if (longTimerAutoPauseMs === null) return;
    const stopwatchActive = isStopwatchRunning && !isStopwatchPaused && !isResting;
    const countdownActive =
      isTimerActive && !isResting && focusDuration * 60_000 > longTimerAutoPauseMs;
    if (!stopwatchActive && !countdownActive) return;

    const mode: 'stopwatch' | 'countdown' = stopwatchActive ? 'stopwatch' : 'countdown';
    if (longTimerModeRef.current !== mode) {
      longTimerModeRef.current = mode;
      longTimerBaselineRef.current = 0;
      longTimerWarningBaselineRef.current = null;
    }

    const resolveActivityLabel = (): string => {
      const store = useTimerStore.getState();
      if (mode === 'stopwatch') {
        const expId = store.stopwatch.expeditionId;
        const bound =
          (expId && (dungeons.find((d) => d.id === expId) || majorDungeons.find((m) => m.id === expId))) ||
          null;
        return bound?.name || store.stopwatch.event.trim() || 'Stopwatch';
      }
      const expId = state.currentDungeonId;
      const bound =
        (expId && (dungeons.find((d) => d.id === expId) || majorDungeons.find((m) => m.id === expId))) ||
        null;
      return bound?.name || store.studyNote.trim() || 'Focus timer';
    };

    const checkLongTimer = () => {
      if (longTimerPromptOpenRef.current) return;
      const now = Date.now();
      let elapsedMs = 0;
      let segmentStartMs = now;

      if (mode === 'stopwatch') {
        const sw = useTimerStore.getState().stopwatch;
        if (!sw.isRunning || sw.isPaused) return;
        elapsedMs = getStopwatchElapsedMs(sw, now);
        const uncommittedMs = getStopwatchUncommittedMs(sw, now);
        segmentStartMs =
          uncommittedMs > 0 ? now - uncommittedMs : (sw.segmentStartMs ?? now - elapsedMs);
      } else {
        const store = useTimerStore.getState();
        const targetMs = Math.max(1, focusDuration) * 60_000;
        const remainingMs =
          timerEndTime !== null && Number.isFinite(timerEndTime)
            ? Math.max(0, timerEndTime - now)
            : Math.max(0, store.timeLeft * 1000);
        elapsedMs = Math.max(0, targetMs - remainingMs);
        segmentStartMs =
          store.runStartTime !== null && Number.isFinite(store.runStartTime)
            ? store.runStartTime
            : now - elapsedMs;
      }

      if (elapsedMs + 1500 < longTimerBaselineRef.current) {
        longTimerBaselineRef.current = 0;
        longTimerWarningBaselineRef.current = null;
      }

      const sinceBaselineMs = elapsedMs - longTimerBaselineRef.current;

      // 10-minute pre-pause check-in nudge (strictly before auto-pause triggers)
      if (
        shouldTriggerLongTimerWarning({ sinceBaselineMs, limitMs: longTimerAutoPauseMs }) &&
        longTimerWarningBaselineRef.current !== longTimerBaselineRef.current
      ) {
        longTimerWarningBaselineRef.current = longTimerBaselineRef.current;
        const remainingMin = Math.max(1, Math.ceil((longTimerAutoPauseMs - sinceBaselineMs) / 60_000));
        const elapsedMin = Math.max(1, Math.round(elapsedMs / 60_000));
        const label = resolveActivityLabel();
        notifyLongTimerEvent(
          'Still focusing?',
          `${label} has been running for ${formatMinutesCompact(elapsedMin)} — auto-pauses in ${remainingMin}m.`,
          'long_timer_warning'
        );
      }

      if (sinceBaselineMs < longTimerAutoPauseMs) return;

      const label = resolveActivityLabel();
      longTimerPromptOpenRef.current = true;
      setLongTimerPausePrompt({
        mode,
        activityLabel: label,
        limitMinutes: longTimerAutoPauseMinutes,
        segmentStartMs,
        pausedAtMs: now,
        elapsedMs,
      });
      if (mode === 'stopwatch') {
        handlePauseStopwatch();
      } else {
        toggleTimerPip();
      }
      notifyLongTimerEvent(
        'Timer Auto-Paused',
        `${label} reached your ${formatMinutesCompact(longTimerAutoPauseMinutes)} safety limit and paused. Open the app to continue or trim.`,
        'long_timer_paused'
      );
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkLongTimer();
      }
    };

    checkLongTimer();
    const interval = window.setInterval(checkLongTimer, 500);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    longTimerAutoPauseMs,
    longTimerAutoPauseMinutes,
    isTimerActive,
    isResting,
    isStopwatchRunning,
    isStopwatchPaused,
    timerEndTime,
    focusDuration,
    dungeons,
    majorDungeons,
    state.currentDungeonId,
    handlePauseStopwatch,
    toggleTimerPip,
    notifyLongTimerEvent,
  ]);

  useEffect(() => {
    if (!longTimerPausePrompt) return;
    const stillPaused =
      longTimerPausePrompt.mode === 'stopwatch'
        ? isStopwatchRunning && isStopwatchPaused
        : !isTimerActive && timerPausedAt !== null && !isResting;
    if (!stillPaused) {
      longTimerPromptOpenRef.current = false;
      setLongTimerPausePrompt(null);
    }
  }, [
    longTimerPausePrompt,
    isStopwatchRunning,
    isStopwatchPaused,
    isTimerActive,
    timerPausedAt,
    isResting,
  ]);

  const handleLongTimerContinue = useCallback(() => {
    const prompt = longTimerPausePrompt;
    if (!prompt) return;
    longTimerPromptOpenRef.current = false;
    longTimerWarningBaselineRef.current = null;
    const now = Date.now();

    if (prompt.mode === 'stopwatch') {
      const sw = useTimerStore.getState().stopwatch;
      longTimerModeRef.current = 'stopwatch';
      longTimerBaselineRef.current = getStopwatchElapsedMs(sw, now);
      setLongTimerPausePrompt(null);
      handleResumeStopwatch();
      return;
    }

    const store = useTimerStore.getState();
    const targetMs = Math.max(1, focusDuration) * 60_000;
    const remainingMs =
      store.remainingMs !== null && Number.isFinite(store.remainingMs)
        ? store.remainingMs
        : Math.max(0, store.timeLeft * 1000);
    longTimerModeRef.current = 'countdown';
    longTimerBaselineRef.current = Math.max(0, targetMs - remainingMs);
    setLongTimerPausePrompt(null);
    toggleTimerPip();
  }, [longTimerPausePrompt, focusDuration, handleResumeStopwatch, toggleTimerPip]);

  const handleLongTimerKeepPaused = useCallback(() => {
    const prompt = longTimerPausePrompt;
    if (!prompt) return;
    longTimerPromptOpenRef.current = false;
    longTimerWarningBaselineRef.current = null;
    const now = Date.now();

    if (prompt.mode === 'stopwatch') {
      const sw = useTimerStore.getState().stopwatch;
      longTimerModeRef.current = 'stopwatch';
      longTimerBaselineRef.current = getStopwatchElapsedMs(sw, now);
    } else {
      const store = useTimerStore.getState();
      const targetMs = Math.max(1, focusDuration) * 60_000;
      const remainingMs =
        store.remainingMs !== null && Number.isFinite(store.remainingMs)
          ? store.remainingMs
          : Math.max(0, store.timeLeft * 1000);
      longTimerModeRef.current = 'countdown';
      longTimerBaselineRef.current = Math.max(0, targetMs - remainingMs);
    }

    setLongTimerPausePrompt(null);
  }, [longTimerPausePrompt, focusDuration]);

  const handleLongTimerTrimAndFinish = useCallback(
    (trimmedEndMs: number, tailMode: LongTimerTailMode) => {
      const prompt = longTimerPausePrompt;
      if (!prompt) return;
      longTimerPromptOpenRef.current = false;
      longTimerBaselineRef.current = 0;
      longTimerWarningBaselineRef.current = null;
      setLongTimerPausePrompt(null);

      const plan = planTrimmedLongTimerStop({
        startMs: prompt.segmentStartMs,
        pausedAtMs: prompt.pausedAtMs,
        trimmedEndMs,
        tailMode,
      });

      const store = useTimerStore.getState();

      if (prompt.mode === 'stopwatch') {
        // Mark stopwatch idle first so nothing can double-commit.
        store.patchStopwatch({
          isRunning: false,
          isPaused: false,
          segmentStartMs: null,
          pauseStartMs: null,
          pauseEvent: '',
          accumulatedSec: 0,
          accumulatedMs: 0,
          uncommittedMs: 0,
        });
        store.setRunStartTime(null);
        store.setPauseReason('');

        if (plan.focusSpan) {
          commitStopwatchSpan(plan.focusSpan.startMs, plan.focusSpan.endMs);
        } else {
          store._setDistractions({ internal: 0, external: 0, unavoidable: 0 });
        }
        store.clearSessionNotes();
      } else {
        if (plan.focusSpan) {
          const settlementDate = getSettlementDay(
            new Date(plan.focusSpan.startMs),
            state.timeSettings
          );
          const sessionDistractions = {
            internal: store.distractions.internal || 0,
            external: store.distractions.external || 0,
            unavoidable: store.distractions.unavoidable || 0,
          };
          store._setDistractions({ internal: 0, external: 0, unavoidable: 0 });
          const taskBoundLocation = getEffectiveDungeonLocation(
            state.currentDungeonId,
            dungeons,
            majorDungeons
          );
          const resolvedLocation =
            state.activeWorkstationSession?.location?.trim() ||
            taskBoundLocation ||
            getEffectiveTimerLocation(state, taskBoundLocation, new Date(plan.focusSpan.endMs)) ||
            undefined;
          const noteText = store.studyNote.trim() || undefined;
          const sess = completeSession(
            state.currentDungeonId,
            plan.focusSpan.focusMinutes,
            plan.focusSpan.focusMinutes,
            0,
            plan.focusSpan.endMs,
            sessionDistractions,
            settlementDate,
            plan.focusSpan.startMs,
            resolvedLocation,
            noteText
          );
          if (sess) {
            logCountdownSessionToLedger(sess);
          }
        }
        resetTimerPip();
        store.clearSessionNotes();
      }

      if (plan.tailSpan) {
        if (plan.tailMode === 'rest') {
          appendLedgerSegment({
            startMs: plan.tailSpan.startMs,
            endMs: plan.tailSpan.endMs,
            event: 'Rest',
            categoryId: getLeisureCategoryId(ledgerCategories),
            source: 'rest',
          });
        } else if (plan.tailMode === 'pause') {
          logLedgerPauseSegment(plan.tailSpan.startMs, plan.tailSpan.endMs, 'Unattended');
        }
      }
    },
    [
      longTimerPausePrompt,
      commitStopwatchSpan,
      state,
      dungeons,
      majorDungeons,
      completeSession,
      logCountdownSessionToLedger,
      resetTimerPip,
      appendLedgerSegment,
      ledgerCategories,
      logLedgerPauseSegment,
    ]
  );

  const handleLongTimerDiscard = useCallback(() => {
    const prompt = longTimerPausePrompt;
    if (!prompt) return;
    longTimerPromptOpenRef.current = false;
    longTimerBaselineRef.current = 0;
    longTimerWarningBaselineRef.current = null;
    setLongTimerPausePrompt(null);

    const store = useTimerStore.getState();
    if (prompt.mode === 'stopwatch') {
      handleResetStopwatch();
    } else {
      resetTimerPip();
    }
    store.clearSessionNotes();
  }, [longTimerPausePrompt, handleResetStopwatch, resetTimerPip]);

  const handleCreateTag = useCallback(
    (name: string, color: TagColor, categoryId?: string | null): Tag | null => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const existing = (state.tags || []).find(
        (t) => !t.archived && t.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (existing) return existing;
      const newTag: Tag = {
        id: generateTagId(),
        name: trimmed,
        color,
        ...(categoryId ? { categoryId } : {}),
      };
      setState((prev) => ({
        ...prev,
        tags: [...(prev.tags || []), newTag],
      }));
      return newTag;
    },
    [state.tags]
  );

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
        <Suspense fallback={null}>
        <PipDutyRail
          pipWindow={pipWindow}
          state={state}
          setState={setState}
          syncToCloud={syncToCloud}
        >
        <CompactTimer
          timerMode={pipTimerMode}
          endTime={timerEndTime}
          isActive={isTimerActive}
          isResting={isResting}
          isRestOvertime={isRestOvertime}
          currentDungeon={pipTimerMode === 'stopwatch' ? pipStopwatchDungeon : (currentDungeon || null)}
          _duration={duration}
          toggleTimer={() => {
            if (pipTimerMode === 'stopwatch') {
              if (isResting) {
                handleStopwatchRestEnd();
                return;
              }
              const sw = useTimerStore.getState().stopwatch;
              if (!sw.isRunning) handleStartStopwatch();
              else if (sw.isPaused) handleResumeStopwatch();
              else handlePauseStopwatch();
              return;
            }
            toggleTimerPip();
          }}
          resetTimer={() => {
            if (pipTimerMode === 'stopwatch') {
              handleResetStopwatch();
              return;
            }
            resetTimerPip();
          }}
          skipSession={() => {
            if (pipTimerMode === 'stopwatch') {
              if (isResting) handleStopwatchRestEnd();
              else handleStopStopwatch();
              return;
            }
            skipSessionPip();
          }}
          timerSkipVictoryMode={state.timerSkipVictoryMode}
          _requireFocusConfirmation={state.requireFocusConfirmation}
          lastCompletionRewards={state.lastCompletionRewards}
          pipVictorySummary={pipVictorySummary}
          dungeonProgress={pipTimerMode === 'stopwatch' ? (pipStopwatchExpedition?.progress || null) : currentDungeonProgress}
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
            useTimerStore.getState().setRemainingMs(null);
            useTimerStore.getState().setStudyNote('');
            useTimerStore.getState().setRunStartTime(Date.now());
            useTimerStore.getState().setPausedAt(null);
            setIsTimerActive(true);
            setTimerEndTime(Date.now() + focusDuration * 60 * 1000);
          }}
        />
        </PipDutyRail>
        </Suspense>,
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
              onClick={() => { prefetchView(item.id); setActiveTab(item.id as any); }} 
              onPrefetch={() => prefetchView(item.id)}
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
          <header className="sticky top-0 z-40 bg-slate-950/85 backdrop-blur-md border-b border-slate-800/90 pl-2 sm:pl-3 lg:pl-4 pr-3 sm:pr-6 lg:pr-8 py-2 pt-[calc(0.5rem+env(safe-area-inset-top))] flex items-center justify-between gap-2 sm:gap-3">
          {/* Left Group: Workstation Check-In + Global Toggl-Style Timer Bar */}
          <div className="flex items-center gap-1 sm:gap-2 flex-1 min-w-0">
            <div className="shrink-0">
              <WorkstationStatusChip
                state={state}
                setState={setState}
                syncToCloud={syncToCloud}
                promptOpen={showLocationCheckInPrompt}
                onDismissPrompt={() => setShowLocationCheckInPrompt(false)}
                isTimerRunning={(isTimerActive || (isStopwatchRunning && !isStopwatchPaused)) && !isResting}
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

            {(activeTab !== 'explore' || state.exploreHeaderTimerEnabled !== false) && (
              <>
                <div className="hidden sm:block h-3.5 w-px bg-slate-800/80 shrink-0" aria-hidden="true" />

                <HeaderTimerBar
                  categories={ledgerCategories}
                  tags={state.tags || []}
                  dungeons={dungeons}
                  majorDungeons={majorDungeons}
                  isCountdownActive={isTimerActive}
                  isCountdownResting={isResting}
                  isCountdownOvertime={isRestOvertime && pipTimerMode === 'countdown'}
                  focusDuration={focusDuration}
                  timePerRoom={getSessionUnitMinutes()}
                  currentDungeon={currentDungeon || null}
                  onStartStopwatch={handleStartStopwatch}
                  onPauseStopwatch={handlePauseStopwatch}
                  onResumeStopwatch={handleResumeStopwatch}
                  onStopStopwatch={handleStopStopwatch}
                  onStopwatchRestEnd={handleStopwatchRestEnd}
                  willStopwatchRestContinue={
                    planStopwatchRestEnd({ isLooping, loopTarget, loopCount })
                      .shouldStartNextStopwatch
                  }
                  onToggleCountdown={toggleTimerPip}
                  onResetCountdown={resetTimerPip}
                  onSwitchTimerMode={handleSwitchTimerMode}
                  onSelectExpedition={(dungeonId) =>
                    setState((prev) => ({ ...prev, currentDungeonId: dungeonId }))
                  }
                  onBindTagToExpedition={handleBindTagToExpedition}
                  onCreateTag={handleCreateTag}
                  onOpenExplore={() => setActiveTab('explore')}
                />
              </>
            )}
          </div>

          <div className="shrink-0 flex items-center justify-end gap-2 sm:gap-2.5 xl:gap-3.5">

            {/* XP Bar */}
            <div 
              className="flex items-center gap-1 sm:gap-2 relative cursor-pointer shrink-0" 
              onClick={() => setShowXpTooltip(!showXpTooltip)}
              title="Experience"
            >
              <span className={cn(
                "text-[11px] sm:text-xs font-black italic pr-1 leading-none shrink-0 shadow-none sm:shadow-sm bg-transparent sm:bg-indigo-600 px-0 sm:px-2 py-0 sm:py-1 rounded-none sm:rounded-md text-white sm:text-white-pure opacity-100",
              )}>
                LV.{state.level}
              </span>
              <div className="hidden lg:flex items-center gap-1.5 xl:gap-2">
                <div className="w-12 xl:w-16 2xl:w-20 h-1.5 bg-slate-800/80 rounded-full overflow-hidden border border-slate-700/50 shrink-0">
                  <div 
                    className="h-full bg-gradient-to-r from-indigo-400 to-indigo-600 shadow-[0_0_8px_rgba(99,102,241,0.4)] transition-all duration-700 ease-in-out" 
                    style={{ width: `${(state.xp / getXPForLevel(state.level)) * 100}%` }} 
                  />
                </div>
                <div className="hidden 2xl:flex items-center gap-1 shrink-0">
                  <span className="text-[10px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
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


            {/* Talent Scrolls — still granted on level up, hidden on narrow viewports */}
            <div className="hidden xl:flex items-center space-x-1.5 shrink-0" title="Talent Scrolls">
              <Scroll className="text-emerald-400 shrink-0" size={14} />
              <span className="font-bold text-white text-xs sm:text-sm tabular-nums">{state.talentPoints}</span>
            </div>

            {/* Coins */}
            <div className="flex items-center space-x-1 sm:space-x-1.5 shrink-0">
              <Coins className="text-amber-500 shrink-0" size={14} />
              <span className="font-bold text-white text-xs sm:text-sm tabular-nums">{state.coins > 999999 ? '999,999+' : state.coins.toLocaleString()}</span>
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
              <span className={cn("font-bold text-xs sm:text-sm tabular-nums", state.lastStudyDate === getSettlementDay(getNow(), state.timeSettings) ? "text-white" : "text-rose-500")}>
                {state.streak} <span className={cn("hidden xl:inline text-[10px]", state.lastStudyDate === getSettlementDay(getNow(), state.timeSettings) ? "text-slate-500" : "text-rose-500/70")}>{state.streak === 1 ? 'Day' : 'Days'}</span>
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

        <div className={cn("relative mx-auto w-full flex-grow flex flex-col min-h-0 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]", activeTab === 'ledger' ? "max-w-none" : "max-w-[1600px]", isFullscreenExplore ? "h-[100dvh] justify-center"
          : isFullPageTab ? "h-[100dvh] pb-0 md:pb-0"
          : "pb-[calc(7.5rem+env(safe-area-inset-bottom))] md:pb-8")}>
          <ErrorBoundary key={activeTab} label="This page" onReset={() => setActiveTab('dashboard')}>
          <Suspense fallback={<div className="flex-1 min-h-[260px]" aria-hidden="true" />}>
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
                 flexibleRest={flexibleRest}
                 setFlexibleRest={setFlexibleRest}
                 stopwatchRestReminderEnabled={stopwatchRestReminderEnabled}
                 setStopwatchRestReminderEnabled={setStopwatchRestReminderEnabled}
                 stopwatchRestReminderMinutes={stopwatchRestReminderMinutes}
                 setStopwatchRestReminderMinutes={setStopwatchRestReminderMinutes}
                 isRestOvertime={isRestOvertime}
                 restOvertimeStartMs={restOvertimeStartMs}
                 onClearRestOvertime={clearRestOvertime}
                 onResetStopwatchRest={handleResetStopwatch}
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
                 onStopwatchRestEnd={handleStopwatchRestEnd}
                 onSwitchStopwatch={handleSwitchStopwatch}
                 onSwitchTimerMode={handleSwitchTimerMode}
                 onLogPauseSegment={logLedgerPauseSegment}
                 onLogCountdownSessionToLedger={logCountdownSessionToLedger}
                 onToggleCountdown={toggleTimerPip}
                 onBindTagToExpedition={handleBindTagToExpedition}
                 onCreateTag={handleCreateTag}
                 timePerRoom={getSessionUnitMinutes()}
               />
             )}

            {activeTab === 'ledger' && (
              <LedgerView
                state={state}
                setState={setState}
                dungeons={dungeons}
                majorDungeons={majorDungeons}
                setDungeons={setDungeons}
                setMajorDungeons={setMajorDungeons}
                isTimerActive={isTimerActive}
                isResting={isResting}
                isRestOvertime={isRestOvertime}
                activeRestStartMs={restStartedAtMs}
                willStopwatchRestContinue={
                  planStopwatchRestEnd({ isLooping, loopTarget, loopCount }).shouldStartNextStopwatch
                }
                onPauseStopwatch={handlePauseStopwatch}
                onResumeStopwatch={handleResumeStopwatch}
                onStopStopwatch={handleStopStopwatch}
                onStopwatchRestEnd={handleStopwatchRestEnd}
                onToggleCountdown={toggleTimerPip}
                onImportLedgerEntries={replaceLedgerEntriesWithoutSessionSync}
                onRestoreUndoSnapshot={restoreLedgerUndoSnapshot}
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
                onLogBackfilledSessionToLedger={logBackfilledSessionToLedger}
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
                    const sleepCategoryId = getSleepCategoryId(getActiveLedgerCategories(s));
                    if (wakeTime) {
                      const effectiveSleepMin = isNoSleep ? 0 : sleepDurationMin;
                      nextLedger = closeOpenEntriesBeforeWake(nextLedger, {
                        dateStr,
                        wakeTime,
                        sleepTime: isNoSleep ? undefined : sleepTime,
                        sleepDurationMin: effectiveSleepMin,
                        dayStartHour: dayStartHr,
                        sleepCategoryId,
                      });
                      nextLedger = applyStartOfDaySleepEntry(nextLedger, {
                        dateStr,
                        wakeTime,
                        sleepTime: isNoSleep ? undefined : sleepTime,
                        sleepDurationMin: effectiveSleepMin,
                        dayStartHour: dayStartHr,
                        sleepCategoryId,
                      });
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
                onUpdateSession={updateSession}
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
          </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {/* Lazy Modals — only downloaded and mounted when actually opened */}
      <Suspense fallback={null}>
      {showProfile && (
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
      )}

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
      {state.lastCompletionRewards && (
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
      )}
      </Suspense>

      {/* Modern Floating Bottom Navigation for Mobile (6 tabs) */}
      {!isFullscreenExplore && !isFullPageTab && (
        <div className="md:hidden fixed bottom-6 left-2.5 right-2.5 z-[90] pb-[env(safe-area-inset-bottom)]">
          <div className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/80 rounded-[2rem] px-1.5 py-2 flex justify-between items-center shadow-[0_20px_40px_-15px_rgba(0,0,0,0.7)] shadow-indigo-500/10 mx-auto max-w-md">
            {navItems.filter(i => i.id !== 'settings').map(item => (
              <MobileNavItem 
                key={item.id}
                active={activeTab === item.id} 
                onClick={() => { prefetchView(item.id); setActiveTab(item.id as any); }} 
                onPrefetch={() => prefetchView(item.id)}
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

      <Suspense fallback={null}>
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
      {(showLegacyCloudModal || ((!!syncCheckResult || !!syncError) && (state.syncProvider === 'Google Drive' || state.syncProvider === 'WebDAV'))) && createPortal(
        <AnimatePresence>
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
        </AnimatePresence>,
        document.body
      )}

      {/* Book Guide Modal */}
      {showGuideBook && (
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
      )}

      {/* Level Up Modal */}
      {showLevelUp && showLevelUp.length > 0 && (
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
      )}

      {/* Workstation Auto-Cutoff Timeout Prompt Modal */}
      {!!workstationTimeoutInfo && (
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
      )}

      {longTimerPausePrompt && (
        <LongTimerPauseModal
          mode={longTimerPausePrompt.mode}
          activityLabel={longTimerPausePrompt.activityLabel}
          limitMinutes={longTimerPausePrompt.limitMinutes}
          segmentStartMs={longTimerPausePrompt.segmentStartMs}
          pausedAtMs={longTimerPausePrompt.pausedAtMs}
          elapsedMs={longTimerPausePrompt.elapsedMs}
          onContinue={handleLongTimerContinue}
          onKeepPaused={handleLongTimerKeepPaused}
          onTrimAndFinish={handleLongTimerTrimAndFinish}
          onDiscard={handleLongTimerDiscard}
        />
      )}

      {drawResult && createPortal(
        <AnimatePresence>
          <GachaResultModal 
            results={drawResult as any} 
            allowOverlap={state.gachaAllowOverlap}
            gachaAnimation={state.gachaAnimation}
            ichibanAnimation={state.ichibanAnimation}
            soundEnabled={state.soundEnabled}
            soundVolume={state.soundVolume}
            onClose={() => setDrawResult(null)} 
          />
        </AnimatePresence>,
        document.body
      )}
      </Suspense>
    </div>
    </>
  );
}

function NavItem({ active, onClick, onPrefetch, icon, label, collapsed, showDot }: { active: boolean; onClick: () => void; onPrefetch?: () => void; icon: React.ReactNode; label: string; collapsed?: boolean; showDot?: boolean; key?: string }) {
  return (
    <button
      onClick={onClick}
      onMouseEnter={onPrefetch}
      onTouchStart={onPrefetch}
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

function MobileNavItem({ active, onClick, onPrefetch, icon, label, showDot }: { active: boolean; onClick: () => void; onPrefetch?: () => void; icon: React.ReactNode; label: string; showDot?: boolean; key?: string }) {
  return (
    <button
      onClick={onClick}
      onMouseEnter={onPrefetch}
      onTouchStart={onPrefetch}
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
