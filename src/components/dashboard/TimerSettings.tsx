import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  PenLine,
  Plus,
  Settings2,
  Sword,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react';
import { cn, getDungeonProgress } from '../../lib/utils';
import { TAG_COLOR_STYLES } from '../../lib/tags';
import { getFreeActivityAutoTagPatch, resolveTagAndCategoryFromDungeon } from '../../lib/ledgerUtils';
import { useShallow } from 'zustand/react/shallow';
import { useTimerStore, type TimerMode } from '../../hooks/useTimerStore';
import type { Dungeon, LedgerCategory, MajorDungeon, Tag, TagColor } from '../../types';
import { TimerLoopSettings } from './TimerLoopSettings';
import { SpinnerInput } from '../common/SpinnerInput';
import { ExpeditionSelect, type ExpeditionSelection } from '../common/ExpeditionSelect';
import { CategoryTagCascaderPopover } from '../common/CategoryTagCascaderPopover';
import { DurationText } from '../common/DurationText';

interface TimerSettingsProps {
  timerMode: TimerMode;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  currentDungeon: Dungeon | null;
  categories: LedgerCategory[];
  tags: Tag[];
  timePerRoom?: number;
  onSelectExpedition: (dungeonId: string | null) => void;
  onBindTagToExpedition?: (expeditionId: string, tagId: string | undefined) => void;
  onCreateTag?: (name: string, color: TagColor, categoryId?: string | null) => Tag | null;
  focusDuration: number;
  _setFocusDuration: (val: number) => void;
  restDuration: number;
  _setRestDuration: (val: number) => void;
  enableRest: boolean;
  setEnableRest: (val: boolean) => void;
  flexibleRest: boolean;
  setFlexibleRest: (val: boolean) => void;
  stopwatchRestReminderEnabled?: boolean;
  setStopwatchRestReminderEnabled?: (val: boolean) => void;
  stopwatchRestReminderMinutes?: number;
  setStopwatchRestReminderMinutes?: (val: number) => void;
  isLooping: boolean;
  setIsLooping: (val: boolean) => void;
  loopTarget: number;
  setLoopTarget: (val: number) => void;
  _loopCount: number;
  setLoopCount: (val: number) => void;
  _isActive: boolean;
  _isResting: boolean;
  applyPreset: (focus: number, rest: number) => void;
  handleCustomChange: (focus: number, rest: number) => void;
  presets: { focus: number; rest: number }[];
  addPreset: (focus: number, rest: number) => void;
  removePreset: (focus: number, rest: number) => void;
}

