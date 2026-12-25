import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { format, addDays, subDays, parseISO } from 'date-fns';
import {
  Plus,
  Play,
  Scissors,
  Trash2,
  Upload,
  SlidersHorizontal,
  List,
  BarChart3,
  BookOpenCheck,
  Sword,
  Pause,
  Check,
  ChevronDown,
  X,
  Calendar,
  CalendarDays,
  Tag as TagIcon,
  Undo2,
  Search,
  GitMerge,
  Coffee,
  Target,
} from 'lucide-react';
import { TimelineIcon } from '../icons/TimelineIcon';
import type {
  AppState,
  Dungeon,
  LedgerCategory,
  LedgerEntry,
  MajorDungeon,
  StudySession,
  Tag,
  TagColor,
} from '../../types';
import { PageHeader } from '../common/PageHeader';
import { DatePicker } from '../common/DatePicker';
import { PopoverPortal } from '../common/PopoverPortal';
import { CategoryTagCascaderPopover } from '../common/CategoryTagCascaderPopover';
import { ExpeditionSelect } from '../common/ExpeditionSelect';
import { DurationText } from '../common/DurationText';
import { TAG_COLOR_STYLES } from '../../lib/tags';
import { computeTagUsage, createTagRegistryMigrator } from '../../lib/tagRegistry';
import { useTimerStore } from '../../hooks/useTimerStore';
import { useScrollLock } from '../../hooks/useScrollLock';
import {
  buildLiveTimerLedgerEntries,
  buildPointIso,
  computeDayLedgerStats,
  formatIsoToHHMM,
  formatMinutesCompact,
  getActiveLedgerCategories,
  getEntryDurationMinutes,
  getOpenLedgerEntryCutoffMs,
  getSettlementDayStartHour,
  inferCategoryAndTagFromEvent,
  insertPointEntry,
  isLiveTimerLedgerEntry,
  isOpenLedgerEntryLive,
  parseClockInput,
  resolveCategoryFromTag,
  sortLedgerEntries,
  splitLedgerEntryIntoParts,
  updatePointStartTime,
} from '../../lib/ledgerUtils';
import { cn, getSettlementDay, getSessionUnitMinutes } from '../../lib/utils';
import {
  buildLedgerEntryKindPatch,
  getLedgerEntryKind,
  isLedgerEntryBindingAllowed,
  type LedgerEntryKind,
} from '../../lib/ledgerRewards';
import {
  createCalendarIntervalEntry,
  duplicateCalendarEntry,
  formatCalendarRangeTitle,
  getCalendarDays,
  getCalendarTone,
  mergeLedgerEntries,
  moveCalendarEntry,
  shiftCalendarAnchor,
  updateCalendarEntryRange,
  type CalendarRangeMode,
} from '../../lib/ledgerCalendar';
import { LedgerCalendarView } from './LedgerCalendarView';
import { LiveTimerControlPopover } from './LiveTimerControlPopover';
import type { AnalyticsRangeKey } from './LedgerAnalyticsPanel';
import { createPreloadedComponent } from '../../lib/preloaded';

const TagRegistryModal = createPreloadedComponent<any>(() =>
  import('../common/TagRegistryModal').then((m) => ({ default: m.TagRegistryModal }))
);
const LedgerImportModal = createPreloadedComponent<any>(() =>
  import('./LedgerImportModal').then((m) => ({ default: m.LedgerImportModal }))
);
const LedgerAnalyticsPanel = createPreloadedComponent<any>(() =>
  import('./LedgerAnalyticsPanel').then((m) => ({ default: m.LedgerAnalyticsPanel }))
);

const ANALYTICS_RANGE_OPTIONS: [AnalyticsRangeKey, string][] = [
  ['day', 'Selected Day'],
  ['this_week', 'This Week'],
  ['last_week', 'Last Week'],
  ['7d', 'Last 7 Days'],
  ['14d', 'Last 14 Days'],
  ['30d', 'Last 30 Days'],
  ['all', 'All Time'],
];

const LEDGER_PAGE_STATE_KEY = 'scholars_ledger_page_state_v1';
type LedgerSubView = 'calendar' | 'entries' | 'analytics';

interface LedgerPageState {
  selectedDate: string;
  subView: LedgerSubView;
  calendarRange: CalendarRangeMode;
  analyticsRange: AnalyticsRangeKey;
  listFilterCat: string;
}

const isValidDateStr = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return !Number.isNaN(parseISO(value).getTime());
};

const getDefaultCalendarRange = (): CalendarRangeMode =>
  typeof window !== 'undefined' && window.innerWidth < 1024 ? '3d' : '7d';

