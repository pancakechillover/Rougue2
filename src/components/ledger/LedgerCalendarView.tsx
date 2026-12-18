import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronRight,
  Clock,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  Scissors,
  Sparkles,
  Sword,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Dungeon,
  LedgerCategory,
  LedgerEntry,
  MajorDungeon,
  Tag,
  TimeSettings,
} from '../../types';
import { TAG_COLOR_STYLES } from '../../lib/tags';
import {
  formatIsoToHHMM,
  formatMinutesCompact,
  getSettlementDayStartHour,
  inferCategoryAndTagFromEvent,
  parseClockInput,
  resolveCategoryFromTag,
} from '../../lib/ledgerUtils';
import {
  buildCalendarColumnsAndSummary,
  formatHourLabel,
  getCalendarTone,
  minutesToHHMM,
  type CalendarRangeMode,
  type PositionedCalendarBlock,
} from '../../lib/ledgerCalendar';
import { PopoverPortal } from '../common/PopoverPortal';
import { cn } from '../../lib/utils';

const ZOOM_LEVELS = [36, 48, 60, 80, 104] as const;
const HOUR_OFFSETS = Array.from({ length: 24 }, (_, i) => i);

interface LedgerCalendarViewProps {
  entries: LedgerEntry[];
  categories: LedgerCategory[];
  tags: Tag[];
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  days: string[];
  rangeMode: CalendarRangeMode;
  todayStr: string;
  timeSettings?: TimeSettings;
  onSelectDayForList: (dayStr: string) => void;
  onViewReport: () => void;
  onNavigateDate?: (direction: -1 | 1) => void;
  onJumpToday?: () => void;
  onPatchEntry: (entryId: string, patch: Partial<LedgerEntry>) => void;
  onResizeEntry: (entryId: string, newStartMs: number, newEndMs: number | undefined) => void;
  onMoveEntry: (entryId: string, newStartMs: number) => void;
  onCreateInterval: (draft: {
    startMs: number;
    endMs: number;
    event: string;
    categoryId: string | null;
    tagId?: string;
    dungeonId?: string;
    output?: string;
    note?: string;
  }) => void;
  onDeleteEntry: (entryId: string) => void;
  onSplitEntry: (entry: LedgerEntry) => void;
  onResumeEntry?: (entry: {
    event: string;
    categoryId: string | null;
    tagId?: string;
    dungeonId?: string;
  }) => void;
}

interface ResizeDraft {
  entryId: string;
  edge: 'top' | 'bottom';
  origStartMs: number;
  origEndMs: number;
  startClientY: number;
  previewStartMs: number;
  previewEndMs: number;
  moved: boolean;
}

interface MoveDraft {
  entryId: string;
  origStartMs: number;
  origEndMs: number;
  durationMs: number;
  origColIdx: number;
  startClientX: number;
  startClientY: number;
  previewStartMs: number;
  previewEndMs: number;
  moved: boolean;
}

interface SlotDragDraft {
  dayStr: string;
  dayStartMs: number;
  anchorMin: number;
  currentMin: number;
  columnEl: HTMLDivElement;
}

interface CreateDraftModalState {
  dayStr: string;
  dayStartMs: number;
  startMin: number;
  endMin: number;
  anchorEl: HTMLElement;
}

interface HoverCardState {
  block: PositionedCalendarBlock;
  rect: DOMRect;
}

function snapMinutes(rawMin: number, step = 5): number {
  const clamped = Math.max(0, Math.min(24 * 60, rawMin));
  return Math.round(clamped / step) * step;
}

