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
  Sparkles,
  Sword,
  Pause,
  Check,
  ChevronDown,
  X,
  Calendar,
  CalendarDays,
  Tag as TagIcon,
} from 'lucide-react';
import { TimelineIcon } from '../icons/TimelineIcon';
import type {
  AppState,
  Dungeon,
  LedgerCategory,
  LedgerEntry,
  MajorDungeon,
  Tag,
} from '../../types';
import { PageHeader } from '../common/PageHeader';
import { DatePicker } from '../common/DatePicker';
import { PopoverPortal } from '../common/PopoverPortal';
import { DurationText } from '../common/DurationText';
import { TAG_COLOR_STYLES } from '../../lib/tags';
import { computeTagUsage, createTagRegistryMigrator } from '../../lib/tagRegistry';
import { useTimerStore } from '../../hooks/useTimerStore';
import {
  buildPointIso,
  computeDayLedgerStats,
  formatIsoToHHMM,
  formatMinutesCompact,
  getActiveLedgerCategories,
  getEntryDurationMinutes,
  getSettlementDayStartHour,
  inferCategoryAndTagFromEvent,
  insertPointEntry,
  parseClockInput,
  resolveCategoryFromTag,
  sortLedgerEntries,
  splitLedgerEntry,
  updatePointStartTime,
} from '../../lib/ledgerUtils';
import { cn, getSettlementDay } from '../../lib/utils';
import {
  createCalendarIntervalEntry,
  formatCalendarRangeTitle,
  getCalendarDays,
  getCalendarTone,
  moveCalendarEntry,
  shiftCalendarAnchor,
  updateCalendarEntryRange,
  type CalendarRangeMode,
} from '../../lib/ledgerCalendar';
import { LedgerCalendarView } from './LedgerCalendarView';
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