function readLedgerPageState(todayStr: string): LedgerPageState {
  const fallback: LedgerPageState = {
    selectedDate: todayStr,
    subView: 'calendar',
    calendarRange: getDefaultCalendarRange(),
    analyticsRange: 'this_week',
    listFilterCat: 'all',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(LEDGER_PAGE_STATE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LedgerPageState> & { todayAnchor?: unknown };
    const subView: LedgerSubView =
      parsed.subView === 'calendar' || parsed.subView === 'entries' || parsed.subView === 'analytics'
        ? parsed.subView
        : fallback.subView;
    const calendarRange: CalendarRangeMode =
      parsed.calendarRange === '1d' || parsed.calendarRange === '3d' || parsed.calendarRange === '7d'
        ? parsed.calendarRange
        : fallback.calendarRange;
    const analyticsRange: AnalyticsRangeKey = ANALYTICS_RANGE_OPTIONS.some(
      ([key]) => key === parsed.analyticsRange
    )
      ? (parsed.analyticsRange as AnalyticsRangeKey)
      : fallback.analyticsRange;
    const listFilterCat =
      typeof parsed.listFilterCat === 'string' && parsed.listFilterCat
        ? parsed.listFilterCat
        : fallback.listFilterCat;
    let selectedDate = fallback.selectedDate;
    if (isValidDateStr(parsed.selectedDate)) {
      // If the saved date was "today" when saved, keep following today across day changes.
      selectedDate =
        isValidDateStr(parsed.todayAnchor) && parsed.selectedDate === parsed.todayAnchor
          ? todayStr
          : parsed.selectedDate;
    }
    return { selectedDate, subView, calendarRange, analyticsRange, listFilterCat };
  } catch {
    return fallback;
  }
}

interface LedgerViewProps {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  setDungeons?: React.Dispatch<React.SetStateAction<Dungeon[]>>;
  setMajorDungeons?: React.Dispatch<React.SetStateAction<MajorDungeon[]>>;
  isTimerActive?: boolean;
  isResting?: boolean;
  isRestOvertime?: boolean;
  activeRestStartMs?: number | null;
  willStopwatchRestContinue?: boolean;
  onPauseStopwatch?: () => void;
  onResumeStopwatch?: () => void;
  onStopStopwatch?: () => void;
  onStopwatchRestEnd?: () => void;
  onToggleCountdown?: () => void;
  onResumeEntry?: (entry: {
    event: string;
    categoryId: string | null;
    tagId?: string;
    dungeonId?: string;
  }) => void;
  onImportLedgerEntries?: (nextEntries: LedgerEntry[]) => void;
  onRestoreUndoSnapshot?: (prevEntries: LedgerEntry[], prevHistory?: StudySession[]) => void;
}

interface SplitDraftSegment {
  id: string;
  event: string;
  categoryId: string | null;
  tagId?: string;
  durationMin: number;
}

let splitSegmentSeq = 0;
const nextSplitSegmentId = () => `split-seg-${++splitSegmentSeq}`;

interface UndoSnapshot {
  id: number;
  label: string;
  prevEntries: LedgerEntry[];
  prevHistory: StudySession[];
}

type EditableListCell = 'time' | 'event' | 'note' | 'output';
let undoSnapshotSeq = 0;

export const LedgerView: React.FC<LedgerViewProps> = ({
  state,
  setState,
  dungeons,
  majorDungeons,
  setDungeons,
  setMajorDungeons,
  isTimerActive = false,
  isResting = false,
  isRestOvertime = false,
  activeRestStartMs = null,
  willStopwatchRestContinue = false,
  onPauseStopwatch,
  onResumeStopwatch,
  onStopStopwatch,
  onStopwatchRestEnd,
  onToggleCountdown,
  onResumeEntry,
  onImportLedgerEntries,
  onRestoreUndoSnapshot,
}) => {

  useEffect(() => {
    LedgerAnalyticsPanel.preload();
    LedgerImportModal.preload();
    TagRegistryModal.preload();
  }, []);
  const todayStr = useMemo(
    () => getSettlementDay(new Date(), state.timeSettings),
    [state.timeSettings]
  );
  const dayStartHour = getSettlementDayStartHour(state.timeSettings);

  const [initialPageState] = useState<LedgerPageState>(() => readLedgerPageState(todayStr));
  const [selectedDate, setSelectedDate] = useState<string>(initialPageState.selectedDate);
  const [subView, setSubView] = useState<LedgerSubView>(initialPageState.subView);
  const [calendarRange, setCalendarRange] = useState<CalendarRangeMode>(
    initialPageState.calendarRange
  );
  const [calendarRangeMenuOpen, setCalendarRangeMenuOpen] = useState(false);
  const calendarRangeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRangeKey>(
    initialPageState.analyticsRange
  );
  const [analyticsRangeMenuOpen, setAnalyticsRangeMenuOpen] = useState(false);
  const analyticsRangeBtnRef = useRef<HTMLButtonElement | null>(null);
  // List view category filter
  const [listFilterCat, setListFilterCat] = useState<'all' | 'untagged' | string>(
    initialPageState.listFilterCat
  );

  // Remember the Ledger view state across tab switches, reloads and sessions.
  useEffect(() => {
    try {
      const payload: LedgerPageState & { todayAnchor: string } = {
        selectedDate,
        todayAnchor: todayStr,
        subView,
        calendarRange,
        analyticsRange,
        listFilterCat,
      };
      localStorage.setItem(LEDGER_PAGE_STATE_KEY, JSON.stringify(payload));
    } catch {
      // Storage unavailable / quota exceeded: restoring defaults still works.
    }
  }, [selectedDate, todayStr, subView, calendarRange, analyticsRange, listFilterCat]);
  const [showCatManager, setShowCatManager] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Undo safety net (Ledger-scoped)
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [activeUndoId, setActiveUndoId] = useState<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  // List review search, missing-field toggles, bulk selection & cross-view highlight
  const [listSearch, setListSearch] = useState('');
  const [listOnlyMissingOutput, setListOnlyMissingOutput] = useState(false);
  const [listOnlyUnbound, setListOnlyUnbound] = useState(false);
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(() => new Set());
  const lastSelectedRowIdRef = useRef<string | null>(null);
  const [bulkCatAnchor, setBulkCatAnchor] = useState<HTMLElement | null>(null);
  const [highlightedEntryId, setHighlightedEntryId] = useState<string | null>(null);
  const [calendarQuickCreateNonce, setCalendarQuickCreateNonce] = useState(0);

  // Quick-add point state
  const [newTimeInput, setNewTimeInput] = useState<string>(() => format(new Date(), 'HH:mm'));
  const [newEventInput, setNewEventInput] = useState<string>('');
  const newEventInputRef = useRef<HTMLInputElement | null>(null);
  const [newCatId, setNewCatId] = useState<string | null>(null);
  const [newTagId, setNewTagId] = useState<string | undefined>(undefined);
  const [newOutputInput, setNewOutputInput] = useState<string>('');
  const [newExpeditionId, setNewExpeditionId] = useState<string>('');
  const [newEntryKind, setNewEntryKind] = useState<LedgerEntryKind>('focus');
  const [showNewOutputInput, setShowNewOutputInput] = useState(false);
  const [showNewCatPicker, setShowNewCatPicker] = useState(false);
  const [showNewKindPicker, setShowNewKindPicker] = useState(false);
  const newCatBtnRef = useRef<HTMLButtonElement | null>(null);
  const newKindBtnRef = useRef<HTMLButtonElement | null>(null);

  // Inline editing & row tag/category/mode popovers
  const [editingTimeRowId, setEditingTimeRowId] = useState<string | null>(null);
  const [editingTimeVal, setEditingTimeVal] = useState<string>('');
  const [editingEventRowId, setEditingEventRowId] = useState<string | null>(null);
  const [editingEventVal, setEditingEventVal] = useState<string>('');
  const [editingNoteRowId, setEditingNoteRowId] = useState<string | null>(null);
  const [editingNoteVal, setEditingNoteVal] = useState<string>('');
  const [editingOutputRowId, setEditingOutputRowId] = useState<string | null>(null);
  const [editingOutputVal, setEditingOutputVal] = useState<string>('');
  const skipInlineBlurRef = useRef(false);
  const [rowPicker, setRowPicker] = useState<{ entryId: string; anchor: HTMLElement } | null>(null);
  const [rowKindPicker, setRowKindPicker] = useState<{ entryId: string; anchor: HTMLElement } | null>(null);
  const [liveControlAnchor, setLiveControlAnchor] = useState<HTMLElement | null>(null);

  // Split modal
  const [splitTarget, setSplitTarget] = useState<LedgerEntry | null>(null);
  const [splitSegments, setSplitSegments] = useState<SplitDraftSegment[]>([]);
  const [splitBoundaryDraft, setSplitBoundaryDraft] = useState<{
    segmentId: string;
    value: string;
  } | null>(null);
  const [splitPicker, setSplitPicker] = useState<{ segmentId: string; anchor: HTMLElement } | null>(
    null
  );
  useScrollLock(!!splitTarget);

  // Day ribbon hover label
  const [hoveredRibbonSeg, setHoveredRibbonSeg] = useState<{
    span: string;
    event: string;
    mins: number;
    catName: string;
  } | null>(null);

  const categories = useMemo(() => getActiveLedgerCategories(state), [state.ledgerCategories]);
  const activeCategories = useMemo(() => categories.filter((c) => !c.archived), [categories]);

  // Drop a restored category filter that no longer exists in Ledger categories.
  useEffect(() => {
    if (listFilterCat === 'all' || listFilterCat === 'untagged') return;
    if (!categories.some((c) => c.id === listFilterCat)) setListFilterCat('all');
  }, [categories, listFilterCat]);
  const tags = useMemo(() => (state.tags || []).filter((t) => !t.archived), [state.tags]);
  const entries = useMemo(() => state.ledgerEntries || [], [state.ledgerEntries]);

  const timerMode = useTimerStore((s) => s.timerMode);
  const stopwatch = useTimerStore((s) => s.stopwatch);
  const pausedAt = useTimerStore((s) => s.pausedAt);
  const runStartTime = useTimerStore((s) => s.runStartTime);
  const studyNote = useTimerStore((s) => s.studyNote);
  const pauseReason = useTimerStore((s) => s.pauseReason);
  const sessionNotes = useTimerStore((s) => s.sessionNotes);

  const hasActiveTimer =
    isResting ||
    isRestOvertime ||
    (timerMode === 'stopwatch' && stopwatch.isRunning) ||
    (timerMode === 'countdown' && (isTimerActive || pausedAt !== null) && runStartTime !== null);

  const [liveNowMs, setLiveNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!hasActiveTimer) return;
    setLiveNowMs(Date.now());
    const id = window.setInterval(() => setLiveNowMs(Date.now()), 10_000);
    return () => window.clearInterval(id);
  }, [
    hasActiveTimer,
    isResting,
    isRestOvertime,
    activeRestStartMs,
    timerMode,
    stopwatch.isRunning,
    stopwatch.isPaused,
    stopwatch.segmentStartMs,
    stopwatch.pauseStartMs,
    isTimerActive,
    pausedAt,
    runStartTime,
  ]);

  const liveTimerEntries = useMemo(
    () =>
      buildLiveTimerLedgerEntries({
        timerMode,
        isTimerActive,
        isResting,
        isRestOvertime,
        activeRestStartMs,
        stopwatch,
        runStartTime,
        pausedAt,
        currentDungeonId: state.currentDungeonId,
        studyNote,
        pauseReason,
        sessionNotes,
        dungeons,
        majorDungeons,
        tags,
        categories,
        timeSettings: state.timeSettings,
        nowMs: liveNowMs,
      }),
    [
      timerMode,
      isTimerActive,
      isResting,
      isRestOvertime,
      activeRestStartMs,
      stopwatch,
      runStartTime,
      pausedAt,
      state.currentDungeonId,
      studyNote,
      pauseReason,
      sessionNotes,
      dungeons,
      majorDungeons,
      tags,
      categories,
      state.timeSettings,
      liveNowMs,
    ]
  );

  const displayEntries = useMemo(
    () =>
      liveTimerEntries.length > 0
        ? sortLedgerEntries([...entries, ...liveTimerEntries])
        : entries,
    [entries, liveTimerEntries]
  );

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const tagRegistryUsage = useMemo(
    () => computeTagUsage({
      majorDungeons,
      dungeons,
      todayTodos: state.todayTodos,
      history: state.history,
      ledgerEntries: state.ledgerEntries,
      ledgerFavorites: state.ledgerFavorites,
    }),
    [majorDungeons, dungeons, state.todayTodos, state.history, state.ledgerEntries, state.ledgerFavorites]
  );
  const dungeonNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of dungeons) map.set(d.id, d.name);
    for (const m of majorDungeons) map.set(m.id, m.name);
    return map;
  }, [dungeons, majorDungeons]);
  const resolvedAnalyticsEntries = useMemo(
    () =>
      entries.map((e) => {
        const boundName = e.dungeonId ? dungeonNameMap.get(e.dungeonId) : undefined;
        return boundName ? { ...e, event: boundName } : e;
      }),
    [entries, dungeonNameMap]
  );

  const dayEntries = useMemo(
    () =>
      sortLedgerEntries(
        displayEntries.filter((e) => {
          const effectiveDay =
            e.settlementDate ||
            (e.startedAt ? getSettlementDay(new Date(e.startedAt), state.timeSettings) : '');
          return effectiveDay === selectedDate;
        })
      ),
    [displayEntries, selectedDate, state.timeSettings]
  );

  // Clear row selection when switching days or leaving list view
  useEffect(() => {
    setSelectedRowIds(new Set());
    lastSelectedRowIdRef.current = null;
    setBulkCatAnchor(null);
    setRowKindPicker(null);
  }, [selectedDate, subView]);

  const normalizedListSearch = listSearch.trim().toLowerCase();

  const filteredDayEntries = useMemo(() => {
    return dayEntries.filter((e) => {
      if (listFilterCat === 'untagged') {
        if (e.categoryId || e.isPause) return false;
      } else if (listFilterCat !== 'all') {
        if (e.categoryId !== listFilterCat) return false;
      }
      if (listOnlyMissingOutput) {
        if (e.isPause || (e.output && e.output.trim())) return false;
      }
      if (listOnlyUnbound) {
        if (e.isPause || e.dungeonId || !isLedgerEntryBindingAllowed(e, categories)) return false;
      }
      if (normalizedListSearch) {
        const boundName = e.dungeonId ? dungeonNameMap.get(e.dungeonId) || '' : '';
        const catName = e.categoryId ? catMap.get(e.categoryId)?.name || '' : '';
        const tagName = e.tagId ? tagMap.get(e.tagId)?.name || '' : '';
        const kindLabel = getLedgerEntryKind(e);
        const haystack = `${e.event} ${boundName} ${e.note || ''} ${e.output || ''} ${catName} ${tagName} ${kindLabel}`.toLowerCase();
        if (!haystack.includes(normalizedListSearch)) return false;
      }
      return true;
    });
  }, [
    dayEntries,
    listFilterCat,
    listOnlyMissingOutput,
    listOnlyUnbound,
    normalizedListSearch,
    categories,
    dungeonNameMap,
    catMap,
    tagMap,
  ]);

  const dayCategoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let untagged = 0;
    let missingOutput = 0;
    let unbound = 0;
    for (const e of dayEntries) {
      if (e.isPause) continue;
      if (!e.categoryId) {
        untagged += 1;
      } else {
        counts.set(e.categoryId, (counts.get(e.categoryId) || 0) + 1);
      }
      if (!e.output || !e.output.trim()) missingOutput += 1;
      if (!e.dungeonId && isLedgerEntryBindingAllowed(e, categories)) unbound += 1;
    }
    return { counts, untagged, missingOutput, unbound };
  }, [dayEntries, categories]);

  const effectiveNowMs = hasActiveTimer ? liveNowMs : Date.now();

  const dayStats = useMemo(
    () =>
      computeDayLedgerStats(
        displayEntries,
        categories,
        selectedDate,
        effectiveNowMs,
        state.timeSettings
      ),
    [displayEntries, categories, selectedDate, effectiveNowMs, state.timeSettings]
  );

  const dateIndicators = useMemo(() => {
    const map: Record<string, { highlight?: boolean; star?: boolean }> = {};
    for (const e of entries) {
      if (!map[e.settlementDate]) {
        map[e.settlementDate] = { highlight: true };
      }
      if (e.output && e.output.trim()) {
        map[e.settlementDate] = { highlight: true, star: true };
      }
    }
    return map;
  }, [entries]);

  const dayRibbonSegments = useMemo(() => {
    if (dayEntries.length === 0) return [];
    const [y, m, d] = selectedDate.split('-').map(Number);
    const midnightMs = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();

    return dayEntries
      .map((e) => {
        const sMs = new Date(e.startedAt).getTime();
        const mins = getEntryDurationMinutes(e, effectiveNowMs, state.timeSettings);
        if (mins <= 0) return null;
        let offsetMin = (sMs - midnightMs) / 60_000;
        while (offsetMin < 0) offsetMin += 1440;
        if (offsetMin >= 1440) offsetMin = offsetMin % 1440;
        const clamped = Math.min(mins, 1440 - offsetMin);
        const cat = e.categoryId ? catMap.get(e.categoryId) : undefined;
        const hex = getCalendarTone(cat?.color).bar;
        const dimmed =
          listFilterCat !== 'all' &&
          (listFilterCat === 'untagged' ? Boolean(e.categoryId) : e.categoryId !== listFilterCat);
        const boundName = e.dungeonId ? dungeonNameMap.get(e.dungeonId) : undefined;
        return {
          id: e.id,
          leftPct: (offsetMin / 1440) * 100,
          widthPct: Math.max(0.45, (clamped / 1440) * 100),
          hex,
          dimmed,
          span: `${formatIsoToHHMM(e.startedAt)}–${formatIsoToHHMM(e.endedAt)}`,
          event: boundName || e.event,
          mins,
          catName: cat ? cat.name : 'Uncategorized',
        };
      })
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [dayEntries, selectedDate, catMap, dungeonNameMap, listFilterCat, state.timeSettings, effectiveNowMs]);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToastMsg(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const openLiveEntryControl = (anchor?: HTMLElement | null) => {
    if (anchor) {
      setLiveControlAnchor(anchor);
      return;
    }
    showToast('Active timer entry — edit or stop it in the top timer bar.');
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const entriesRef = useRef<LedgerEntry[]>(entries);
  entriesRef.current = entries;
  const historyRef = useRef<StudySession[]>(state.history || []);
  historyRef.current = state.history || [];

  const commitEntriesWithUndo = (
    label: string,
    updater: (prev: LedgerEntry[]) => LedgerEntry[]
  ) => {
    const prevEntries = entriesRef.current;
    const prevHistory = historyRef.current;
    const nextEntries = updater(prevEntries);
    if (nextEntries === prevEntries) return;
    entriesRef.current = nextEntries;
    const snapId = ++undoSnapshotSeq;
    setUndoStack((prev) => [...prev.slice(-19), { id: snapId, label, prevEntries, prevHistory }]);
    setActiveUndoId(snapId);
    setToastMsg(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => {
      setActiveUndoId((cur) => (cur === snapId ? null : cur));
    }, 6000);
    setState((prev) => ({
      ...prev,
      ledgerEntries: nextEntries,
      lastUpdated: new Date().toISOString(),
    }));
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const top = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setActiveUndoId(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    entriesRef.current = top.prevEntries;
    if (onRestoreUndoSnapshot) {
      onRestoreUndoSnapshot(top.prevEntries, top.prevHistory);
    } else {
      setState((prev) => ({
        ...prev,
        ledgerEntries: top.prevEntries,
        lastUpdated: new Date().toISOString(),
      }));
    }
    showToast(`Undid: ${top.label}`);
  };

  const handleCreateTagInline = (
    name: string,
    color: TagColor,
    categoryId?: string | null
  ): Tag | null => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const existing = (state.tags || []).find(
      (t) => !t.archived && t.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) return existing;
    const created: Tag = {
      id: `tag_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      color,
      categoryId: categoryId || undefined,
    };
    setState((prev) => ({
      ...prev,
      tags: [...(prev.tags || []), created],
      lastUpdated: new Date().toISOString(),
    }));
    return created;
  };

  const handleSaveTagRegistry = (nextTags: Tag[], nextCategories: LedgerCategory[]) => {
    const prevTags = (state.tags || []).filter(
      (t): t is Tag => Boolean(t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string')
    );
    const migrator = createTagRegistryMigrator({
      prevTags,
      prevCategories: categories,
      nextTags,
      nextCategories,
    });

    setMajorDungeons?.((prev) => migrator.migrateMajorDungeons(prev));
    setDungeons?.((prev) => migrator.migrateDungeons(prev));
    setState((prev) => ({
      ...prev,
      tags: nextTags,
      ledgerCategories: nextCategories,
      todayTodos: migrator.migrateTodayTodos(prev.todayTodos || []),
      history: migrator.migrateHistory(prev.history || []),
      ledgerEntries: migrator.migrateLedgerEntries(prev.ledgerEntries || []),
      ledgerFavorites: migrator.migrateLedgerFavorites(prev.ledgerFavorites || []),
      lastUpdated: new Date().toISOString(),
    }));

    const store = useTimerStore.getState();
    const sw = store.stopwatch;
    const migratedStopwatch = migrator.migrateStopwatch({
      categoryId: sw.categoryId ?? null,
      tagId: sw.tagId,
    });
    if (
      migratedStopwatch.categoryId !== (sw.categoryId ?? null) ||
      migratedStopwatch.tagId !== sw.tagId
    ) {
      store.patchStopwatch({
        categoryId: migratedStopwatch.categoryId,
        tagId: migratedStopwatch.tagId,
      });
    }
    showToast('Saved tag registry.');
  };

  const updateEntries = (updater: (prev: LedgerEntry[]) => LedgerEntry[]) => {
    const nextEntries = updater(entriesRef.current);
    if (nextEntries === entriesRef.current) return;
    entriesRef.current = nextEntries;
    setState((prev) => ({
      ...prev,
      ledgerEntries: nextEntries,
      lastUpdated: new Date().toISOString(),
    }));
  };

  const calendarDays = useMemo(
    () => getCalendarDays(selectedDate, calendarRange),
    [selectedDate, calendarRange]
  );

  const handleShiftDate = (delta: number) => {
    if (subView === 'calendar') {
      setSelectedDate((cur) => shiftCalendarAnchor(cur, calendarRange, delta > 0 ? 1 : -1));
      return;
    }
    if (subView === 'analytics' && (analyticsRange === 'this_week' || analyticsRange === 'last_week')) {
      setSelectedDate((cur) => shiftCalendarAnchor(cur, '7d', delta > 0 ? 1 : -1));
      return;
    }
    const base = parseISO(selectedDate);
    const next = delta > 0 ? addDays(base, delta) : subDays(base, Math.abs(delta));
    setSelectedDate(format(next, 'yyyy-MM-dd'));
  };

  const handleSaveCalendarBlockEdit = (
    entryId: string,
    patch: Partial<LedgerEntry>,
    range?: { startMs: number; endMs: number | undefined }
  ) => {
    commitEntriesWithUndo('Edited time block', (prev) => {
      const patched = prev.map((e) => (e.id === entryId ? { ...e, ...patch } : e));
      if (!range) return patched;
      return updateCalendarEntryRange(
        patched,
        entryId,
        range.startMs,
        range.endMs,
        state.timeSettings
      );
    });
  };

  const handleResizeCalendarEntry = (
    entryId: string,
    newStartMs: number,
    newEndMs: number | undefined
  ) => {
    commitEntriesWithUndo('Resized time block', (prev) =>
      updateCalendarEntryRange(prev, entryId, newStartMs, newEndMs, state.timeSettings)
    );
  };

  const handleMoveCalendarEntry = (entryId: string, newStartMs: number) => {
    commitEntriesWithUndo('Moved time block', (prev) =>
      moveCalendarEntry(prev, entryId, newStartMs, state.timeSettings)
    );
  };

  const handleCreateCalendarInterval = (draft: {
    startMs: number;
    endMs: number;
    event: string;
    categoryId: string | null;
    tagId?: string;
    dungeonId?: string;
    output?: string;
    note?: string;
    entryKind?: LedgerEntryKind;
  }) => {
    commitEntriesWithUndo('Added time block', (prev) =>
      createCalendarIntervalEntry(prev, {
        ...draft,
        timeSettings: state.timeSettings,
      }).entries
    );
  };

  const handleDuplicateEntry = (entryId: string) => {
    commitEntriesWithUndo('Duplicated time block', (prev) => {
      const res = duplicateCalendarEntry(prev, entryId, Date.now(), state.timeSettings);
      return res.created ? res.entries : prev;
    });
  };

  const handleMergeEntries = (targetIds: string[]) => {
    if (targetIds.length < 2) return;
    const count = targetIds.length;
    commitEntriesWithUndo(`Merged ${count} blocks`, (prev) => {
      const res = mergeLedgerEntries(prev, targetIds, state.timeSettings);
      return res.merged ? res.entries : prev;
    });
    setSelectedRowIds(new Set());
  };

  const handleBulkDelete = () => {
    if (selectedRowIds.size === 0) return;
    const ids = new Set(selectedRowIds);
    const count = ids.size;
    commitEntriesWithUndo(
      `Deleted ${count} ${count === 1 ? 'entry' : 'entries'}`,
      (prev) => prev.filter((e) => !ids.has(e.id))
    );
    setSelectedRowIds(new Set());
  };

  const handleBulkClassify = (next: { categoryId: string | null; tagId?: string }) => {
    if (selectedRowIds.size === 0) return;
    const ids = new Set(selectedRowIds);
    const count = ids.size;
    commitEntriesWithUndo(
      `Classified ${count} ${count === 1 ? 'entry' : 'entries'}`,
      (prev) =>
        prev.map((e) =>
          ids.has(e.id) ? { ...e, categoryId: next.categoryId, tagId: next.tagId } : e
        )
    );
    setBulkCatAnchor(null);
  };

  const handleSetEntryKind = (entryId: string, nextKind: LedgerEntryKind) => {
    const label = nextKind === 'focus' ? 'Focus' : nextKind === 'rest' ? 'Rest' : 'Pause';
    commitEntriesWithUndo(`Marked as ${label}`, (prev) =>
      prev.map((e) => (e.id === entryId ? { ...e, ...buildLedgerEntryKindPatch(e, nextKind) } : e))
    );
  };

  const handleBulkSetKind = (nextKind: LedgerEntryKind) => {
    if (selectedRowIds.size === 0) return;
    const ids = new Set(selectedRowIds);
    const count = ids.size;
    const label = nextKind === 'focus' ? 'Focus' : nextKind === 'rest' ? 'Rest' : 'Pause';
    commitEntriesWithUndo(
      `Marked ${count} ${count === 1 ? 'entry' : 'entries'} as ${label}`,
      (prev) =>
        prev.map((e) => (ids.has(e.id) ? { ...e, ...buildLedgerEntryKindPatch(e, nextKind) } : e))
    );
  };

  const handleBulkBindExpedition = (selection: { id: string; name: string }) => {
    if (selectedRowIds.size === 0) return;
    const ids = new Set(selectedRowIds);
    const count = ids.size;
    commitEntriesWithUndo(
      selection.id
        ? `Bound ${count} ${count === 1 ? 'entry' : 'entries'} to ${selection.name}`
        : `Cleared expedition on ${count} ${count === 1 ? 'entry' : 'entries'}`,
      (prev) =>
        prev.map((e) => {
          if (!ids.has(e.id) || e.isPause) return e;
          if (!selection.id) return { ...e, dungeonId: undefined };
          if (!isLedgerEntryBindingAllowed(e, categories)) return e;
          return { ...e, dungeonId: selection.id, event: selection.name };
        })
    );
  };

  const toggleRowSelection = (entryId: string, shiftKey: boolean) => {
    if (isLiveTimerLedgerEntry(entryId)) return;
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastSelectedRowIdRef.current) {
        const startIdx = filteredDayEntries.findIndex((e) => e.id === lastSelectedRowIdRef.current);
        const endIdx = filteredDayEntries.findIndex((e) => e.id === entryId);
        if (startIdx >= 0 && endIdx >= 0) {
          const [lo, hi] = startIdx < endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
          for (let i = lo; i <= hi; i++) {
            if (!isLiveTimerLedgerEntry(filteredDayEntries[i])) {
              next.add(filteredDayEntries[i].id);
            }
          }
          lastSelectedRowIdRef.current = entryId;
          return next;
        }
      }
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      lastSelectedRowIdRef.current = entryId;
      return next;
    });
  };

  const focusListCell = (
    entry: LedgerEntry,
    cell: EditableListCell,
    anchor?: HTMLElement | null
  ) => {
    if (isLiveTimerLedgerEntry(entry)) {
      openLiveEntryControl(anchor);
      return;
    }
    skipInlineBlurRef.current = false;
    setEditingTimeRowId(cell === 'time' ? entry.id : null);
    if (cell === 'time') setEditingTimeVal(formatIsoToHHMM(entry.startedAt));
    setEditingEventRowId(cell === 'event' ? entry.id : null);
    if (cell === 'event') setEditingEventVal(entry.event);
    setEditingNoteRowId(cell === 'note' ? entry.id : null);
    if (cell === 'note') setEditingNoteVal(entry.note || '');
    setEditingOutputRowId(cell === 'output' ? entry.id : null);
    if (cell === 'output') setEditingOutputVal(entry.output || '');
  };

  const clearListCellEditing = () => {
    setEditingTimeRowId(null);
    setEditingEventRowId(null);
    setEditingNoteRowId(null);
    setEditingOutputRowId(null);
  };

  const commitInlineTextEdit = (
    entry: LedgerEntry,
    cell: 'event' | 'note' | 'output',
    rawVal: string
  ) => {
    if (cell === 'event') {
      setEditingEventRowId((cur) => (cur === entry.id ? null : cur));
      const nextEvent = rawVal.trim();
      if (nextEvent === entry.event) return;
      commitEntriesWithUndo('Renamed entry', (prev) =>
        prev.map((e) => (e.id === entry.id ? { ...e, event: nextEvent } : e))
      );
      return;
    }
    if (cell === 'note') {
      setEditingNoteRowId((cur) => (cur === entry.id ? null : cur));
      const nextNote = rawVal.trim() || undefined;
      if ((entry.note || undefined) === nextNote) return;
      commitEntriesWithUndo('Edited note', (prev) =>
        prev.map((e) => (e.id === entry.id ? { ...e, note: nextNote } : e))
      );
      return;
    }
    setEditingOutputRowId((cur) => (cur === entry.id ? null : cur));
    const nextOutput = rawVal.trim() || undefined;
    if ((entry.output || undefined) === nextOutput) return;
    commitEntriesWithUndo('Edited output', (prev) =>
      prev.map((e) => (e.id === entry.id ? { ...e, output: nextOutput } : e))
    );
  };

  const stepListCell = (entryId: string, currentCell: EditableListCell, dir: 1 | -1) => {
    const order: EditableListCell[] = ['time', 'event', 'note', 'output'];
    const rowIdx = filteredDayEntries.findIndex((e) => e.id === entryId);
    if (rowIdx < 0) {
      clearListCellEditing();
      return;
    }
    let r = rowIdx;
    let c = order.indexOf(currentCell) + dir;
    while (r >= 0 && r < filteredDayEntries.length) {
      if (c >= order.length) {
        r += 1;
        c = 0;
        continue;
      }
      if (c < 0) {
        r -= 1;
        c = order.length - 1;
        continue;
      }
      const targetEntry = filteredDayEntries[r];
      if (isLiveTimerLedgerEntry(targetEntry)) {
        r += dir;
        c = dir > 0 ? 0 : order.length - 1;
        continue;
      }
      const targetCell = order[c];
      const isBound = Boolean(targetEntry.dungeonId && dungeonNameMap.get(targetEntry.dungeonId));
      if (targetCell === 'event' && isBound) {
        c += dir;
        continue;
      }
      focusListCell(targetEntry, targetCell);
      return;
    }
    clearListCellEditing();
  };

  const stepListRowSameCell = (entryId: string, cell: 'note' | 'output') => {
    const rowIdx = filteredDayEntries.findIndex((e) => e.id === entryId);
    if (rowIdx >= 0) {
      for (let i = rowIdx + 1; i < filteredDayEntries.length; i++) {
        if (!isLiveTimerLedgerEntry(filteredDayEntries[i])) {
          focusListCell(filteredDayEntries[i], cell);
          return;
        }
      }
    }
    clearListCellEditing();
  };

  const jumpToListEntry = (dateStr: string, entryId?: string) => {
    setSelectedDate(dateStr);
    if (entryId) {
      setSubView('entries');
      setListFilterCat('all');
      setListSearch('');
      setListOnlyMissingOutput(false);
      setListOnlyUnbound(false);
      setHighlightedEntryId(entryId);
      window.setTimeout(() => {
        setHighlightedEntryId((cur) => (cur === entryId ? null : cur));
      }, 2400);
    } else {
      setSubView('calendar');
    }
  };

  useEffect(() => {
    if (subView !== 'entries' || !highlightedEntryId) return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const nodes = document.querySelectorAll<HTMLElement>('[data-ledger-entry-id]');
        for (const el of nodes) {
          if (el.getAttribute('data-ledger-entry-id') === highlightedEntryId) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            break;
          }
        }
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [subView, highlightedEntryId, selectedDate]);

  const parseTimeOrRangeInput = (
    raw: string
  ): { kind: 'range'; start: string; end: string } | { kind: 'point'; start: string } | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const rangeMatch = trimmed.match(/^(.+?)\s*[-–—~]\s*(.+)$/);
    if (rangeMatch) {
      const start = parseClockInput(rangeMatch[1]);
      const end = parseClockInput(rangeMatch[2]);
      if (start && end) return { kind: 'range', start, end };
    }
    const single = parseClockInput(trimmed);
    return single ? { kind: 'point', start: single } : null;
  };

  const handleAddPoint = () => {
    const selectedExpeditionName = newExpeditionId ? dungeonNameMap.get(newExpeditionId) || '' : '';
    const eventText = newEventInput.trim() || selectedExpeditionName;
    if (!eventText) return;

    const rawTime = newTimeInput.trim();
    const parsedInput = rawTime
      ? parseTimeOrRangeInput(rawTime)
      : { kind: 'point' as const, start: format(new Date(), 'HH:mm') };
    if (!parsedInput) {
      showToast('Invalid time format. Use HH:mm or HH:mm–HH:mm.');
      return;
    }
    const lastOnDay = [...dayEntries].reverse().find((e) => !e.isPause);

    let resolvedCatId: string | null = newCatId;
    let resolvedTagId: string | undefined = newTagId;
    if (resolvedTagId && !resolvedCatId) {
      resolvedCatId = resolveCategoryFromTag(resolvedTagId, tags);
    }
    if (!resolvedCatId && !resolvedTagId) {
      const guessed = inferCategoryAndTagFromEvent(eventText, activeCategories, tags);
      resolvedCatId = guessed.categoryId;
      resolvedTagId = guessed.tagId;
    }

    if (parsedInput.kind === 'range') {
      const startIso = buildPointIso(selectedDate, parsedInput.start, lastOnDay?.startedAt, dayStartHour);
      const endIso = buildPointIso(selectedDate, parsedInput.end, startIso, dayStartHour);
      const startMs = new Date(startIso).getTime();
      let endMs = new Date(endIso).getTime();
      if (endMs <= startMs) endMs += 24 * 60 * 60_000;

      const nowCheck = Date.now();
      const conflict = entries.find((e) => {
        const s = new Date(e.startedAt).getTime();
        if (!Number.isFinite(s)) return false;
        const eEnd = e.endedAt
          ? new Date(e.endedAt).getTime()
          : getOpenLedgerEntryCutoffMs(e, nowCheck, state.timeSettings);
        if (!Number.isFinite(eEnd) || eEnd <= s) return false;
        return s < endMs && eEnd > startMs;
      });
      if (conflict) {
        const conflictEndMs = conflict.endedAt
          ? new Date(conflict.endedAt).getTime()
          : getOpenLedgerEntryCutoffMs(conflict, nowCheck, state.timeSettings);
        showToast(
          `Time range overlaps "${conflict.event}" (${formatIsoToHHMM(conflict.startedAt)}–${formatIsoToHHMM(new Date(conflictEndMs).toISOString())}).`
        );
        return;
      }

      updateEntries(
        (prev) =>
          createCalendarIntervalEntry(prev, {
            startMs,
            endMs,
            event: eventText,
            categoryId: resolvedCatId,
            tagId: resolvedTagId,
            dungeonId: newEntryKind === 'focus' ? newExpeditionId || undefined : undefined,
            output: newOutputInput.trim() || undefined,
            entryKind: newEntryKind,
            timeSettings: state.timeSettings,
          }).entries
      );
      showToast(`Added interval ${parsedInput.start}–${parsedInput.end}`);
    } else {
      const startedAt = buildPointIso(selectedDate, parsedInput.start, lastOnDay?.startedAt, dayStartHour);
      const kindPatch = buildLedgerEntryKindPatch(
        { source: 'point', isPause: undefined, dungeonId: newExpeditionId || undefined },
        newEntryKind
      );
      updateEntries((prev) =>
        insertPointEntry(
          prev,
          {
            settlementDate: selectedDate,
            startedAt,
            event: eventText,
            categoryId: resolvedCatId,
            tagId: resolvedTagId,
            dungeonId: newEntryKind === 'focus' ? newExpeditionId || undefined : undefined,
            output: newOutputInput.trim() || undefined,
            source: 'point',
            ...kindPatch,
          },
          state.timeSettings
        ).entries
      );
    }

    setNewEventInput('');
    setNewOutputInput('');
    setNewExpeditionId('');
    setNewEntryKind('focus');
    setShowNewKindPicker(false);
    setShowNewOutputInput(false);
    setNewCatId(null);
    setNewTagId(undefined);
    setShowNewCatPicker(false);
    setNewTimeInput(format(new Date(), 'HH:mm'));
  };

  const handleCommitTimeEdit = (entry: LedgerEntry) => {
    const parsed = parseClockInput(editingTimeVal);
    setEditingTimeRowId(null);
    if (!parsed) return;
    const idx = dayEntries.findIndex((e) => e.id === entry.id);
    const prevIso = idx > 0 ? dayEntries[idx - 1].startedAt : undefined;
    const nextIso = buildPointIso(entry.settlementDate, parsed, prevIso, dayStartHour);
    updateEntries((prev) => updatePointStartTime(prev, entry.id, nextIso, state.timeSettings));
  };

  const handlePatchEntry = (entryId: string, patch: Partial<LedgerEntry>) => {
    updateEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, ...patch } : e)));
  };

  const handleBindEntryExpedition = (
    entry: LedgerEntry,
    selection: { id: string; name: string }
  ) => {
    if (!selection.id) {
      handlePatchEntry(entry.id, { dungeonId: undefined });
      return;
    }
    handlePatchEntry(entry.id, { dungeonId: selection.id, event: selection.name });
  };

  const handleDeleteEntry = (entryId: string) => {
    commitEntriesWithUndo('Deleted time block', (prev) => prev.filter((e) => e.id !== entryId));
    setSelectedRowIds((prev) => {
      if (!prev.has(entryId)) return prev;
      const next = new Set(prev);
      next.delete(entryId);
      return next;
    });
  };

  const openSplitModal = (entry: LedgerEntry) => {
    const mins = getEntryDurationMinutes(entry, Date.now(), state.timeSettings);
    if (mins < 2) {
      showToast('Entry must be at least 2 minutes long to split.');
      return;
    }
    const firstDur = Math.floor(mins / 2);
    const base = {
      event: entry.event,
      categoryId: entry.categoryId,
      tagId: entry.tagId,
    };
    setSplitTarget(entry);
    setSplitSegments([
      { id: nextSplitSegmentId(), ...base, durationMin: firstDur },
      { id: nextSplitSegmentId(), ...base, durationMin: mins - firstDur },
    ]);
    setSplitBoundaryDraft(null);
    setSplitPicker(null);
  };

  const closeSplitModal = () => {
    setSplitTarget(null);
    setSplitSegments([]);
    setSplitBoundaryDraft(null);
    setSplitPicker(null);
  };

  const handleSplitSegment = (segmentId: string) => {
    const seg = splitSegments.find((item) => item.id === segmentId);
    if (!seg) return;
    if (seg.durationMin < 2) {
      showToast('A part needs at least 2 minutes to split further.');
      return;
    }
    const newId = nextSplitSegmentId();
    setSplitSegments((prev) => {
      const idx = prev.findIndex((item) => item.id === segmentId);
      if (idx < 0) return prev;
      const cur = prev[idx];
      if (cur.durationMin < 2) return prev;
      const firstDur = Math.floor(cur.durationMin / 2);
      const next = [...prev];
      next[idx] = { ...cur, durationMin: firstDur };
      next.splice(idx + 1, 0, {
        ...cur,
        id: newId,
        durationMin: cur.durationMin - firstDur,
      });
      return next;
    });
  };

  const handleRemoveSplitSegment = (segmentId: string) => {
    if (splitSegments.length <= 2) return;
    setSplitSegments((prev) => {
      if (prev.length <= 2) return prev;
      const idx = prev.findIndex((item) => item.id === segmentId);
      if (idx < 0) return prev;
      const removed = prev[idx];
      const next = prev.filter((item) => item.id !== segmentId);
      if (idx > 0) {
        next[idx - 1] = {
          ...next[idx - 1],
          durationMin: next[idx - 1].durationMin + removed.durationMin,
        };
      } else {
        next[0] = { ...next[0], durationMin: next[0].durationMin + removed.durationMin };
      }
      return next;
    });
    if (splitPicker?.segmentId === segmentId) setSplitPicker(null);
    if (splitBoundaryDraft?.segmentId === segmentId) setSplitBoundaryDraft(null);
  };

  const handleCommitSplitBoundary = (segmentId: string, raw: string) => {
    if (!splitTarget) return;
    const idx = splitSegments.findIndex((item) => item.id === segmentId);
    if (idx < 0 || idx >= splitSegments.length - 1) return;
    const parsed = parseClockInput(raw);
    if (!parsed) {
      if (raw.trim()) showToast('Enter a valid cut time (HH:mm).');
      return;
    }
    const startMs = new Date(splitTarget.startedAt).getTime();
    if (!Number.isFinite(startMs)) return;
    const beforeMin = splitSegments
      .slice(0, idx)
      .reduce((sum, item) => sum + item.durationMin, 0);
    const currentBoundaryMin = beforeMin + splitSegments[idx].durationMin;
    const nextEndMin = currentBoundaryMin + splitSegments[idx + 1].durationMin;
    const [h, m] = parsed.split(':').map(Number);
    const startDate = new Date(startMs);
    let candidateMs: number | null = null;
    for (let dayOffset = 0; dayOffset <= 2; dayOffset++) {
      const ms = new Date(
        startDate.getFullYear(),
        startDate.getMonth(),
        startDate.getDate() + dayOffset,
        h,
        m,
        0,
        0
      ).getTime();
      if (ms > startMs) {
        candidateMs = ms;
        break;
      }
    }
    if (candidateMs == null) return;
    const candidateOffset = Math.round((candidateMs - startMs) / 60_000);
    if (candidateOffset === currentBoundaryMin) return;
    if (candidateOffset <= beforeMin || candidateOffset >= nextEndMin) {
      showToast('Cut time must stay inside the two adjacent parts.');
      return;
    }
    setSplitSegments((prev) =>
      prev.map((item, itemIdx) => {
        if (itemIdx === idx) return { ...item, durationMin: candidateOffset - beforeMin };
        if (itemIdx === idx + 1) return { ...item, durationMin: nextEndMin - candidateOffset };
        return item;
      })
    );
  };

  const handleConfirmSplit = () => {
    if (!splitTarget || splitSegments.length < 2) return;
    const parts = splitSegments.map((seg) => ({
      durationMin: seg.durationMin,
      event: seg.event,
      categoryId: seg.categoryId,
      tagId: seg.tagId,
    }));
    const partCount = parts.length;
    commitEntriesWithUndo(`Split into ${partCount} parts`, (prev) =>
      splitLedgerEntryIntoParts(prev, splitTarget.id, parts, state.timeSettings)
    );
    closeSplitModal();
  };

  // Ledger global keyboard shortcuts (1/2/3 view switch, N quick-add, Cmd/Ctrl+Z undo)
  const shortcutStateRef = useRef({
    subView,
    modalOpen: false,
    hasUndo: false,
    hasSelection: false,
    handleUndo,
  });
  shortcutStateRef.current = {
    subView,
    modalOpen: Boolean(splitTarget || showCatManager || showImportModal),
    hasUndo: undoStack.length > 0,
    hasSelection: selectedRowIds.size > 0,
    handleUndo,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if (isEditable) return;
      const cur = shortcutStateRef.current;
      if (cur.modalOpen) return;

      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        if (cur.hasUndo) {
          e.preventDefault();
          cur.handleUndo();
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '1') {
        e.preventDefault();
        setSubView('calendar');
      } else if (e.key === '2') {
        e.preventDefault();
        setSubView('entries');
      } else if (e.key === '3') {
        e.preventDefault();
        setSubView('analytics');
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        if (cur.subView === 'entries') {
          newEventInputRef.current?.focus();
          newEventInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else if (cur.subView === 'calendar') {
          setCalendarQuickCreateNonce((n) => n + 1);
        }
      } else if (e.key === 'Escape' && cur.hasSelection) {
        setSelectedRowIds(new Set());
        setBulkCatAnchor(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const datePickerLabel = useMemo(() => {
    if (subView === 'calendar') {
      return formatCalendarRangeTitle(calendarDays);
    }
    if (subView === 'analytics') {
      if (analyticsRange === 'this_week') {
        return formatCalendarRangeTitle(getCalendarDays(selectedDate, '7d'));
      }
      if (analyticsRange === 'last_week') {
        return formatCalendarRangeTitle(
          getCalendarDays(shiftCalendarAnchor(selectedDate, '7d', -1), '7d')
        );
      }
    }
    const parsed = parseISO(selectedDate);
    if (Number.isNaN(parsed.getTime())) return selectedDate;
    return selectedDate === todayStr ? `Today · ${format(parsed, 'MMM dd')}` : format(parsed, 'EEE, MMM dd');
  }, [analyticsRange, calendarDays, selectedDate, subView, todayStr]);

  const activeRowEntry = rowPicker ? entries.find((e) => e.id === rowPicker.entryId) || null : null;
  const newSelectedCat = newCatId ? catMap.get(newCatId) : undefined;
  const newSelectedTag = newTagId ? tagMap.get(newTagId) : undefined;
  const newSelectedExpedition = newExpeditionId
    ? dungeonNameMap.get(newExpeditionId)
    : undefined;
  const newCatStyle = newSelectedCat ? TAG_COLOR_STYLES[newSelectedCat.color] : null;

  const splitStartMs = splitTarget ? new Date(splitTarget.startedAt).getTime() : 0;
  const splitTotalMinutes = splitSegments.reduce((sum, seg) => sum + seg.durationMin, 0);
  const splitOriginalMinutes = splitTarget
    ? getEntryDurationMinutes(splitTarget, Date.now(), state.timeSettings)
    : 0;
  const splitLastEndLabel = splitTarget
    ? splitTarget.endedAt
      ? formatIsoToHHMM(splitTarget.endedAt)
      : format(new Date(splitStartMs + splitTotalMinutes * 60_000), 'HH:mm')
    : '';
  let splitCursorMin = 0;
  const splitSegmentViews = splitSegments.map((seg, index) => {
    const startOffsetMin = splitCursorMin;
    splitCursorMin += seg.durationMin;
    const startLabel =
      index === 0 && splitTarget
        ? formatIsoToHHMM(splitTarget.startedAt)
        : format(new Date(splitStartMs + startOffsetMin * 60_000), 'HH:mm');
    const isLast = index === splitSegments.length - 1;
    const endLabel = isLast
      ? splitLastEndLabel
      : format(new Date(splitStartMs + splitCursorMin * 60_000), 'HH:mm');
    return { seg, index, isLast, startLabel, endLabel };
  });
  const splitPickerSegment = splitPicker
    ? splitSegments.find((seg) => seg.id === splitPicker.segmentId) || null
    : null;

  const activeUndoSnapshot =
    activeUndoId !== null ? undoStack.find((s) => s.id === activeUndoId) || null : null;
  const hasActiveListFilters =
    listFilterCat !== 'all' ||
    listOnlyMissingOutput ||
    listOnlyUnbound ||
    normalizedListSearch.length > 0;
  const selectableFilteredEntries = useMemo(
    () => filteredDayEntries.filter((e) => !isLiveTimerLedgerEntry(e)),
    [filteredDayEntries]
  );
  const allFilteredSelected =
    selectableFilteredEntries.length > 0 &&
    selectableFilteredEntries.every((e) => selectedRowIds.has(e.id));

  return (
    <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5 pb-28 md:pb-12 space-y-4">
      <PageHeader
        title="Ledger"
        icon={TimelineIcon}
        className="mb-2"
        action={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/70 text-indigo-500 transition-colors cursor-pointer"
              title="Import / Paste"
              aria-label="Import or paste ledger"
            >
              <Upload size={15} />
            </button>
            <button
              type="button"
              onClick={() => setShowCatManager(true)}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/70 text-indigo-500 transition-colors cursor-pointer"
              title="Categories & Tags"
              aria-label="Manage categories and tags"
            >
              <SlidersHorizontal size={15} />
            </button>
          </div>
        }
      />

      {/* Toggl-Style Top Bar: Date Range Nav + Today on Left | Range Mode + View Switcher on Right */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center bg-slate-900 border border-slate-800 rounded-lg p-1">
            <DatePicker
              value={selectedDate}
              onChange={(dStr) => dStr && setSelectedDate(dStr)}
              indicators={dateIndicators}
              timeSettings={state.timeSettings}
              className="text-xs font-bold text-slate-200 min-w-[144px] text-center hover:text-indigo-400 transition-colors cursor-pointer"
              nav={{
                size: 'sm',
                onPrev: () => handleShiftDate(-1),
                onNext: () => handleShiftDate(1),
                onToday: () => setSelectedDate(todayStr),
              }}
            >
              <div className="flex items-center justify-center gap-1.5 px-2.5 py-1 hover:bg-slate-800/70 rounded-md transition-colors text-slate-100 font-bold">
                <Calendar size={13} className="text-indigo-500 shrink-0" />
                <span className="whitespace-nowrap">{datePickerLabel}</span>
              </div>
            </DatePicker>
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate(todayStr)}
            className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
          >
            Today
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subView === 'calendar' && (
            <>
              <button
                ref={calendarRangeBtnRef}
                type="button"
                onClick={() => setCalendarRangeMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 h-[38px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
                aria-label="Calendar range"
              >
                <span>
                  {calendarRange === '1d'
                    ? 'Day'
                    : calendarRange === '3d'
                    ? '3 Days'
                    : 'Week'}
                </span>
                <ChevronDown
                  size={13}
                  className={cn(
                    'text-slate-400 transition-transform duration-150',
                    calendarRangeMenuOpen && 'rotate-180'
                  )}
                />
              </button>

              {calendarRangeMenuOpen && (
                <PopoverPortal
                  anchorElement={calendarRangeBtnRef.current}
                  onRequestClose={() => setCalendarRangeMenuOpen(false)}
                  preferPlacement="below"
                  showArrow={false}
                >
                  <div className="w-36 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl p-1.5 space-y-0.5">
                    {(
                      [
                        ['1d', 'Day'],
                        ['3d', '3 Days'],
                        ['7d', 'Week'],
                      ] as [CalendarRangeMode, string][]
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setCalendarRange(mode);
                          setCalendarRangeMenuOpen(false);
                        }}
                        className={cn(
                          'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                          calendarRange === mode
                            ? 'bg-indigo-600/15 ld-indigo font-bold'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                        )}
                      >
                        <span>{label}</span>
                        {calendarRange === mode && <Check size={13} className="shrink-0" />}
                      </button>
                    ))}
                  </div>
                </PopoverPortal>
              )}
            </>
          )}

          {subView === 'analytics' && (
            <>
              <button
                ref={analyticsRangeBtnRef}
                type="button"
                onClick={() => setAnalyticsRangeMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 h-[38px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
                aria-label="Analytics range"
              >
                <Calendar size={13} className="text-indigo-500 shrink-0" />
                <span>
                  {ANALYTICS_RANGE_OPTIONS.find(([k]) => k === analyticsRange)?.[1] || 'This Week'}
                </span>
                <ChevronDown
                  size={13}
                  className={cn(
                    'text-slate-400 transition-transform duration-150',
                    analyticsRangeMenuOpen && 'rotate-180'
                  )}
                />
              </button>

              {analyticsRangeMenuOpen && (
                <PopoverPortal
                  anchorElement={analyticsRangeBtnRef.current}
                  onRequestClose={() => setAnalyticsRangeMenuOpen(false)}
                  preferPlacement="below"
                  showArrow={false}
                >
                  <div className="w-40 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl p-1.5 space-y-0.5">
                    {ANALYTICS_RANGE_OPTIONS.map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setAnalyticsRange(key);
                          setAnalyticsRangeMenuOpen(false);
                        }}
                        className={cn(
                          'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                          analyticsRange === key
                            ? 'bg-indigo-600/15 ld-indigo font-bold'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                        )}
                      >
                        <span>{label}</span>
                        {analyticsRange === key && <Check size={13} className="shrink-0" />}
                      </button>
                    ))}
                  </div>
                </PopoverPortal>
              )}
            </>
          )}

          <div className="inline-flex rounded-lg bg-slate-900 border border-slate-800 p-1 gap-0.5">
            <button
              type="button"
              onClick={() => setSubView('calendar')}
              className={cn(
                'inline-flex items-center justify-center w-8 h-7 rounded-md transition-colors cursor-pointer',
                subView === 'calendar'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              )}
              title="Calendar (1)"
              aria-label="Calendar view"
            >
              <CalendarDays size={15} />
            </button>
            <button
              type="button"
              onClick={() => setSubView('entries')}
              className={cn(
                'inline-flex items-center justify-center w-8 h-7 rounded-md transition-colors cursor-pointer',
                subView === 'entries'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              )}
              title="List (2)"
              aria-label="List view"
            >
              <List size={15} />
            </button>
            <button
              type="button"
              onClick={() => setSubView('analytics')}
              className={cn(
                'inline-flex items-center justify-center w-8 h-7 rounded-md transition-colors cursor-pointer',
                subView === 'analytics'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              )}
              title="Analytics (3)"
              aria-label="Analytics view"
            >
              <BarChart3 size={15} />
            </button>
          </div>
        </div>
      </div>

      {subView === 'calendar' ? (
        <LedgerCalendarView
          timePerRoom={getSessionUnitMinutes(state)}
          entries={displayEntries}
          categories={categories}
          tags={tags}
          dungeons={dungeons}
          majorDungeons={majorDungeons}
          days={calendarDays}
          rangeMode={calendarRange}
          todayStr={todayStr}
          timeSettings={state.timeSettings}
          quickCreateNonce={calendarQuickCreateNonce}
          onSelectDayForList={(dayStr) => {
            setSelectedDate(dayStr);
            setSubView('entries');
          }}
          onViewReport={() => setSubView('analytics')}
          onPatchEntry={handlePatchEntry}
          onSaveBlockEdit={handleSaveCalendarBlockEdit}
          onSetEntryKind={handleSetEntryKind}
          onResizeEntry={handleResizeCalendarEntry}
          onMoveEntry={handleMoveCalendarEntry}
          onCreateInterval={handleCreateCalendarInterval}
          onDeleteEntry={handleDeleteEntry}
          onDuplicateEntry={handleDuplicateEntry}
          onMergeEntries={handleMergeEntries}
          onCreateTag={handleCreateTagInline}
          onSplitEntry={openSplitModal}
          onResumeEntry={onResumeEntry}
          onClickLiveEntry={(anchor) => openLiveEntryControl(anchor)}
          onLocateEntryInList={(dayStr, entryId) => jumpToListEntry(dayStr, entryId)}
          onNavigateDate={(dir) => handleShiftDate(dir)}
          onJumpToday={() => setSelectedDate(todayStr)}
        />
      ) : subView === 'analytics' ? (
        <Suspense fallback={<div className="rounded-xl bg-slate-900 border border-slate-800 min-h-[260px]" aria-hidden="true" />}>
          <LedgerAnalyticsPanel
            entries={resolvedAnalyticsEntries}
            categories={categories}
            tags={tags}
            selectedDate={selectedDate}
            range={analyticsRange}
            timeSettings={state.timeSettings}
            onSelectDate={(d) => jumpToListEntry(d)}
            onSelectEntry={(d, entryId) => jumpToListEntry(d, entryId)}
          />
        </Suspense>
      ) : (
        <div className="space-y-3">
          {/* Compact Single-Strip Day Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800/80 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 flex items-baseline justify-between sm:block">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Awake</div>
              <div className="text-base sm:text-lg font-black text-slate-100 tabular-nums sm:mt-0.5">
                <DurationText minutes={dayStats.awakeMinutes} />
              </div>
            </div>
            <div className="px-4 py-2.5 flex items-baseline justify-between sm:block">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Productive</div>
              <div className="text-base sm:text-lg font-black ld-indigo tabular-nums sm:mt-0.5 flex items-baseline gap-1.5">
                <DurationText minutes={dayStats.productiveMinutes} />
                <span className="text-[11px] font-bold text-slate-400">
                  {(dayStats.productiveShare * 100).toFixed(0)}%
                </span>
              </div>
            </div>
            <div className="px-4 py-2.5 flex items-baseline justify-between sm:block">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sleep</div>
              <div className="text-base sm:text-lg font-black ld-sky tabular-nums sm:mt-0.5">
                {dayStats.sleepMinutes > 0 ? <DurationText minutes={dayStats.sleepMinutes} /> : '—'}
              </div>
            </div>
            <div className="px-4 py-2.5 flex items-baseline justify-between sm:block">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Points</div>
              <div className="text-base sm:text-lg font-black text-slate-100 tabular-nums sm:mt-0.5 flex items-baseline gap-1.5">
                <span>{dayStats.entryCount}</span>
                {dayStats.unclassifiedCount > 0 && (
                  <span className="text-[11px] font-bold ld-amber">
                    {dayStats.unclassifiedCount} untagged
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Main Single-Line Point-Chain Card */}
          <section className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
            {/* Slim 24h Ribbon Bar */}
            <div className="px-4 sm:px-6 pt-3.5 pb-2.5 border-b border-slate-800/70 space-y-1.5 bg-slate-950/25">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold uppercase tracking-wider text-slate-400">
                  24h Timeline
                </span>
                {hoveredRibbonSeg ? (
                  <span className="font-semibold text-slate-200 tabular-nums">
                    {hoveredRibbonSeg.span} · {hoveredRibbonSeg.event} ({formatMinutesCompact(hoveredRibbonSeg.mins)} · {hoveredRibbonSeg.catName})
                  </span>
                ) : (
                  <span className="text-slate-500 tabular-nums">
                    Coverage {Math.round(dayStats.recordedCoverage * 100)}%
                  </span>
                )}
              </div>
              <div className="relative h-2.5 rounded-full bg-slate-950/75 border border-slate-800 overflow-hidden">
                {[25, 50, 75].map((pct) => (
                  <div
                    key={pct}
                    style={{ left: `${pct}%` }}
                    className="absolute top-0 bottom-0 w-px bg-slate-700/40 pointer-events-none"
                  />
                ))}
                {dayRibbonSegments.map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={(e) => {
                      if (isLiveTimerLedgerEntry(seg.id)) {
                        openLiveEntryControl(e.currentTarget);
                      } else {
                        const target = filteredDayEntries.find((entry) => entry.id === seg.id);
                        if (target) focusListCell(target, 'note');
                      }
                    }}
                    onMouseEnter={() =>
                      setHoveredRibbonSeg({
                        span: seg.span,
                        event: seg.event,
                        mins: seg.mins,
                        catName: seg.catName,
                      })
                    }
                    onMouseLeave={() => setHoveredRibbonSeg(null)}
                    style={{
                      left: `${seg.leftPct}%`,
                      width: `${seg.widthPct}%`,
                      backgroundColor: seg.hex,
                      opacity: seg.dimmed ? 0.25 : 0.92,
                    }}
                    className="absolute top-0 bottom-0 hover:opacity-100 transition-opacity cursor-pointer"
                    title={`${seg.span} ${seg.event}`}
                  />
                ))}
              </div>
              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>24:00</span>
              </div>
            </div>

            {/* Quiet Category Filter, Review Toggles & Search Bar */}
            {dayEntries.length > 0 && (
              <div className="px-4 sm:px-6 py-2 border-b border-slate-800/70 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setListFilterCat('all')}
                    className={cn(
                      'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                      listFilterCat === 'all'
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                    )}
                  >
                    <span>All</span>
                    <span className="text-slate-500 tabular-nums">{dayEntries.length}</span>
                  </button>

                  {dayCategoryCounts.untagged > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setListFilterCat((cur) => (cur === 'untagged' ? 'all' : 'untagged'))
                      }
                      className={cn(
                        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                        listFilterCat === 'untagged'
                          ? 'bg-amber-500/15 ld-amber'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                      )}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      <span>Untagged</span>
                      <span className="tabular-nums opacity-75">{dayCategoryCounts.untagged}</span>
                    </button>
                  )}

                  {activeCategories
                    .filter((c) => (dayCategoryCounts.counts.get(c.id) || 0) > 0)
                    .map((c) => {
                      const count = dayCategoryCounts.counts.get(c.id) || 0;
                      const isSel = listFilterCat === c.id;
                      const tone = getCalendarTone(c.color);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setListFilterCat((cur) => (cur === c.id ? 'all' : c.id))}
                          className={cn(
                            'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                            isSel
                              ? 'bg-slate-800 text-slate-100'
                              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                          )}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: tone.bar }}
                          />
                          <span>{c.name}</span>
                          <span className="tabular-nums text-slate-500">{count}</span>
                        </button>
                      );
                    })}
                </div>

                {/* Review Toggles & Compact Search */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {dayCategoryCounts.missingOutput > 0 && (
                    <button
                      type="button"
                      onClick={() => setListOnlyMissingOutput((v) => !v)}
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer',
                        listOnlyMissingOutput
                          ? 'bg-indigo-500/15 border-indigo-500/40 ld-indigo'
                          : 'border-slate-800 text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                      )}
                      title="Show entries missing a deliverable / output"
                    >
                      <BookOpenCheck size={11} className="shrink-0" />
                      <span>No output</span>
                      <span className="tabular-nums opacity-70">{dayCategoryCounts.missingOutput}</span>
                    </button>
                  )}

                  {dayCategoryCounts.unbound > 0 && (
                    <button
                      type="button"
                      onClick={() => setListOnlyUnbound((v) => !v)}
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer',
                        listOnlyUnbound
                          ? 'bg-indigo-500/15 border-indigo-500/40 ld-indigo'
                          : 'border-slate-800 text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                      )}
                      title="Show entries eligible for Expedition binding"
                    >
                      <Sword size={11} className="shrink-0" />
                      <span>Unbound</span>
                      <span className="tabular-nums opacity-70">{dayCategoryCounts.unbound}</span>
                    </button>
                  )}

                  <div className="relative flex items-center">
                    <Search
                      size={12}
                      className="absolute left-2.5 text-slate-500 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={listSearch}
                      onChange={(e) => setListSearch(e.target.value)}
                      placeholder="Filter tasks, notes..."
                      aria-label="Filter list entries"
                      className="w-40 sm:w-48 h-7 bg-slate-950/60 border border-slate-800 rounded-lg pl-7 pr-6 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition-colors theme-caret"
                    />
                    {listSearch && (
                      <button
                        type="button"
                        onClick={() => setListSearch('')}
                        className="absolute right-1.5 text-slate-500 hover:text-slate-200 cursor-pointer"
                        aria-label="Clear filter search"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Multi-Select Bulk Action Bar */}
            {selectedRowIds.size > 0 && (
              <div className="px-4 sm:px-6 py-2 border-b border-indigo-500/25 bg-indigo-500/[0.06] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="font-bold ld-indigo tabular-nums">
                    {selectedRowIds.size} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRowIds(new Set());
                      setBulkCatAnchor(null);
                    }}
                    className="text-[11px] font-semibold text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div
                    className="inline-flex items-center h-7 p-0.5 rounded-lg bg-slate-900 border border-slate-700/80"
                    role="group"
                    aria-label="Set mode for selected entries"
                  >
                    {(
                      [
                        { key: 'focus', label: 'Focus', Icon: Target, tone: 'text-indigo-500' },
                        { key: 'rest', label: 'Rest', Icon: Coffee, tone: 'text-emerald-500' },
                        { key: 'pause', label: 'Pause', Icon: Pause, tone: 'text-amber-500' },
                      ] as const
                    ).map(({ key, label, Icon, tone }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleBulkSetKind(key)}
                        className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-semibold text-slate-300 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
                        title={`Mark selected as ${label}`}
                      >
                        <Icon size={10.5} className={tone} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={(e) =>
                      setBulkCatAnchor((cur) => (cur ? null : e.currentTarget))
                    }
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
                  >
                    <TagIcon size={11.5} className="text-slate-400" />
                    <span>Classify</span>
                  </button>

                  <ExpeditionSelect
                    dungeons={dungeons}
                    majorDungeons={majorDungeons}
                    includeCompleted
                    clearOptionLabel="Misc / Clear Expedition"
                    timePerRoom={getSessionUnitMinutes(state)}
                    panelWidth={360}
                    onSelect={handleBulkBindExpedition}
                    renderTrigger={({ toggle, triggerRef }) => (
                      <button
                        ref={triggerRef}
                        type="button"
                        onClick={toggle}
                        className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
                      >
                        <Sword size={11.5} className="text-slate-400" />
                        <span>Bind Expedition</span>
                      </button>
                    )}
                  />

                  {selectedRowIds.size >= 2 && (
                    <button
                      type="button"
                      onClick={() => handleMergeEntries(Array.from(selectedRowIds))}
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
                      title="Merge selected rows into one continuous block"
                    >
                      <GitMerge size={11.5} className="text-indigo-500" />
                      <span>Merge</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleBulkDelete}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-rose-500/15 border border-slate-700/80 hover:border-rose-500/40 text-[11px] font-semibold text-slate-300 hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    <Trash2 size={11.5} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            )}

            {/* Continuous Single-Line Columnar Timeline */}
            {dayEntries.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-2">
                <TimelineIcon size={26} className="mx-auto text-slate-500" />
                <div className="text-sm font-bold text-slate-200">
                  No time points recorded for {selectedDate}
                </div>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Start the top timer bar, log a starting time point below, or click Import to load your notebook.
                </p>
              </div>
            ) : filteredDayEntries.length === 0 ? (
              <div className="px-6 py-10 text-center space-y-2">
                <div className="text-sm font-bold text-slate-200">
                  No matching entries for this filter
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setListFilterCat('all');
                    setListSearch('');
                    setListOnlyMissingOutput(false);
                    setListOnlyUnbound(false);
                  }}
                  className="text-xs font-bold ld-indigo hover:underline cursor-pointer"
                >
                  {hasActiveListFilters
                    ? `Clear filters (${dayEntries.length} entries)`
                    : `Show all ${dayEntries.length} entries`}
                </button>
              </div>
            ) : (
              <div>
                {/* Column Header Row (Desktop) */}
                <div className="hidden lg:grid lg:grid-cols-[20px_44px_16px_minmax(150px,1.4fr)_minmax(115px,0.85fr)_minmax(150px,1.25fr)_minmax(130px,1.05fr)_54px_64px] lg:gap-x-3 px-4 sm:px-6 py-2 border-b border-slate-800/70 bg-slate-950/20 text-[10px] font-bold uppercase tracking-wider text-slate-500 items-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (allFilteredSelected) {
                        setSelectedRowIds(new Set());
                      } else {
                        setSelectedRowIds(new Set(selectableFilteredEntries.map((e) => e.id)));
                      }
                    }}
                    className={cn(
                      'w-3.5 h-3.5 rounded border flex items-center justify-center transition-colors cursor-pointer',
                      allFilteredSelected
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : selectedRowIds.size > 0
                          ? 'bg-indigo-600/20 border-indigo-500/60 ld-indigo'
                          : 'border-slate-700 hover:border-slate-500'
                    )}
                    title={allFilteredSelected ? 'Deselect all' : 'Select all visible'}
                    aria-label={allFilteredSelected ? 'Deselect all visible entries' : 'Select all visible entries'}
                  >
                    {allFilteredSelected && <Check size={10} strokeWidth={3} />}
                    {!allFilteredSelected && selectedRowIds.size > 0 && (
                      <span className="w-1.5 h-0.5 rounded-full bg-current" />
                    )}
                  </button>
                  <span className="text-right">Time</span>
                  <span />
                  <span>Task</span>
                  <span>Category</span>
                  <span>Note (Goal / Think)</span>
                  <span>Output</span>
                  <span className="text-right">Dur</span>
                  <span />
                </div>

                <div className="py-1">
                  {filteredDayEntries.map((entry, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === filteredDayEntries.length - 1;
                    const isLiveTimer = isLiveTimerLedgerEntry(entry);
                    const mins = getEntryDurationMinutes(entry, effectiveNowMs, state.timeSettings);
                    const cat = entry.categoryId ? catMap.get(entry.categoryId) : undefined;
                    const tag = entry.tagId ? tagMap.get(entry.tagId) : undefined;
                    const catTone = getCalendarTone(cat?.color);
                    const isEditingTime = editingTimeRowId === entry.id;
                    const isEditingEvent = editingEventRowId === entry.id;
                    const isEditingNote = editingNoteRowId === entry.id;
                    const isEditingOutput = editingOutputRowId === entry.id;
                    const isSelected = selectedRowIds.has(entry.id);
                    const isHighlighted = highlightedEntryId === entry.id;
                    const isLive = isOpenLedgerEntryLive(entry, effectiveNowMs, state.timeSettings);
                    const dungeonName = entry.dungeonId
                      ? dungeonNameMap.get(entry.dungeonId)
                      : undefined;
                    const entryKind = getLedgerEntryKind(entry);
                    const displayEvent = dungeonName || entry.event;
                    const canBindExpedition = isLedgerEntryBindingAllowed(entry, categories);

                    return (
                      <div
                        key={entry.id}
                        data-ledger-entry-id={entry.id}
                        className={cn(
                          'group/row transition-colors px-4 sm:px-6 flex items-stretch gap-2.5 lg:grid lg:grid-cols-[20px_44px_16px_minmax(150px,1.4fr)_minmax(115px,0.85fr)_minmax(150px,1.25fr)_minmax(130px,1.05fr)_54px_64px] lg:gap-x-3',
                          isLiveTimer
                            ? 'bg-indigo-500/[0.06]'
                            : isHighlighted
                              ? 'bg-indigo-500/15 ring-1 ring-inset ring-indigo-500/45'
                              : isSelected
                                ? 'bg-indigo-500/[0.06]'
                                : 'hover:bg-slate-800/20'
                        )}
                      >
                        {/* Col 0: Multi-select checkbox (or live indicator) */}
                        <div className="w-5 lg:w-auto shrink-0 py-2.5 flex items-start justify-center pt-[13px]">
                          {isLiveTimer ? (
                            <span
                              className={cn(
                                'w-2 h-2 rounded-full bg-indigo-500 mt-0.5',
                                isLive && 'animate-pulse'
                              )}
                              title="Active timer entry"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => toggleRowSelection(entry.id, e.shiftKey)}
                              className={cn(
                                'w-3.5 h-3.5 rounded border flex items-center justify-center transition-all cursor-pointer',
                                isSelected
                                  ? 'bg-indigo-600 border-indigo-600 text-white'
                                  : 'border-slate-700/80 hover:border-slate-500 opacity-50 group-hover/row:opacity-100'
                              )}
                              title="Select row (Shift+Click for range)"
                              aria-label={`Select ${displayEvent}`}
                            >
                              {isSelected && <Check size={10} strokeWidth={3} />}
                            </button>
                          )}
                        </div>

                        {/* Col 1: Single Start Time Point (No Endtime) */}
                        <div className="w-11 lg:w-auto shrink-0 py-2.5 flex items-start justify-end">
                          {isEditingTime ? (
                            <input
                              type="text"
                              autoFocus
                              value={editingTimeVal}
                              onChange={(e) => setEditingTimeVal(e.target.value)}
                              onBlur={() => handleCommitTimeEdit(entry)}
                              onKeyDown={(e) => {
                                if (e.key === 'Tab') {
                                  e.preventDefault();
                                  handleCommitTimeEdit(entry);
                                  stepListCell(entry.id, 'time', e.shiftKey ? -1 : 1);
                                  return;
                                }
                                if (e.key === 'Enter') handleCommitTimeEdit(entry);
                                if (e.key === 'Escape') setEditingTimeRowId(null);
                              }}
                              className="w-12 bg-slate-950 border border-indigo-500 rounded-md px-1 py-0.5 text-[11px] font-mono font-bold text-slate-100 text-right focus:outline-none theme-caret"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => focusListCell(entry, 'time', e.currentTarget)}
                              className="font-mono text-xs font-semibold text-slate-400 hover:text-indigo-500 tabular-nums leading-5 cursor-pointer transition-colors"
                              title={isLiveTimer ? 'Click to control active timer & live notes' : 'Click to edit start time (Tab to move across columns)'}
                            >
                              {formatIsoToHHMM(entry.startedAt)}
                            </button>
                          )}
                        </div>

                        {/* Col 2: Continuous Vertical Timeline Line + Colored Node */}
                        <div className="relative w-4 shrink-0 flex justify-center">
                          {!isFirst && (
                            <span className="absolute top-0 h-[20px] left-1/2 -translate-x-1/2 w-[1.5px] bg-slate-800" />
                          )}
                          {!isLast && (
                            <span className="absolute top-[20px] bottom-0 left-1/2 -translate-x-1/2 w-[1.5px] bg-slate-800" />
                          )}
                          <span
                            style={{ backgroundColor: catTone.bar }}
                            className={cn(
                              'relative z-10 mt-[15px] w-2.5 h-2.5 rounded-full ring-[3px] ring-slate-900 shrink-0',
                              isLive && 'animate-pulse'
                            )}
                          />
                        </div>

                        {/* Mobile/Tablet Wrapper (< lg) vs Desktop Flat Grid Cells (lg:contents) */}
                        <div
                          className={cn(
                            'flex-1 min-w-0 py-2.5 flex flex-col gap-1.5 lg:contents',
                            !isLast && 'border-b border-slate-800/45 lg:border-b-0'
                          )}
                        >
                          {/* Col 3: Task Name */}
                          <div
                            className={cn(
                              'min-w-0 lg:py-2.5 lg:flex lg:items-center',
                              !isLast && 'lg:border-b lg:border-slate-800/45'
                            )}
                          >
                            <div className="flex items-center gap-1.5 min-w-0 w-full">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isLiveTimer) {
                                    openLiveEntryControl(e.currentTarget);
                                    return;
                                  }
                                  setRowKindPicker((cur) =>
                                    cur?.entryId === entry.id
                                      ? null
                                      : { entryId: entry.id, anchor: e.currentTarget }
                                  );
                                }}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-md shrink-0 transition-colors cursor-pointer',
                                  entryKind === 'pause'
                                    ? 'px-1.5 py-0.5 text-[10px] font-semibold bg-amber-500/12 text-amber-500 border border-amber-500/25 hover:bg-amber-500/20'
                                    : entryKind === 'rest'
                                      ? 'px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-500/12 ld-emerald border border-emerald-500/25 hover:bg-emerald-500/20'
                                      : rowKindPicker?.entryId === entry.id
                                        ? 'p-1 bg-slate-800 ld-indigo'
                                        : 'p-1 text-slate-500 hover:text-indigo-500 hover:bg-slate-800/70'
                                )}
                                title={
                                  isLiveTimer
                                    ? 'Active timer entry — controlled from the top timer bar'
                                    : `Mode: ${entryKind === 'focus' ? 'Focus' : entryKind === 'rest' ? 'Rest' : 'Pause'} — click to change`
                                }
                                aria-label={`Entry mode ${entryKind}`}
                              >
                                {entryKind === 'pause' ? (
                                  <>
                                    <Pause size={10} className="shrink-0" />
                                    <span>Pause</span>
                                  </>
                                ) : entryKind === 'rest' ? (
                                  <>
                                    <Coffee size={10} className="shrink-0" />
                                    <span>Rest</span>
                                  </>
                                ) : (
                                  <Target size={11} className="shrink-0" />
                                )}
                              </button>
                              {isLiveTimer && dungeonName && (
                                <span
                                  className="inline-flex items-center px-1 py-0.5 rounded-md shrink-0 text-indigo-500/85 ld-indigo"
                                  title={`Expedition: ${dungeonName}`}
                                >
                                  <Sword size={11} className="shrink-0" />
                                </span>
                              )}
                              {canBindExpedition && !isLiveTimer && (
                                <ExpeditionSelect
                                  dungeons={dungeons}
                                  majorDungeons={majorDungeons}
                                  includeCompleted
                                  selectedId={entry.dungeonId}
                                  clearOptionLabel="Misc / No Expedition"
                                  timePerRoom={getSessionUnitMinutes(state)}
                                  panelWidth={360}
                                  onSelect={(selection) => handleBindEntryExpedition(entry, selection)}
                                  renderTrigger={({ open, toggle, triggerRef }) => (
                                    <button
                                      ref={triggerRef}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggle();
                                      }}
                                      className={cn(
                                        'inline-flex items-center gap-0.5 px-1 py-0.5 rounded-md shrink-0 transition-colors cursor-pointer',
                                        dungeonName
                                          ? open
                                            ? 'bg-indigo-500/15 ld-indigo'
                                            : 'text-indigo-500/85 hover:bg-indigo-500/10 ld-indigo'
                                          : open
                                            ? 'bg-slate-800 text-slate-200'
                                            : 'text-slate-500 hover:bg-slate-800/70 hover:text-slate-200'
                                      )}
                                      title={
                                        dungeonName
                                          ? `Expedition: ${dungeonName}`
                                          : 'Bind Expedition'
                                      }
                                      aria-label={
                                        dungeonName
                                          ? `Expedition ${dungeonName}`
                                          : 'Bind Expedition'
                                      }
                                    >
                                      <Sword size={11} className="shrink-0" />
                                      {!dungeonName && (
                                        <span className="hidden xl:inline text-[10px] font-semibold">
                                          Bind
                                        </span>
                                      )}
                                    </button>
                                  )}
                                />
                              )}
                              {isEditingEvent && !dungeonName ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingEventVal}
                                  onChange={(e) => setEditingEventVal(e.target.value)}
                                  onBlur={() => {
                                    if (skipInlineBlurRef.current) {
                                      skipInlineBlurRef.current = false;
                                      return;
                                    }
                                    commitInlineTextEdit(entry, 'event', editingEventVal);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.nativeEvent.isComposing) return;
                                    if (e.key === 'Tab') {
                                      e.preventDefault();
                                      skipInlineBlurRef.current = true;
                                      commitInlineTextEdit(entry, 'event', editingEventVal);
                                      stepListCell(entry.id, 'event', e.shiftKey ? -1 : 1);
                                      return;
                                    }
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      skipInlineBlurRef.current = true;
                                      commitInlineTextEdit(entry, 'event', editingEventVal);
                                      return;
                                    }
                                    if (e.key === 'Escape') {
                                      skipInlineBlurRef.current = true;
                                      setEditingEventRowId(null);
                                    }
                                  }}
                                  className="w-full bg-slate-950/80 border border-indigo-500 rounded-md px-2 py-0.5 text-sm font-semibold text-slate-100 focus:outline-none theme-caret"
                                />
                              ) : dungeonName ? (
                                <span
                                  className="text-left text-sm font-semibold leading-5 text-slate-100 truncate"
                                  title={dungeonName}
                                >
                                  {displayEvent}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => focusListCell(entry, 'event', e.currentTarget)}
                                  className={cn(
                                    'text-left text-sm font-semibold leading-5 hover:text-indigo-500 truncate transition-colors cursor-text',
                                    entry.isPause ? 'text-slate-400 italic pr-1' : 'text-slate-100'
                                  )}
                                  title={isLiveTimer ? 'Click to control active timer & live notes' : 'Click to rename task'}
                                >
                                  {displayEvent}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Col 4: Category (& optional #Tag) */}
                          <div
                            className={cn(
                              'min-w-0 flex items-center lg:py-2.5',
                              !isLast && 'lg:border-b lg:border-slate-800/45'
                            )}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                if (isLiveTimer) {
                                  openLiveEntryControl(e.currentTarget);
                                  return;
                                }
                                setRowPicker(
                                  rowPicker?.entryId === entry.id
                                    ? null
                                    : { entryId: entry.id, anchor: e.currentTarget }
                                );
                              }}
                              className={cn(
                                'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer max-w-full',
                                cat || tag
                                  ? 'text-slate-300 hover:text-slate-100 bg-slate-950/45 hover:bg-slate-800/70 border border-slate-800/80'
                                  : 'text-slate-500 hover:text-slate-200 hover:bg-slate-800/50'
                              )}
                              title="Click to assign Category & Tag"
                            >
                              {cat && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: catTone.bar }}
                                />
                              )}
                              <span className="truncate">
                                {cat ? cat.name : 'Classify'}
                                {tag ? ` · #${tag.name}` : ''}
                              </span>
                            </button>
                          </div>

                          {/* Col 5: Note (Goal / Think) — Inline Editable */}
                          <div
                            className={cn(
                              'min-w-0 flex items-center lg:py-2.5',
                              !isLast && 'lg:border-b lg:border-slate-800/45'
                            )}
                          >
                            {isEditingNote ? (
                              <input
                                type="text"
                                autoFocus
                                value={editingNoteVal}
                                onChange={(e) => setEditingNoteVal(e.target.value)}
                                onBlur={() => {
                                  if (skipInlineBlurRef.current) {
                                    skipInlineBlurRef.current = false;
                                    return;
                                  }
                                  commitInlineTextEdit(entry, 'note', editingNoteVal);
                                }}
                                onKeyDown={(e) => {
                                  if (e.nativeEvent.isComposing) return;
                                  if (e.key === 'Tab') {
                                    e.preventDefault();
                                    skipInlineBlurRef.current = true;
                                    commitInlineTextEdit(entry, 'note', editingNoteVal);
                                    stepListCell(entry.id, 'note', e.shiftKey ? -1 : 1);
                                    return;
                                  }
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    skipInlineBlurRef.current = true;
                                    commitInlineTextEdit(entry, 'note', editingNoteVal);
                                    stepListRowSameCell(entry.id, 'note');
                                    return;
                                  }
                                  if (e.key === 'Escape') {
                                    skipInlineBlurRef.current = true;
                                    setEditingNoteRowId(null);
                                  }
                                }}
                                placeholder="Goal or thoughts..."
                                className="w-full bg-slate-950/80 border border-indigo-500 rounded-md px-2 py-0.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none theme-caret"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => focusListCell(entry, 'note', e.currentTarget)}
                                className={cn(
                                  'w-full text-left text-xs leading-5 truncate rounded px-1.5 py-0.5 -mx-1.5 hover:bg-slate-800/60 transition-colors cursor-text flex items-center gap-1.5',
                                  entry.note ? 'text-slate-300' : 'text-slate-600 hover:text-slate-400'
                                )}
                                title={
                                  isLiveTimer
                                    ? 'Click to edit live Goal / Think / Output or control timer'
                                    : entry.note || 'Click to add Goal / Think note (Enter for next row, Tab for Output)'
                                }
                              >
                                <span className="lg:hidden text-[10px] font-bold uppercase text-slate-500 shrink-0">
                                  Note:
                                </span>
                                <span className="truncate">
                                  {entry.note || '—'}
                                </span>
                              </button>
                            )}
                          </div>

                          {/* Col 6: Output (Deliverable) — Inline Editable */}
                          <div
                            className={cn(
                              'min-w-0 flex items-center lg:py-2.5',
                              !isLast && 'lg:border-b lg:border-slate-800/45'
                            )}
                          >
                            {isEditingOutput ? (
                              <input
                                type="text"
                                autoFocus
                                value={editingOutputVal}
                                onChange={(e) => setEditingOutputVal(e.target.value)}
                                onBlur={() => {
                                  if (skipInlineBlurRef.current) {
                                    skipInlineBlurRef.current = false;
                                    return;
                                  }
                                  commitInlineTextEdit(entry, 'output', editingOutputVal);
                                }}
                                onKeyDown={(e) => {
                                  if (e.nativeEvent.isComposing) return;
                                  if (e.key === 'Tab') {
                                    e.preventDefault();
                                    skipInlineBlurRef.current = true;
                                    commitInlineTextEdit(entry, 'output', editingOutputVal);
                                    stepListCell(entry.id, 'output', e.shiftKey ? -1 : 1);
                                    return;
                                  }
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    skipInlineBlurRef.current = true;
                                    commitInlineTextEdit(entry, 'output', editingOutputVal);
                                    stepListRowSameCell(entry.id, 'output');
                                    return;
                                  }
                                  if (e.key === 'Escape') {
                                    skipInlineBlurRef.current = true;
                                    setEditingOutputRowId(null);
                                  }
                                }}
                                placeholder="Deliverable / output..."
                                className="w-full bg-slate-950/80 border border-indigo-500 rounded-md px-2 py-0.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none theme-caret"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => focusListCell(entry, 'output', e.currentTarget)}
                                className={cn(
                                  'w-full text-left text-xs leading-5 truncate rounded px-1.5 py-0.5 -mx-1.5 hover:bg-slate-800/60 transition-colors cursor-text flex items-center gap-1',
                                  entry.output
                                    ? 'ld-indigo font-medium'
                                    : 'text-slate-600 hover:text-slate-400'
                                )}
                                title={
                                  isLiveTimer
                                    ? 'Click to edit live Output or control timer'
                                    : entry.output || 'Click to add Output (Enter for next row)'
                                }
                              >
                                <span className="lg:hidden text-[10px] font-bold uppercase text-slate-500 shrink-0">
                                  Out:
                                </span>
                                {entry.output && <BookOpenCheck size={11} className="shrink-0 opacity-85" />}
                                <span className="truncate">
                                  {entry.output || '—'}
                                </span>
                              </button>
                            )}
                          </div>

                          {/* Col 7: Duration */}
                          <div
                            className={cn(
                              'flex items-center justify-between lg:justify-end lg:py-2.5 font-mono text-xs font-semibold tabular-nums',
                              !isLast && 'lg:border-b lg:border-slate-800/45'
                            )}
                          >
                            <div className="flex items-center gap-1">
                              <span className={isLive ? 'ld-indigo font-bold' : 'text-slate-300'}>
                                <DurationText minutes={mins} />
                              </span>
                              {entry.estimated && (
                                <span className="text-[10px] font-sans text-slate-500">split</span>
                              )}
                              {isLive && (
                                <span className="text-[10px] font-sans ld-indigo">live</span>
                              )}
                            </div>

                            {/* Mobile Actions */}
                            <div className="flex lg:hidden items-center gap-0.5">
                              {isLiveTimer ? (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 ld-indigo text-[10px] font-sans font-bold uppercase tracking-wider">
                                  {isLive ? 'Live' : 'Pending'}
                                </span>
                              ) : (
                                <>
                                  {onResumeEntry && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onResumeEntry({
                                          event: displayEvent,
                                          categoryId: entry.categoryId,
                                          tagId: entry.tagId,
                                          dungeonId: entry.dungeonId,
                                        })
                                      }
                                      className="p-1.5 rounded-md text-slate-500 hover:text-indigo-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                                      title="Continue in Stopwatch"
                                      aria-label="Continue activity"
                                    >
                                      <Play size={13} />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openSplitModal(entry)}
                                    className="p-1.5 rounded-md text-slate-500 hover:text-amber-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                                    title="Split mixed block"
                                    aria-label="Split block"
                                  >
                                    <Scissors size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEntry(entry.id)}
                                    className="p-1.5 rounded-md text-slate-500 hover:text-rose-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                                    title="Delete entry"
                                    aria-label="Delete entry"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Col 8: Desktop Actions */}
                          <div
                            className={cn(
                              'hidden lg:flex items-center justify-end gap-0.5 py-2.5',
                              !isLast && 'border-b border-slate-800/45'
                            )}
                          >
                            {isLiveTimer ? (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 ld-indigo text-[10px] font-bold uppercase tracking-wider">
                                {isLive ? 'Live' : 'Pending'}
                              </span>
                            ) : (
                              <>
                                {onResumeEntry && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onResumeEntry({
                                        event: displayEvent,
                                        categoryId: entry.categoryId,
                                        tagId: entry.tagId,
                                        dungeonId: entry.dungeonId,
                                      })
                                    }
                                    className="p-1 rounded-md text-slate-500 hover:text-indigo-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                                    title="Continue in Stopwatch"
                                    aria-label="Continue activity"
                                  >
                                    <Play size={13} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openSplitModal(entry)}
                                  className="p-1 rounded-md text-slate-500 hover:text-amber-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                                  title="Split mixed block"
                                  aria-label="Split block"
                                >
                                  <Scissors size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEntry(entry.id)}
                                  className="p-1 rounded-md text-slate-500 hover:text-rose-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                                  title="Delete entry"
                                  aria-label="Delete entry"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Minimal Bottom Quick-Add Bar */}
            <div className="p-3.5 sm:px-6 bg-slate-950/40 border-t border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newTimeInput}
                  onChange={(e) => setNewTimeInput(e.target.value)}
                  onBlur={() => {
                    const parsed = parseTimeOrRangeInput(newTimeInput);
                    if (parsed?.kind === 'range') {
                      setNewTimeInput(`${parsed.start}-${parsed.end}`);
                    } else if (parsed?.kind === 'point') {
                      setNewTimeInput(parsed.start);
                    }
                  }}
                  placeholder="HH:mm"
                  className="w-24 bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-slate-100 text-center focus:outline-none focus:border-indigo-500"
                  title="Start time point (e.g. 14:20 or 1420) or interval (14:20-15:10)"
                />
                <input
                  ref={newEventInputRef}
                  type="text"
                  value={newEventInput}
                  onChange={(e) => setNewEventInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddPoint()}
                  placeholder="Log next time point... (Press N)"
                  className="flex-1 min-w-[180px] bg-slate-900 border border-slate-700/80 rounded-lg px-3 py-2 text-xs font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />

                <button
                  ref={newKindBtnRef}
                  type="button"
                  onClick={() => setShowNewKindPicker((prev) => !prev)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer',
                    newEntryKind === 'rest'
                      ? 'bg-emerald-500/15 border-emerald-500/40 ld-emerald'
                      : newEntryKind === 'pause'
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                        : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-slate-600'
                  )}
                  title="Entry mode (Focus / Rest / Pause)"
                >
                  {newEntryKind === 'rest' ? (
                    <Coffee size={12} className="shrink-0" />
                  ) : newEntryKind === 'pause' ? (
                    <Pause size={12} className="shrink-0" />
                  ) : (
                    <Target size={12} className="shrink-0 text-indigo-500" />
                  )}
                  <span>
                    {newEntryKind === 'focus' ? 'Focus' : newEntryKind === 'rest' ? 'Rest' : 'Pause'}
                  </span>
                </button>

                <button
                  ref={newCatBtnRef}
                  type="button"
                  onClick={() => setShowNewCatPicker(!showNewCatPicker)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer',
                    newCatStyle
                      ? cn(newCatStyle.bg, newCatStyle.border, newCatStyle.text)
                      : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-slate-600'
                  )}
                >
                  <TagIcon size={12} className="shrink-0" />
                  <span>
                    {newSelectedTag
                      ? `#${newSelectedTag.name}`
                      : newSelectedCat
                      ? newSelectedCat.name
                      : 'Category'}
                  </span>
                </button>

                {newEntryKind === 'focus' && (
                  <ExpeditionSelect
                    dungeons={dungeons}
                    majorDungeons={majorDungeons}
                    includeCompleted
                    selectedId={newExpeditionId || undefined}
                    clearOptionLabel="Misc / No Expedition"
                    timePerRoom={getSessionUnitMinutes(state)}
                    panelWidth={360}
                    onSelect={(selection) => {
                      setNewExpeditionId(selection.id);
                      if (selection.id && !newEventInput.trim()) {
                        setNewEventInput(selection.name);
                      }
                    }}
                    renderTrigger={({ open, toggle, triggerRef }) => (
                      <button
                        ref={triggerRef}
                        type="button"
                        onClick={toggle}
                        className={cn(
                          'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer max-w-[180px]',
                          newSelectedExpedition
                            ? 'bg-indigo-500/15 border-indigo-500/40 ld-indigo'
                            : open
                              ? 'bg-slate-800 border-slate-600 text-slate-100'
                              : 'bg-slate-900 border-slate-700/80 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                        )}
                        title={
                          newSelectedExpedition
                            ? `Expedition: ${newSelectedExpedition}`
                            : 'Bind Expedition'
                        }
                      >
                        <Sword size={12} className="shrink-0" />
                        <span className="truncate">
                          {newSelectedExpedition || 'Expedition'}
                        </span>
                      </button>
                    )}
                  />
                )}

                <button
                  type="button"
                  onClick={() => setShowNewOutputInput(!showNewOutputInput)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer',
                    showNewOutputInput || newOutputInput.trim()
                      ? 'bg-indigo-500/15 border-indigo-500/45 ld-indigo'
                      : 'bg-slate-900 border-slate-700/80 text-slate-400 hover:text-slate-100'
                  )}
                  title="Optional Output"
                >
                  <BookOpenCheck size={13} />
                  <span className="hidden sm:inline">Output</span>
                </button>

                <button
                  type="button"
                  onClick={handleAddPoint}
                  disabled={!newEventInput.trim() && !newExpeditionId}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add</span>
                </button>
              </div>

              {showNewOutputInput && (
                <input
                  type="text"
                  value={newOutputInput}
                  onChange={(e) => setNewOutputInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddPoint()}
                  placeholder="Optional deliverable / output for this time point..."
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              )}
            </div>
          </section>
        </div>
      )}

      {/* Live Timer Quick-Control Popover (Calendar / List / Ribbon) */}
      <LiveTimerControlPopover
        anchorElement={liveControlAnchor}
        onRequestClose={() => setLiveControlAnchor(null)}
        dungeons={dungeons}
        majorDungeons={majorDungeons}
        currentDungeonId={state.currentDungeonId}
        isCountdownActive={isTimerActive}
        isResting={isResting}
        isRestOvertime={isRestOvertime}
        activeRestStartMs={activeRestStartMs}
        willStopwatchRestContinue={willStopwatchRestContinue}
        onPauseStopwatch={onPauseStopwatch}
        onResumeStopwatch={onResumeStopwatch}
        onStopStopwatch={onStopStopwatch}
        onStopwatchRestEnd={onStopwatchRestEnd}
        onToggleCountdown={onToggleCountdown}
      />

      {/* Unified Row Category & Tag Cascader */}
      {rowPicker && activeRowEntry && (
        <CategoryTagCascaderPopover
          anchorElement={rowPicker.anchor}
          categories={categories}
          tags={tags}
          selectedCategoryId={activeRowEntry.categoryId}
          selectedTagId={activeRowEntry.tagId}
          initialCategoryId={activeRowEntry.categoryId}
          onSelect={({ categoryId, tagId }) => {
            handlePatchEntry(activeRowEntry.id, { categoryId, tagId });
          }}
          onCreateTag={handleCreateTagInline}
          onRequestClose={() => setRowPicker(null)}
          preferPlacement="below"
          zIndexClassName="z-[10040]"
        />
      )}

      {/* Unified Quick-Add Preset Category & Tag Cascader */}
      {showNewCatPicker && newCatBtnRef.current && (
        <CategoryTagCascaderPopover
          anchorElement={newCatBtnRef.current}
          categories={categories}
          tags={tags}
          selectedCategoryId={newCatId}
          selectedTagId={newTagId}
          initialCategoryId={newCatId}
          onSelect={({ categoryId, tagId }) => {
            setNewCatId(categoryId);
            setNewTagId(tagId);
          }}
          onCreateTag={handleCreateTagInline}
          onRequestClose={() => setShowNewCatPicker(false)}
          preferPlacement="above"
          zIndexClassName="z-[10040]"
        />
      )}

      {/* Row Mode Picker Popover (Focus / Rest / Pause) */}
      {rowKindPicker &&
        (() => {
          const targetEntry = entries.find((e) => e.id === rowKindPicker.entryId);
          if (!targetEntry) return null;
          const activeKind = getLedgerEntryKind(targetEntry);
          return (
            <PopoverPortal
              anchorElement={rowKindPicker.anchor}
              onRequestClose={() => setRowKindPicker(null)}
              preferPlacement="below"
              showArrow={false}
              zIndexClassName="z-[10040]"
            >
              <div className="w-56 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl p-1 space-y-0.5">
                {(
                  [
                    {
                      key: 'focus',
                      label: 'Focus',
                      desc: 'Counts in awake stats & Expeditions',
                      Icon: Target,
                      tone: 'text-indigo-500',
                    },
                    {
                      key: 'rest',
                      label: 'Rest',
                      desc: 'Awake time, no Expedition rewards',
                      Icon: Coffee,
                      tone: 'text-emerald-500',
                    },
                    {
                      key: 'pause',
                      label: 'Pause',
                      desc: 'Excluded from awake stats & rewards',
                      Icon: Pause,
                      tone: 'text-amber-500',
                    },
                  ] as const
                ).map(({ key, label, desc, Icon, tone }) => {
                  const selected = activeKind === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (key !== activeKind) {
                          handleSetEntryKind(targetEntry.id, key);
                        }
                        setRowKindPicker(null);
                      }}
                      className={cn(
                        'w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer',
                        selected
                          ? 'bg-slate-800/90 text-slate-100'
                          : 'text-slate-300 hover:bg-slate-800/50 hover:text-slate-100'
                      )}
                    >
                      <Icon size={13} className={cn('mt-0.5 shrink-0', tone)} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                          <span>{label}</span>
                          {selected && <Check size={12} className="ld-indigo shrink-0" />}
                        </div>
                        <div className="text-[10.5px] text-slate-500 leading-snug mt-0.5">
                          {desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </PopoverPortal>
          );
        })()}

      {/* Quick-Add Mode Picker Popover */}
      {showNewKindPicker && newKindBtnRef.current && (
        <PopoverPortal
          anchorElement={newKindBtnRef.current}
          onRequestClose={() => setShowNewKindPicker(false)}
          preferPlacement="above"
          showArrow={false}
          zIndexClassName="z-[10040]"
        >
          <div className="w-56 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl p-1 space-y-0.5">
            {(
              [
                {
                  key: 'focus',
                  label: 'Focus',
                  desc: 'Counts in awake stats & Expeditions',
                  Icon: Target,
                  tone: 'text-indigo-500',
                },
                {
                  key: 'rest',
                  label: 'Rest',
                  desc: 'Awake time, no Expedition rewards',
                  Icon: Coffee,
                  tone: 'text-emerald-500',
                },
                {
                  key: 'pause',
                  label: 'Pause',
                  desc: 'Excluded from awake stats & rewards',
                  Icon: Pause,
                  tone: 'text-amber-500',
                },
              ] as const
            ).map(({ key, label, desc, Icon, tone }) => {
              const selected = newEntryKind === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setNewEntryKind(key);
                    if (key !== 'focus') setNewExpeditionId('');
                    setShowNewKindPicker(false);
                  }}
                  className={cn(
                    'w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer',
                    selected
                      ? 'bg-slate-800/90 text-slate-100'
                      : 'text-slate-300 hover:bg-slate-800/50 hover:text-slate-100'
                  )}
                >
                  <Icon size={13} className={cn('mt-0.5 shrink-0', tone)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span>{label}</span>
                      {selected && <Check size={12} className="ld-indigo shrink-0" />}
                    </div>
                    <div className="text-[10.5px] text-slate-500 leading-snug mt-0.5">
                      {desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </PopoverPortal>
      )}

      {/* Unified Bulk Classify Cascader */}
      {bulkCatAnchor && selectedRowIds.size > 0 && (
        <CategoryTagCascaderPopover
          anchorElement={bulkCatAnchor}
          categories={categories}
          tags={tags}
          selectedCategoryId={null}
          selectedTagId={undefined}
          onSelect={handleBulkClassify}
          onCreateTag={handleCreateTagInline}
          onRequestClose={() => setBulkCatAnchor(null)}
          preferPlacement="below"
          zIndexClassName="z-[10040]"
        />
      )}

      {/* Split Mixed Block Modal */}
      {splitTarget &&
        createPortal(
          <div className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
            <div className="fixed inset-0" onClick={closeSplitModal} />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Split Mixed Interval"
              className="relative z-10 w-full max-w-lg max-h-[88dvh] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold text-slate-100 tracking-tight truncate">
                    Split Mixed Interval
                  </h3>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 truncate">
                    <span className="font-medium text-slate-300 truncate">{splitTarget.event}</span>
                    <span className="shrink-0 font-mono tabular-nums">
                      · {formatIsoToHHMM(splitTarget.startedAt)}–{splitLastEndLabel} (
                      {formatMinutesCompact(splitOriginalMinutes)})
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeSplitModal}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
                  aria-label="Close split modal"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-5 py-4 space-y-4">
                {/* Proportional split bar */}
                <div className="space-y-1.5">
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    {splitSegmentViews.map(({ seg }) => {
                      const segCat = seg.categoryId ? catMap.get(seg.categoryId) : undefined;
                      const segTag = seg.tagId ? tagMap.get(seg.tagId) : undefined;
                      const colorStyle = segTag
                        ? TAG_COLOR_STYLES[segTag.color]
                        : segCat
                        ? TAG_COLOR_STYLES[segCat.color]
                        : null;
                      return (
                        <div
                          key={seg.id}
                          style={{
                            width: `${(seg.durationMin / Math.max(1, splitTotalMinutes)) * 100}%`,
                            backgroundColor: colorStyle?.hex || '#64748b',
                          }}
                          className="h-full border-r border-slate-900/70 last:border-r-0 transition-all"
                          title={`${seg.event || splitTarget.event} · ${formatMinutesCompact(seg.durationMin)}`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono font-medium text-slate-500 tabular-nums">
                    <span>{formatIsoToHHMM(splitTarget.startedAt)}</span>
                    <span>
                      {splitSegments.length} parts · {formatMinutesCompact(splitTotalMinutes)}
                    </span>
                    <span>{splitLastEndLabel}</span>
                  </div>
                </div>

                {/* Hairline-separated flat segment rows */}
                <div className="rounded-xl border border-slate-800 divide-y divide-slate-800/70 overflow-hidden bg-slate-950/35">
                  {splitSegmentViews.map(({ seg, index, isLast, startLabel, endLabel }) => {
                    const segCat = seg.categoryId ? catMap.get(seg.categoryId) : undefined;
                    const segTag = seg.tagId ? tagMap.get(seg.tagId) : undefined;
                    const colorStyle = segTag
                      ? TAG_COLOR_STYLES[segTag.color]
                      : segCat
                      ? TAG_COLOR_STYLES[segCat.color]
                      : null;
                    const pickerOpen = splitPicker?.segmentId === seg.id;
                    return (
                      <div
                        key={seg.id}
                        className={cn(
                          'p-3 space-y-2.5 transition-colors',
                          pickerOpen && 'bg-indigo-500/[0.05]'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="text-[11px] font-mono font-bold ld-indigo tabular-nums w-4 text-center shrink-0">
                              {index + 1}
                            </span>
                            <div className="flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-slate-200">
                              <span className="text-slate-400">{startLabel}</span>
                              <span className="text-slate-600">–</span>
                              {isLast ? (
                                <span>{endLabel}</span>
                              ) : (
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  maxLength={5}
                                  value={
                                    splitBoundaryDraft?.segmentId === seg.id
                                      ? splitBoundaryDraft.value
                                      : endLabel
                                  }
                                  onFocus={(e) => {
                                    const input = e.currentTarget;
                                    setSplitBoundaryDraft({
                                      segmentId: seg.id,
                                      value: endLabel,
                                    });
                                    requestAnimationFrame(() => input.select());
                                  }}
                                  onChange={(e) =>
                                    setSplitBoundaryDraft({
                                      segmentId: seg.id,
                                      value: e.target.value,
                                    })
                                  }
                                  onBlur={(e) => {
                                    const value = e.currentTarget.value;
                                    setSplitBoundaryDraft(null);
                                    handleCommitSplitBoundary(seg.id, value);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') e.currentTarget.blur();
                                  }}
                                  aria-label={`Part ${index + 1} cut time`}
                                  title="Cut time (HH:mm)"
                                  className="w-[54px] h-6 bg-slate-900 border border-slate-800 rounded-md px-1.5 text-center text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors theme-caret"
                                />
                              )}
                            </div>
                            <span className="text-[11px] font-mono font-medium text-slate-500 tabular-nums">
                              · {formatMinutesCompact(seg.durationMin)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleSplitSegment(seg.id)}
                              disabled={seg.durationMin < 2}
                              title="Split this part in half"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold ld-amber hover:bg-amber-500/10 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            >
                              <Scissors size={11.5} />
                              Split
                            </button>
                            {splitSegments.length > 2 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveSplitSegment(seg.id)}
                                title={
                                  index === 0
                                    ? 'Remove this part and merge its time into the next part'
                                    : 'Remove this part and merge its time into the previous part'
                                }
                                aria-label={`Remove part ${index + 1}`}
                                className="w-6 h-6 rounded-md flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                              >
                                <X size={12.5} />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={seg.event}
                            onChange={(e) => {
                              const value = e.target.value;
                              setSplitSegments((prev) =>
                                prev.map((item) =>
                                  item.id === seg.id ? { ...item, event: value } : item
                                )
                              );
                            }}
                            placeholder={`Part ${index + 1} activity name...`}
                            className="flex-1 min-w-0 h-8.5 bg-slate-950/65 border border-slate-800 rounded-lg px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition-colors theme-caret"
                          />
                          <button
                            type="button"
                            onClick={(e) =>
                              setSplitPicker(
                                pickerOpen
                                  ? null
                                  : { segmentId: seg.id, anchor: e.currentTarget }
                              )
                            }
                            className={cn(
                              'h-8.5 inline-flex items-center justify-between gap-2 min-w-0 sm:w-[196px] px-2.5 rounded-lg border text-xs transition-colors cursor-pointer',
                              pickerOpen
                                ? 'bg-slate-950/80 border-indigo-500 text-slate-100'
                                : 'bg-slate-950/65 border-slate-800 hover:border-slate-700 text-slate-200'
                            )}
                            title="Choose Category & Tag"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className={cn(
                                  'w-2 h-2 rounded-full shrink-0',
                                  colorStyle?.dot || 'bg-slate-600'
                                )}
                              />
                              <span className="truncate">
                                {segCat || segTag ? (
                                  <>
                                    <span className="font-semibold text-slate-100">
                                      {segCat?.name || 'Category'}
                                    </span>
                                    {segTag && (
                                      <span className="text-slate-400 font-medium">
                                        {' '}
                                        · #{segTag.name}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-slate-400">Category & Tag...</span>
                                )}
                              </span>
                            </span>
                            <ChevronDown
                              size={12.5}
                              className={cn(
                                'text-slate-500 shrink-0 transition-transform',
                                pickerOpen && 'rotate-180 ld-indigo'
                              )}
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={closeSplitModal}
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSplit}
                  className="h-8 inline-flex items-center gap-1.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Check size={13.5} />
                  Split into {splitSegments.length} Parts
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {splitPicker && splitPickerSegment && (
        <CategoryTagCascaderPopover
          anchorElement={splitPicker.anchor}
          categories={categories}
          tags={tags}
          selectedCategoryId={splitPickerSegment.categoryId}
          selectedTagId={splitPickerSegment.tagId}
          initialCategoryId={splitPickerSegment.categoryId}
          onSelect={({ categoryId, tagId }) => {
            setSplitSegments((prev) =>
              prev.map((item) =>
                item.id === splitPickerSegment.id ? { ...item, categoryId, tagId } : item
              )
            );
          }}
          onCreateTag={handleCreateTagInline}
          onRequestClose={() => setSplitPicker(null)}
          preferPlacement="below"
          zIndexClassName="z-[10040]"
        />
      )}

      {/* Floating Undo / Status Toast */}
      {(activeUndoSnapshot || toastMsg) &&
        createPortal(
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[10060] px-4 w-full max-w-md flex justify-center pointer-events-none">
            {activeUndoSnapshot ? (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-auto inline-flex items-center gap-3 pl-3.5 pr-2 py-2 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl text-xs"
              >
                <span className="font-semibold text-slate-200 truncate max-w-[220px]">
                  {activeUndoSnapshot.label}
                </span>
                <button
                  type="button"
                  onClick={handleUndo}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/40 font-bold ld-indigo transition-colors cursor-pointer shrink-0"
                  title="Undo (Cmd/Ctrl + Z)"
                >
                  <Undo2 size={12.5} />
                  <span>Undo</span>
                  <span className="hidden sm:inline text-[10px] font-mono opacity-75">⌘Z</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveUndoId(null)}
                  className="w-6 h-6 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-200 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
                  aria-label="Dismiss undo notification"
                >
                  <X size={13} />
                </button>
              </div>
            ) : (
              toastMsg && (
                <div
                  role="status"
                  aria-live="polite"
                  className="pointer-events-auto inline-flex items-center gap-2.5 pl-3.5 pr-2 py-2 rounded-xl bg-slate-900 border border-indigo-500/40 shadow-2xl text-xs font-semibold ld-indigo"
                >
                  <span>{toastMsg}</span>
                  <button
                    type="button"
                    onClick={() => setToastMsg(null)}
                    className="w-5 h-5 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
                    aria-label="Dismiss notification"
                  >
                    <X size={12} />
                  </button>
                </div>
              )
            )}
          </div>,
          document.body
        )}

      {/* Lazy Modals */}
      <Suspense fallback={null}>
        {showCatManager && (
          <TagRegistryModal
            isOpen={showCatManager}
            onClose={() => setShowCatManager(false)}
            categories={categories}
            tags={state.tags || []}
            usage={tagRegistryUsage}
            onSave={handleSaveTagRegistry}
          />
        )}

        {showImportModal && (
          <LedgerImportModal
            isOpen={showImportModal}
            onClose={() => setShowImportModal(false)}
            defaultDate={selectedDate}
            categories={activeCategories}
            tags={tags}
            existingEntries={entries}
            legacyHistory={state.history || []}
            dungeons={dungeons}
            majorDungeons={majorDungeons}
            timeSettings={state.timeSettings}
            onConfirmImport={(nextEntries, summaryMsg) => {
              entriesRef.current = nextEntries;
              if (onImportLedgerEntries) {
                onImportLedgerEntries(nextEntries);
              } else {
                setState((prev) => ({
                  ...prev,
                  ledgerEntries: nextEntries,
                  lastUpdated: new Date().toISOString(),
                }));
              }
              showToast(summaryMsg);
            }}
          />
        )}
      </Suspense>
    </div>
  );
};
