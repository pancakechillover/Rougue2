import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { format, parseISO } from 'date-fns';
import {
  ArrowRight,
  BookOpenCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  Coffee,
  Copy,
  FileText,
  GitMerge,
  List,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  Scissors,
  Sword,
  Tag as TagIcon,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Dungeon,
  LedgerCategory,
  LedgerEntry,
  MajorDungeon,
  Tag,
  TagColor,
  TimeSettings,
} from '../../types';
import { TAG_COLOR_STYLES } from '../../lib/tags';
import {
  formatIsoToHHMM,
  formatMinutesCompact,
  getSettlementDayStartHour,
  inferCategoryAndTagFromEvent,
  isLiveTimerLedgerEntry,
  parseClockInput,
  resolveCategoryFromTag,
} from '../../lib/ledgerUtils';
import {
  buildCalendarColumnsAndSummary,
  filterEntriesForCalendarWindow,
  findAdjacentCalendarBlocks,
  findCalendarGapAtMinute,
  formatHourLabel,
  getCalendarTone,
  minutesToHHMM,
  type CalendarRangeMode,
  type PositionedCalendarBlock,
} from '../../lib/ledgerCalendar';
import { PopoverPortal } from '../common/PopoverPortal';
import { CategoryTagCascaderPopover } from '../common/CategoryTagCascaderPopover';
import { ExpeditionSelect } from '../common/ExpeditionSelect';
import { TimePicker } from '../common/TimePicker';
import {
  buildLedgerEntryKindPatch,
  getLedgerEntryKind,
  isLedgerEntryBindingAllowed,
  type LedgerEntryKind,
} from '../../lib/ledgerRewards';
import { cn } from '../../lib/utils';

const BASE_PX_PER_HOUR = 60;
const MIN_PX_PER_HOUR = 24;
const MAX_PX_PER_HOUR = 360;
const ZOOM_STEP_FACTOR = 1.2;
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
  timePerRoom?: number;
  quickCreateNonce?: number;
  onSelectDayForList: (dayStr: string) => void;
  onViewReport: () => void;
  onNavigateDate?: (direction: -1 | 1) => void;
  onJumpToday?: () => void;
  onPatchEntry: (entryId: string, patch: Partial<LedgerEntry>) => void;
  onSaveBlockEdit?: (
    entryId: string,
    patch: Partial<LedgerEntry>,
    range?: { startMs: number; endMs: number | undefined }
  ) => void;
  onSetEntryKind?: (entryId: string, kind: LedgerEntryKind) => void;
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
    entryKind?: LedgerEntryKind;
  }) => void;
  onDeleteEntry: (entryId: string) => void;
  onDuplicateEntry?: (entryId: string) => void;
  onMergeEntries?: (entryIds: string[]) => void;
  onCreateTag?: (name: string, color: TagColor, categoryId?: string | null) => Tag | null;
  onSplitEntry: (entry: LedgerEntry) => void;
  onResumeEntry?: (entry: {
    event: string;
    categoryId: string | null;
    tagId?: string;
    dungeonId?: string;
  }) => void;
  onClickLiveEntry?: (anchor: HTMLElement) => void;
  onLocateEntryInList?: (dayStr: string, entryId: string) => void;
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

function formatAxisTimeLabel(totalMinutes: number): string {
  const mod = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hour = Math.floor(mod / 60);
  const minute = mod % 60;
  if (minute === 0) return formatHourLabel(hour);
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

interface BlockFormValue {
  event: string;
  startHHMM: string;
  endHHMM: string;
  entryKind: LedgerEntryKind;
  categoryId: string | null;
  tagId?: string;
  dungeonId?: string;
  output: string;
  note: string;
}

const BLOCK_TITLE_CLASS =
  'w-full h-9 bg-slate-950/65 border border-slate-800 rounded-lg px-3 text-[13px] font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition-colors theme-caret';

function computeBlockDurationMinutes(startHHMM: string, endHHMM: string): number | null {
  const start = parseClockInput(startHHMM);
  const end = parseClockInput(endHHMM);
  if (!start || !end) return null;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff <= 0) diff += 1440;
  return diff;
}

interface LedgerBlockFormProps {
  kind: 'edit' | 'create';
  subtitle?: string;
  value: BlockFormValue;
  onChange: (patch: Partial<BlockFormValue>) => void;
  categories: LedgerCategory[];
  tags: Tag[];
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  timePerRoom?: number;
  bindingAllowed: boolean;
  /** The edited entry currently has no end time (still running). */
  liveEndOriginal?: boolean;
  autoCategoryHint?: boolean;
  autoFocusTitle?: boolean;
  submitLabel: string;
  submitDisabled?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  onCreateTag?: (name: string, color: TagColor, categoryId?: string | null) => Tag | null;
  leftActions?: React.ReactNode;
}

/**
 * Shared popover form for "Edit Time Block" and "New Time Block" so both keep
 * identical fields, time pickers, unified Category/Tag cascader, Expedition
 * binding and action layout.
 */