export const TimerSettings: React.FC<TimerSettingsProps> = ({
  timerMode,
  dungeons,
  majorDungeons,
  currentDungeon,
  categories,
  tags,
  timePerRoom = 25,
  onSelectExpedition,
  onBindTagToExpedition,
  onCreateTag,
  focusDuration,
  _setFocusDuration: __setFocusDuration,
  restDuration,
  _setRestDuration: __setRestDuration,
  enableRest,
  setEnableRest,
  flexibleRest,
  setFlexibleRest,
  stopwatchRestReminderEnabled = false,
  setStopwatchRestReminderEnabled,
  stopwatchRestReminderMinutes = 5,
  setStopwatchRestReminderMinutes,
  isLooping,
  setIsLooping,
  loopTarget,
  setLoopTarget,
  _loopCount: __loopCount,
  setLoopCount,
  _isActive: __isActive,
  _isResting: __isResting,
  applyPreset,
  handleCustomChange,
  presets,
  addPreset,
  removePreset,
}) => {
  const { stopwatch, patchStopwatch, studyNote, setStudyNote } = useTimerStore(
    useShallow((s) => ({
      stopwatch: s.stopwatch,
      patchStopwatch: s.patchStopwatch,
      studyNote: s.studyNote,
      setStudyNote: s.setStudyNote,
    }))
  );
  const [deleteConfirm, setDeleteConfirm] = useState<{ focus: number; rest: number } | null>(null);
  const [expOpen, setExpOpen] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const [isActivityFocused, setIsActivityFocused] = useState(false);
  const tagBtnRef = useRef<HTMLButtonElement | null>(null);
  const activityInputRef = useRef<HTMLInputElement | null>(null);
  const isActivityComposingRef = useRef(false);

  const isCountdown = timerMode === 'countdown';
  const isCurrentMatchPreset = presets.some(
    (p) => p.focus === focusDuration && p.rest === restDuration
  );

  const boundDungeon = useMemo(() => {
    if (isCountdown) {
      return currentDungeon || null;
    }
    return (
      (stopwatch.expeditionId && dungeons.find((d) => d.id === stopwatch.expeditionId)) || null
    );
  }, [isCountdown, currentDungeon, stopwatch.expeditionId, dungeons]);

  const boundMajor = useMemo(() => {
    if (boundDungeon) return null;
    const targetId = isCountdown ? currentDungeon?.id : stopwatch.expeditionId;
    if (!targetId) return null;
    return majorDungeons.find((m) => m.id === targetId) || null;
  }, [boundDungeon, isCountdown, currentDungeon, stopwatch.expeditionId, majorDungeons]);

  const boundName = boundDungeon?.name || boundMajor?.name || null;
  const boundId = boundDungeon?.id || boundMajor?.id || undefined;

  const boundProgress = useMemo(
    () => (boundDungeon ? getDungeonProgress(boundDungeon, dungeons) : null),
    [boundDungeon, dungeons]
  );

  const boundResolved = useMemo(() => {
    if (!boundId) return null;
    return resolveTagAndCategoryFromDungeon(
      boundId,
      dungeons,
      majorDungeons,
      tags,
      categories
    );
  }, [boundId, dungeons, majorDungeons, tags, categories]);

  // A bound task's own effective tag is authoritative; stopwatch metadata is
  // only the manual selection for unbound/free activities.
  const effectiveCategoryId = boundId ? (boundResolved?.categoryId ?? null) : stopwatch.categoryId;
  const effectiveTagId = boundId ? boundResolved?.tagId : stopwatch.tagId;

  const selectedCategory = categories.find((c) => c.id === effectiveCategoryId) || null;
  const selectedTag = tags.find((t) => t.id === effectiveTagId) || null;
  const catStyle = selectedCategory ? TAG_COLOR_STYLES[selectedCategory.color] : null;
  const tagStyle = selectedTag ? TAG_COLOR_STYLES[selectedTag.color] : null;

  const manualActivityValue = isCountdown
    ? studyNote || stopwatch.event
    : stopwatch.event || studyNote;
  const displayedActivityValue = boundName || manualActivityValue;

  const handleActivityChange = (val: string, skipAutoTag = false) => {
    if (boundId) {
      onSelectExpedition(null);
      setStudyNote(val);
      const autoPatch = skipAutoTag
        ? null
        : getFreeActivityAutoTagPatch(val, categories, tags, {
            categoryId: null,
            tagId: undefined,
            tagAutoAssigned: false,
          });
      patchStopwatch({
        expeditionId: null,
        event: val,
        categoryId: autoPatch?.categoryId ?? null,
        tagId: autoPatch?.tagId,
        tagAutoAssigned: autoPatch?.tagAutoAssigned ?? false,
      });
      return;
    }
    setStudyNote(val);
    const autoPatch = skipAutoTag
      ? null
      : getFreeActivityAutoTagPatch(val, categories, tags, stopwatch);
    patchStopwatch({ expeditionId: null, event: val, ...(autoPatch ?? {}) });
  };

  const handleClearActivity = () => {
    const hadContent = displayedActivityValue.length > 0 || Boolean(boundId);
    if (boundId) {
      onSelectExpedition(null);
      setStudyNote('');
      patchStopwatch({
        expeditionId: null,
        event: '',
        categoryId: null,
        tagId: undefined,
        tagAutoAssigned: false,
      });
    } else {
      setStudyNote('');
      const autoPatch = getFreeActivityAutoTagPatch('', categories, tags, stopwatch);
      patchStopwatch({ expeditionId: null, event: '', ...(autoPatch ?? {}) });
    }
    if (!hadContent) {
      activityInputRef.current?.blur();
      setIsActivityFocused(false);
    }
  };

  const handleSelectExpeditionItem = (selection: ExpeditionSelection) => {
    if (!selection.id) {
      onSelectExpedition(null);
      patchStopwatch(
        boundId
          ? { expeditionId: null, categoryId: null, tagId: undefined, tagAutoAssigned: false }
          : { expeditionId: null }
      );
      return;
    }
    const dungeonId = selection.id;
    onSelectExpedition(dungeonId);
    setStudyNote('');
    const resolved = resolveTagAndCategoryFromDungeon(
      dungeonId,
      dungeons,
      majorDungeons,
      tags,
      categories
    );
    patchStopwatch({
      expeditionId: dungeonId,
      event: '',
      categoryId: resolved.categoryId,
      tagId: resolved.tagId,
      tagAutoAssigned: false,
    });
  };

  const handleSelectCategoryTag = ({
    categoryId,
    tagId,
  }: {
    categoryId: string | null;
    tagId?: string;
  }) => {
    patchStopwatch({ categoryId, tagId, tagAutoAssigned: false });
    if (boundId) {
      // The task's single tag represents the selection: the chosen tag, the
      // level-1 category id when only a category is picked, or cleared for None.
      onBindTagToExpedition?.(boundId, tagId ?? categoryId ?? undefined);
    }
  };

  return (
    <div className="bg-slate-900/45 border border-slate-800/80 rounded-3xl p-3.5 backdrop-blur-sm relative h-full min-h-0 flex flex-col gap-2.5 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-[0.16em] flex items-center gap-2 shrink-0">
          <Settings2 size={14} className="text-indigo-500" />
          Timer Settings
        </h3>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto custom-scrollbar pr-0.5">
        {/* Session Setup: Unified Activity + Expedition Picker & Category/Tag */}
        <div className="flex flex-col gap-2.5 shrink-0">
          {/* Unified Activity (Input on Left, Expedition Picker / "X" while typing on Right) */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="timer-settings-activity"
                className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 flex items-center gap-1.5 leading-normal"
              >
                {boundName ? (
                  <Sword size={11} className="text-indigo-500 shrink-0" />
                ) : (
                  <PenLine size={11} className="text-indigo-500 shrink-0" />
                )}
                <span>Activity</span>
              </label>
              {boundProgress && (
                <span className="text-[10px] font-semibold text-slate-500 tabular-nums truncate leading-normal">
                  {boundProgress.isOpenEnded ? (
                    <>
                      <DurationText minutes={boundProgress.completedMinutes} /> logged
                    </>
                  ) : (
                    <>
                      <DurationText minutes={boundProgress.completedMinutes} /> /{' '}
                      <DurationText minutes={boundProgress.targetMinutes} />
                    </>
                  )}
                </span>
              )}
            </div>

            <div
              className={cn(
                'relative overflow-hidden w-full h-8 flex items-center rounded-lg border transition-colors',
                boundName
                  ? 'bg-indigo-500/10 border-indigo-500/40 focus-within:border-indigo-400'
                  : 'bg-slate-950/50 border-slate-800/90 focus-within:border-indigo-500/60'
              )}
            >
              <input
                ref={activityInputRef}
                id="timer-settings-activity"
                type="text"
                value={displayedActivityValue}
                onFocus={() => {
                  setExpOpen(false);
                  setTagOpen(false);
                  setIsActivityFocused(true);
                }}
                onBlur={() => setIsActivityFocused(false)}
                onCompositionStart={() => {
                  isActivityComposingRef.current = true;
                }}
                onCompositionEnd={(e) => {
                  isActivityComposingRef.current = false;
                  handleActivityChange(e.currentTarget.value);
                }}
                onChange={(e) => {
                  const composing =
                    isActivityComposingRef.current ||
                    (e.nativeEvent as InputEvent).isComposing;
                  handleActivityChange(e.target.value, composing);
                }}
                placeholder="Type activity or pick Expedition..."
                className={cn(
                  'flex-1 min-w-0 h-full bg-transparent pl-2.5 pr-2 text-xs leading-normal text-slate-100 placeholder:text-slate-500 placeholder:font-normal outline-none theme-caret',
                  boundName ? 'font-semibold' : 'font-medium'
                )}
              />

              {isActivityFocused ? (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleClearActivity}
                  className={cn(
                    'w-8 h-full shrink-0 flex items-center justify-center border-l transition-colors cursor-pointer',
                    boundName
                      ? 'border-indigo-500/25 text-slate-400 hover:text-slate-100 hover:bg-indigo-500/15'
                      : 'border-slate-800/80 text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                  )}
                  aria-label="Clear activity"
                  title="Clear activity"
                >
                  <X size={13} />
                </button>
              ) : (
                <ExpeditionSelect
                  dungeons={dungeons}
                  majorDungeons={majorDungeons}
                  selectedId={boundId}
                  clearOptionLabel="Misc / No Expedition"
                  timePerRoom={timePerRoom}
                  open={expOpen}
                  onOpenChange={(next) => {
                    setExpOpen(next);
                    if (next) setTagOpen(false);
                  }}
                  onSelect={handleSelectExpeditionItem}
                  renderTrigger={({ open, toggle, triggerRef }) => (
                    <button
                      ref={triggerRef}
                      type="button"
                      onClick={toggle}
                      className={cn(
                        'w-8 h-full shrink-0 flex items-center justify-center border-l transition-colors cursor-pointer',
                        boundName
                          ? cn(
                              'border-indigo-500/25 text-indigo-500 hover:bg-indigo-500/15',
                              open && 'bg-indigo-500/20'
                            )
                          : cn(
                              'border-slate-800/80 text-slate-400 hover:text-indigo-500 hover:bg-slate-800/50',
                              open && 'text-indigo-500 bg-slate-800/60'
                            )
                      )}
                      aria-label={boundName ? 'Change Expedition' : 'Select Expedition'}
                      title={boundName ? `Expedition: ${boundName}` : 'Select Expedition'}
                    >
                      <Sword size={13} />
                    </button>
                  )}
                />
              )}

              {boundProgress && !boundProgress.isOpenEnded && (
                <span className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] bg-slate-800/60">
                  <span
                    className={cn(
                      'block h-full transition-all duration-300',
                      boundProgress.isComplete ? 'bg-emerald-500' : 'bg-indigo-500'
                    )}
                    style={{ width: `${Math.min(100, boundProgress.percent)}%` }}
                  />
                </span>
              )}
            </div>
          </div>

          {/* Category & Tag */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 flex items-center gap-1.5 leading-normal">
              <TagIcon size={11} className="text-indigo-500 shrink-0" />
              <span>Category & Tag</span>
            </span>
            <button
              ref={tagBtnRef}
              type="button"
              onClick={() => {
                setExpOpen(false);
                setTagOpen((v) => !v);
              }}
              className={cn(
                'w-full h-8 flex items-center justify-between gap-2 px-2.5 rounded-lg border text-xs leading-normal transition-colors cursor-pointer',
                tagStyle
                  ? cn('font-semibold', tagStyle.bg, tagStyle.border, tagStyle.text)
                  : catStyle
                  ? cn('font-semibold', catStyle.bg, catStyle.border, catStyle.text)
                  : 'bg-slate-950/50 border-slate-800/90 hover:border-slate-700 text-slate-400 hover:text-slate-200 font-medium',
                tagOpen && 'border-indigo-500/60'
              )}
              title={
                selectedCategory && selectedTag
                  ? `${selectedCategory.name} / ${selectedTag.name}`
                  : selectedTag
                  ? `Tag: ${selectedTag.name}`
                  : selectedCategory
                  ? `Category: ${selectedCategory.name}`
                  : 'Pick Category or Tag'
              }
            >
              <span className="truncate text-left flex-1 min-w-0 leading-normal py-0.5">
                {selectedCategory && selectedTag
                  ? `${selectedCategory.name} · ${selectedTag.name}`
                  : selectedTag
                  ? selectedTag.name
                  : selectedCategory
                  ? selectedCategory.name
                  : 'Pick Category or Tag'}
              </span>
              <ChevronDown
                size={13}
                className={cn(
                  'shrink-0 opacity-70 transition-transform duration-150',
                  tagOpen && 'rotate-180'
                )}
              />
            </button>
          </div>
        </div>

        {/* Timing Controls (Countdown & Stopwatch) */}
        <div className="pt-2.5 border-t border-slate-800/80 flex flex-col gap-2.5 shrink-0">
            {/* Rest / Loop Toggles & Preset Save/Delete */}
            <div className="flex items-center justify-between gap-2 h-7">
              <div className="flex items-center gap-4 min-w-0">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 leading-none cursor-pointer select-none shrink-0">
                  <div
                    className={cn(
                      'w-8 h-[18px] rounded-full transition-colors relative shrink-0',
                      enableRest ? 'bg-emerald-500' : 'bg-slate-700'
                    )}
                  >
                    <div
                      className={cn(
                        'absolute top-[3px] left-[3px] w-3 h-3 rounded-full bg-[#ffffff] shadow-xs transition-transform',
                        enableRest ? 'translate-x-[14px]' : 'translate-x-0'
                      )}
                    />
                  </div>
                  <input
                    type="checkbox"
                    className="hidden"
                    checked={enableRest}
                    onChange={(e) => setEnableRest(e.target.checked)}
                  />
                  <span>Rest</span>
                </label>
                <TimerLoopSettings
                  isLooping={isLooping}
                  setIsLooping={setIsLooping}
                  setLoopCount={setLoopCount}
                />
              </div>

              {isCountdown && (
              <div className="flex items-center shrink-0">
                {!isCurrentMatchPreset && (
                  <button
                    type="button"
                    onClick={() => addPreset(focusDuration, restDuration)}
                    className="h-7 w-7 rounded-lg text-xs font-bold transition-colors border border-dashed border-slate-700 text-slate-400 hover:border-emerald-500/50 hover:text-emerald-500 flex items-center justify-center bg-slate-900/30 cursor-pointer"
                    title="Save current duration as preset"
                  >
                    <Plus size={13} />
                  </button>
                )}
                {isCurrentMatchPreset && presets.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const preset = presets.find(
                        (p) => p.focus === focusDuration && p.rest === restDuration
                      );
                      if (preset) setDeleteConfirm(preset);
                    }}
                    className="h-7 w-7 rounded-lg text-xs font-bold transition-colors border border-slate-800 text-slate-500 hover:border-rose-500/35 hover:text-rose-500 flex items-center justify-center bg-slate-900/30 cursor-pointer"
                    title="Remove this preset"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
              )}
            </div>

            {/* Flexible Rest (Pomodoro only): rest counts up after its countdown until next Focus */}
            {isCountdown && enableRest && (
              <label
                className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl bg-slate-950/35 border border-slate-800/70 cursor-pointer select-none"
                title="Rest keeps counting up after its countdown ends until you start the next Focus"
              >
                <span className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[11px] font-semibold text-slate-200 leading-none">
                    Flexible Rest
                  </span>
                  <span className="text-[10px] text-slate-500 leading-tight">
                    Counts up after rest ends until next Focus
                  </span>
                </span>
                <span
                  className={cn(
                    'w-8 h-[18px] rounded-full transition-colors relative shrink-0',
                    flexibleRest ? 'bg-emerald-500' : 'bg-slate-700'
                  )}
                >
                  <span
                    className={cn(
                      'absolute top-[3px] left-[3px] w-3 h-3 rounded-full bg-[#ffffff] shadow-xs transition-transform',
                      flexibleRest ? 'translate-x-[14px]' : 'translate-x-0'
                    )}
                  />
                </span>
                <input
                  type="checkbox"
                  className="hidden"
                  checked={flexibleRest}
                  onChange={(e) => setFlexibleRest(e.target.checked)}
                />
              </label>
            )}

            {/* Stopwatch Rest Soft Reminder (Stopwatch only, when Rest is enabled) */}
            {!isCountdown && enableRest && setStopwatchRestReminderEnabled && (
              <div className="rounded-xl bg-slate-950/35 border border-slate-800/70 px-2.5 py-2 space-y-2">
                <label
                  className="flex items-center justify-between gap-2.5 cursor-pointer select-none"
                  title="Plays a gentle chime and notification once Rest reaches the target duration, without stopping Rest"
                >
                  <span className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-[11px] font-semibold text-slate-200 leading-none">
                      Rest Reminder
                    </span>
                    <span className="text-[10px] text-slate-500 leading-tight">
                      Gentle alert at target time; Rest keeps counting
                    </span>
                  </span>
                  <span
                    className={cn(
                      'w-8 h-[18px] rounded-full transition-colors relative shrink-0',
                      stopwatchRestReminderEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-[3px] left-[3px] w-3 h-3 rounded-full bg-[#ffffff] shadow-xs transition-transform',
                        stopwatchRestReminderEnabled ? 'translate-x-[14px]' : 'translate-x-0'
                      )}
                    />
                  </span>
                  <input
                    type="checkbox"
                    className="hidden"
                    checked={stopwatchRestReminderEnabled}
                    onChange={(e) => setStopwatchRestReminderEnabled(e.target.checked)}
                  />
                </label>

                {stopwatchRestReminderEnabled && setStopwatchRestReminderMinutes && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800/60">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.14em] select-none">
                      Remind After
                    </span>
                    <div className="flex items-center gap-1.5">
                      <SpinnerInput
                        min={1}
                        max={120}
                        value={stopwatchRestReminderMinutes}
                        onChange={(val) => {
                          const next = typeof val === 'number' ? Math.max(1, Math.min(120, Math.round(val))) : 5;
                          setStopwatchRestReminderMinutes(next);
                        }}
                        className="w-16 h-7 py-0 px-2 rounded-lg text-xs leading-normal text-center bg-slate-950/60 border-slate-800/90 ld-emerald focus:border-emerald-500/60 font-mono font-bold"
                      />
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider select-none">
                        min
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Loop Count Target (when Loop is enabled) */}
            {isLooping && (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.14em] select-none">
                    Loop Cycles
                  </span>
                  <div className="flex items-center gap-1.5">
                    <SpinnerInput
                      allowInfinity
                      min={2}
                      value={loopTarget < 2 ? -1 : loopTarget}
                      onChange={(val) => {
                        if (typeof val === 'number' && val >= 2) {
                          setLoopTarget(val);
                        } else {
                          setLoopTarget(0);
                        }
                        setLoopCount(0);
                      }}
                      className="w-20 h-7 py-0 px-2 rounded-lg text-xs leading-normal text-center bg-slate-950/50 border-slate-800/90 text-slate-100 focus:border-indigo-500/60 font-mono font-bold"
                    />
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider select-none">
                      Times
                    </span>
                  </div>
                </div>
                {!isCountdown && !enableRest && (
                  <p className="text-[10px] text-slate-500 leading-tight">
                    Enable Rest to auto-start the next Stopwatch cycle after Rest.
                  </p>
                )}
              </div>
            )}

            {isCountdown && (
              <>
            {/* Duration Presets (Centered) */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {presets.map((p, idx) => {
                const active = focusDuration === p.focus && restDuration === p.rest;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => applyPreset(p.focus, p.rest)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums leading-normal transition-all border cursor-pointer',
                      active
                        ? 'bg-indigo-500/15 ld-indigo border-indigo-500/45'
                        : 'bg-slate-950/45 text-slate-400 border-slate-800/80 hover:border-slate-700 hover:text-slate-100'
                    )}
                  >
                    {isCountdown && enableRest ? `${p.focus}m + ${p.rest}m` : `${p.focus}m`}
                  </button>
                );
              })}
            </div>

            {/* Focus / Rest Custom Spinners (Rest duration is Pomodoro-only; Stopwatch Rest is count-up) */}
            <div
              className={cn(
                'grid gap-2.5',
                isCountdown && enableRest ? 'grid-cols-2' : 'grid-cols-1'
              )}
            >
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.14em] whitespace-nowrap leading-normal">
                  Focus (min)
                </span>
                <SpinnerInput
                  min={1}
                  value={focusDuration}
                  onChange={(val) =>
                    handleCustomChange(typeof val === 'number' ? val : 1, restDuration)
                  }
                  className="w-full h-8 py-0 leading-normal rounded-lg text-center bg-slate-950/50 border-slate-800/90 text-slate-100 font-mono text-xs font-bold focus:border-indigo-500/60"
                />
              </div>
              {isCountdown && enableRest && (
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.14em] whitespace-nowrap leading-normal">
                    Rest (min)
                  </span>
                  <SpinnerInput
                    min={1}
                    value={restDuration}
                    onChange={(val) =>
                      handleCustomChange(focusDuration, typeof val === 'number' ? val : 1)
                    }
                    className="w-full h-8 py-0 leading-normal rounded-lg text-center bg-slate-950/50 border-slate-800/90 ld-emerald font-mono text-xs font-bold focus:border-emerald-500/60"
                  />
                </div>
              )}
            </div>
              </>
            )}
        </div>
      </div>

      {/* Category / Tag Cascader Popover */}
      {tagOpen && (
        <CategoryTagCascaderPopover
          anchorElement={tagBtnRef.current}
          categories={categories}
          tags={tags}
          selectedCategoryId={effectiveCategoryId}
          selectedTagId={effectiveTagId}
          onSelect={handleSelectCategoryTag}
          onCreateTag={onCreateTag}
          onRequestClose={() => setTagOpen(false)}
        />
      )}

      {/* Delete Preset Confirmation Overlay */}
      {deleteConfirm && (
        <div className="absolute inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 rounded-3xl">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 w-full max-w-[240px] shadow-2xl space-y-4">
            <div className="text-center">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                Delete Preset?
              </p>
              <p className="text-sm font-bold text-slate-100 tabular-nums">
                {deleteConfirm.focus} min {isCountdown && enableRest ? `+ ${deleteConfirm.rest} min` : ''}
              </p>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  removePreset(deleteConfirm.focus, deleteConfirm.rest);
                  setDeleteConfirm(null);
                }}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-colors shadow-sm cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