export const LedgerCalendarView: React.FC<LedgerCalendarViewProps> = ({
  entries,
  categories,
  tags,
  dungeons,
  majorDungeons,
  days,
  rangeMode,
  todayStr,
  timeSettings,
  onSelectDayForList,
  onViewReport,
  onNavigateDate,
  onJumpToday,
  onPatchEntry,
  onResizeEntry,
  onMoveEntry,
  onCreateInterval,
  onDeleteEntry,
  onSplitEntry,
  onResumeEntry,
}) => {
  const [zoomIdx, setZoomIdx] = useState<number>(2); // 60 px/hr default
  const pxPerHour = ZOOM_LEVELS[zoomIdx];
  const gridHeight = pxPerHour * 24;

  const configuredSettlementHour = getSettlementDayStartHour(timeSettings);
  const nightOwlHour = configuredSettlementHour > 0 ? configuredSettlementHour : 4;
  const [useNightOwlAxis, setUseNightOwlAxis] = useState<boolean>(false);
  const axisStartHour = useNightOwlAxis ? nightOwlHour : 0;

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [filterCatKey, setFilterCatKey] = useState<string | null>(null);
  const [hoveredSummaryKey, setHoveredSummaryKey] = useState<string | null>(null);
  const [hoverCard, setHoverCard] = useState<HoverCardState | null>(null);

  // Selected block edit popover
  const [selectedBlock, setSelectedBlock] = useState<{
    entryId: string;
    anchor: HTMLElement;
  } | null>(null);
  const [editEvent, setEditEvent] = useState('');
  const [editStartHHMM, setEditStartHHMM] = useState('');
  const [editEndHHMM, setEditEndHHMM] = useState('');
  const [editOutput, setEditOutput] = useState('');
  const [editNote, setEditNote] = useState('');
  const [showExpPicker, setShowExpPicker] = useState(false);

  // Drag states
  const [resizeDraft, setResizeDraft] = useState<ResizeDraft | null>(null);
  const [moveDraft, setMoveDraft] = useState<MoveDraft | null>(null);
  const justDraggedRef = useRef(false);

  // Empty-slot drag-create
  const [slotDrag, setSlotDrag] = useState<SlotDragDraft | null>(null);
  const [createDraft, setCreateDraft] = useState<CreateDraftModalState | null>(null);
  const [createEvent, setCreateEvent] = useState('');
  const [createStartHHMM, setCreateStartHHMM] = useState('');
  const [createEndHHMM, setCreateEndHHMM] = useState('');
  const [createCatId, setCreateCatId] = useState<string | null>(null);
  const [createTagId, setCreateTagId] = useState<string | undefined>(undefined);
  const [createOutput, setCreateOutput] = useState('');
  const ghostSlotRef = useRef<HTMLDivElement | null>(null);
  const columnsContainerRef = useRef<HTMLDivElement | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hasAutoScrolledRef = useRef(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Keyboard shortcuts: Left/Right navigate range, T -> Today, Esc -> close/reset
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (ev.key === 'Escape') {
        if (selectedBlock) setSelectedBlock(null);
        else if (createDraft) setCreateDraft(null);
        else if (filterCatKey) setFilterCatKey(null);
        return;
      }

      if (isTyping || ev.metaKey || ev.ctrlKey || ev.altKey) return;

      if (ev.key === 'ArrowLeft' && onNavigateDate) {
        ev.preventDefault();
        onNavigateDate(-1);
      } else if (ev.key === 'ArrowRight' && onNavigateDate) {
        ev.preventDefault();
        onNavigateDate(1);
      } else if ((ev.key === 't' || ev.key === 'T') && onJumpToday) {
        ev.preventDefault();
        onJumpToday();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createDraft, filterCatKey, onJumpToday, onNavigateDate, selectedBlock]);

  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived).sort((a, b) => a.order - b.order),
    [categories]
  );
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const activeExpeditions = useMemo(() => {
    const items: Array<{ id: string; name: string; isMajor?: boolean }> = [];
    for (const m of majorDungeons) {
      if (m.status === 'active') items.push({ id: m.id, name: m.name, isMajor: true });
    }
    for (const d of dungeons) {
      if (d.status === 'active') items.push({ id: d.id, name: d.name });
    }
    return items;
  }, [dungeons, majorDungeons]);

  const dungeonNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of dungeons) map.set(d.id, d.name);
    for (const m of majorDungeons) map.set(m.id, m.name);
    return map;
  }, [dungeons, majorDungeons]);

  // Apply live resize or move preview into entries only while dragging
  const effectiveEntries = useMemo(() => {
    if (resizeDraft && resizeDraft.moved) {
      return entries.map((e) =>
        e.id === resizeDraft.entryId
          ? {
              ...e,
              startedAt: new Date(resizeDraft.previewStartMs).toISOString(),
              endedAt: new Date(resizeDraft.previewEndMs).toISOString(),
            }
          : e
      );
    }
    if (moveDraft && moveDraft.moved) {
      return entries.map((e) =>
        e.id === moveDraft.entryId
          ? {
              ...e,
              startedAt: new Date(moveDraft.previewStartMs).toISOString(),
              endedAt: new Date(moveDraft.previewEndMs).toISOString(),
            }
          : e
      );
    }
    return entries;
  }, [entries, moveDraft, resizeDraft]);

  const { columns, summary } = useMemo(
    () =>
      buildCalendarColumnsAndSummary(
        effectiveEntries,
        categories,
        days,
        todayStr,
        pxPerHour,
        nowMs,
        axisStartHour
      ),
    [effectiveEntries, categories, days, todayStr, pxPerHour, nowMs, axisStartHour]
  );

  // Auto-scroll to active hours on initial mount
  useEffect(() => {
    if (hasAutoScrolledRef.current) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    hasAutoScrolledRef.current = true;

    const nowDate = new Date(nowMs);
    const hasToday = days.includes(todayStr);
    let targetOffsetHours = Math.max(0, 8 - axisStartHour);

    if (hasToday) {
      const relHour = (nowDate.getHours() - axisStartHour + 24) % 24;
      targetOffsetHours = Math.max(0, relHour - 3);
    } else {
      let earliestMin = 24 * 60;
      for (const col of columns) {
        for (const b of col.blocks) {
          if (b.startMin >= 180 && b.startMin < earliestMin) {
            earliestMin = b.startMin;
          }
        }
      }
      if (earliestMin < 24 * 60) {
        targetOffsetHours = Math.max(0, Math.floor(earliestMin / 60) - 1);
      }
    }

    el.scrollTop = targetOffsetHours * pxPerHour;
  }, [axisStartHour, columns, days, nowMs, pxPerHour, todayStr]);

  const activeEditEntry = useMemo(
    () => (selectedBlock ? entries.find((e) => e.id === selectedBlock.entryId) || null : null),
    [entries, selectedBlock]
  );

  const openBlockPopover = (block: PositionedCalendarBlock, anchor: HTMLElement) => {
    if (justDraggedRef.current) {
      justDraggedRef.current = false;
      return;
    }
    setHoverCard(null);
    setCreateDraft(null);
    setShowExpPicker(false);
    const boundName = block.entry.dungeonId
      ? dungeonNameMap.get(block.entry.dungeonId)
      : undefined;
    setSelectedBlock({ entryId: block.entry.id, anchor });
    setEditEvent(boundName || block.entry.event);
    setEditStartHHMM(formatIsoToHHMM(block.entry.startedAt));
    setEditEndHHMM(block.entry.endedAt ? formatIsoToHHMM(block.entry.endedAt) : '');
    setEditOutput(block.entry.output || '');
    setEditNote(block.entry.note || '');
  };

  // Global pointer listeners for drag-resize
  useEffect(() => {
    if (!resizeDraft) return;

    const handleMove = (ev: PointerEvent) => {
      const deltaY = ev.clientY - resizeDraft.startClientY;
      if (Math.abs(deltaY) < 4 && !resizeDraft.moved) return;
      const deltaMin = Math.round(((deltaY / pxPerHour) * 60) / 5) * 5;
      const deltaMs = deltaMin * 60_000;

      if (resizeDraft.edge === 'top') {
        const nextStart = Math.min(
          resizeDraft.origEndMs - 5 * 60_000,
          resizeDraft.origStartMs + deltaMs
        );
        setResizeDraft((prev) =>
          prev ? { ...prev, previewStartMs: nextStart, moved: true } : null
        );
      } else {
        const nextEnd = Math.max(
          resizeDraft.origStartMs + 5 * 60_000,
          resizeDraft.origEndMs + deltaMs
        );
        setResizeDraft((prev) =>
          prev ? { ...prev, previewEndMs: nextEnd, moved: true } : null
        );
      }
    };

    const handleUp = () => {
      if (resizeDraft.moved) {
        justDraggedRef.current = true;
        const entry = entries.find((e) => e.id === resizeDraft.entryId);
        const keepOpenEnd = entry && !entry.endedAt && resizeDraft.edge === 'top';
        onResizeEntry(
          resizeDraft.entryId,
          resizeDraft.previewStartMs,
          keepOpenEnd ? undefined : resizeDraft.previewEndMs
        );
        window.setTimeout(() => {
          justDraggedRef.current = false;
        }, 120);
      }
      setResizeDraft(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [entries, onResizeEntry, pxPerHour, resizeDraft]);

  // Global pointer listeners for drag-to-move entire block (vertical + cross-day)
  useEffect(() => {
    if (!moveDraft) return;

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - moveDraft.startClientX;
      const dy = ev.clientY - moveDraft.startClientY;
      if (!moveDraft.moved && Math.hypot(dx, dy) < 6) return;

      const deltaMin = Math.round(((dy / pxPerHour) * 60) / 5) * 5;
      let deltaDays = 0;

      const containerEl = columnsContainerRef.current;
      if (containerEl && columns.length > 1) {
        const rect = containerEl.getBoundingClientRect();
        const colW = rect.width / columns.length;
        if (colW > 0) {
          const targetColIdx = Math.max(
            0,
            Math.min(columns.length - 1, Math.floor((ev.clientX - rect.left) / colW))
          );
          deltaDays = targetColIdx - moveDraft.origColIdx;
        }
      }

      const nextStartMs =
        moveDraft.origStartMs + deltaDays * 24 * 60 * 60_000 + deltaMin * 60_000;
      setMoveDraft((prev) =>
        prev
          ? {
              ...prev,
              previewStartMs: nextStartMs,
              previewEndMs: nextStartMs + prev.durationMs,
              moved: true,
            }
          : null
      );
    };

    const handleUp = () => {
      if (moveDraft.moved) {
        justDraggedRef.current = true;
        onMoveEntry(moveDraft.entryId, moveDraft.previewStartMs);
        window.setTimeout(() => {
          justDraggedRef.current = false;
        }, 120);
      }
      setMoveDraft(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [columns.length, moveDraft, onMoveEntry, pxPerHour]);

  // Global pointer listeners for drag-create on empty column
  useEffect(() => {
    if (!slotDrag) return;

    const handleMove = (ev: PointerEvent) => {
      const rect = slotDrag.columnEl.getBoundingClientRect();
      const relY = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
      const snapped = snapMinutes((relY / pxPerHour) * 60, 5);
      setSlotDrag((prev) => (prev ? { ...prev, currentMin: snapped } : null));
    };

    const handleUp = () => {
      const rawStart = Math.min(slotDrag.anchorMin, slotDrag.currentMin);
      const rawEnd = Math.max(slotDrag.anchorMin, slotDrag.currentMin);
      const startMin = Math.min(23 * 60 + 45, rawStart);
      const endMin = rawEnd - startMin < 10 ? Math.min(24 * 60, startMin + 30) : rawEnd;

      const anchor = ghostSlotRef.current || slotDrag.columnEl;
      const startClockMin = axisStartHour * 60 + startMin;
      const endClockMin = axisStartHour * 60 + endMin;

      setSelectedBlock(null);
      setHoverCard(null);
      setCreateEvent('');
      setCreateStartHHMM(minutesToHHMM(startClockMin));
      setCreateEndHHMM(minutesToHHMM(endClockMin));
      setCreateCatId(null);
      setCreateTagId(undefined);
      setCreateOutput('');
      setCreateDraft({
        dayStr: slotDrag.dayStr,
        dayStartMs: slotDrag.dayStartMs,
        startMin,
        endMin,
        anchorEl: anchor,
      });
      setSlotDrag(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [axisStartHour, pxPerHour, slotDrag]);

  const handleNudgeEditEnd = (deltaMinutes: number) => {
    const baseEndStr = editEndHHMM || editStartHHMM;
    const parsedEnd = parseClockInput(baseEndStr);
    if (!parsedEnd) return;
    const [eh, em] = parsedEnd.split(':').map(Number);
    const total = eh * 60 + em + deltaMinutes;
    setEditEndHHMM(minutesToHHMM(total));
  };

  const handleSaveBlockEdits = () => {
    if (!activeEditEntry) return;
    const trimmedEvent = editEvent.trim() || activeEditEntry.event;
    const patch: Partial<LedgerEntry> = {
      event: trimmedEvent,
      output: editOutput.trim() || undefined,
      note: editNote.trim() || undefined,
    };

    const parsedStart = parseClockInput(editStartHHMM);
    const parsedEnd = editEndHHMM.trim() ? parseClockInput(editEndHHMM) : null;

    if (parsedStart) {
      const origStart = new Date(activeEditEntry.startedAt);
      const [sh, sm] = parsedStart.split(':').map(Number);
      const nextStart = new Date(
        origStart.getFullYear(),
        origStart.getMonth(),
        origStart.getDate(),
        sh,
        sm,
        0,
        0
      );

      let nextEndMs: number | undefined = activeEditEntry.endedAt
        ? new Date(activeEditEntry.endedAt).getTime()
        : undefined;

      if (parsedEnd) {
        const [eh, em] = parsedEnd.split(':').map(Number);
        const endDate = new Date(
          origStart.getFullYear(),
          origStart.getMonth(),
          origStart.getDate(),
          eh,
          em,
          0,
          0
        );
        if (endDate.getTime() <= nextStart.getTime()) {
          endDate.setDate(endDate.getDate() + 1);
        }
        nextEndMs = endDate.getTime();
      } else if (nextEndMs !== undefined && nextEndMs <= nextStart.getTime()) {
        nextEndMs = nextStart.getTime() + 15 * 60_000;
      }

      onPatchEntry(activeEditEntry.id, patch);
      onResizeEntry(activeEditEntry.id, nextStart.getTime(), nextEndMs);
    } else {
      onPatchEntry(activeEditEntry.id, patch);
    }
    setSelectedBlock(null);
  };

  const handleConfirmCreateBlock = () => {
    if (!createDraft) return;
    const eventText = createEvent.trim();
    if (!eventText) return;

    const parsedStart = parseClockInput(createStartHHMM);
    const parsedEnd = parseClockInput(createEndHHMM);

    let startMs = createDraft.dayStartMs + createDraft.startMin * 60_000;
    let endMs = createDraft.dayStartMs + createDraft.endMin * 60_000;

    if (parsedStart) {
      const [sh, sm] = parsedStart.split(':').map(Number);
      const relMin = ((sh - axisStartHour + 24) % 24) * 60 + sm;
      startMs = createDraft.dayStartMs + relMin * 60_000;
    }
    if (parsedEnd) {
      const [eh, em] = parsedEnd.split(':').map(Number);
      const relEndMin = ((eh - axisStartHour + 24) % 24) * 60 + em;
      let candidateEnd = createDraft.dayStartMs + relEndMin * 60_000;
      if (candidateEnd <= startMs) {
        candidateEnd += 24 * 60 * 60_000;
      }
      endMs = candidateEnd;
    }
    if (endMs <= startMs) {
      endMs = startMs + 15 * 60_000;
    }

    let resolvedCatId = createCatId;
    let resolvedTagId = createTagId;
    if (resolvedTagId && !resolvedCatId) {
      resolvedCatId = resolveCategoryFromTag(resolvedTagId, tags);
    }
    if (!resolvedCatId && !resolvedTagId) {
      const guessed = inferCategoryAndTagFromEvent(eventText, activeCategories, tags);
      resolvedCatId = guessed.categoryId;
      resolvedTagId = guessed.tagId;
    }

    onCreateInterval({
      startMs,
      endMs,
      event: eventText,
      categoryId: resolvedCatId,
      tagId: resolvedTagId,
      output: createOutput.trim() || undefined,
    });
    setCreateDraft(null);
  };

  // Current time indicator vertical offset inside column whose [dayStartMs, dayStartMs+24h) contains nowMs
  const activeGhostRange = useMemo(() => {
    if (slotDrag) {
      const s = Math.min(slotDrag.anchorMin, slotDrag.currentMin);
      const e = Math.max(slotDrag.anchorMin, slotDrag.currentMin);
      return {
        dayStr: slotDrag.dayStr,
        startMin: s,
        endMin: Math.max(s + 15, e),
      };
    }
    if (createDraft) {
      return {
        dayStr: createDraft.dayStr,
        startMin: createDraft.startMin,
        endMin: createDraft.endMin,
      };
    }
    return null;
  }, [createDraft, slotDrag]);

  const calendarMinWidthClass =
    rangeMode === '7d'
      ? 'min-w-[860px]'
      : rangeMode === '3d'
      ? 'min-w-[540px]'
      : 'min-w-[260px]';

  const isDraggingAny = Boolean(resizeDraft?.moved || moveDraft?.moved || slotDrag);

  return (
    <div className="space-y-3">
      {/* Toggl-style Interactive Logged Category Summary Ribbon (Layout-Locked, Zero Jitter) */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 px-3.5 sm:px-4 py-2.5 space-y-2">
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
            Logged
          </span>

          <div
            className="flex-1 min-w-[120px] flex items-center gap-[2px] h-3 rounded-full bg-slate-950/75 overflow-hidden p-[2px]"
            onMouseLeave={() => setHoveredSummaryKey(null)}
          >
            {summary.segments.length === 0 ? (
              <div className="w-full h-full rounded-full bg-slate-800/70" />
            ) : (
              summary.segments.map((seg) => {
                const segKey = seg.categoryId ?? '__uncat__';
                const isSelectedFilter = filterCatKey === segKey;
                const isHovered = hoveredSummaryKey === segKey;
                const activeHighlightKey = hoveredSummaryKey ?? filterCatKey;
                const isDimmed = Boolean(activeHighlightKey && activeHighlightKey !== segKey);
                return (
                  <button
                    key={segKey}
                    type="button"
                    onClick={() =>
                      setFilterCatKey((cur) => (cur === segKey ? null : segKey))
                    }
                    onMouseEnter={() => setHoveredSummaryKey(segKey)}
                    style={{
                      width: `${Math.max(1.2, seg.pct)}%`,
                      backgroundColor: seg.hex,
                    }}
                    className={cn(
                      'h-full first:rounded-l-full last:rounded-r-full rounded-[2px] transition-opacity duration-150 cursor-pointer focus:outline-none',
                      isDimmed ? 'opacity-25' : isHovered || isSelectedFilter ? 'opacity-100' : 'opacity-90'
                    )}
                    aria-label={`${seg.name}: ${formatMinutesCompact(seg.minutes)} (${Math.round(seg.pct)}%)`}
                  />
                );
              })
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-extrabold text-slate-100 font-mono tabular-nums text-right">
              {formatMinutesCompact(summary.totalMinutes)}
            </span>

            <button
              type="button"
              onClick={onViewReport}
              className="inline-flex items-center gap-0.5 text-xs font-bold text-slate-400 hover:text-indigo-500 transition-colors cursor-pointer"
            >
              <span>View Report</span>
              <ChevronRight size={13} />
            </button>
          </div>
        </div>

        {/* Interactive Compact Category Legend Chips (Synced Hover + Click Filter) */}
        {summary.segments.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1.5 pt-0.5"
            onMouseLeave={() => setHoveredSummaryKey(null)}
          >
            {summary.segments.map((seg) => {
              const segKey = seg.categoryId ?? '__uncat__';
              const isSelected = filterCatKey === segKey;
              const isHovered = hoveredSummaryKey === segKey;
              const isDimmed = Boolean(filterCatKey && !isSelected && !isHovered);
              return (
                <button
                  key={segKey}
                  type="button"
                  onClick={() => setFilterCatKey((cur) => (cur === segKey ? null : segKey))}
                  onMouseEnter={() => setHoveredSummaryKey(segKey)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-semibold border transition-colors duration-150 cursor-pointer tabular-nums',
                    isSelected
                      ? 'bg-slate-800 border-indigo-500/70 text-slate-100'
                      : isHovered
                      ? 'bg-slate-800/80 border-slate-600 text-slate-100'
                      : isDimmed
                      ? 'bg-slate-950/20 border-slate-800/40 text-slate-500 opacity-55'
                      : 'bg-slate-950/40 border-slate-800/80 text-slate-300'
                  )}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: seg.hex }}
                  />
                  <span>{seg.name}</span>
                  <span className="text-slate-400 font-mono text-[10px]">
                    {formatMinutesCompact(seg.minutes)}
                  </span>
                  <span className="text-slate-500 font-mono text-[10px]">
                    {Math.round(seg.pct)}%
                  </span>
                </button>
              );
            })}
            {filterCatKey && (
              <button
                type="button"
                onClick={() => setFilterCatKey(null)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold text-slate-400 hover:text-slate-100 bg-slate-800/60 hover:bg-slate-800 border border-slate-700/70 transition-colors cursor-pointer"
                title="Clear category filter (Esc)"
              >
                <X size={10} />
                <span>Clear</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Toggl-style Calendar Grid Card */}
      <section className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden select-none shadow-sm">
        <div className="overflow-x-auto overflow-y-hidden custom-scrollbar">
          <div className={cn('w-full', calendarMinWidthClass)}>
            {/* Sticky Day Columns Header + Zoom & Night-Owl Controls */}
            <div className="flex border-b border-slate-800 bg-slate-950/50">
              {/* Left Control Gutter: Zoom + Night-Owl Toggle */}
              <div className="w-[74px] sm:w-[82px] shrink-0 flex items-center justify-center gap-0.5 px-1 py-2.5 border-r border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setZoomIdx((z) => Math.max(0, z - 1))}
                  disabled={zoomIdx === 0}
                  className="w-5 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 disabled:opacity-30 transition-colors cursor-pointer"
                  title="Zoom out"
                  aria-label="Zoom out timeline"
                >
                  <Minus size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomIdx((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1))}
                  disabled={zoomIdx === ZOOM_LEVELS.length - 1}
                  className="w-5 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 disabled:opacity-30 transition-colors cursor-pointer"
                  title="Zoom in"
                  aria-label="Zoom in timeline"
                >
                  <Plus size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setUseNightOwlAxis((v) => !v)}
                  className={cn(
                    'w-5 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer',
                    useNightOwlAxis
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
                  )}
                  title={
                    useNightOwlAxis
                      ? `Night-owl axis (${String(nightOwlHour).padStart(2, '0')}:00 start) — click for 00:00`
                      : `Switch to night-owl axis (${String(nightOwlHour).padStart(2, '0')}:00–${String(nightOwlHour).padStart(2, '0')}:00)`
                  }
                  aria-label="Toggle night-owl day start axis"
                >
                  <Moon size={11} />
                </button>
              </div>

              {/* Day Column Headers */}
              <div className="flex-1 flex">
                {columns.map((col, idx) => (
                  <button
                    key={col.dayStr}
                    type="button"
                    onClick={() => onSelectDayForList(col.dayStr)}
                    className={cn(
                      'flex-1 min-w-0 px-2.5 py-2.5 flex items-center justify-center gap-2 hover:bg-slate-800/35 transition-colors cursor-pointer text-left',
                      idx > 0 && 'border-l border-slate-800/70',
                      col.isToday && 'bg-indigo-500/[0.06]'
                    )}
                    title={`Open ${col.dayStr} in List view`}
                  >
                    <span
                      className={cn(
                        'text-lg sm:text-xl font-black tabular-nums leading-none',
                        col.isToday
                          ? 'inline-flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-600 text-white-pure text-base shadow-sm'
                          : 'text-slate-100'
                      )}
                    >
                      {col.dayNum}
                    </span>
                    <div className="min-w-0 leading-tight">
                      <div
                        className={cn(
                          'text-[11px] font-bold uppercase tracking-wide',
                          col.isToday ? 'ld-indigo' : 'text-slate-300'
                        )}
                      >
                        {col.weekdayShort}
                      </div>
                      <div className="text-[11px] font-mono font-semibold text-slate-400 tabular-nums truncate">
                        {col.totalMinutes > 0 ? formatMinutesCompact(col.totalMinutes) : '0m'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable 24h Time Grid */}
            <div
              ref={scrollContainerRef}
              onScroll={() => hoverCard && setHoverCard(null)}
              className="max-h-[calc(100vh-310px)] min-h-[460px] overflow-y-auto overflow-x-hidden relative custom-scrollbar"
            >
              <div className="flex relative" style={{ height: `${gridHeight}px` }}>
                {/* Left Hour Labels Gutter */}
                <div className="w-[74px] sm:w-[82px] shrink-0 relative border-r border-slate-800/80 bg-slate-950/25">
                  {HOUR_OFFSETS.map((offset) => {
                    const clockHour = (axisStartHour + offset) % 24;
                    const isMidnightSeam = axisStartHour > 0 && offset > 0 && clockHour === 0;
                    return (
                      <div
                        key={offset}
                        style={{ top: `${offset * pxPerHour}px`, height: `${pxPerHour}px` }}
                        className="absolute inset-x-0 pr-2 flex items-start justify-end pointer-events-none"
                      >
                        {offset > 0 && (
                          <span
                            className={cn(
                              '-translate-y-1/2 text-[10px] font-mono tabular-nums whitespace-nowrap',
                              isMidnightSeam
                                ? 'font-extrabold ld-indigo'
                                : 'font-semibold text-slate-500'
                            )}
                          >
                            {isMidnightSeam ? '00:00 +1' : formatHourLabel(clockHour)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Day Columns */}
                <div ref={columnsContainerRef} className="flex-1 flex relative">
                  {columns.map((col, colIdx) => {
                    const nowWithinCol =
                      nowMs >= col.dayStartMs && nowMs < col.dayStartMs + 24 * 60 * 60_000;
                    const nowOffsetPx = nowWithinCol
                      ? ((nowMs - col.dayStartMs) / 3_600_000) * pxPerHour
                      : -1;

                    return (
                      <div
                        key={col.dayStr}
                        onPointerDown={(ev) => {
                          if (ev.button !== 0) return;
                          const target = ev.target as HTMLElement;
                          if (target.closest('[data-cal-block="true"]')) return;
                          const colEl = ev.currentTarget;
                          const rect = colEl.getBoundingClientRect();
                          const relY = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
                          const snapped = snapMinutes((relY / pxPerHour) * 60, 5);
                          setSelectedBlock(null);
                          setCreateDraft(null);
                          setHoverCard(null);
                          setSlotDrag({
                            dayStr: col.dayStr,
                            dayStartMs: col.dayStartMs,
                            anchorMin: snapped,
                            currentMin: snapped,
                            columnEl: colEl,
                          });
                        }}
                        className={cn(
                          'flex-1 min-w-0 relative cursor-crosshair',
                          colIdx > 0 && 'border-l border-slate-800/70',
                          col.isToday && 'bg-indigo-500/[0.028]'
                        )}
                      >
                        {/* Hour & half-hour horizontal gridlines */}
                        {HOUR_OFFSETS.map((offset) => {
                          const clockHour = (axisStartHour + offset) % 24;
                          const isMidnightSeam =
                            axisStartHour > 0 && offset > 0 && clockHour === 0;
                          return (
                            <React.Fragment key={offset}>
                              {offset > 0 && (
                                <div
                                  style={{ top: `${offset * pxPerHour}px` }}
                                  className={cn(
                                    'absolute inset-x-0 pointer-events-none',
                                    isMidnightSeam
                                      ? 'border-t border-dashed border-indigo-500/45'
                                      : 'border-t border-slate-800/60'
                                  )}
                                />
                              )}
                              {pxPerHour >= 60 && (
                                <div
                                  style={{ top: `${(offset + 0.5) * pxPerHour}px` }}
                                  className="absolute inset-x-0 border-t border-dashed border-slate-800/30 pointer-events-none"
                                />
                              )}
                            </React.Fragment>
                          );
                        })}

                        {/* Current Time Line */}
                        {nowWithinCol && nowOffsetPx >= 0 && (
                          <div
                            style={{ top: `${nowOffsetPx}px` }}
                            className="absolute inset-x-0 z-20 pointer-events-none flex items-center"
                          >
                            <span className="w-2 h-2 rounded-full bg-indigo-500 -ml-1 shrink-0 shadow-sm" />
                            <div className="flex-1 h-[1.5px] bg-indigo-500/85" />
                          </div>
                        )}

                        {/* Empty-Slot Ghost Draft Preview */}
                        {activeGhostRange && activeGhostRange.dayStr === col.dayStr && (
                          <div
                            ref={ghostSlotRef}
                            style={{
                              top: `${(activeGhostRange.startMin / 60) * pxPerHour}px`,
                              height: `${Math.max(
                                20,
                                ((activeGhostRange.endMin - activeGhostRange.startMin) / 60) *
                                  pxPerHour
                              )}px`,
                            }}
                            className="absolute left-1 right-1 z-20 rounded-lg bg-indigo-500/20 border border-indigo-500/80 px-2 py-0.5 pointer-events-none flex items-start justify-between backdrop-blur-[1px]"
                          >
                            <span className="text-[10px] font-mono font-bold ld-indigo tabular-nums">
                              {minutesToHHMM(axisStartHour * 60 + activeGhostRange.startMin)} –{' '}
                              {minutesToHHMM(axisStartHour * 60 + activeGhostRange.endMin)}
                            </span>
                            <span className="text-[10px] font-mono font-bold ld-indigo tabular-nums">
                              {formatMinutesCompact(
                                activeGhostRange.endMin - activeGhostRange.startMin
                              )}
                            </span>
                          </div>
                        )}

                        {/* Positioned Time Blocks */}
                        {col.blocks.map((block) => {
                          const cat = block.entry.categoryId
                            ? catMap.get(block.entry.categoryId)
                            : undefined;
                          const tag = block.entry.tagId
                            ? tagMap.get(block.entry.tagId)
                            : undefined;
                          const tone = getCalendarTone(cat?.color);
                          const dungeonName = block.entry.dungeonId
                            ? dungeonNameMap.get(block.entry.dungeonId)
                            : undefined;
                          const displayEvent = dungeonName || block.entry.event;
                          const isSelected = selectedBlock?.entryId === block.entry.id;
                          const isActiveDrag =
                            (resizeDraft?.entryId === block.entry.id && resizeDraft.moved) ||
                            (moveDraft?.entryId === block.entry.id && moveDraft.moved);

                          const entryCatKey = block.entry.categoryId ?? '__uncat__';
                          const isFilteredOut = Boolean(
                            filterCatKey && filterCatKey !== entryCatKey
                          );

                          const boxHeight = Math.max(19, block.visualHeightPx - 1);
                          const isUltraCompact = boxHeight < 29;
                          const isMedium = boxHeight >= 29 && boxHeight < 58;
                          const isTall = boxHeight >= 58;

                          const catLabel = cat ? cat.name : 'Uncategorized';
                          const durationLabel = formatMinutesCompact(block.totalEntryMin);

                          return (
                            <div
                              key={block.sliceId}
                              data-cal-block="true"
                              onPointerDown={(ev) => {
                                if (ev.button !== 0 || block.isLive) return;
                                const target = ev.target as HTMLElement;
                                if (target.closest('[data-cal-action="true"]')) return;
                                const sMs = new Date(block.entry.startedAt).getTime();
                                const eMs = block.entry.endedAt
                                  ? new Date(block.entry.endedAt).getTime()
                                  : nowMs;
                                setHoverCard(null);
                                setMoveDraft({
                                  entryId: block.entry.id,
                                  origStartMs: sMs,
                                  origEndMs: eMs,
                                  durationMs: Math.max(60_000, eMs - sMs),
                                  origColIdx: colIdx,
                                  startClientX: ev.clientX,
                                  startClientY: ev.clientY,
                                  previewStartMs: sMs,
                                  previewEndMs: eMs,
                                  moved: false,
                                });
                              }}
                              onClick={(ev) => {
                                ev.stopPropagation();
                                openBlockPopover(block, ev.currentTarget);
                              }}
                              onMouseEnter={(ev) => {
                                if (isDraggingAny || selectedBlock || createDraft) return;
                                setHoverCard({
                                  block,
                                  rect: ev.currentTarget.getBoundingClientRect(),
                                });
                              }}
                              onMouseLeave={() => {
                                setHoverCard((cur) =>
                                  cur?.block.sliceId === block.sliceId ? null : cur
                                );
                              }}
                              style={{
                                top: `${block.topPx + 0.5}px`,
                                height: `${boxHeight}px`,
                                left: `calc(${block.leftPct}% + 2px)`,
                                width: `calc(${block.widthPct}% - 4px)`,
                                backgroundColor: tone.bg,
                                backgroundImage:
                                  'linear-gradient(180deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0) 40%)',
                                borderColor: tone.border,
                                boxShadow: `inset 3px 0 0 ${tone.accent}`,
                              }}
                              className={cn(
                                'group absolute z-10 border text-white-pure overflow-hidden transition-[opacity,filter,box-shadow] cursor-grab active:cursor-grabbing shadow-xs',
                                block.continuesBefore && block.continuesAfter
                                  ? 'rounded-none'
                                  : block.continuesBefore
                                  ? 'rounded-b-lg rounded-t-xs'
                                  : block.continuesAfter
                                  ? 'rounded-t-lg rounded-b-xs'
                                  : 'rounded-lg',
                                isFilteredOut && 'opacity-20 saturate-50',
                                isSelected && 'ring-2 ring-white/95 z-30 shadow-lg opacity-100',
                                isActiveDrag &&
                                  'z-30 shadow-2xl ring-2 ring-white/90 opacity-95 cursor-grabbing',
                                !isSelected && !isActiveDrag && 'hover:brightness-110 hover:z-20'
                              )}
                            >
                              {/* Top Resize Handle */}
                              {!block.continuesBefore && (
                                <div
                                  data-cal-action="true"
                                  onPointerDown={(ev) => {
                                    ev.stopPropagation();
                                    setHoverCard(null);
                                    const sMs = new Date(block.entry.startedAt).getTime();
                                    const eMs = block.entry.endedAt
                                      ? new Date(block.entry.endedAt).getTime()
                                      : nowMs;
                                    setResizeDraft({
                                      entryId: block.entry.id,
                                      edge: 'top',
                                      origStartMs: sMs,
                                      origEndMs: eMs,
                                      startClientY: ev.clientY,
                                      previewStartMs: sMs,
                                      previewEndMs: eMs,
                                      moved: false,
                                    });
                                  }}
                                  className="absolute top-0 inset-x-0 h-1.5 cursor-ns-resize z-20"
                                  title="Drag to adjust start time"
                                />
                              )}

                              {/* 1-Click Quick Resume Button on Hover (for blocks >= 32px) */}
                              {onResumeEntry && !isUltraCompact && !isActiveDrag && (
                                <button
                                  type="button"
                                  data-cal-action="true"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    onResumeEntry({
                                      event: displayEvent,
                                      categoryId: block.entry.categoryId,
                                      tagId: block.entry.tagId,
                                      dungeonId: block.entry.dungeonId,
                                    });
                                  }}
                                  className="absolute top-1 right-1 z-20 w-5 h-5 rounded-md bg-black/25 hover:bg-black/45 flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                                  title="Continue in Stopwatch"
                                  aria-label="Continue in Stopwatch"
                                >
                                  <Play size={10} fill="currentColor" />
                                </button>
                              )}

                              {/* Live Drag Time Pill */}
                              {isActiveDrag && (
                                <div className="absolute top-0.5 right-1 z-30 px-1.5 py-0.5 rounded bg-black/55 text-[9.5px] font-mono font-bold tabular-nums pointer-events-none">
                                  {formatIsoToHHMM(block.entry.startedAt)}–
                                  {formatIsoToHHMM(block.entry.endedAt)}
                                </div>
                              )}

                              {/* Adaptive Block Inner Layout */}
                              <div
                                className={cn(
                                  'h-full w-full flex flex-col justify-between pointer-events-none',
                                  isUltraCompact
                                    ? 'pl-2 pr-1.5 py-0 justify-center'
                                    : 'pl-2.5 pr-2 py-1'
                                )}
                              >
                                {isUltraCompact ? (
                                  <div className="flex items-center gap-1 min-w-0 text-[10.5px] leading-none">
                                    {block.isLive && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse shrink-0" />
                                    )}
                                    {block.entry.isPause && (
                                      <Pause size={9} className="shrink-0 opacity-90" />
                                    )}
                                    {dungeonName && !block.entry.isPause && (
                                      <Sword size={9} className="shrink-0 opacity-90" />
                                    )}
                                    <span className="font-bold truncate">{displayEvent}</span>
                                    <span className="opacity-75 shrink-0">·</span>
                                    <span className="opacity-85 truncate shrink">{catLabel}</span>
                                  </div>
                                ) : isMedium ? (
                                  <div className="min-w-0 space-y-0.5 pr-4">
                                    <div className="flex items-center gap-1 min-w-0">
                                      {block.isLive && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse shrink-0" />
                                      )}
                                      {block.entry.isPause && (
                                        <Pause size={10} className="shrink-0 opacity-90" />
                                      )}
                                      {dungeonName && !block.entry.isPause && (
                                        <Sword size={10} className="shrink-0 opacity-90" />
                                      )}
                                      <span className="text-[11px] font-bold leading-tight truncate">
                                        {displayEvent}
                                      </span>
                                    </div>
                                    <div className="text-[10px] leading-tight opacity-85 truncate">
                                      {catLabel}
                                      {tag ? ` · #${tag.name}` : ''}
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <div className="min-w-0 space-y-0.5 pr-4">
                                      <div className="flex items-center gap-1 min-w-0">
                                        {block.isLive && (
                                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse shrink-0" />
                                        )}
                                        {block.entry.isPause && (
                                          <Pause size={10} className="shrink-0 opacity-90" />
                                        )}
                                        {dungeonName && !block.entry.isPause && (
                                          <Sword size={10} className="shrink-0 opacity-90" />
                                        )}
                                        <span className="text-[11.5px] font-bold leading-snug line-clamp-2 break-words">
                                          {displayEvent}
                                        </span>
                                      </div>
                                      <div className="text-[10.5px] leading-tight opacity-85 truncate flex items-center gap-1">
                                        <span className="truncate">{catLabel}</span>
                                        {tag && (
                                          <span className="opacity-85 truncate">· #{tag.name}</span>
                                        )}
                                      </div>
                                    </div>

                                    {isTall && (
                                      <div className="mt-auto pt-1 flex items-center justify-between gap-1 text-[10px] font-semibold opacity-90 tabular-nums">
                                        <span className="inline-flex items-center gap-1 truncate">
                                          <Clock size={10} className="shrink-0" />
                                          <span>{durationLabel}</span>
                                          {block.isLive && <span className="opacity-80">live</span>}
                                        </span>
                                        <span className="inline-flex items-center gap-1 shrink-0 opacity-85">
                                          {block.entry.output && <Sparkles size={10} />}
                                          {tag && <TagIcon size={10} />}
                                        </span>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>

                              {/* Bottom Resize Handle */}
                              {!block.continuesAfter && !block.isLive && (
                                <div
                                  data-cal-action="true"
                                  onPointerDown={(ev) => {
                                    ev.stopPropagation();
                                    setHoverCard(null);
                                    const sMs = new Date(block.entry.startedAt).getTime();
                                    const eMs = block.entry.endedAt
                                      ? new Date(block.entry.endedAt).getTime()
                                      : nowMs;
                                    setResizeDraft({
                                      entryId: block.entry.id,
                                      edge: 'bottom',
                                      origStartMs: sMs,
                                      origEndMs: eMs,
                                      startClientY: ev.clientY,
                                      previewStartMs: sMs,
                                      previewEndMs: eMs,
                                      moved: false,
                                    });
                                  }}
                                  className="absolute bottom-0 inset-x-0 h-1.5 cursor-ns-resize z-20"
                                  title="Drag to adjust end time"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Rich Floating Hover Tooltip (portal, never clipped by scroll container) */}
      {hoverCard &&
        !isDraggingAny &&
        !selectedBlock &&
        !createDraft &&
        createPortal(
          (() => {
            const { block, rect } = hoverCard;
            const cat = block.entry.categoryId ? catMap.get(block.entry.categoryId) : undefined;
            const tag = block.entry.tagId ? tagMap.get(block.entry.tagId) : undefined;
            const tone = getCalendarTone(cat?.color);
            const dungeonName = block.entry.dungeonId
              ? dungeonNameMap.get(block.entry.dungeonId)
              : undefined;
            const displayEvent = dungeonName || block.entry.event;

            const cardWidth = 248;
            const preferRight = rect.right + 10 + cardWidth < window.innerWidth;
            const left = preferRight
              ? rect.right + 10
              : Math.max(8, rect.left - cardWidth - 10);
            const top = Math.max(12, Math.min(window.innerHeight - 150, rect.top));

            return (
              <div
                style={{ left: `${left}px`, top: `${top}px`, width: `${cardWidth}px` }}
                className="fixed z-[130] pointer-events-none rounded-xl bg-slate-900/95 backdrop-blur-md border border-slate-700/80 shadow-2xl p-3 space-y-1.5"
              >
                <div className="flex items-start gap-2">
                  <span
                    className="w-1.5 self-stretch rounded-full shrink-0 mt-0.5"
                    style={{ backgroundColor: tone.bar }}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100 leading-snug break-words">
                      {dungeonName && <Sword size={11} className="text-indigo-500 shrink-0" />}
                      <span className="truncate">{displayEvent}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                      <span>
                        {formatIsoToHHMM(block.entry.startedAt)} –{' '}
                        {block.entry.endedAt ? formatIsoToHHMM(block.entry.endedAt) : 'now'}
                      </span>
                      <span className="font-bold text-slate-200">
                        {formatMinutesCompact(block.totalEntryMin)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80 text-[10.5px]">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-semibold">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: tone.bar }}
                    />
                    {cat ? cat.name : 'Uncategorized'}
                  </span>
                  {tag && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">
                      #{tag.name}
                    </span>
                  )}
                </div>

                {block.entry.output && (
                  <div className="flex items-center gap-1 text-[10.5px] ld-indigo font-medium truncate">
                    <Sparkles size={10} className="shrink-0" />
                    <span className="truncate">{block.entry.output}</span>
                  </div>
                )}
              </div>
            );
          })(),
          document.body
        )}

      {/* Block Edit Popover */}
      {selectedBlock && activeEditEntry && (
        <PopoverPortal
          anchorElement={selectedBlock.anchor}
          onRequestClose={() => setSelectedBlock(null)}
          preferPlacement="below"
          showArrow={false}
        >
          <div className="w-[316px] sm:w-[348px] rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Edit Time Block
              </span>
              <button
                type="button"
                onClick={() => setSelectedBlock(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
                aria-label="Close"
              >
                <X size={14} />
              </button>
            </div>

            <input
              type="text"
              value={editEvent}
              onChange={(e) => setEditEvent(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSaveBlockEdits()}
              placeholder="Activity title..."
              className="w-full bg-slate-950/75 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Start (HH:mm)
                </label>
                <input
                  type="text"
                  value={editStartHHMM}
                  onChange={(e) => setEditStartHHMM(e.target.value)}
                  onBlur={() => {
                    const p = parseClockInput(editStartHHMM);
                    if (p) setEditStartHHMM(p);
                  }}
                  className="w-full bg-slate-950/75 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    End (HH:mm)
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleNudgeEditEnd(-15)}
                      className="px-1 py-0.2 rounded bg-slate-800 hover:bg-slate-700 text-[9.5px] font-mono font-bold text-slate-300 cursor-pointer"
                      title="Shorten by 15m"
                    >
                      -15m
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudgeEditEnd(15)}
                      className="px-1 py-0.2 rounded bg-slate-800 hover:bg-slate-700 text-[9.5px] font-mono font-bold text-slate-300 cursor-pointer"
                      title="Extend by 15m"
                    >
                      +15m
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={editEndHHMM}
                  onChange={(e) => setEditEndHHMM(e.target.value)}
                  onBlur={() => {
                    const p = parseClockInput(editEndHHMM);
                    if (p) setEditEndHHMM(p);
                  }}
                  placeholder={activeEditEntry.endedAt ? 'HH:mm' : 'Live'}
                  className="w-full bg-slate-950/75 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Category selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Category
                </span>
                {activeEditEntry.categoryId && (
                  <button
                    type="button"
                    onClick={() =>
                      onPatchEntry(activeEditEntry.id, { categoryId: null, tagId: undefined })
                    }
                    className="text-[10px] font-semibold text-slate-400 hover:text-slate-100 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {activeCategories.map((c) => {
                  const st = TAG_COLOR_STYLES[c.color];
                  const tone = getCalendarTone(c.color);
                  const isSel = activeEditEntry.categoryId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        const curTag = activeEditEntry.tagId
                          ? tagMap.get(activeEditEntry.tagId)
                          : undefined;
                        const clearTag = curTag?.categoryId && curTag.categoryId !== c.id;
                        onPatchEntry(activeEditEntry.id, {
                          categoryId: c.id,
                          ...(clearTag ? { tagId: undefined } : {}),
                        });
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border transition-colors cursor-pointer',
                        isSel
                          ? st.activeBg
                          : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                      )}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: tone.bar }}
                      />
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Linked Tags */}
            <div className="space-y-1.5 pt-1 border-t border-slate-800">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Tag
              </span>
              <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto custom-scrollbar">
                {tags
                  .filter(
                    (t) =>
                      !activeEditEntry.categoryId ||
                      !t.categoryId ||
                      t.categoryId === activeEditEntry.categoryId
                  )
                  .map((t) => {
                    const st = TAG_COLOR_STYLES[t.color];
                    const isSel = activeEditEntry.tagId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          const linkedCat = resolveCategoryFromTag(
                            t.id,
                            tags,
                            activeEditEntry.categoryId
                          );
                          onPatchEntry(activeEditEntry.id, {
                            tagId: isSel ? undefined : t.id,
                            categoryId: isSel ? activeEditEntry.categoryId : linkedCat,
                          });
                        }}
                        className={cn(
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold border transition-colors cursor-pointer',
                          isSel ? st.activeBg : cn(st.bg, st.border, st.text)
                        )}
                      >
                        #{t.name}
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Expedition Binding */}
            {activeExpeditions.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setShowExpPicker((v) => !v)}
                    className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <Sword size={10} className="text-indigo-500" />
                    <span>
                      Expedition:{' '}
                      <strong className="text-slate-200 normal-case">
                        {activeEditEntry.dungeonId
                          ? dungeonNameMap.get(activeEditEntry.dungeonId) || 'Bound'
                          : 'None'}
                      </strong>
                    </span>
                  </button>
                  {activeEditEntry.dungeonId && (
                    <button
                      type="button"
                      onClick={() => onPatchEntry(activeEditEntry.id, { dungeonId: undefined })}
                      className="text-[10px] font-semibold text-slate-400 hover:text-slate-100 cursor-pointer"
                    >
                      Unlink
                    </button>
                  )}
                </div>
                {showExpPicker && (
                  <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pt-0.5 custom-scrollbar">
                    {activeExpeditions.map((exp) => {
                      const isSel = activeEditEntry.dungeonId === exp.id;
                      return (
                        <button
                          key={exp.id}
                          type="button"
                          onClick={() => {
                            if (isSel) {
                              onPatchEntry(activeEditEntry.id, { dungeonId: undefined });
                            } else {
                              onPatchEntry(activeEditEntry.id, {
                                dungeonId: exp.id,
                                event: exp.name,
                              });
                              setEditEvent(exp.name);
                            }
                            setShowExpPicker(false);
                          }}
                          className={cn(
                            'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold border transition-colors cursor-pointer max-w-[150px] truncate',
                            isSel
                              ? 'bg-indigo-600 border-indigo-500 text-white'
                              : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                          )}
                        >
                          <span className="truncate">{exp.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Output & Note */}
            <div className="grid grid-cols-1 gap-2 pt-1 border-t border-slate-800">
              <input
                type="text"
                value={editOutput}
                onChange={(e) => setEditOutput(e.target.value)}
                placeholder="Output / deliverable (optional)..."
                className="w-full bg-slate-950/75 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="Note / context (optional)..."
                className="w-full bg-slate-950/75 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* Action Bar */}
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800">
              <div className="flex items-center gap-1">
                {onResumeEntry && (
                  <button
                    type="button"
                    onClick={() => {
                      const boundName = activeEditEntry.dungeonId
                        ? dungeonNameMap.get(activeEditEntry.dungeonId)
                        : undefined;
                      onResumeEntry({
                        event: boundName || activeEditEntry.event,
                        categoryId: activeEditEntry.categoryId,
                        tagId: activeEditEntry.tagId,
                        dungeonId: activeEditEntry.dungeonId,
                      });
                      setSelectedBlock(null);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Continue in Stopwatch"
                  >
                    <Play size={14} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onSplitEntry(activeEditEntry);
                    setSelectedBlock(null);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Split interval"
                >
                  <Scissors size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEntry(activeEditEntry.id);
                    setSelectedBlock(null);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Delete entry"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveBlockEdits}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </PopoverPortal>
      )}

      {/* New Calendar Block Creation Popover */}
      {createDraft && (
        <PopoverPortal
          anchorElement={createDraft.anchorEl}
          onRequestClose={() => setCreateDraft(null)}
          preferPlacement="below"
          showArrow={false}
        >
          <div className="w-[310px] sm:w-[336px] rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                New Time Block · {createDraft.dayStr}
              </span>
              <button
                type="button"
                onClick={() => setCreateDraft(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
                aria-label="Close"
              >
                <X size={14} />
              </button>
            </div>

            <input
              type="text"
              autoFocus
              value={createEvent}
              onChange={(e) => setCreateEvent(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleConfirmCreateBlock()}
              placeholder="What did you do? (e.g. Thesis, Lunch, Reading)..."
              className="w-full bg-slate-950/75 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Start
                </label>
                <input
                  type="text"
                  value={createStartHHMM}
                  onChange={(e) => setCreateStartHHMM(e.target.value)}
                  onBlur={() => {
                    const p = parseClockInput(createStartHHMM);
                    if (p) setCreateStartHHMM(p);
                  }}
                  className="w-full bg-slate-950/75 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  End
                </label>
                <input
                  type="text"
                  value={createEndHHMM}
                  onChange={(e) => setCreateEndHHMM(e.target.value)}
                  onBlur={() => {
                    const p = parseClockInput(createEndHHMM);
                    if (p) setCreateEndHHMM(p);
                  }}
                  className="w-full bg-slate-950/75 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Category (Auto if empty)
                </span>
                {(createCatId || createTagId) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreateCatId(null);
                      setCreateTagId(undefined);
                    }}
                    className="text-[10px] font-semibold text-slate-400 hover:text-slate-100 cursor-pointer"
                  >
                    Auto
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {activeCategories.map((c) => {
                  const st = TAG_COLOR_STYLES[c.color];
                  const tone = getCalendarTone(c.color);
                  const isSel = createCatId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCreateCatId(isSel ? null : c.id);
                        if (createTagId) {
                          const tObj = tagMap.get(createTagId);
                          if (tObj?.categoryId && tObj.categoryId !== c.id) {
                            setCreateTagId(undefined);
                          }
                        }
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border transition-colors cursor-pointer',
                        isSel
                          ? st.activeBg
                          : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                      )}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: tone.bar }}
                      />
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto pt-1 border-t border-slate-800 custom-scrollbar">
              {tags
                .filter((t) => !createCatId || !t.categoryId || t.categoryId === createCatId)
                .map((t) => {
                  const st = TAG_COLOR_STYLES[t.color];
                  const isSel = createTagId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        if (isSel) {
                          setCreateTagId(undefined);
                        } else {
                          setCreateTagId(t.id);
                          const linkedCat = resolveCategoryFromTag(t.id, tags, createCatId);
                          if (linkedCat) setCreateCatId(linkedCat);
                        }
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold border transition-colors cursor-pointer',
                        isSel ? st.activeBg : cn(st.bg, st.border, st.text)
                      )}
                    >
                      #{t.name}
                    </button>
                  );
                })}
            </div>

            <input
              type="text"
              value={createOutput}
              onChange={(e) => setCreateOutput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleConfirmCreateBlock()}
              placeholder="Optional output / deliverable..."
              className="w-full bg-slate-950/75 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />

            <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setCreateDraft(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCreateBlock}
                disabled={!createEvent.trim()}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
              >
                Add Block
              </button>
            </div>
          </div>
        </PopoverPortal>
      )}
    </div>
  );
};