const LedgerBlockForm: React.FC<LedgerBlockFormProps> = ({
  kind,
  subtitle,
  value,
  onChange,
  categories,
  tags,
  dungeons,
  majorDungeons,
  timePerRoom,
  bindingAllowed,
  liveEndOriginal = false,
  autoCategoryHint = false,
  autoFocusTitle = false,
  submitLabel,
  submitDisabled = false,
  onSubmit,
  onClose,
  onCreateTag,
  leftActions,
}) => {
  const [cascaderOpen, setCascaderOpen] = useState(false);
  const catTriggerRef = useRef<HTMLButtonElement>(null);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  const dungeonNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of dungeons) map.set(d.id, d.name);
    for (const m of majorDungeons) map.set(m.id, m.name);
    return map;
  }, [dungeons, majorDungeons]);

  const selectedCategory = value.categoryId ? categoryMap.get(value.categoryId) : undefined;
  const selectedTag = value.tagId ? tagMap.get(value.tagId) : undefined;
  const selectedColorStyle = selectedTag
    ? TAG_COLOR_STYLES[selectedTag.color]
    : selectedCategory
    ? TAG_COLOR_STYLES[selectedCategory.color]
    : null;

  const isLiveEnd = kind === 'edit' && !value.endHHMM;
  const durationMin = isLiveEnd ? null : computeBlockDurationMinutes(value.startHHMM, value.endHHMM);
  const minuteStep: 1 | 5 = kind === 'edit' ? 1 : 5;

  const nudgeEnd = (deltaMinutes: number) => {
    const parsed = parseClockInput(value.endHHMM || value.startHHMM);
    if (!parsed) return;
    const [h, m] = parsed.split(':').map(Number);
    onChange({ endHHMM: minutesToHHMM(h * 60 + m + deltaMinutes) });
  };

  const startLiveEnd = () => {
    const now = new Date();
    let candidate = Math.floor((now.getHours() * 60 + now.getMinutes()) / 5) * 5;
    const parsedStart = parseClockInput(value.startHHMM);
    if (parsedStart) {
      const [sh, sm] = parsedStart.split(':').map(Number);
      const startMin = sh * 60 + sm;
      if (candidate <= startMin) candidate = Math.min(startMin + 15, 23 * 60 + 59);
    }
    onChange({ endHHMM: minutesToHHMM(candidate) });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!submitDisabled) onSubmit();
      }}
      className="w-[324px] sm:w-[356px] max-w-[calc(100vw-16px)] max-h-[calc(100dvh-24px)] overflow-y-auto custom-scrollbar rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-4 space-y-3"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <h3 className="text-[13px] font-bold text-slate-100 tracking-tight truncate">
            {kind === 'edit' ? 'Edit Time Block' : 'New Time Block'}
          </h3>
          {subtitle && (
            <span className="text-[11px] font-medium text-slate-500 truncate">
              · {subtitle}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isLiveEnd ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold ld-emerald tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live
            </span>
          ) : durationMin !== null ? (
            <span className="text-[11px] font-mono font-semibold text-slate-400 tabular-nums">
              {formatMinutesCompact(durationMin)}
            </span>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Activity title */}
      <input
        type="text"
        autoFocus={autoFocusTitle}
        value={value.event}
        onChange={(e) => onChange({ event: e.target.value })}
        placeholder={
          kind === 'edit'
            ? 'Activity title...'
            : 'What did you do? (e.g. Thesis, Reading)...'
        }
        aria-label="Activity title"
        className={BLOCK_TITLE_CLASS}
      />

      {/* Entry Mode: Focus / Rest / Pause */}
      <div className="space-y-1">
        <div
          role="radiogroup"
          aria-label="Entry mode"
          className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-slate-950/70 border border-slate-800"
        >
          {(
            [
              { key: 'focus', label: 'Focus', Icon: Target, activeTone: 'text-indigo-500' },
              { key: 'rest', label: 'Rest', Icon: Coffee, activeTone: 'text-emerald-500' },
              { key: 'pause', label: 'Pause', Icon: Pause, activeTone: 'text-amber-500' },
            ] as const
          ).map(({ key, label, Icon, activeTone }) => {
            const active = value.entryKind === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() =>
                  onChange(
                    key === 'focus'
                      ? { entryKind: key }
                      : { entryKind: key, dungeonId: undefined }
                  )
                }
                className={cn(
                  'h-7 rounded-md inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold transition-all cursor-pointer',
                  active
                    ? 'bg-slate-800 text-slate-100 shadow-xs ring-1 ring-slate-700/80'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                )}
              >
                <Icon
                  size={11.5}
                  className={cn('shrink-0', active ? activeTone : 'text-slate-500')}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        {value.entryKind !== 'focus' && (
          <p className="text-[10.5px] text-slate-500 pl-0.5">
            {value.entryKind === 'rest'
              ? 'Rest · Awake time, excluded from Expedition rewards'
              : 'Pause · Excluded from awake stats and Expedition rewards'}
          </p>
        )}
      </div>

      {/* Unified Start -> End Time Row */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <TimePicker
              value={value.startHHMM}
              minuteStep={minuteStep}
              onChange={(next) => onChange({ startHHMM: next })}
              className="h-9 text-xs font-semibold"
            />
          </div>
          <ArrowRight size={13} className="text-slate-500 shrink-0" />
          <div className="flex-1 min-w-0">
            {isLiveEnd ? (
              <button
                type="button"
                onClick={startLiveEnd}
                className="w-full h-9 flex items-center justify-between gap-1.5 rounded-lg border border-dashed border-slate-700 bg-slate-950/50 px-2.5 text-xs font-medium text-slate-300 hover:border-indigo-500/70 hover:text-slate-100 transition-colors cursor-pointer"
              >
                <span className="truncate">Now</span>
                <span className="text-[10.5px] font-semibold ld-indigo shrink-0">Set end</span>
              </button>
            ) : (
              <TimePicker
                value={value.endHHMM}
                minuteStep={minuteStep}
                onChange={(next) => onChange({ endHHMM: next })}
                className="h-9 text-xs font-semibold"
              />
            )}
          </div>
        </div>
        {!isLiveEnd && (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => nudgeEnd(-15)}
              title="Shorten by 15 minutes"
              className="px-1.5 py-0.5 rounded-md text-[10.5px] font-mono font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer tabular-nums"
            >
              -15m
            </button>
            <button
              type="button"
              onClick={() => nudgeEnd(15)}
              title="Extend by 15 minutes"
              className="px-1.5 py-0.5 rounded-md text-[10.5px] font-mono font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer tabular-nums"
            >
              +15m
            </button>
            {liveEndOriginal && (
              <button
                type="button"
                onClick={() => onChange({ endHHMM: '' })}
                title="Clear end time and keep the block running"
                className="px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold ld-emerald hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                Keep live
              </button>
            )}
          </div>
        )}
      </div>

      {/* Classification & Binding Group */}
      <div className="space-y-2">
        {/* Single-Row Category / Tag Cascader Trigger */}
        <div className="space-y-1">
          <button
            ref={catTriggerRef}
            type="button"
            onClick={() => setCascaderOpen((prev) => !prev)}
            aria-expanded={cascaderOpen}
            className={cn(
              'w-full h-9 flex items-center justify-between gap-2 px-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer',
              cascaderOpen
                ? 'bg-slate-950/80 border-indigo-500 text-slate-100'
                : 'bg-slate-950/65 border-slate-800 text-slate-200 hover:border-slate-700'
            )}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  'w-2 h-2 rounded-full shrink-0',
                  selectedColorStyle?.dot || 'bg-slate-600'
                )}
              />
              {selectedCategory || selectedTag ? (
                <span className="truncate">
                  <span className="font-semibold text-slate-100">
                    {selectedCategory?.name || 'Category'}
                  </span>
                  {selectedTag && (
                    <span className="text-slate-400 font-medium"> · #{selectedTag.name}</span>
                  )}
                </span>
              ) : (
                <span className="text-slate-400 truncate">Category & Tag...</span>
              )}
            </span>
            <span className="flex items-center gap-1 shrink-0">
              {(value.categoryId || value.tagId) && (
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label="Clear category and tag"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChange({ categoryId: null, tagId: undefined });
                  }}
                  className="p-0.5 rounded text-slate-500 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
                >
                  <X size={11.5} />
                </span>
              )}
              <ChevronDown
                size={13}
                className={cn(
                  'text-slate-500 transition-transform',
                  cascaderOpen && 'rotate-180 ld-indigo'
                )}
              />
            </span>
          </button>
          {autoCategoryHint && !value.categoryId && !value.tagId && (
            <p className="text-[10.5px] text-slate-500 pl-0.5">
              Auto-categorized from title if left empty
            </p>
          )}
        </div>

        {/* Expedition Binding Row */}
        {bindingAllowed && (
          <ExpeditionSelect
            dungeons={dungeons}
            majorDungeons={majorDungeons}
            includeCompleted
            selectedId={value.dungeonId}
            clearOptionLabel="Misc / No Expedition"
            timePerRoom={timePerRoom}
            panelWidth={316}
            zIndexClassName="z-[10030]"
            onSelect={(selection) => {
              if (!selection.id) {
                onChange({ dungeonId: undefined });
                return;
              }
              onChange({ dungeonId: selection.id, event: selection.name });
            }}
            renderTrigger={({ open, toggle, triggerRef }) => (
              <button
                ref={triggerRef}
                type="button"
                onClick={toggle}
                aria-expanded={open}
                className={cn(
                  'w-full h-9 flex items-center justify-between gap-2 px-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer',
                  open
                    ? 'bg-slate-950/80 border-indigo-500 text-slate-100'
                    : 'bg-slate-950/65 border-slate-800 text-slate-200 hover:border-slate-700'
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Sword
                    size={12.5}
                    className={cn('shrink-0', value.dungeonId ? 'ld-indigo' : 'text-slate-500')}
                  />
                  <span
                    className={cn(
                      'truncate',
                      value.dungeonId ? 'font-semibold text-slate-100' : 'text-slate-400'
                    )}
                  >
                    {value.dungeonId
                      ? dungeonNameMap.get(value.dungeonId) || 'Bound expedition'
                      : 'Link to Expedition (optional)'}
                  </span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  {value.dungeonId && (
                    <span
                      role="button"
                      tabIndex={-1}
                      aria-label="Unlink expedition"
                      onClick={(e) => {
                        e.stopPropagation();
                        onChange({ dungeonId: undefined });
                      }}
                      className="p-0.5 rounded text-slate-500 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
                    >
                      <X size={11.5} />
                    </span>
                  )}
                  <ChevronDown
                    size={13}
                    className={cn(
                      'text-slate-500 transition-transform',
                      open && 'rotate-180 ld-indigo'
                    )}
                  />
                </span>
              </button>
            )}
          />
        )}
      </div>

      {/* Output + Note */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 h-8.5 px-2.5 rounded-lg bg-slate-950/65 border border-slate-800 focus-within:border-indigo-500 transition-colors">
          <BookOpenCheck size={12.5} className="text-slate-500 shrink-0" />
          <input
            type="text"
            value={value.output}
            onChange={(e) => onChange({ output: e.target.value })}
            placeholder="Output / deliverable (optional)..."
            aria-label="Output"
            className="w-full min-w-0 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none theme-caret"
          />
        </div>
        <div className="flex items-center gap-2 h-8.5 px-2.5 rounded-lg bg-slate-950/65 border border-slate-800 focus-within:border-indigo-500 transition-colors">
          <FileText size={12.5} className="text-slate-500 shrink-0" />
          <input
            type="text"
            value={value.note}
            onChange={(e) => onChange({ note: e.target.value })}
            placeholder="Note / reflection (optional)..."
            aria-label="Note"
            className="w-full min-w-0 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none theme-caret"
          />
        </div>
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-800/80">
        <div className="flex items-center gap-1">{leftActions}</div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitDisabled}
            className="h-8 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {submitLabel}
          </button>
        </div>
      </div>

      {cascaderOpen && (
        <CategoryTagCascaderPopover
          anchorElement={catTriggerRef.current}
          categories={categories}
          tags={tags}
          selectedCategoryId={value.categoryId}
          selectedTagId={value.tagId}
          initialCategoryId={value.categoryId}
          onSelect={({ categoryId, tagId }) => onChange({ categoryId, tagId })}
          onCreateTag={onCreateTag}
          onRequestClose={() => setCascaderOpen(false)}
          preferPlacement="below"
          zIndexClassName="z-[10030]"
        />
      )}
    </form>
  );
};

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
  timePerRoom,
  quickCreateNonce = 0,
  onSelectDayForList,
  onViewReport,
  onNavigateDate,
  onJumpToday,
  onPatchEntry,
  onSaveBlockEdit,
  onSetEntryKind,
  onResizeEntry,
  onMoveEntry,
  onCreateInterval,
  onDeleteEntry,
  onDuplicateEntry,
  onMergeEntries,
  onCreateTag,
  onSplitEntry,
  onResumeEntry,
  onClickLiveEntry,
  onLocateEntryInList,
}) => {
  const [pxPerHour, setPxPerHour] = useState<number>(BASE_PX_PER_HOUR);
  const pxPerHourRef = useRef<number>(pxPerHour);
  pxPerHourRef.current = pxPerHour;
  const pendingZoomAnchorRef = useRef<{
    timeHours: number;
    pointerOffsetY: number;
    contentRatioX: number;
    pointerOffsetX: number;
  } | null>(null);
  const gridHeight = pxPerHour * 24;
  const horizontalScale = Math.max(
    1,
    Math.min(4, pxPerHour / BASE_PX_PER_HOUR)
  );
  const snapStepMin = pxPerHour >= 180 ? 1 : 5;
  const axisTickStepMin = pxPerHour >= 240 ? 15 : pxPerHour >= 96 ? 30 : 60;
  const minorGridStepMin = pxPerHour >= 300 ? 5 : pxPerHour >= 150 ? 15 : null;

  const configuredSettlementHour = getSettlementDayStartHour(timeSettings);
  const nightOwlHour = configuredSettlementHour > 0 ? configuredSettlementHour : 4;
  const [useNightOwlAxis, setUseNightOwlAxis] = useState<boolean>(configuredSettlementHour > 0);
  const prevConfiguredHourRef = useRef(configuredSettlementHour);
  useEffect(() => {
    if (prevConfiguredHourRef.current !== configuredSettlementHour) {
      prevConfiguredHourRef.current = configuredSettlementHour;
      setUseNightOwlAxis(configuredSettlementHour > 0);
    }
  }, [configuredSettlementHour]);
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
  const [editForm, setEditForm] = useState<BlockFormValue | null>(null);

  // Drag states
  const [resizeDraft, setResizeDraft] = useState<ResizeDraft | null>(null);
  const [moveDraft, setMoveDraft] = useState<MoveDraft | null>(null);
  const justDraggedRef = useRef(false);

  // Empty-slot drag-create, gap fill hover & right-click context menu
  const [slotDrag, setSlotDrag] = useState<SlotDragDraft | null>(null);
  const [createDraft, setCreateDraft] = useState<CreateDraftModalState | null>(null);
  const [createForm, setCreateForm] = useState<BlockFormValue | null>(null);
  const [hoveredGap, setHoveredGap] = useState<{
    dayStr: string;
    dayStartMs: number;
    startMin: number;
    endMin: number;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    block: PositionedCalendarBlock;
    colDayStr: string;
    x: number;
    y: number;
  } | null>(null);
  const ghostSlotRef = useRef<HTMLDivElement | null>(null);
  const columnsContainerRef = useRef<HTMLDivElement | null>(null);
  const columnElMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const sectionRef = useRef<HTMLElement | null>(null);
  const horizontalScrollRef = useRef<HTMLDivElement | null>(null);
  const gridContentRef = useRef<HTMLDivElement | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hasAutoScrolledRef = useRef(false);

  const requestTimelineZoom = useCallback(
    (nextPxPerHour: number, anchorClientX?: number, anchorClientY?: number) => {
      const currentPxPerHour = pxPerHourRef.current;
      const clamped = Math.max(
        MIN_PX_PER_HOUR,
        Math.min(MAX_PX_PER_HOUR, Math.round(nextPxPerHour * 10) / 10)
      );
      if (Math.abs(clamped - currentPxPerHour) < 0.05) return;

      const vEl = scrollContainerRef.current;
      let timeHours = 12;
      let pointerOffsetY = 0;
      if (vEl) {
        const rect = vEl.getBoundingClientRect();
        const overBody =
          anchorClientY !== undefined &&
          anchorClientY >= rect.top &&
          anchorClientY <= rect.bottom;
        const rawOffsetY = overBody ? (anchorClientY as number) - rect.top : rect.height / 2;
        pointerOffsetY = Math.max(0, Math.min(rect.height, rawOffsetY));
        timeHours = (vEl.scrollTop + pointerOffsetY) / currentPxPerHour;
      }

      const hEl = horizontalScrollRef.current;
      const gridEl = gridContentRef.current;
      let contentRatioX = 0.5;
      let pointerOffsetX = 0;
      if (hEl && gridEl) {
        const hRect = hEl.getBoundingClientRect();
        const overBody =
          anchorClientX !== undefined &&
          anchorClientX >= hRect.left &&
          anchorClientX <= hRect.right;
        const rawOffsetX = overBody ? (anchorClientX as number) - hRect.left : hRect.width / 2;
        pointerOffsetX = Math.max(0, Math.min(hRect.width, rawOffsetX));
        const contentWidth = Math.max(1, gridEl.offsetWidth);
        contentRatioX = Math.max(
          0,
          Math.min(1, (hEl.scrollLeft + pointerOffsetX) / contentWidth)
        );
      }

      pxPerHourRef.current = clamped;
      pendingZoomAnchorRef.current = {
        timeHours,
        pointerOffsetY,
        contentRatioX,
        pointerOffsetX,
      };
      setPxPerHour(clamped);
    },
    []
  );

  useLayoutEffect(() => {
    const anchor = pendingZoomAnchorRef.current;
    if (!anchor) return;
    pendingZoomAnchorRef.current = null;
    const vEl = scrollContainerRef.current;
    if (vEl) {
      vEl.scrollTop = Math.max(0, anchor.timeHours * pxPerHour - anchor.pointerOffsetY);
    }
    const hEl = horizontalScrollRef.current;
    const gridEl = gridContentRef.current;
    if (hEl && gridEl) {
      const nextWidth = Math.max(1, gridEl.offsetWidth);
      hEl.scrollLeft = Math.max(0, anchor.contentRatioX * nextWidth - anchor.pointerOffsetX);
    }
  }, [pxPerHour]);

  // Ctrl/Cmd + wheel zooms the timeline around the pointer instead of browser zoom.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const onWheel = (ev: WheelEvent) => {
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      if (!ev.deltaY) return;
      const unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1;
      const normalized = Math.max(-240, Math.min(240, ev.deltaY * unit));
      const factor = Math.exp(-normalized * 0.0018);
      requestTimelineZoom(pxPerHourRef.current * factor, ev.clientX, ev.clientY);
    };
    section.addEventListener('wheel', onWheel, { passive: false });
    return () => section.removeEventListener('wheel', onWheel);
  }, [requestTimelineZoom]);

  const liveTimerSignature = useMemo(
    () =>
      entries
        .filter((e) => isLiveTimerLedgerEntry(e))
        .map((e) => `${e.id}:${e.startedAt}:${e.endedAt || ''}`)
        .join('|'),
    [entries]
  );

  useEffect(() => {
    if (liveTimerSignature) {
      setNowMs(Date.now());
    }
    const intervalMs = liveTimerSignature ? 10_000 : 30_000;
    const id = window.setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [liveTimerSignature]);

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
        if (contextMenu) setContextMenu(null);
        else if (selectedBlock) setSelectedBlock(null);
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
  }, [contextMenu, createDraft, filterCatKey, onJumpToday, onNavigateDate, selectedBlock]);

  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived).sort((a, b) => a.order - b.order),
    [categories]
  );
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const dungeonNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of dungeons) map.set(d.id, d.name);
    for (const m of majorDungeons) map.set(m.id, m.name);
    return map;
  }, [dungeons, majorDungeons]);

  // Pre-filter full history down to entries overlapping the visible 1d/3d/7d window
  const windowEntries = useMemo(() => {
    const pinned = new Set<string>();
    if (resizeDraft?.entryId) pinned.add(resizeDraft.entryId);
    if (moveDraft?.entryId) pinned.add(moveDraft.entryId);
    if (selectedBlock?.entryId) pinned.add(selectedBlock.entryId);
    return filterEntriesForCalendarWindow(
      entries,
      days,
      axisStartHour,
      todayStr,
      pinned.size > 0 ? pinned : undefined
    );
  }, [entries, days, axisStartHour, todayStr, resizeDraft?.entryId, moveDraft?.entryId, selectedBlock?.entryId]);

  // Apply live resize or move preview into windowed entries only while dragging
  const effectiveEntries = useMemo(() => {
    if (resizeDraft && resizeDraft.moved) {
      return windowEntries.map((e) =>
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
      return windowEntries.map((e) =>
        e.id === moveDraft.entryId
          ? {
              ...e,
              startedAt: new Date(moveDraft.previewStartMs).toISOString(),
              endedAt: new Date(moveDraft.previewEndMs).toISOString(),
            }
          : e
      );
    }
    return windowEntries;
  }, [windowEntries, moveDraft, resizeDraft]);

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
    setCreateForm(null);
    const boundName = block.entry.dungeonId
      ? dungeonNameMap.get(block.entry.dungeonId)
      : undefined;
    setSelectedBlock({ entryId: block.entry.id, anchor });
    setEditForm({
      event: boundName || block.entry.event,
      startHHMM: formatIsoToHHMM(block.entry.startedAt),
      endHHMM: block.entry.endedAt ? formatIsoToHHMM(block.entry.endedAt) : '',
      entryKind: getLedgerEntryKind(block.entry),
      categoryId: block.entry.categoryId ?? null,
      tagId: block.entry.tagId,
      dungeonId: block.entry.dungeonId,
      output: block.entry.output || '',
      note: block.entry.note || '',
    });
  };

  // Global pointer listeners for drag-resize
  useEffect(() => {
    if (!resizeDraft) return;

    const handleMove = (ev: PointerEvent) => {
      const deltaY = ev.clientY - resizeDraft.startClientY;
      if (Math.abs(deltaY) < 4 && !resizeDraft.moved) return;
      const deltaMin =
        Math.round((deltaY / pxPerHour) * 60 / snapStepMin) * snapStepMin;
      const deltaMs = deltaMin * 60_000;

      if (resizeDraft.edge === 'top') {
        const nextStart = Math.min(
          resizeDraft.origEndMs - snapStepMin * 60_000,
          resizeDraft.origStartMs + deltaMs
        );
        setResizeDraft((prev) =>
          prev ? { ...prev, previewStartMs: nextStart, moved: true } : null
        );
      } else {
        const nextEnd = Math.max(
          resizeDraft.origStartMs + snapStepMin * 60_000,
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
  }, [entries, onResizeEntry, pxPerHour, resizeDraft, snapStepMin]);

  // Global pointer listeners for drag-to-move entire block (vertical + cross-day)
  useEffect(() => {
    if (!moveDraft) return;

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - moveDraft.startClientX;
      const dy = ev.clientY - moveDraft.startClientY;
      if (!moveDraft.moved && Math.hypot(dx, dy) < 6) return;

      const deltaMin =
        Math.round((dy / pxPerHour) * 60 / snapStepMin) * snapStepMin;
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
  }, [columns.length, moveDraft, onMoveEntry, pxPerHour, snapStepMin]);

  const openCreateDraftForSpan = useCallback(
    (
      dayStr: string,
      dayStartMs: number,
      startMin: number,
      endMin: number,
      anchorEl: HTMLElement
    ) => {
      const clampedStart = Math.max(0, Math.min(23 * 60 + 55, Math.round(startMin)));
      const clampedEnd = Math.max(clampedStart + 5, Math.min(24 * 60, Math.round(endMin)));
      const startClockMin = axisStartHour * 60 + clampedStart;
      const endClockMin = axisStartHour * 60 + clampedEnd;

      setContextMenu(null);
      setSelectedBlock(null);
      setEditForm(null);
      setHoverCard(null);
      setHoveredGap(null);
      setCreateForm({
        event: '',
        startHHMM: minutesToHHMM(startClockMin),
        endHHMM: minutesToHHMM(endClockMin),
        entryKind: 'focus',
        categoryId: null,
        tagId: undefined,
        dungeonId: undefined,
        output: '',
        note: '',
      });
      setCreateDraft({
        dayStr,
        dayStartMs,
        startMin: clampedStart,
        endMin: clampedEnd,
        anchorEl,
      });
    },
    [axisStartHour]
  );

  // Press 'N' in Calendar view to open New Time Block at current / nearest open slot
  const prevQuickCreateNonceRef = useRef(quickCreateNonce);
  useEffect(() => {
    if (quickCreateNonce === prevQuickCreateNonceRef.current) return;
    prevQuickCreateNonceRef.current = quickCreateNonce;
    if (columns.length === 0) return;

    const targetCol = columns.find((c) => c.isToday) || columns[columns.length - 1];
    const colEl = columnElMapRef.current.get(targetCol.dayStr) || columnsContainerRef.current;
    if (!colEl) return;

    const nowOffsetMin =
      nowMs >= targetCol.dayStartMs && nowMs < targetCol.dayStartMs + 24 * 60 * 60_000
        ? Math.round((nowMs - targetCol.dayStartMs) / 60_000)
        : 9 * 60;

    const gap = findCalendarGapAtMinute(targetCol.blocks, nowOffsetMin, {
      snapStepMin,
      fallbackDurationMin: 30,
    });
    const startMin = gap ? gap.startMin : snapMinutes(nowOffsetMin, snapStepMin);
    const endMin = gap
      ? gap.boundedBoth && gap.endMin - gap.startMin <= 180
        ? gap.endMin
        : Math.min(gap.endMin, gap.startMin + 30)
      : Math.min(1440, startMin + 30);

    if (scrollContainerRef.current) {
      const targetTop = Math.max(0, (startMin / 60 - 2) * pxPerHour);
      scrollContainerRef.current.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
    openCreateDraftForSpan(targetCol.dayStr, targetCol.dayStartMs, startMin, endMin, colEl);
  }, [columns, nowMs, openCreateDraftForSpan, pxPerHour, quickCreateNonce, snapStepMin]);

  // Global pointer listeners for drag-create on empty column
  useEffect(() => {
    if (!slotDrag) return;

    const handleMove = (ev: PointerEvent) => {
      const rect = slotDrag.columnEl.getBoundingClientRect();
      const relY = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
      const snapped = snapMinutes((relY / pxPerHour) * 60, snapStepMin);
      setSlotDrag((prev) => (prev ? { ...prev, currentMin: snapped } : null));
    };

    const handleUp = () => {
      const rawStart = Math.min(slotDrag.anchorMin, slotDrag.currentMin);
      const rawEnd = Math.max(slotDrag.anchorMin, slotDrag.currentMin);
      const startMin = Math.min(23 * 60 + 45, rawStart);
      const endMin = rawEnd - startMin < 10 ? Math.min(24 * 60, startMin + 30) : rawEnd;

      const anchor = ghostSlotRef.current || slotDrag.columnEl;
      openCreateDraftForSpan(slotDrag.dayStr, slotDrag.dayStartMs, startMin, endMin, anchor);
      setSlotDrag(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [openCreateDraftForSpan, pxPerHour, slotDrag, snapStepMin]);

  const handleSaveBlockEdits = () => {
    if (!activeEditEntry || !editForm) return;
    const trimmedEvent = editForm.event.trim() || activeEditEntry.event;
    const kindPatch = buildLedgerEntryKindPatch(activeEditEntry, editForm.entryKind);
    const patch: Partial<LedgerEntry> = {
      event: trimmedEvent,
      categoryId: editForm.categoryId,
      tagId: editForm.tagId,
      dungeonId: editForm.entryKind === 'focus' ? editForm.dungeonId : undefined,
      output: editForm.output.trim() || undefined,
      note: editForm.note.trim() || undefined,
      ...kindPatch,
    };

    const parsedStart = parseClockInput(editForm.startHHMM);
    const parsedEnd = editForm.endHHMM.trim() ? parseClockInput(editForm.endHHMM) : null;

    if (parsedStart) {
      const origStart = new Date(activeEditEntry.startedAt);
      const anchorDate = new Date(
        origStart.getFullYear(),
        origStart.getMonth(),
        origStart.getDate(),
        axisStartHour,
        0,
        0,
        0
      );
      if (origStart.getHours() < axisStartHour) {
        anchorDate.setDate(anchorDate.getDate() - 1);
      }
      const colDayStartMs = anchorDate.getTime();

      const [sh, sm] = parsedStart.split(':').map(Number);
      const relStartMin = ((sh - axisStartHour + 24) % 24) * 60 + sm;
      const nextStartMs = colDayStartMs + relStartMin * 60_000;

      let nextEndMs: number | undefined = activeEditEntry.endedAt
        ? new Date(activeEditEntry.endedAt).getTime()
        : undefined;

      if (parsedEnd) {
        const [eh, em] = parsedEnd.split(':').map(Number);
        const relEndMin = ((eh - axisStartHour + 24) % 24) * 60 + em;
        let candidateEndMs = colDayStartMs + relEndMin * 60_000;
        if (candidateEndMs <= nextStartMs) {
          candidateEndMs += 24 * 60 * 60_000;
        }
        nextEndMs = candidateEndMs;
      } else if (nextEndMs !== undefined && nextEndMs <= nextStartMs) {
        nextEndMs = nextStartMs + 15 * 60_000;
      }

      if (onSaveBlockEdit) {
        onSaveBlockEdit(activeEditEntry.id, patch, { startMs: nextStartMs, endMs: nextEndMs });
      } else {
        onPatchEntry(activeEditEntry.id, patch);
        onResizeEntry(activeEditEntry.id, nextStartMs, nextEndMs);
      }
    } else if (onSaveBlockEdit) {
      onSaveBlockEdit(activeEditEntry.id, patch);
    } else {
      onPatchEntry(activeEditEntry.id, patch);
    }
    setSelectedBlock(null);
    setEditForm(null);
  };

  const handleConfirmCreateBlock = () => {
    if (!createDraft || !createForm) return;
    const boundName = createForm.dungeonId
      ? dungeonNameMap.get(createForm.dungeonId)
      : undefined;
    const eventText = createForm.event.trim() || boundName || '';
    if (!eventText) return;

    const parsedStart = parseClockInput(createForm.startHHMM);
    const parsedEnd = parseClockInput(createForm.endHHMM);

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

    let resolvedCatId = createForm.categoryId;
    let resolvedTagId = createForm.tagId;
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
      dungeonId: createForm.entryKind === 'focus' ? createForm.dungeonId : undefined,
      output: createForm.output.trim() || undefined,
      note: createForm.note.trim() || undefined,
      entryKind: createForm.entryKind,
    });
    setCreateDraft(null);
    setCreateForm(null);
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
      let startMin = createDraft.startMin;
      let endMin = createDraft.endMin;
      const parsedStart = createForm ? parseClockInput(createForm.startHHMM) : null;
      const parsedEnd = createForm ? parseClockInput(createForm.endHHMM) : null;
      if (parsedStart) {
        const [sh, sm] = parsedStart.split(':').map(Number);
        startMin = ((sh - axisStartHour + 24) % 24) * 60 + sm;
      }
      if (parsedEnd) {
        const [eh, em] = parsedEnd.split(':').map(Number);
        let relEnd = ((eh - axisStartHour + 24) % 24) * 60 + em;
        if (relEnd <= startMin) relEnd += 1440;
        endMin = Math.min(1440, relEnd);
      }
      return {
        dayStr: createDraft.dayStr,
        startMin,
        endMin: Math.max(startMin + 15, endMin),
      };
    }
    return null;
  }, [axisStartHour, createDraft, createForm, slotDrag]);

  const axisTicks = useMemo(() => {
    const ticks: Array<{
      offsetMin: number;
      isHour: boolean;
      isMidnightSeam: boolean;
      label: string;
    }> = [];
    for (let offsetMin = axisTickStepMin; offsetMin < 1440; offsetMin += axisTickStepMin) {
      const clockMin = (axisStartHour * 60 + offsetMin) % 1440;
      const isHour = clockMin % 60 === 0;
      const isMidnightSeam = axisStartHour > 0 && clockMin === 0;
      ticks.push({
        offsetMin,
        isHour,
        isMidnightSeam,
        label: isMidnightSeam ? '00:00 +1' : formatAxisTimeLabel(clockMin),
      });
    }
    return ticks;
  }, [axisStartHour, axisTickStepMin]);

  const calendarBaseMinWidth =
    rangeMode === '7d' ? 1360 : rangeMode === '3d' ? 840 : 460;
  const minorGridPeriodPx = minorGridStepMin ? (minorGridStepMin / 60) * pxPerHour : 0;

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
      <section
        ref={sectionRef}
        className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden select-none shadow-sm"
      >
        <div
          ref={horizontalScrollRef}
          className="overflow-x-auto overflow-y-hidden custom-scrollbar"
        >
          <div
            ref={gridContentRef}
            style={{
              width: `${horizontalScale * 100}%`,
              minWidth: `${calendarBaseMinWidth * horizontalScale}px`,
            }}
          >
            {/* Sticky Day Columns Header + Zoom & Night-Owl Controls */}
            <div className="flex border-b border-slate-800 bg-slate-950/50">
              {/* Left Control Gutter: Zoom + Night-Owl Toggle */}
              <div className="w-[74px] sm:w-[82px] shrink-0 flex items-center justify-center gap-0.5 px-1 py-2.5 border-r border-slate-800/80">
                <button
                  type="button"
                  onClick={() => requestTimelineZoom(pxPerHourRef.current / ZOOM_STEP_FACTOR)}
                  disabled={pxPerHour <= MIN_PX_PER_HOUR + 0.05}
                  className="w-5 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 disabled:opacity-30 transition-colors cursor-pointer"
                  title={`Zoom out timeline (${Math.round((pxPerHour / BASE_PX_PER_HOUR) * 100)}%) · Ctrl + Wheel`}
                  aria-label="Zoom out timeline"
                >
                  <Minus size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => requestTimelineZoom(pxPerHourRef.current * ZOOM_STEP_FACTOR)}
                  disabled={pxPerHour >= MAX_PX_PER_HOUR - 0.05}
                  className="w-5 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 disabled:opacity-30 transition-colors cursor-pointer"
                  title={`Zoom in timeline (${Math.round((pxPerHour / BASE_PX_PER_HOUR) * 100)}%) · Ctrl + Wheel`}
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
                  {axisTicks.map((tick) => (
                    <div
                      key={tick.offsetMin}
                      style={{ top: `${(tick.offsetMin / 60) * pxPerHour}px` }}
                      className="absolute inset-x-0 pr-2 flex items-start justify-end pointer-events-none"
                    >
                      <span
                        className={cn(
                          '-translate-y-1/2 font-mono tabular-nums whitespace-nowrap',
                          tick.isMidnightSeam
                            ? 'text-[10px] font-extrabold ld-indigo'
                            : tick.isHour
                            ? 'text-[10px] font-semibold text-slate-500'
                            : 'text-[9px] font-medium text-slate-600'
                        )}
                      >
                        {tick.label}
                      </span>
                    </div>
                  ))}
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
                        ref={(el) => {
                          if (el) columnElMapRef.current.set(col.dayStr, el);
                          else columnElMapRef.current.delete(col.dayStr);
                        }}
                        onPointerMove={(ev) => {
                          if (isDraggingAny || selectedBlock || createDraft || contextMenu) {
                            if (hoveredGap) setHoveredGap(null);
                            return;
                          }
                          const target = ev.target as HTMLElement;
                          if (target.closest('[data-cal-block="true"]')) {
                            if (hoveredGap) setHoveredGap(null);
                            return;
                          }
                          if (target.closest('[data-cal-gap-fill="true"]')) return;
                          const rect = ev.currentTarget.getBoundingClientRect();
                          const relY = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
                          const hoverMin = (relY / pxPerHour) * 60;
                          const gap = findCalendarGapAtMinute(col.blocks, hoverMin, {
                            snapStepMin,
                          });
                          if (
                            gap &&
                            gap.boundedBoth &&
                            gap.endMin - gap.startMin >= 5 &&
                            gap.endMin - gap.startMin <= 480 &&
                            ((gap.endMin - gap.startMin) / 60) * pxPerHour >= 22
                          ) {
                            setHoveredGap((prev) =>
                              prev &&
                              prev.dayStr === col.dayStr &&
                              prev.startMin === gap.startMin &&
                              prev.endMin === gap.endMin
                                ? prev
                                : {
                                    dayStr: col.dayStr,
                                    dayStartMs: col.dayStartMs,
                                    startMin: gap.startMin,
                                    endMin: gap.endMin,
                                  }
                            );
                          } else if (hoveredGap) {
                            setHoveredGap(null);
                          }
                        }}
                        onPointerLeave={() => {
                          setHoveredGap((cur) => (cur?.dayStr === col.dayStr ? null : cur));
                        }}
                        onPointerDown={(ev) => {
                          if (ev.button !== 0) return;
                          const target = ev.target as HTMLElement;
                          if (
                            target.closest('[data-cal-block="true"]') ||
                            target.closest('[data-cal-gap-fill="true"]')
                          ) {
                            return;
                          }
                          const colEl = ev.currentTarget;
                          const rect = colEl.getBoundingClientRect();
                          const relY = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
                          const snapped = snapMinutes((relY / pxPerHour) * 60, snapStepMin);
                          setContextMenu(null);
                          setSelectedBlock(null);
                          setCreateDraft(null);
                          setHoverCard(null);
                          setHoveredGap(null);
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
                        {minorGridStepMin && minorGridPeriodPx > 1 && (
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${minorGridPeriodPx - 1}px, rgba(148,163,184,0.12) ${minorGridPeriodPx - 1}px, rgba(148,163,184,0.12) ${minorGridPeriodPx}px)`,
                            }}
                          />
                        )}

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

                        {/* Bounded Empty-Gap Quick Fill Preview */}
                        {hoveredGap &&
                          hoveredGap.dayStr === col.dayStr &&
                          !activeGhostRange &&
                          !isDraggingAny &&
                          !selectedBlock &&
                          !contextMenu && (
                            <div
                              style={{
                                top: `${(hoveredGap.startMin / 60) * pxPerHour}px`,
                                height: `${((hoveredGap.endMin - hoveredGap.startMin) / 60) * pxPerHour}px`,
                              }}
                              className="absolute left-1 right-1 z-[15] rounded-lg border border-dashed border-indigo-500/40 bg-indigo-500/[0.04] pointer-events-none flex items-center justify-center"
                            >
                              <button
                                type="button"
                                data-cal-gap-fill="true"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  openCreateDraftForSpan(
                                    hoveredGap.dayStr,
                                    hoveredGap.dayStartMs,
                                    hoveredGap.startMin,
                                    hoveredGap.endMin,
                                    ev.currentTarget
                                  );
                                }}
                                className="pointer-events-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900/95 hover:bg-indigo-600/15 border border-indigo-500/45 text-[10px] font-semibold ld-indigo shadow-sm transition-colors cursor-pointer tabular-nums"
                                title={`Fill exact gap ${minutesToHHMM(axisStartHour * 60 + hoveredGap.startMin)}–${minutesToHHMM(axisStartHour * 60 + hoveredGap.endMin)}`}
                              >
                                <Plus size={10} className="shrink-0" />
                                <span>
                                  Fill gap · {formatMinutesCompact(hoveredGap.endMin - hoveredGap.startMin)}
                                </span>
                              </button>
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
                          const blockKind = getLedgerEntryKind(block.entry);
                          const isLiveTimer = isLiveTimerLedgerEntry(block.entry);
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
                                if (ev.button !== 0 || block.isLive || isLiveTimer) return;
                                const target = ev.target as HTMLElement;
                                if (target.closest('[data-cal-action="true"]')) return;
                                const sMs = new Date(block.entry.startedAt).getTime();
                                const eMs = block.entry.endedAt
                                  ? new Date(block.entry.endedAt).getTime()
                                  : nowMs;
                                setHoverCard(null);
                                setContextMenu(null);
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
                                setContextMenu(null);
                                if (isLiveTimer) {
                                  onClickLiveEntry?.(ev.currentTarget);
                                  return;
                                }
                                openBlockPopover(block, ev.currentTarget);
                              }}
                              onContextMenu={(ev) => {
                                ev.preventDefault();
                                ev.stopPropagation();
                                if (isLiveTimer) {
                                  onClickLiveEntry?.(ev.currentTarget);
                                  return;
                                }
                                setHoverCard(null);
                                setHoveredGap(null);
                                setSelectedBlock(null);
                                setEditForm(null);
                                setCreateDraft(null);
                                setContextMenu({
                                  block,
                                  colDayStr: col.dayStr,
                                  x: ev.clientX,
                                  y: ev.clientY,
                                });
                              }}
                              onMouseEnter={(ev) => {
                                if (isDraggingAny || selectedBlock || createDraft || contextMenu) return;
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
                                'group absolute z-10 border text-white-pure overflow-hidden transition-[opacity,filter,box-shadow] shadow-xs',
                                isLiveTimer
                                  ? 'cursor-default border-dashed ring-1 ring-white/55'
                                  : 'cursor-grab active:cursor-grabbing',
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
                              {!block.continuesBefore && !isLiveTimer && (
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

                              {/* Live Timer Badge */}
                              {isLiveTimer && !isUltraCompact && (
                                <span className="absolute top-1 right-1 z-20 px-1.5 py-0.5 rounded bg-black/35 text-[8.5px] font-bold uppercase tracking-wider leading-none pointer-events-none">
                                  {block.isLive ? 'Live' : 'Pending'}
                                </span>
                              )}

                              {/* 1-Click Quick Resume Button on Hover (for blocks >= 32px) */}
                              {onResumeEntry && !isUltraCompact && !isActiveDrag && !isLiveTimer && (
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
                                    {blockKind === 'pause' && (
                                      <Pause size={9} className="shrink-0 opacity-90" />
                                    )}
                                    {blockKind === 'rest' && (
                                      <Coffee size={9} className="shrink-0 opacity-90" />
                                    )}
                                    {dungeonName && blockKind === 'focus' && (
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
                                      {blockKind === 'pause' && (
                                        <Pause size={10} className="shrink-0 opacity-90" />
                                      )}
                                      {blockKind === 'rest' && (
                                        <Coffee size={10} className="shrink-0 opacity-90" />
                                      )}
                                      {dungeonName && blockKind === 'focus' && (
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
                                        {blockKind === 'pause' && (
                                          <Pause size={10} className="shrink-0 opacity-90" />
                                        )}
                                        {blockKind === 'rest' && (
                                          <Coffee size={10} className="shrink-0 opacity-90" />
                                        )}
                                        {dungeonName && blockKind === 'focus' && (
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
                                          {block.entry.output && <BookOpenCheck size={10} />}
                                          {tag && <TagIcon size={10} />}
                                        </span>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>

                              {/* Bottom Resize Handle */}
                              {!block.continuesAfter && !block.isLive && !isLiveTimer && (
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
        !contextMenu &&
        createPortal(
          (() => {
            const { block, rect } = hoverCard;
            const cat = block.entry.categoryId ? catMap.get(block.entry.categoryId) : undefined;
            const tag = block.entry.tagId ? tagMap.get(block.entry.tagId) : undefined;
            const tone = getCalendarTone(cat?.color);
            const dungeonName = block.entry.dungeonId
              ? dungeonNameMap.get(block.entry.dungeonId)
              : undefined;
            const hoverKind = getLedgerEntryKind(block.entry);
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
                      {dungeonName && hoverKind === 'focus' && (
                        <Sword size={11} className="text-indigo-500 shrink-0" />
                      )}
                      {hoverKind === 'rest' && (
                        <Coffee size={11} className="text-emerald-500 shrink-0" />
                      )}
                      {hoverKind === 'pause' && (
                        <Pause size={11} className="text-amber-500 shrink-0" />
                      )}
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
                  {hoverKind !== 'focus' && (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-semibold',
                        hoverKind === 'rest'
                          ? 'bg-emerald-500/15 ld-emerald'
                          : 'bg-amber-500/15 text-amber-500'
                      )}
                    >
                      {hoverKind === 'rest' ? <Coffee size={9.5} /> : <Pause size={9.5} />}
                      {hoverKind === 'rest' ? 'Rest' : 'Pause'}
                    </span>
                  )}
                </div>

                {block.entry.output && (
                  <div className="flex items-center gap-1 text-[10.5px] ld-indigo font-medium truncate">
                    <BookOpenCheck size={10} className="shrink-0" />
                    <span className="truncate">{block.entry.output}</span>
                  </div>
                )}
              </div>
            );
          })(),
          document.body
        )}

      {/* Block Right-Click Context Menu */}
      {contextMenu &&
        (() => {
          const { block, colDayStr, x, y } = contextMenu;
          const col = columns.find((c) => c.dayStr === colDayStr);
          const adjacent = col
            ? findAdjacentCalendarBlocks(col.blocks, block.entry.id, 15)
            : { prev: null, next: null };
          const dungeonName = block.entry.dungeonId
            ? dungeonNameMap.get(block.entry.dungeonId)
            : undefined;
          const displayEvent = dungeonName || block.entry.event;
          const prevLabel = adjacent.prev
            ? (adjacent.prev.entry.dungeonId && dungeonNameMap.get(adjacent.prev.entry.dungeonId)) ||
              adjacent.prev.entry.event
            : '';
          const nextLabel = adjacent.next
            ? (adjacent.next.entry.dungeonId && dungeonNameMap.get(adjacent.next.entry.dungeonId)) ||
              adjacent.next.entry.event
            : '';

          const ctxKind = getLedgerEntryKind(block.entry);
          const applyCtxKind = (nextKind: LedgerEntryKind) => {
            if (nextKind !== ctxKind) {
              if (onSetEntryKind) {
                onSetEntryKind(block.entry.id, nextKind);
              } else {
                onPatchEntry(block.entry.id, buildLedgerEntryKindPatch(block.entry, nextKind));
              }
            }
            setContextMenu(null);
          };

          return (
            <PopoverPortal
              anchorPoint={{ x, y }}
              onRequestClose={() => setContextMenu(null)}
              preferPlacement="below"
              showArrow={false}
              zIndexClassName="z-[10040]"
            >
              <div className="w-56 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden py-1">
                <div className="px-3 py-2 border-b border-slate-800/80">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {displayEvent}
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 tabular-nums mt-0.5">
                    {formatIsoToHHMM(block.entry.startedAt)}–
                    {block.entry.endedAt ? formatIsoToHHMM(block.entry.endedAt) : 'now'} ·{' '}
                    {formatMinutesCompact(block.totalEntryMin)}
                  </div>
                </div>

                {/* Quick Mode Switcher: Focus / Rest / Pause */}
                <div className="px-2 py-1.5 border-b border-slate-800/80">
                  <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-slate-950/70 border border-slate-800">
                    {(
                      [
                        { key: 'focus', label: 'Focus', Icon: Target, tone: 'text-indigo-500' },
                        { key: 'rest', label: 'Rest', Icon: Coffee, tone: 'text-emerald-500' },
                        { key: 'pause', label: 'Pause', Icon: Pause, tone: 'text-amber-500' },
                      ] as const
                    ).map(({ key, label, Icon, tone }) => {
                      const active = ctxKind === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => applyCtxKind(key)}
                          className={cn(
                            'h-6 rounded-md inline-flex items-center justify-center gap-1 text-[10.5px] font-semibold transition-colors cursor-pointer',
                            active
                              ? 'bg-slate-800 text-slate-100 ring-1 ring-slate-700/80'
                              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                          )}
                        >
                          <Icon size={10.5} className={active ? tone : 'text-slate-500'} />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-1 space-y-0.5">
                  {onResumeEntry && (
                    <button
                      type="button"
                      onClick={() => {
                        onResumeEntry({
                          event: displayEvent,
                          categoryId: block.entry.categoryId,
                          tagId: block.entry.tagId,
                          dungeonId: block.entry.dungeonId,
                        });
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-slate-100 transition-colors cursor-pointer"
                    >
                      <Play size={13} className="text-indigo-500 shrink-0" />
                      <span>Continue in Stopwatch</span>
                    </button>
                  )}

                  {onLocateEntryInList && (
                    <button
                      type="button"
                      onClick={() => {
                        onLocateEntryInList(block.entry.settlementDate, block.entry.id);
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-slate-100 transition-colors cursor-pointer"
                    >
                      <List size={13} className="text-slate-400 shrink-0" />
                      <span>Locate in List</span>
                    </button>
                  )}

                  {onDuplicateEntry && (
                    <button
                      type="button"
                      onClick={() => {
                        onDuplicateEntry(block.entry.id);
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-slate-100 transition-colors cursor-pointer"
                    >
                      <Copy size={13} className="text-slate-400 shrink-0" />
                      <span>Duplicate after</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onSplitEntry(block.entry);
                      setContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-slate-100 transition-colors cursor-pointer"
                  >
                    <Scissors size={13} className="text-amber-500 shrink-0" />
                    <span>Split interval</span>
                  </button>

                  {onMergeEntries && adjacent.prev && (
                    <button
                      type="button"
                      onClick={() => {
                        onMergeEntries([adjacent.prev!.entry.id, block.entry.id]);
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-slate-100 transition-colors cursor-pointer text-left"
                      title={`Merge with "${prevLabel}"`}
                    >
                      <GitMerge size={13} className="text-indigo-500 shrink-0" />
                      <span className="truncate">Merge with previous</span>
                    </button>
                  )}

                  {onMergeEntries && adjacent.next && (
                    <button
                      type="button"
                      onClick={() => {
                        onMergeEntries([block.entry.id, adjacent.next!.entry.id]);
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-slate-100 transition-colors cursor-pointer text-left"
                      title={`Merge with "${nextLabel}"`}
                    >
                      <GitMerge size={13} className="text-indigo-500 shrink-0" />
                      <span className="truncate">Merge with next</span>
                    </button>
                  )}

                  <div className="my-1 border-t border-slate-800/80" />

                  <button
                    type="button"
                    onClick={() => {
                      onDeleteEntry(block.entry.id);
                      setContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
                  >
                    <Trash2 size={13} className="shrink-0" />
                    <span>Delete block</span>
                  </button>
                </div>
              </div>
            </PopoverPortal>
          );
        })()}

      {/* Block Edit Popover */}
      {selectedBlock && activeEditEntry && editForm && (
        <PopoverPortal
          anchorElement={selectedBlock.anchor}
          onRequestClose={() => {
            setSelectedBlock(null);
            setEditForm(null);
          }}
          preferPlacement="below"
          showArrow={false}
        >
          <LedgerBlockForm
            kind="edit"
            subtitle={format(parseISO(activeEditEntry.settlementDate), 'EEE, MMM d')}
            value={editForm}
            onChange={(patch) => setEditForm((prev) => (prev ? { ...prev, ...patch } : prev))}
            categories={categories}
            tags={tags}
            dungeons={dungeons}
            majorDungeons={majorDungeons}
            timePerRoom={timePerRoom}
            bindingAllowed={isLedgerEntryBindingAllowed(
              {
                ...activeEditEntry,
                ...buildLedgerEntryKindPatch(activeEditEntry, editForm.entryKind),
                categoryId: editForm.categoryId,
              },
              categories
            )}
            liveEndOriginal={!activeEditEntry.endedAt}
            submitLabel="Save"
            onSubmit={handleSaveBlockEdits}
            onCreateTag={onCreateTag}
            onClose={() => {
              setSelectedBlock(null);
              setEditForm(null);
            }}
            leftActions={
              <>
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
                      setEditForm(null);
                    }}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-indigo-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                    title="Continue in Stopwatch"
                    aria-label="Continue in Stopwatch"
                  >
                    <Play size={14} />
                  </button>
                )}
                {onLocateEntryInList && (
                  <button
                    type="button"
                    onClick={() => {
                      onLocateEntryInList(activeEditEntry.settlementDate, activeEditEntry.id);
                      setSelectedBlock(null);
                      setEditForm(null);
                    }}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-indigo-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                    title="Locate in List"
                    aria-label="Locate in List"
                  >
                    <List size={14} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onSplitEntry(activeEditEntry);
                    setSelectedBlock(null);
                    setEditForm(null);
                  }}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-amber-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                  title="Split interval"
                  aria-label="Split interval"
                >
                  <Scissors size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEntry(activeEditEntry.id);
                    setSelectedBlock(null);
                    setEditForm(null);
                  }}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-slate-800/70 transition-colors cursor-pointer"
                  title="Delete entry"
                  aria-label="Delete entry"
                >
                  <Trash2 size={14} />
                </button>
              </>
            }
          />
        </PopoverPortal>
      )}

      {/* New Calendar Block Creation Popover */}
      {createDraft && createForm && (
        <PopoverPortal
          anchorElement={createDraft.anchorEl}
          onRequestClose={() => {
            setCreateDraft(null);
            setCreateForm(null);
          }}
          preferPlacement="below"
          showArrow={false}
        >
          <LedgerBlockForm
            kind="create"
            subtitle={format(parseISO(createDraft.dayStr), 'EEE, MMM d')}
            value={createForm}
            onChange={(patch) => setCreateForm((prev) => (prev ? { ...prev, ...patch } : prev))}
            categories={categories}
            tags={tags}
            dungeons={dungeons}
            majorDungeons={majorDungeons}
            timePerRoom={timePerRoom}
            bindingAllowed={isLedgerEntryBindingAllowed(
              {
                ...buildLedgerEntryKindPatch(
                  { source: 'point', isPause: undefined, dungeonId: undefined },
                  createForm.entryKind
                ),
                categoryId: createForm.categoryId,
              },
              categories
            )}
            autoCategoryHint
            autoFocusTitle
            submitLabel="Add Block"
            submitDisabled={!createForm.event.trim() && !createForm.dungeonId}
            onSubmit={handleConfirmCreateBlock}
            onCreateTag={onCreateTag}
            onClose={() => {
              setCreateDraft(null);
              setCreateForm(null);
            }}
          />
        </PopoverPortal>
      )}
    </div>
  );
};
