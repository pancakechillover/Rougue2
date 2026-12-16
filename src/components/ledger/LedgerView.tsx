import React, { useMemo, useRef, useState } from 'react';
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
  MessageSquare,
  Sparkles,
  Sword,
  Pause,
  Check,
  X,
  Clock,
  Calendar,
  Tag as TagIcon,
} from 'lucide-react';
import type {
  AppState,
  Dungeon,
  LedgerEntry,
  MajorDungeon,
} from '../../types';
import { PageHeader } from '../common/PageHeader';
import { DatePicker } from '../common/DatePicker';
import { PopoverPortal } from '../common/PopoverPortal';
import { TagBadge } from '../common/TagBadge';
import { DurationText } from '../common/DurationText';
import { TAG_COLOR_STYLES } from '../../lib/tags';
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
import { CategoryTagManagerModal } from './CategoryTagManagerModal';
import { LedgerImportModal } from './LedgerImportModal';
import { LedgerAnalyticsPanel } from './LedgerAnalyticsPanel';

interface LedgerViewProps {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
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
  onResumeEntry,
}) => {
  const todayStr = useMemo(
    () => getSettlementDay(new Date(), state.timeSettings),
    [state.timeSettings]
  );
  const dayStartHour = getSettlementDayStartHour(state.timeSettings);

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [subView, setSubView] = useState<'entries' | 'analytics'>('entries');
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
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [editingTimeRowId, setEditingTimeRowId] = useState<string | null>(null);
  const [editingTimeVal, setEditingTimeVal] = useState<string>('');
  const [editingEventRowId, setEditingEventRowId] = useState<string | null>(null);
  const [rowPicker, setRowPicker] = useState<{ entryId: string; anchor: HTMLElement } | null>(null);

  // Split modal
  const [splitTarget, setSplitTarget] = useState<LedgerEntry | null>(null);
  const [splitMinutesOffset, setSplitMinutesOffset] = useState<number>(15);
  const [splitSecondEvent, setSplitSecondEvent] = useState<string>('');
  const [splitSecondCatId, setSplitSecondCatId] = useState<string | null>(null);
  const [splitSecondTagId, setSplitSecondTagId] = useState<string | undefined>(undefined);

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

  const dayEntries = useMemo(
    () => sortLedgerEntries(entries.filter((e) => e.settlementDate === selectedDate)),
    [entries, selectedDate]
  );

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
        const hex = cat ? TAG_COLOR_STYLES[cat.color]?.hex || '#6366f1' : '#64748b';
        return {
          id: e.id,
          leftPct: (offsetMin / 1440) * 100,
          widthPct: Math.max(0.45, (clamped / 1440) * 100),
          hex,
          span: `${formatIsoToHHMM(e.startedAt)}–${formatIsoToHHMM(e.endedAt)}`,
          event: e.event,
          mins,
          catName: cat ? cat.name : 'Uncategorized',
        };
      })
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [dayEntries, selectedDate, catMap]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3200);
  };

  const updateEntries = (updater: (prev: LedgerEntry[]) => LedgerEntry[]) => {
    setState((prev) => ({
      ...prev,
      ledgerEntries: updater(prev.ledgerEntries || []),
      lastUpdated: new Date().toISOString(),
    }));
  };

  const handleShiftDate = (delta: number) => {
    const base = parseISO(selectedDate);
    const next = delta > 0 ? addDays(base, delta) : subDays(base, Math.abs(delta));
    setSelectedDate(format(next, 'yyyy-MM-dd'));
  };

  const handleAddPoint = () => {
    const clock = parseClockInput(newTimeInput) || format(new Date(), 'HH:mm');
    const eventText = newEventInput.trim();
    if (!eventText) return;

    const lastOnDay = dayEntries[dayEntries.length - 1];
    const startedAt = buildPointIso(selectedDate, clock, lastOnDay?.startedAt, dayStartHour);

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
    const parsed = parseISO(selectedDate);
    if (Number.isNaN(parsed.getTime())) return selectedDate;
    return selectedDate === todayStr ? `Today · ${format(parsed, 'MMM dd')}` : format(parsed, 'EEE, MMM dd');
  }, [selectedDate, todayStr]);

  const activeRowEntry = rowPicker ? entries.find((e) => e.id === rowPicker.entryId) || null : null;
  const newSelectedCat = newCatId ? catMap.get(newCatId) : undefined;
  const newSelectedTag = newTagId ? tagMap.get(newTagId) : undefined;
  const newCatStyle = newSelectedCat ? TAG_COLOR_STYLES[newSelectedCat.color] : null;

  return (
    <div className="w-full p-4 sm:p-6 lg:p-8 pb-28 md:pb-12 space-y-6">
      <PageHeader
        title="Ledger"
        description="Time-point chain & personal Lyubishev review"
        icon={Clock}
        className="mb-4"
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/70 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
            >
              <Upload size={14} className="text-indigo-500" />
              <span>Import / Paste</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCatManager(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/70 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
            >
              <SlidersHorizontal size={14} className="text-indigo-500" />
              <span className="hidden sm:inline">Categories & Tags</span>
              <span className="sm:hidden">Tags</span>
            </button>
          </div>
        }
      />

      {toastMsg && (
        <div className="px-4 py-2.5 rounded-2xl bg-slate-900 border border-indigo-500/45 text-xs font-bold ld-indigo">
          {toastMsg}
        </div>
      )}

      {/* Sub-view Tabs + Native DatePicker Navigator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-800/50 border border-slate-800 p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubView('entries')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer',
              subView === 'entries'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-100'
            )}
          >
            <List size={14} />
            Point Chain
          </button>
          <button
            type="button"
            onClick={() => setSubView('analytics')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer',
              subView === 'analytics'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-100'
            )}
          >
            <BarChart3 size={14} />
            Analytics
          </button>
        </div>

        <div className="flex items-center justify-center bg-slate-800/50 border border-slate-800/70 rounded-xl p-1">
          <DatePicker
            value={selectedDate}
            onChange={(dStr) => dStr && setSelectedDate(dStr)}
            indicators={dateIndicators}
            timeSettings={state.timeSettings}
            className="text-xs font-bold text-slate-200 min-w-[126px] text-center hover:text-indigo-400 transition-colors cursor-pointer"
            nav={{
              size: 'sm',
              onPrev: () => handleShiftDate(-1),
              onNext: () => handleShiftDate(1),
              onToday: () => setSelectedDate(todayStr),
            }}
          >
            <div className="flex items-center justify-center gap-1.5 px-2.5 py-1 hover:bg-slate-700/40 rounded-lg transition-colors text-slate-100 font-bold">
              <Calendar size={13} className="text-indigo-500 shrink-0" />
              <span>{datePickerLabel}</span>
            </div>
          </DatePicker>
        </div>
      </div>

      {subView === 'analytics' ? (
        <LedgerAnalyticsPanel
          entries={entries}
          categories={categories}
          tags={tags}
          selectedDate={selectedDate}
          onSelectDate={(d) => {
            setSelectedDate(d);
            setSubView('entries');
          }}
        />
      ) : (
        <div className="space-y-5">
          {/* Selected Day KPI Cards (matches StatsOverviewCards) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Awake</div>
              <div className="text-lg sm:text-xl font-black text-slate-100 tabular-nums mt-1">
                <DurationText minutes={dayStats.awakeMinutes} />
              </div>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Productive</div>
              <div className="text-lg sm:text-xl font-black ld-indigo tabular-nums mt-1 flex items-baseline gap-1.5">
                <DurationText minutes={dayStats.productiveMinutes} />
                <span className="text-xs font-bold text-slate-400">
                  ({(dayStats.productiveShare * 100).toFixed(0)}%)
                </span>
              </div>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Sleep</div>
              <div className="text-lg sm:text-xl font-black ld-sky tabular-nums mt-1">
                {dayStats.sleepMinutes > 0 ? <DurationText minutes={dayStats.sleepMinutes} /> : '—'}
              </div>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Entries</div>
              <div className="text-lg sm:text-xl font-black text-slate-100 tabular-nums mt-1 flex items-baseline gap-1.5">
                <span>{dayStats.entryCount}</span>
                {dayStats.unclassifiedCount > 0 && (
                  <span className="text-[11px] font-bold ld-amber">
                    {dayStats.unclassifiedCount} untagged
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Main Point-Chain Card (matches Stats section cards) */}
          <section className="bg-slate-900 rounded-3xl border border-slate-800 overflow-hidden">
            {/* Day 24h Ribbon Bar */}
            <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-slate-800/70 space-y-2 bg-slate-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold uppercase tracking-wider text-slate-400">
                  24h Day Timeline
                </span>
                {hoveredRibbonSeg ? (
                  <span className="font-semibold text-slate-200 tabular-nums">
                    {hoveredRibbonSeg.span} · {hoveredRibbonSeg.event} ({formatMinutesCompact(hoveredRibbonSeg.mins)} · {hoveredRibbonSeg.catName})
                  </span>
                ) : (
                  <span className="text-slate-500 tabular-nums">
                    Coverage {Math.round(dayStats.recordedCoverage * 100)}% of 24h
                  </span>
                )}
              </div>
              <div className="relative h-4 rounded-full bg-slate-950/70 border border-slate-800 overflow-hidden">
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
                    }}
                    className="absolute top-0 bottom-0 opacity-90 hover:opacity-100 transition-opacity cursor-pointer"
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

            {/* Clean Editorial Timeline List */}
            {dayEntries.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-2">
                <Clock size={26} className="mx-auto text-slate-500" />
                <div className="text-sm font-bold text-slate-200">
                  No time points recorded for {selectedDate}
                </div>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Start the top timer bar, log a starting time point below, or click Import / Paste to load your Excel notebook.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/60">
                {dayEntries.map((entry) => {
                  const mins = getEntryDurationMinutes(entry);
                  const cat = entry.categoryId ? catMap.get(entry.categoryId) : undefined;
                  const tag = entry.tagId ? tagMap.get(entry.tagId) : undefined;
                  const catStyle = cat ? TAG_COLOR_STYLES[cat.color] : null;
                  const isExpanded = expandedRowId === entry.id;
                  const isEditingTime = editingTimeRowId === entry.id;
                  const isEditingEvent = editingEventRowId === entry.id;
                  const dungeonName = entry.dungeonId
                    ? dungeons.find((d) => d.id === entry.dungeonId)?.name ||
                      majorDungeons.find((m) => m.id === entry.dungeonId)?.name
                    : undefined;

                  return (
                    <div key={entry.id} className="transition-colors hover:bg-slate-800/20">
                      <div className="px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
                        {/* Left: Timestamp Anchor + Category Dot */}
                        <div className="flex items-center justify-between sm:justify-start gap-3 shrink-0">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={cn(
                                'w-2.5 h-2.5 rounded-full shrink-0',
                                catStyle ? catStyle.dot : 'bg-slate-600'
                              )}
                            />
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
                                className="w-16 bg-slate-950 border border-indigo-500 rounded-lg px-2 py-0.5 text-xs font-mono font-bold text-slate-100 focus:outline-none"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTimeRowId(entry.id);
                                  setEditingTimeVal(formatIsoToHHMM(entry.startedAt));
                                }}
                                className="font-mono text-xs font-bold text-slate-200 hover:text-indigo-500 bg-slate-950/60 border border-slate-800 px-2 py-1 rounded-lg tabular-nums cursor-pointer transition-colors"
                                title="Click to edit start time point"
                              >
                                {formatIsoToHHMM(entry.startedAt)}
                              </button>
                            )}
                          </div>

                          {/* Mobile Duration */}
                          <span className={cn('sm:hidden font-mono text-xs font-bold tabular-nums', entry.endedAt ? 'text-slate-300' : 'ld-indigo')}>
                            <DurationText minutes={mins} />
                            {!entry.endedAt && ' · live'}
                          </span>
                        </div>

                        {/* Center: Clean Title + Output / Note Pills */}
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            {entry.isPause && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/80 border border-amber-500/40 text-[10px] font-bold ld-amber shrink-0">
                                <Pause size={9} />
                                Pause
                              </span>
                            )}
                            {dungeonName && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/80 border border-indigo-500/40 text-[10px] font-bold text-slate-100 shrink-0 max-w-[130px] truncate">
                                <Sword size={9} className="text-indigo-500 shrink-0" />
                                <span className="truncate">{dungeonName}</span>
                              </span>
                            )}

                            {isEditingEvent ? (
                              <input
                                type="text"
                                autoFocus
                                value={entry.event}
                                onChange={(e) => handlePatchEntry(entry.id, { event: e.target.value })}
                                onBlur={() => setEditingEventRowId(null)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === 'Escape') setEditingEventRowId(null);
                                }}
                                className="flex-1 min-w-[140px] bg-slate-950/80 border border-indigo-500 rounded-lg px-2.5 py-0.5 text-sm font-semibold text-slate-100 focus:outline-none"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => setEditingEventRowId(entry.id)}
                                className="text-left text-sm font-semibold text-slate-100 hover:text-indigo-500 truncate transition-colors cursor-text"
                                title="Click to rename event"
                              >
                                {entry.event}
                              </button>
                            )}

                            {entry.estimated && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-800 border border-slate-700 font-semibold ld-amber shrink-0">
                                split
                              </span>
                            )}
                          </div>

                          {(entry.output || entry.note) && !isExpanded && (
                            <div className="flex flex-wrap items-center gap-2.5 text-xs">
                              {entry.output && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/30 text-[11px] font-semibold ld-indigo max-w-full">
                                  <Sparkles size={10} className="shrink-0" />
                                  <span className="truncate">{entry.output}</span>
                                </span>
                              )}
                              {entry.note && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 truncate max-w-full">
                                  <MessageSquare size={10} className="shrink-0" />
                                  <span className="truncate">{entry.note}</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Right: Custom Category/Tag Badge + Duration + Actions */}
                        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                          <div className="flex items-center gap-1.5">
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
                                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer',
                                catStyle
                                  ? cn(catStyle.bg, catStyle.border, catStyle.text)
                                  : 'bg-slate-800/60 border-dashed border-slate-700 text-slate-400 hover:text-slate-100'
                              )}
                              title="Click to assign Category & Tag"
                            >
                              <span className={cn('w-1.5 h-1.5 rounded-full', catStyle ? catStyle.dot : 'bg-slate-500')} />
                              <span>{cat ? cat.name : '+ Classify'}</span>
                            </button>

                            {tag && (
                              <TagBadge
                                tag={tag}
                                size="xs"
                                onClick={(e) =>
                                  setRowPicker({
                                    entryId: entry.id,
                                    anchor: e.currentTarget as unknown as HTMLElement,
                                  })
                                }
                              />
                            )}
                          </div>

                          <div className="hidden sm:block w-14 text-right font-mono text-xs font-bold tabular-nums">
                            <span className={entry.endedAt ? 'text-slate-300' : 'ld-indigo'}>
                              <DurationText minutes={mins} />
                            </span>
                          </div>

                          <div className="flex items-center gap-0.5">
                            {onResumeEntry && (
                              <button
                                type="button"
                                onClick={() =>
                                  onResumeEntry({
                                    event: entry.event,
                                    categoryId: entry.categoryId,
                                    tagId: entry.tagId,
                                    dungeonId: entry.dungeonId,
                                  })
                                }
                                className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                                title="Continue in Stopwatch"
                                aria-label="Continue activity"
                              >
                                <Play size={14} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openSplitModal(entry)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                              title="Split mixed block"
                              aria-label="Split block"
                            >
                              <Scissors size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setExpandedRowId(isExpanded ? null : entry.id)}
                              className={cn(
                                'p-1.5 rounded-lg transition-colors cursor-pointer',
                                isExpanded
                                  ? 'bg-indigo-600 text-white'
                                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                              )}
                              title="Edit output & note"
                              aria-label="Edit details"
                            >
                              <MessageSquare size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEntry(entry.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                              title="Delete entry"
                              aria-label="Delete entry"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Expanded Output & Note Drawer */}
                      {isExpanded && (
                        <div className="px-4 sm:px-6 pb-3.5 pt-2 bg-slate-950/40 border-t border-slate-800/60 grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                              Output (Deliverable)
                            </label>
                            <input
                              type="text"
                              value={entry.output || ''}
                              onChange={(e) =>
                                handlePatchEntry(entry.id, { output: e.target.value || undefined })
                              }
                              placeholder="e.g. 3 vocab sets, 2100 rows checked..."
                              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                              Note / Context
                            </label>
                            <input
                              type="text"
                              value={entry.note || ''}
                              onChange={(e) =>
                                handlePatchEntry(entry.id, { note: e.target.value || undefined })
                              }
                              placeholder="Thoughts, mood, context..."
                              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Minimal Bottom Quick-Add Bar */}
            <div className="p-3.5 sm:px-6 bg-slate-950/50 border-t border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newTimeInput}
                  onChange={(e) => setNewTimeInput(e.target.value)}
                  onBlur={() => {
                    const p = parseClockInput(newTimeInput);
                    if (p) setNewTimeInput(p);
                  }}
                  placeholder="HH:mm"
                  className="w-20 bg-slate-900 border border-slate-700/80 rounded-xl px-2.5 py-2 text-xs font-mono font-bold text-slate-100 text-center focus:outline-none focus:border-indigo-500"
                  title="Start time point (e.g. 1018 -> 10:18)"
                />
                <input
                  type="text"
                  value={newEventInput}
                  onChange={(e) => setNewEventInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddPoint()}
                  placeholder="Add time point (e.g. Thesis, Lunch, Phone)..."
                  className="flex-1 min-w-[180px] bg-slate-900 border border-slate-700/80 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />

                <button
                  ref={newCatBtnRef}
                  type="button"
                  onClick={() => setShowNewCatPicker(!showNewCatPicker)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer',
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
                      : 'Auto Tag / Cat'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowNewOutputInput(!showNewOutputInput)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer',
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add Point</span>
                </button>
              </div>

              {showNewOutputInput && (
                <input
                  type="text"
                  value={newOutputInput}
                  onChange={(e) => setNewOutputInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddPoint()}
                  placeholder="Optional deliverable / output for this time point..."
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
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
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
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
            <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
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
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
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

      {/* Modals */}
      <CategoryTagManagerModal
        isOpen={showCatManager}
        onClose={() => setShowCatManager(false)}
        categories={categories}
        tags={state.tags || []}
        onSave={(nextCats, nextTags) => {
          setState((prev) => ({
            ...prev,
            ledgerCategories: nextCats,
            tags: nextTags,
            lastUpdated: new Date().toISOString(),
          }));
          showToast('Saved categories & linked tags.');
        }}
      />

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
    </div>
  );
};