interface LedgerViewProps {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  setDungeons?: React.Dispatch<React.SetStateAction<Dungeon[]>>;
  setMajorDungeons?: React.Dispatch<React.SetStateAction<MajorDungeon[]>>;
  onResumeEntry?: (entry: {
    event: string;
    categoryId: string | null;
    tagId?: string;
    dungeonId?: string;
  }) => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  state,
  setState,
  dungeons,
  majorDungeons,
  setDungeons,
  setMajorDungeons,
  onResumeEntry,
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

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [subView, setSubView] = useState<'calendar' | 'entries' | 'analytics'>('calendar');
  const [calendarRange, setCalendarRange] = useState<CalendarRangeMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024 ? '3d' : '7d'
  );
  const [calendarRangeMenuOpen, setCalendarRangeMenuOpen] = useState(false);
  const calendarRangeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRangeKey>('this_week');
  const [analyticsRangeMenuOpen, setAnalyticsRangeMenuOpen] = useState(false);
  const analyticsRangeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [showCatManager, setShowCatManager] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Quick-add point state
  const [newTimeInput, setNewTimeInput] = useState<string>(() => format(new Date(), 'HH:mm'));
  const [newEventInput, setNewEventInput] = useState<string>('');
  const [newCatId, setNewCatId] = useState<string | null>(null);
  const [newTagId, setNewTagId] = useState<string | undefined>(undefined);
  const [newOutputInput, setNewOutputInput] = useState<string>('');
  const [showNewOutputInput, setShowNewOutputInput] = useState(false);
  const [showNewCatPicker, setShowNewCatPicker] = useState(false);
  const newCatBtnRef = useRef<HTMLButtonElement | null>(null);

  // Inline editing & row tag/category popover
  const [editingTimeRowId, setEditingTimeRowId] = useState<string | null>(null);
  const [editingTimeVal, setEditingTimeVal] = useState<string>('');
  const [editingEventRowId, setEditingEventRowId] = useState<string | null>(null);
  const [editingNoteRowId, setEditingNoteRowId] = useState<string | null>(null);
  const [editingOutputRowId, setEditingOutputRowId] = useState<string | null>(null);
  const [rowPicker, setRowPicker] = useState<{ entryId: string; anchor: HTMLElement } | null>(null);

  // Split modal
  const [splitTarget, setSplitTarget] = useState<LedgerEntry | null>(null);
  const [splitMinutesOffset, setSplitMinutesOffset] = useState<number>(15);
  const [splitSecondEvent, setSplitSecondEvent] = useState<string>('');
  const [splitSecondCatId, setSplitSecondCatId] = useState<string | null>(null);
  const [splitSecondTagId, setSplitSecondTagId] = useState<string | undefined>(undefined);

  // List view category filter
  const [listFilterCat, setListFilterCat] = useState<'all' | 'untagged' | string>('all');

  // Day ribbon hover label
  const [hoveredRibbonSeg, setHoveredRibbonSeg] = useState<{
    span: string;
    event: string;
    mins: number;
    catName: string;
  } | null>(null);

  const categories = useMemo(() => getActiveLedgerCategories(state), [state.ledgerCategories]);
  const activeCategories = useMemo(() => categories.filter((c) => !c.archived), [categories]);
  const tags = useMemo(() => (state.tags || []).filter((t) => !t.archived), [state.tags]);
  const entries = useMemo(() => state.ledgerEntries || [], [state.ledgerEntries]);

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
    () => sortLedgerEntries(entries.filter((e) => e.settlementDate === selectedDate)),
    [entries, selectedDate]
  );

  const filteredDayEntries = useMemo(() => {
    if (listFilterCat === 'all') return dayEntries;
    if (listFilterCat === 'untagged') return dayEntries.filter((e) => !e.categoryId);
    return dayEntries.filter((e) => e.categoryId === listFilterCat);
  }, [dayEntries, listFilterCat]);

  const dayCategoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let untagged = 0;
    for (const e of dayEntries) {
      if (!e.categoryId) {
        untagged += 1;
      } else {
        counts.set(e.categoryId, (counts.get(e.categoryId) || 0) + 1);
      }
    }
    return { counts, untagged };
  }, [dayEntries]);

  const dayStats = useMemo(
    () => computeDayLedgerStats(entries, categories, selectedDate),
    [entries, categories, selectedDate]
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
        const mins = getEntryDurationMinutes(e);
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
  }, [dayEntries, selectedDate, catMap, dungeonNameMap, listFilterCat]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3200);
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
    setState((prev) => ({
      ...prev,
      ledgerEntries: updater(prev.ledgerEntries || []),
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

  const handleResizeCalendarEntry = (
    entryId: string,
    newStartMs: number,
    newEndMs: number | undefined
  ) => {
    updateEntries((prev) =>
      updateCalendarEntryRange(prev, entryId, newStartMs, newEndMs, state.timeSettings)
    );
  };

  const handleMoveCalendarEntry = (entryId: string, newStartMs: number) => {
    updateEntries((prev) =>
      moveCalendarEntry(prev, entryId, newStartMs, state.timeSettings)
    );
  };

  const handleCreateCalendarInterval = (draft: {
    startMs: number;
    endMs: number;
    event: string;
    categoryId: string | null;
    tagId?: string;
    output?: string;
    note?: string;
  }) => {
    updateEntries(
      (prev) =>
        createCalendarIntervalEntry(prev, {
          ...draft,
          timeSettings: state.timeSettings,
        }).entries
    );
  };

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
    const eventText = newEventInput.trim();
    if (!eventText) return;

    const parsedInput = parseTimeOrRangeInput(newTimeInput) || {
      kind: 'point' as const,
      start: format(new Date(), 'HH:mm'),
    };
    const lastOnDay = dayEntries[dayEntries.length - 1];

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

      updateEntries(
        (prev) =>
          createCalendarIntervalEntry(prev, {
            startMs,
            endMs,
            event: eventText,
            categoryId: resolvedCatId,
            tagId: resolvedTagId,
            output: newOutputInput.trim() || undefined,
            timeSettings: state.timeSettings,
          }).entries
      );
      showToast(`Added interval ${parsedInput.start}–${parsedInput.end}`);
    } else {
      const startedAt = buildPointIso(selectedDate, parsedInput.start, lastOnDay?.startedAt, dayStartHour);
      updateEntries((prev) =>
        insertPointEntry(prev, {
          settlementDate: selectedDate,
          startedAt,
          event: eventText,
          categoryId: resolvedCatId,
          tagId: resolvedTagId,
          output: newOutputInput.trim() || undefined,
          source: 'point',
        }).entries
      );
    }

    setNewEventInput('');
    setNewOutputInput('');
    setShowNewOutputInput(false);
    setNewTimeInput(format(new Date(), 'HH:mm'));
  };

  const handleCommitTimeEdit = (entry: LedgerEntry) => {
    const parsed = parseClockInput(editingTimeVal);
    setEditingTimeRowId(null);
    if (!parsed) return;
    const idx = dayEntries.findIndex((e) => e.id === entry.id);
    const prevIso = idx > 0 ? dayEntries[idx - 1].startedAt : undefined;
    const nextIso = buildPointIso(entry.settlementDate, parsed, prevIso, dayStartHour);
    updateEntries((prev) => updatePointStartTime(prev, entry.id, nextIso));
  };

  const handlePatchEntry = (entryId: string, patch: Partial<LedgerEntry>) => {
    updateEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, ...patch } : e)));
  };

  const handleDeleteEntry = (entryId: string) => {
    updateEntries((prev) => prev.filter((e) => e.id !== entryId));
  };

  const openSplitModal = (entry: LedgerEntry) => {
    const mins = getEntryDurationMinutes(entry);
    if (mins < 2) {
      showToast('Entry must be at least 2 minutes long to split.');
      return;
    }
    setSplitTarget(entry);
    setSplitMinutesOffset(Math.max(1, Math.floor(mins / 2)));
    setSplitSecondEvent('');
    setSplitSecondCatId(entry.categoryId);
    setSplitSecondTagId(undefined);
  };

  const handleConfirmSplit = () => {
    if (!splitTarget) return;
    const startMs = new Date(splitTarget.startedAt).getTime();
    const splitIso = new Date(startMs + splitMinutesOffset * 60_000).toISOString();
    const resolvedCat =
      splitSecondCatId || resolveCategoryFromTag(splitSecondTagId, tags) || null;
    updateEntries((prev) =>
      splitLedgerEntry(prev, splitTarget.id, splitIso, {
        event: splitSecondEvent.trim() || splitTarget.event,
        categoryId: resolvedCat,
        tagId: splitSecondTagId,
      })
    );
    setSplitTarget(null);
    showToast('Split interval into two estimated segments.');
  };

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
  const newCatStyle = newSelectedCat ? TAG_COLOR_STYLES[newSelectedCat.color] : null;

  return (
    <div className="w-full p-4 sm:p-6 lg:p-8 pb-28 md:pb-12 space-y-4">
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

      {toastMsg && (
        <div className="px-4 py-2 rounded-xl bg-slate-900 border border-indigo-500/45 text-xs font-bold ld-indigo">
          {toastMsg}
        </div>
      )}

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
              title="Calendar"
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
              title="List"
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
              title="Analytics"
              aria-label="Analytics view"
            >
              <BarChart3 size={15} />
            </button>
          </div>
        </div>
      </div>

      {subView === 'calendar' ? (
        <LedgerCalendarView
          entries={entries}
          categories={categories}
          tags={tags}
          dungeons={dungeons}
          majorDungeons={majorDungeons}
          days={calendarDays}
          rangeMode={calendarRange}
          todayStr={todayStr}
          timeSettings={state.timeSettings}
          onSelectDayForList={(dayStr) => {
            setSelectedDate(dayStr);
            setSubView('entries');
          }}
          onViewReport={() => setSubView('analytics')}
          onPatchEntry={handlePatchEntry}
          onResizeEntry={handleResizeCalendarEntry}
          onMoveEntry={handleMoveCalendarEntry}
          onCreateInterval={handleCreateCalendarInterval}
          onDeleteEntry={handleDeleteEntry}
          onSplitEntry={openSplitModal}
          onResumeEntry={onResumeEntry}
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
            onSelectDate={(d) => {
              setSelectedDate(d);
              setSubView('calendar');
            }}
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
                    onClick={() => setEditingNoteRowId(seg.id)}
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

            {/* Quiet Category Filter Bar */}
            {dayEntries.length > 0 && (
              <div className="px-4 sm:px-6 py-2 border-b border-slate-800/70 flex flex-wrap items-center gap-1.5">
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
                  onClick={() => setListFilterCat('all')}
                  className="text-xs font-bold ld-indigo hover:underline cursor-pointer"
                >
                  Show all {dayEntries.length} entries
                </button>
              </div>
            ) : (
              <div>
                {/* Column Header Row (Desktop) */}
                <div className="hidden lg:grid lg:grid-cols-[44px_16px_minmax(150px,1.4fr)_minmax(115px,0.85fr)_minmax(150px,1.25fr)_minmax(130px,1.05fr)_54px_64px] lg:gap-x-3 px-4 sm:px-6 py-2 border-b border-slate-800/70 bg-slate-950/20 text-[10px] font-bold uppercase tracking-wider text-slate-500">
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
                    const mins = getEntryDurationMinutes(entry);
                    const cat = entry.categoryId ? catMap.get(entry.categoryId) : undefined;
                    const tag = entry.tagId ? tagMap.get(entry.tagId) : undefined;
                    const catTone = getCalendarTone(cat?.color);
                    const isEditingTime = editingTimeRowId === entry.id;
                    const isEditingEvent = editingEventRowId === entry.id;
                    const isEditingNote = editingNoteRowId === entry.id;
                    const isEditingOutput = editingOutputRowId === entry.id;
                    const isLive = !entry.endedAt;
                    const dungeonName = entry.dungeonId
                      ? dungeonNameMap.get(entry.dungeonId)
                      : undefined;
                    const displayEvent = dungeonName || entry.event;

                    return (
                      <div
                        key={entry.id}
                        className="group/row transition-colors hover:bg-slate-800/20 px-4 sm:px-6 flex items-stretch gap-3 lg:grid lg:grid-cols-[44px_16px_minmax(150px,1.4fr)_minmax(115px,0.85fr)_minmax(150px,1.25fr)_minmax(130px,1.05fr)_54px_64px] lg:gap-x-3"
                      >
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
                                if (e.key === 'Enter') handleCommitTimeEdit(entry);
                                if (e.key === 'Escape') setEditingTimeRowId(null);
                              }}
                              className="w-12 bg-slate-950 border border-indigo-500 rounded-md px-1 py-0.5 text-[11px] font-mono font-bold text-slate-100 text-right focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTimeRowId(entry.id);
                                setEditingTimeVal(formatIsoToHHMM(entry.startedAt));
                              }}
                              className="font-mono text-xs font-semibold text-slate-400 hover:text-indigo-500 tabular-nums leading-5 cursor-pointer transition-colors"
                              title="Click to edit start time"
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
                              {entry.isPause && (
                                <Pause
                                  size={11}
                                  className="text-amber-500 shrink-0"
                                  aria-label="Paused interval"
                                />
                              )}
                              {dungeonName && !entry.isPause && (
                                <Sword
                                  size={11}
                                  className="text-indigo-500/85 shrink-0"
                                  aria-label="Linked Expedition"
                                />
                              )}
                              {isEditingEvent && !dungeonName ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={entry.event}
                                  onChange={(e) => handlePatchEntry(entry.id, { event: e.target.value })}
                                  onBlur={() => setEditingEventRowId(null)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === 'Escape') setEditingEventRowId(null);
                                  }}
                                  className="w-full bg-slate-950/80 border border-indigo-500 rounded-md px-2 py-0.5 text-sm font-semibold text-slate-100 focus:outline-none"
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
                                  onClick={() => setEditingEventRowId(entry.id)}
                                  className={cn(
                                    'text-left text-sm font-semibold leading-5 hover:text-indigo-500 truncate transition-colors cursor-text',
                                    entry.isPause ? 'text-slate-400 italic pr-1' : 'text-slate-100'
                                  )}
                                  title="Click to rename task"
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
                              onClick={(e) =>
                                setRowPicker(
                                  rowPicker?.entryId === entry.id
                                    ? null
                                    : { entryId: entry.id, anchor: e.currentTarget }
                                )
                              }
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
                                value={entry.note || ''}
                                onChange={(e) =>
                                  handlePatchEntry(entry.id, { note: e.target.value || undefined })
                                }
                                onBlur={() => setEditingNoteRowId(null)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === 'Escape') setEditingNoteRowId(null);
                                }}
                                placeholder="Goal or thoughts..."
                                className="w-full bg-slate-950/80 border border-indigo-500 rounded-md px-2 py-0.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => setEditingNoteRowId(entry.id)}
                                className={cn(
                                  'w-full text-left text-xs leading-5 truncate rounded px-1.5 py-0.5 -mx-1.5 hover:bg-slate-800/60 transition-colors cursor-text flex items-center gap-1.5',
                                  entry.note ? 'text-slate-300' : 'text-slate-600 hover:text-slate-400'
                                )}
                                title={entry.note || 'Click to add Goal / Think note'}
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
                                value={entry.output || ''}
                                onChange={(e) =>
                                  handlePatchEntry(entry.id, { output: e.target.value || undefined })
                                }
                                onBlur={() => setEditingOutputRowId(null)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === 'Escape') setEditingOutputRowId(null);
                                }}
                                placeholder="Deliverable / output..."
                                className="w-full bg-slate-950/80 border border-indigo-500 rounded-md px-2 py-0.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => setEditingOutputRowId(entry.id)}
                                className={cn(
                                  'w-full text-left text-xs leading-5 truncate rounded px-1.5 py-0.5 -mx-1.5 hover:bg-slate-800/60 transition-colors cursor-text flex items-center gap-1',
                                  entry.output
                                    ? 'ld-indigo font-medium'
                                    : 'text-slate-600 hover:text-slate-400'
                                )}
                                title={entry.output || 'Click to add Output'}
                              >
                                <span className="lg:hidden text-[10px] font-bold uppercase text-slate-500 shrink-0">
                                  Out:
                                </span>
                                {entry.output && <Sparkles size={10} className="shrink-0 opacity-85" />}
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
                            </div>
                          </div>

                          {/* Col 8: Desktop Actions */}
                          <div
                            className={cn(
                              'hidden lg:flex items-center justify-end gap-0.5 py-2.5',
                              !isLast && 'border-b border-slate-800/45'
                            )}
                          >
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
                  type="text"
                  value={newEventInput}
                  onChange={(e) => setNewEventInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddPoint()}
                  placeholder="Log next time point..."
                  className="flex-1 min-w-[180px] bg-slate-900 border border-slate-700/80 rounded-lg px-3 py-2 text-xs font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />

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
                  <Sparkles size={13} />
                  <span className="hidden sm:inline">Output</span>
                </button>

                <button
                  type="button"
                  onClick={handleAddPoint}
                  disabled={!newEventInput.trim()}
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

      {/* Row Category & Tag Picker Popover */}
      {rowPicker && activeRowEntry && (
        <PopoverPortal
          anchorElement={rowPicker.anchor}
          onRequestClose={() => setRowPicker(null)}
          preferPlacement="below"
          showArrow={false}
        >
          <div className="w-72 rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-100">
              <span>Classify Time Point</span>
              <button
                type="button"
                onClick={() => {
                  handlePatchEntry(activeRowEntry.id, { categoryId: null, tagId: undefined });
                  setRowPicker(null);
                }}
                className="text-[11px] font-semibold text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeCategories.map((c) => {
                const st = TAG_COLOR_STYLES[c.color];
                const isSel = activeRowEntry.categoryId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      const curTag = activeRowEntry.tagId ? tagMap.get(activeRowEntry.tagId) : undefined;
                      const clearTag = curTag?.categoryId && curTag.categoryId !== c.id;
                      handlePatchEntry(activeRowEntry.id, {
                        categoryId: c.id,
                        ...(clearTag ? { tagId: undefined } : {}),
                      });
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer',
                      isSel
                        ? st.activeBg
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                    )}
                  >
                    <span className={cn('w-2 h-2 rounded-full', st.dot)} />
                    <span>{c.name}</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-2 border-t border-slate-800 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Linked Tags (Auto-selects Category)
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto custom-scrollbar">
                {tags
                  .filter(
                    (t) =>
                      !activeRowEntry.categoryId ||
                      !t.categoryId ||
                      t.categoryId === activeRowEntry.categoryId
                  )
                  .map((t) => {
                    const st = TAG_COLOR_STYLES[t.color];
                    const isSel = activeRowEntry.tagId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          const linkedCat = resolveCategoryFromTag(
                            t.id,
                            tags,
                            activeRowEntry.categoryId
                          );
                          handlePatchEntry(activeRowEntry.id, {
                            tagId: isSel ? undefined : t.id,
                            categoryId: isSel ? activeRowEntry.categoryId : linkedCat,
                          });
                          setRowPicker(null);
                        }}
                        className={cn(
                          'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer',
                          isSel ? st.activeBg : cn(st.bg, st.border, st.text)
                        )}
                      >
                        <span className={cn('w-1.5 h-1.5 rounded-full', st.dot)} />
                        #{t.name}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </PopoverPortal>
      )}

      {/* New Entry Category & Tag Popover */}
      {showNewCatPicker && (
        <PopoverPortal
          anchorElement={newCatBtnRef.current}
          onRequestClose={() => setShowNewCatPicker(false)}
          preferPlacement="above"
          showArrow={false}
        >
          <div className="w-72 rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-100">
              <span>Preset Category & Tag</span>
              <button
                type="button"
                onClick={() => {
                  setNewCatId(null);
                  setNewTagId(undefined);
                  setShowNewCatPicker(false);
                }}
                className="text-[11px] font-semibold text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                Auto
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeCategories.map((c) => {
                const st = TAG_COLOR_STYLES[c.color];
                const isSel = newCatId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setNewCatId(isSel ? null : c.id);
                      if (newTagId) {
                        const tObj = tagMap.get(newTagId);
                        if (tObj?.categoryId && tObj.categoryId !== c.id) setNewTagId(undefined);
                      }
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer',
                      isSel
                        ? st.activeBg
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                    )}
                  >
                    <span className={cn('w-2 h-2 rounded-full', st.dot)} />
                    {c.name}
                  </button>
                );
              })}
            </div>
            <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-1.5 max-h-32 overflow-y-auto custom-scrollbar">
              {tags
                .filter((t) => !newCatId || !t.categoryId || t.categoryId === newCatId)
                .map((t) => {
                  const st = TAG_COLOR_STYLES[t.color];
                  const isSel = newTagId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setNewTagId(isSel ? undefined : t.id);
                        if (!isSel) {
                          const linked = resolveCategoryFromTag(t.id, tags, newCatId);
                          if (linked) setNewCatId(linked);
                        }
                        setShowNewCatPicker(false);
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer',
                        isSel ? st.activeBg : cn(st.bg, st.border, st.text)
                      )}
                    >
                      <span className={cn('w-1.5 h-1.5 rounded-full', st.dot)} />
                      #{t.name}
                    </button>
                  );
                })}
            </div>
          </div>
        </PopoverPortal>
      )}

      {/* Split Mixed Block Modal */}
      {splitTarget &&
        createPortal(
          <div className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-100">Split Mixed Interval</h3>
                <button
                  type="button"
                  onClick={() => setSplitTarget(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="text-xs text-slate-300">
                Original: <strong className="text-slate-100">{splitTarget.event}</strong> (
                {formatIsoToHHMM(splitTarget.startedAt)}–{formatIsoToHHMM(splitTarget.endedAt)} ·{' '}
                {formatMinutesCompact(getEntryDurationMinutes(splitTarget))})
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-bold tabular-nums">
                  <span className="ld-indigo">
                    Part 1: {formatMinutesCompact(splitMinutesOffset)}
                  </span>
                  <span className="ld-amber">
                    Part 2:{' '}
                    {formatMinutesCompact(
                      Math.max(1, getEntryDurationMinutes(splitTarget) - splitMinutesOffset)
                    )}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={Math.max(1, getEntryDurationMinutes(splitTarget) - 1)}
                  value={splitMinutesOffset}
                  onChange={(e) => setSplitMinutesOffset(Number(e.target.value))}
                  className="w-full accent-indigo-500"
                />
              </div>
              <div className="space-y-3">
                <input
                  type="text"
                  value={splitSecondEvent}
                  onChange={(e) => setSplitSecondEvent(e.target.value)}
                  placeholder="Second part event name..."
                  className="w-full bg-slate-950/70 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Second Part Category
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeCategories.map((c) => {
                      const st = TAG_COLOR_STYLES[c.color];
                      const isSel = splitSecondCatId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSplitSecondCatId(isSel ? null : c.id)}
                          className={cn(
                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer',
                            isSel
                              ? st.activeBg
                              : 'bg-slate-950/60 border-slate-800 text-slate-300'
                          )}
                        >
                          <span className={cn('w-1.5 h-1.5 rounded-full', st.dot)} />
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Second Part Tag
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto custom-scrollbar">
                    {tags.map((t) => {
                      const st = TAG_COLOR_STYLES[t.color];
                      const isSel = splitSecondTagId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setSplitSecondTagId(isSel ? undefined : t.id);
                            if (!isSel) {
                              const linked = resolveCategoryFromTag(t.id, tags, splitSecondCatId);
                              if (linked) setSplitSecondCatId(linked);
                            }
                          }}
                          className={cn(
                            'inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border cursor-pointer',
                            isSel ? st.activeBg : cn(st.bg, st.border, st.text)
                          )}
                        >
                          #{t.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSplitTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSplit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm cursor-pointer"
                >
                  <Check size={14} />
                  Confirm Split
                </button>
              </div>
            </div>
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
              setState((prev) => ({
                ...prev,
                ledgerEntries: nextEntries,
                lastUpdated: new Date().toISOString(),
              }));
              showToast(summaryMsg);
            }}
          />
        )}
      </Suspense>
    </div>
  );
};
