import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  Sword,
  Tag as TagIcon,
  Clock,
  Hourglass,
  Plus,
  X,
  ChevronDown,
} from 'lucide-react';
import type { Dungeon, LedgerCategory, MajorDungeon, Tag, TagColor } from '../../types';
import { useShallow } from 'zustand/react/shallow';
import { useTimerStore, type TimerMode } from '../../hooks/useTimerStore';
import { TAG_COLOR_STYLES } from '../../lib/tags';
import { getFreeActivityAutoTagPatch, resolveTagAndCategoryFromDungeon } from '../../lib/ledgerUtils';
import { getStopwatchElapsedMs, getStopwatchPauseMs } from '../../lib/timerMath';
import { PopoverPortal } from '../common/PopoverPortal';
import { ExpeditionSelect, type ExpeditionSelection } from '../common/ExpeditionSelect';
import { ExpeditionTreePicker } from '../common/ExpeditionTreePicker';
import {
  CategoryTagCascaderPanel,
  CategoryTagCascaderPopover,
} from '../common/CategoryTagCascaderPopover';
import { cn, getDungeonProgress } from '../../lib/utils';

interface HeaderTimerBarProps {
  categories: LedgerCategory[];
  tags: Tag[];
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  isCountdownActive: boolean;
  isCountdownResting: boolean;
  isCountdownOvertime?: boolean;
  focusDuration: number;
  timePerRoom?: number;
  currentDungeon: Dungeon | null;
  onStartStopwatch: () => void;
  onPauseStopwatch: () => void;
  onResumeStopwatch: () => void;
  onStopStopwatch: () => void;
  onStopwatchRestEnd?: () => void;
  willStopwatchRestContinue?: boolean;
  onToggleCountdown: () => void;
  onResetCountdown: () => void;
  onSwitchTimerMode?: (mode: TimerMode) => void;
  onSelectExpedition: (dungeonId: string | null) => void;
  onBindTagToExpedition?: (expeditionId: string, tagId: string | undefined) => void;
  onCreateTag?: (name: string, color: TagColor, categoryId?: string | null) => Tag | null;
  onOpenExplore: () => void;
}

function formatStopwatchClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function formatCountdownClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export const HeaderTimerBar: React.FC<HeaderTimerBarProps> = ({
  categories,
  tags,
  dungeons,
  majorDungeons,
  isCountdownActive,
  isCountdownResting,
  isCountdownOvertime = false,
  focusDuration,
  timePerRoom = 25,
  currentDungeon,
  onStartStopwatch,
  onPauseStopwatch,
  onResumeStopwatch,
  onStopStopwatch,
  onStopwatchRestEnd,
  willStopwatchRestContinue = false,
  onToggleCountdown,
  onResetCountdown,
  onSwitchTimerMode,
  onSelectExpedition,
  onBindTagToExpedition,
  onCreateTag,
  onOpenExplore,
}) => {
  const {
    timerMode,
    setTimerMode,
    stopwatch,
    patchStopwatch,
    timeLeft,
    pausedAt,
    studyNote,
    setStudyNote,
    sessionNotes,
    patchSessionNotes,
    pauseReason,
    setPauseReason,
  } = useTimerStore(
    useShallow((s) => ({
      timerMode: s.timerMode,
      setTimerMode: s.setTimerMode,
      stopwatch: s.stopwatch,
      patchStopwatch: s.patchStopwatch,
      timeLeft: s.timerMode === 'countdown' || isCountdownResting ? s.timeLeft : 0,
      pausedAt: s.pausedAt,
      studyNote: s.studyNote,
      setStudyNote: s.setStudyNote,
      sessionNotes: s.sessionNotes,
      patchSessionNotes: s.patchSessionNotes,
      pauseReason: s.pauseReason,
      setPauseReason: s.setPauseReason,
    }))
  );

  const [tickNow, setTickNow] = useState(() => Date.now());
  const [openPicker, setOpenPicker] = useState<'none' | 'tag' | 'mobile'>('none');
  const [expOpen, setExpOpen] = useState(false);
  const [mobileExpExpanded, setMobileExpExpanded] = useState(false);
  const [isHeaderInputFocused, setIsHeaderInputFocused] = useState(false);

  const tagBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileBtnRef = useRef<HTMLButtonElement | null>(null);
  const isHeaderComposingRef = useRef(false);

  const isCountdown = timerMode === 'countdown';
  const isStopwatchResting = !isCountdown && isCountdownResting;

  useEffect(() => {
    if (!stopwatch.isRunning) return;
    const now0 = Date.now();
    setTickNow(now0);
    let lastDisplayedSec = stopwatch.isPaused
      ? Math.floor(getStopwatchPauseMs(stopwatch, now0) / 1000)
      : Math.floor(getStopwatchElapsedMs(stopwatch, now0) / 1000);
    const id = window.setInterval(() => {
      const now = Date.now();
      const currentSec = stopwatch.isPaused
        ? Math.floor(getStopwatchPauseMs(stopwatch, now) / 1000)
        : Math.floor(getStopwatchElapsedMs(stopwatch, now) / 1000);
      if (currentSec !== lastDisplayedSec) {
        lastDisplayedSec = currentSec;
        setTickNow(now);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [
    stopwatch.isRunning,
    stopwatch.isPaused,
    stopwatch.segmentStartMs,
    stopwatch.pauseStartMs,
    stopwatch.accumulatedMs,
  ]);

  // Active Expedition: Countdown uses currentDungeon; Stopwatch uses stopwatch.expeditionId
  const boundDungeon = useMemo(() => {
    if (isCountdown) {
      return currentDungeon || null;
    }
    return (stopwatch.expeditionId && dungeons.find((d) => d.id === stopwatch.expeditionId)) || null;
  }, [isCountdown, currentDungeon, stopwatch.expeditionId, dungeons]);

  // Fallback display if a MajorDungeon without tiers was selected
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

  // Category & Tag display (bound Expedition falls back to its resolved tag/category)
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

  const elapsedSec = useMemo(
    () => Math.floor(getStopwatchElapsedMs(stopwatch, tickNow) / 1000),
    [stopwatch, tickNow]
  );

  const pauseElapsedSec = useMemo(
    () => Math.floor(getStopwatchPauseMs(stopwatch, tickNow) / 1000),
    [stopwatch, tickNow]
  );

  const catStyle = selectedCategory ? TAG_COLOR_STYLES[selectedCategory.color] : null;
  const tagStyle = selectedTag ? TAG_COLOR_STYLES[selectedTag.color] : null;
  const tagButtonTitle = selectedTag
    ? selectedCategory
      ? `${selectedCategory.name} / ${selectedTag.name}`
      : `Tag: ${selectedTag.name}`
    : selectedCategory
    ? `Category: ${selectedCategory.name}`
    : 'Pick Category or Tag';

  const isCountdownPaused = isCountdown && !isCountdownActive && pausedAt !== null;

  const canResetCountdown =
    isCountdown && (isCountdownActive || isCountdownResting || isCountdownPaused || timeLeft !== focusDuration * 60);

  const handleTogglePlayPause = () => {
    if (isCountdown) {
      onToggleCountdown();
      return;
    }
    if (isStopwatchResting) {
      onStopwatchRestEnd?.();
      return;
    }
    if (!stopwatch.isRunning) {
      setTimerMode('stopwatch');
      onStartStopwatch();
    } else if (stopwatch.isPaused) {
      onResumeStopwatch();
    } else {
      onPauseStopwatch();
    }
  };

  const switchMode = (nextMode: TimerMode) => {
    if (onSwitchTimerMode) {
      onSwitchTimerMode(nextMode);
    } else {
      setTimerMode(nextMode);
    }
  };

  const handleToggleMode = () => {
    switchMode(isCountdown ? 'stopwatch' : 'countdown');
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

  const hasExpedition = Boolean(boundId);
  const manualActivityName = isCountdown
    ? studyNote || stopwatch.event
    : stopwatch.event || studyNote;
  const isStopwatchPausedInput = !isCountdown && stopwatch.isPaused;
  const headerInputValue = isStopwatchPausedInput
    ? pauseReason || stopwatch.pauseEvent
    : hasExpedition
    ? sessionNotes.goal
    : manualActivityName;

  const handleHeaderInputChange = (val: string, skipAutoTag = false) => {
    if (isStopwatchPausedInput) {
      setPauseReason(val);
      patchStopwatch({ pauseEvent: val });
    } else if (hasExpedition) {
      patchSessionNotes({ goal: val });
    } else {
      setStudyNote(val);
      const autoPatch = skipAutoTag
        ? null
        : getFreeActivityAutoTagPatch(val, categories, tags, stopwatch);
      patchStopwatch({ event: val, ...(autoPatch ?? {}) });
    }
  };

  const handleHeaderCompositionStart = () => {
    isHeaderComposingRef.current = true;
  };

  const handleHeaderCompositionEnd = (e: React.CompositionEvent<HTMLInputElement>) => {
    isHeaderComposingRef.current = false;
    handleHeaderInputChange(e.currentTarget.value);
  };

  const handleHeaderInputChangeEvent = (e: React.ChangeEvent<HTMLInputElement>) => {
    const composing =
      isHeaderComposingRef.current ||
      (e.nativeEvent as InputEvent).isComposing;
    handleHeaderInputChange(e.target.value, composing);
  };

  const openTagPopover = () => {
    setExpOpen(false);
    setOpenPicker('tag');
  };

  const closeTagPopover = () => {
    setOpenPicker('none');
  };

  const displayClock = isCountdown || isStopwatchResting
    ? formatCountdownClock(timeLeft)
    : formatStopwatchClock(elapsedSec);

  const isActiveModeRunning = isStopwatchResting
    ? true
    : isCountdown
    ? isCountdownActive || isCountdownPaused
    : stopwatch.isRunning;
  const isActiveModePaused = isStopwatchResting
    ? false
    : isCountdown
    ? isCountdownPaused
    : stopwatch.isRunning && stopwatch.isPaused;
  const isCountdownLike = isCountdown || isStopwatchResting;
  const showPauseControl = isCountdownLike && isCountdownActive;

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0 max-w-[760px]">
      {/* Compact Bar (< lg: Mobile & Narrow Split-Screen Desktop) */}
      <div className="flex lg:hidden items-center gap-1.5 min-w-0 flex-1">
        <button
          ref={mobileBtnRef}
          type="button"
          onClick={() => {
            if (openPicker === 'mobile') {
              setOpenPicker('none');
              setMobileExpExpanded(false);
            } else {
              setOpenPicker('mobile');
              setMobileExpExpanded(false);
            }
          }}
          className={cn(
            'flex items-center justify-between gap-1.5 px-2.5 h-7 sm:h-6 rounded-full border text-xs min-w-0 flex-1 max-w-[200px] sm:max-w-[260px] transition-colors cursor-pointer',
            isActiveModeRunning
              ? isActiveModePaused
                ? 'bg-slate-900 border-slate-700 text-slate-200'
                : isCountdownResting
                ? 'bg-slate-900 border-emerald-500/50 text-slate-100'
                : 'bg-slate-900 border-indigo-500/50 text-slate-100'
              : 'bg-slate-900/60 border-slate-800/90 text-slate-200'
          )}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {isCountdownLike ? (
              <Hourglass
                size={11}
                className={cn(
                  'shrink-0',
                  isCountdownActive || isCountdownResting
                    ? isCountdownResting
                      ? 'ld-emerald'
                      : 'ld-indigo'
                    : 'text-slate-400'
                )}
              />
            ) : (
              <Clock
                size={11}
                className={cn(
                  'shrink-0',
                  stopwatch.isRunning
                    ? stopwatch.isPaused
                      ? 'text-slate-400'
                      : 'ld-indigo'
                    : 'text-slate-400'
                )}
              />
            )}
            <span className="truncate font-semibold text-slate-100">
              {isCountdownLike
                ? isCountdownResting
                  ? isCountdownOvertime
                    ? 'Overtime'
                    : 'Resting'
                  : boundName || manualActivityName.trim() || 'Pomodoro'
                : stopwatch.isPaused
                ? pauseReason.trim() || stopwatch.pauseEvent.trim() || 'Paused'
                : boundName || manualActivityName.trim() || 'What are you working on?'}
            </span>
          </span>
          {(isActiveModeRunning || isCountdownLike) && (
            <span
              className={cn(
                'font-mono text-[11px] font-bold tabular-nums shrink-0',
                isActiveModePaused
                  ? 'text-slate-400'
                  : isCountdownResting
                  ? 'ld-emerald'
                  : isActiveModeRunning
                  ? 'ld-indigo'
                  : 'text-slate-400'
              )}
            >
              {displayClock}
            </span>
          )}
        </button>

        <div className="flex items-center justify-end gap-1 shrink-0 w-[60px] sm:w-[52px]">
          {!isCountdown && stopwatch.isRunning && (
            <button
              type="button"
              onClick={onStopStopwatch}
              className="w-7 h-7 sm:w-6 sm:h-6 rounded-full flex items-center justify-center bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white shrink-0 active:scale-95 cursor-pointer"
              aria-label="Stop"
            >
              <Square size={9} className="fill-current" />
            </button>
          )}
          <button
            type="button"
            onClick={handleTogglePlayPause}
            className={cn(
              'w-7 h-7 sm:w-6 sm:h-6 rounded-full flex items-center justify-center border transition-all active:scale-95 shrink-0 cursor-pointer',
              isStopwatchResting
                ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                : isActiveModeRunning && !isActiveModePaused
                ? 'bg-slate-900 border-indigo-500/55 ld-indigo'
                : 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
            )}
            aria-label={
              isStopwatchResting
                ? willStopwatchRestContinue
                  ? 'Start Next Task'
                  : 'Finish Rest'
                : isActiveModeRunning && !isActiveModePaused
                ? 'Pause'
                : isCountdownOvertime
                ? 'Start Focus'
                : 'Start'
            }
          >
            {isStopwatchResting ? (
              willStopwatchRestContinue ? (
                <Play size={11} className="fill-current ml-0.5" />
              ) : (
                <Square size={9} className="fill-current" />
              )
            ) : isActiveModeRunning && !isActiveModePaused ? (
              <Pause size={11} />
            ) : (
              <Play size={11} className="fill-current ml-0.5" />
            )}
          </button>
        </div>
      </div>

      {/* Desktop Airy Toggl-Inspired Bar (lg+ — unified 24px / h-6 height matching right-side stats) */}
      <div className="hidden lg:flex items-center gap-1.5 xl:gap-2 min-w-0 flex-1">
        {/* Borderless Activity Input (absorbs remaining flexible space) */}
        <div
          className={cn(
            'flex items-center gap-1.5 px-1.5 h-6 rounded-md flex-1 min-w-[96px] transition-colors',
            'bg-transparent hover:bg-slate-900/40 focus-within:bg-slate-900/60',
            isActiveModePaused && 'bg-slate-900/50'
          )}
        >
          {!isCountdown && stopwatch.isPaused && (
            <span
              className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 tabular-nums"
              title="Break duration (logged to Ledger if >= 1m)"
            >
              Paused{pauseElapsedSec > 0 ? ` ${formatCountdownClock(pauseElapsedSec)}` : ''}
            </span>
          )}
          {isCountdown && isCountdownPaused && !isCountdownResting && (
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
              Paused
            </span>
          )}
          {isCountdownResting && (
            <span className="text-[10px] font-bold uppercase tracking-wider ld-emerald shrink-0">
              {isCountdownOvertime ? 'Overtime' : 'Rest'}
            </span>
          )}
          {!isStopwatchPausedInput && !(isCountdownLike && !isCountdownActive && !isCountdownResting) && !isCountdownResting && hasExpedition && (
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
              Goal
            </span>
          )}
          <input
            type="text"
            value={headerInputValue}
            onFocus={() => setIsHeaderInputFocused(true)}
            onBlur={() => setIsHeaderInputFocused(false)}
            onCompositionStart={handleHeaderCompositionStart}
            onCompositionEnd={handleHeaderCompositionEnd}
            onChange={handleHeaderInputChangeEvent}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isActiveModeRunning) {
                handleTogglePlayPause();
              }
            }}
            placeholder={
              isStopwatchPausedInput
                ? 'Pause reason...'
                : hasExpedition
                ? 'Session goal...'
                : 'What are you working on?'
            }
            className="w-full min-w-0 bg-transparent text-xs font-semibold leading-normal text-slate-100 placeholder:text-slate-500 placeholder:font-medium focus:outline-none theme-caret"
          />
          {isHeaderInputFocused && headerInputValue.length > 0 && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleHeaderInputChange('')}
              className="p-0.5 rounded text-slate-500 hover:text-slate-200 transition-colors cursor-pointer shrink-0"
              aria-label="Clear input"
              title="Clear"
            >
              <X size={11} />
            </button>
          )}
        </div>

        {/* + Expedition Selector (shared ExpeditionSelect matching Agenda) — Fixed width slot */}
        <ExpeditionSelect
          dungeons={dungeons}
          majorDungeons={majorDungeons}
          selectedId={boundId}
          clearOptionLabel="Misc / No Expedition"
          timePerRoom={timePerRoom}
          open={expOpen}
          onOpenChange={(next) => {
            setExpOpen(next);
            if (next) setOpenPicker('none');
          }}
          onSelect={handleSelectExpeditionItem}
          renderTrigger={({ open, toggle, triggerRef }) => (
            <button
              ref={triggerRef}
              type="button"
              onClick={toggle}
              className={cn(
                'relative overflow-hidden inline-flex items-center gap-1.5 px-2 h-6 w-[124px] xl:w-[152px] 2xl:w-[180px] shrink-0 rounded-md text-xs leading-normal transition-colors cursor-pointer whitespace-nowrap',
                boundName
                  ? cn(
                      'border border-indigo-500/40 bg-indigo-500/10 hover:border-indigo-400/70 text-slate-100 font-semibold',
                      open && 'border-indigo-400 bg-indigo-500/15'
                    )
                  : cn(
                      'border border-dashed border-slate-700/80 hover:border-slate-500 bg-transparent text-slate-400 hover:text-slate-200 font-medium',
                      open && 'border-indigo-500/60 text-slate-200'
                    )
              )}
              title={
                boundName
                  ? `Expedition: ${boundName}${
                      boundProgress ? ` (${boundProgress.completedMinutes}m logged)` : ''
                    }`
                  : 'Select from Expedition'
              }
            >
              {boundName ? (
                <>
                  <Sword size={11} className="shrink-0 text-indigo-500" />
                  <span className="truncate flex-1 text-left leading-[1.35]">{boundName}</span>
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
                </>
              ) : (
                <>
                  <span className="w-3.5 h-3.5 rounded bg-slate-800/80 flex items-center justify-center shrink-0 text-slate-400">
                    <Plus size={9.5} strokeWidth={2.5} />
                  </span>
                  <span className="truncate leading-[1.35]">Expedition</span>
                </>
              )}
            </button>
          )}
        />

        {/* Category / Tag Pill — Compact icon-only at lg, full fixed slot at xl+, no # prefix */}
        <button
          ref={tagBtnRef}
          type="button"
          onClick={() => {
            if (openPicker === 'tag') {
              closeTagPopover();
            } else {
              openTagPopover();
            }
          }}
          className={cn(
            'inline-flex items-center justify-center xl:justify-start gap-1.5 px-0 xl:px-2 h-6 w-6 xl:w-[108px] 2xl:w-[128px] shrink-0 rounded-md text-xs leading-normal transition-colors cursor-pointer whitespace-nowrap',
            tagStyle
              ? cn('border font-semibold', tagStyle.bg, tagStyle.border, tagStyle.text)
              : catStyle
              ? cn('border font-semibold', catStyle.bg, catStyle.border, catStyle.text)
              : 'border border-dashed border-slate-700/80 hover:border-slate-500 bg-transparent text-slate-400 hover:text-slate-200 font-medium'
          )}
          title={tagButtonTitle}
        >
          {tagStyle || catStyle ? (
            <>
              <span
                className={cn(
                  'w-2 h-2 rounded-full shrink-0',
                  tagStyle ? tagStyle.dot : catStyle!.dot
                )}
              />
              <span className="hidden xl:inline truncate flex-1 text-left leading-[1.35]">
                {selectedTag ? selectedTag.name : selectedCategory?.name}
              </span>
            </>
          ) : (
            <>
              <TagIcon size={11} className="shrink-0 text-slate-400" />
              <span className="hidden xl:inline truncate leading-[1.35]">Tag</span>
            </>
          )}
        </button>

        {/* Borderless Monospace Clock (fixed width prevents shift between 0:00:00 and 25:00) */}
        <button
          type="button"
          onClick={onOpenExplore}
          className={cn(
            'w-[56px] h-6 flex items-center justify-end font-mono text-xs font-bold leading-none tabular-nums px-1 rounded-md transition-colors shrink-0 cursor-pointer hover:bg-slate-900/50',
            isActiveModePaused
              ? 'text-slate-400'
              : isCountdownResting
              ? 'ld-emerald'
              : isActiveModeRunning
              ? 'ld-indigo'
              : 'text-slate-300 hover:text-slate-100'
          )}
          title={isCountdownLike ? 'Open Timer in Explore' : 'Open Stopwatch in Explore'}
        >
          {displayClock}
        </button>

        {/* Circular Action Controls — Equal w-6 h-6 circles inside a fixed 54px slot */}
        <div className="w-[54px] h-6 flex items-center justify-end gap-1.5 shrink-0">
          {!isCountdown && stopwatch.isRunning ? (
            <>
              {stopwatch.isPaused ? (
                <button
                  type="button"
                  onClick={onStopStopwatch}
                  className="w-6 h-6 rounded-full flex items-center justify-center bg-rose-600 hover:bg-rose-500 text-white shadow-sm transition-all active:scale-95 cursor-pointer shrink-0"
                  title="Stop & save to Ledger"
                  aria-label="Stop Stopwatch"
                >
                  <Square size={9} className="fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPauseStopwatch}
                  className="w-6 h-6 rounded-full flex items-center justify-center border border-indigo-500/50 bg-indigo-500/10 hover:bg-indigo-500/20 ld-indigo transition-all active:scale-95 cursor-pointer shrink-0"
                  title="Pause (starts pause entry)"
                  aria-label="Pause Stopwatch"
                >
                  <Pause size={11} />
                </button>
              )}

              {stopwatch.isPaused ? (
                <button
                  type="button"
                  onClick={onResumeStopwatch}
                  className="w-6 h-6 rounded-full flex items-center justify-center bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition-all active:scale-95 cursor-pointer shrink-0"
                  title="Resume (logs pause if >= 1m)"
                  aria-label="Resume Stopwatch"
                >
                  <Play size={11} className="fill-current ml-0.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStopStopwatch}
                  className="w-6 h-6 rounded-full flex items-center justify-center bg-rose-600 hover:bg-rose-500 text-white shadow-sm transition-all active:scale-95 cursor-pointer shrink-0"
                  title="Stop & save to Ledger"
                  aria-label="Stop Stopwatch"
                >
                  <Square size={9} className="fill-current" />
                </button>
              )}
            </>
          ) : (
            <>
              {canResetCountdown && (
                <button
                  type="button"
                  onClick={onResetCountdown}
                  className="w-6 h-6 rounded-full flex items-center justify-center border border-slate-700/80 bg-slate-900/60 hover:bg-slate-800 text-slate-400 hover:text-slate-100 transition-all active:scale-95 cursor-pointer shrink-0"
                  title="Reset Countdown"
                  aria-label="Reset Countdown"
                >
                  <RotateCcw size={11} />
                </button>
              )}
              <button
                type="button"
                onClick={handleTogglePlayPause}
                className={cn(
                  'w-6 h-6 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0',
                  isStopwatchResting
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                    : showPauseControl
                    ? 'border border-indigo-500/55 bg-indigo-500/12 hover:bg-indigo-500/22 ld-indigo'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
                )}
                title={
                  isCountdown
                    ? isCountdownActive
                      ? 'Pause Pomodoro'
                      : isCountdownOvertime
                      ? 'Start Next Focus'
                      : 'Start Pomodoro Countdown'
                    : isStopwatchResting
                    ? willStopwatchRestContinue
                      ? 'Start Next Task'
                      : 'Finish Rest'
                    : 'Start Stopwatch'
                }
                aria-label={
                  showPauseControl
                    ? 'Pause'
                    : isCountdownOvertime
                    ? 'Start Focus'
                    : isStopwatchResting
                    ? willStopwatchRestContinue
                      ? 'Start Next Task'
                      : 'Finish Rest'
                    : 'Start'
                }
              >
                {showPauseControl ? (
                  <Pause size={11} />
                ) : isStopwatchResting && !willStopwatchRestContinue ? (
                  <Square size={9} className="fill-current" />
                ) : (
                  <Play size={11} className="fill-current ml-0.5" />
                )}
              </button>
            </>
          )}
        </div>

        {/* Horizontal Sliding Pill Mode Switch (h-6 = 24px, flush with Play button & right stats) */}
        <button
          type="button"
          onClick={handleToggleMode}
          role="switch"
          aria-checked={isCountdown}
          aria-label={
            isCountdown
              ? 'Pomodoro Countdown mode (click for Stopwatch)'
              : 'Stopwatch mode (click for Pomodoro Countdown)'
          }
          title={
            isCountdown
              ? 'Mode: Pomodoro — click to switch seamlessly to Stopwatch'
              : 'Mode: Stopwatch — click to switch seamlessly to Pomodoro'
          }
          className="relative flex items-center justify-between w-[44px] h-6 p-[2px] rounded-full header-mode-track shrink-0 cursor-pointer transition-colors hover:border-indigo-500/50"
        >
          {/* Sliding Circular Thumb */}
          <span
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute left-[2px] top-[2px] w-[18px] h-[18px] rounded-full header-mode-thumb transition-transform duration-200 ease-out',
              isCountdown ? 'translate-x-[20px]' : 'translate-x-0'
            )}
          />

          {/* Left Slot: Stopwatch (Count-up) */}
          <span className="relative z-10 w-[18px] h-[18px] flex items-center justify-center">
            <Clock
              size={10.5}
              strokeWidth={2.25}
              className={cn(
                'transition-colors duration-200',
                !isCountdown ? 'header-mode-icon-active' : 'text-slate-500'
              )}
            />
            {isCountdown && stopwatch.isRunning && (
              <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-indigo-500" />
            )}
          </span>

          {/* Right Slot: Pomodoro Countdown */}
          <span className="relative z-10 w-[18px] h-[18px] flex items-center justify-center">
            <Hourglass
              size={10.5}
              strokeWidth={2.25}
              className={cn(
                'transition-colors duration-200',
                isCountdown ? 'header-mode-icon-active' : 'text-slate-500'
              )}
            />
            {!isCountdown && isCountdownActive && (
              <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-indigo-500" />
            )}
          </span>
        </button>
      </div>

      {/* Shared Two-Column Cascading Category -> Tag Popover */}
      {openPicker === 'tag' && (
        <CategoryTagCascaderPopover
          anchorElement={tagBtnRef.current}
          categories={categories}
          tags={tags}
          selectedCategoryId={effectiveCategoryId}
          selectedTagId={effectiveTagId}
          onSelect={handleSelectCategoryTag}
          onCreateTag={onCreateTag}
          onRequestClose={closeTagPopover}
        />
      )}

      {/* Mobile / Narrow Full Config Popover */}
      {openPicker === 'mobile' && (
        <PopoverPortal
          anchorElement={mobileBtnRef.current}
          onRequestClose={() => {
            setOpenPicker('none');
            setMobileExpExpanded(false);
          }}
          preferPlacement="below"
          showArrow={false}
        >
          <div className="w-[336px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-76px)] flex flex-col rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden">
            {/* Pinned Header */}
            <div className="flex items-center justify-between px-3.5 pt-3 pb-2 shrink-0">
              <span className="text-xs font-bold text-slate-100">Quick Timer</span>
              <button
                type="button"
                onClick={() => {
                  setOpenPicker('none');
                  setMobileExpExpanded(false);
                }}
                className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer rounded-lg hover:bg-slate-800/60 transition-colors"
                aria-label="Close Quick Timer"
              >
                <X size={14} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-3.5 pb-3 space-y-2.5">
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950/80 border border-slate-800">
                <button
                  type="button"
                  onClick={() => switchMode('stopwatch')}
                  className={cn(
                    'flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                    !isCountdown
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  <Clock size={12} />
                  <span>Stopwatch</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('countdown')}
                  className={cn(
                    'flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                    isCountdown
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  <Hourglass size={12} />
                  <span>Pomodoro</span>
                </button>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {isStopwatchPausedInput
                    ? 'Pause Reason'
                    : hasExpedition
                    ? 'Session Goal'
                    : 'Activity'}
                </div>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={headerInputValue}
                    onCompositionStart={handleHeaderCompositionStart}
                    onCompositionEnd={handleHeaderCompositionEnd}
                    onChange={handleHeaderInputChangeEvent}
                    placeholder={
                      isStopwatchPausedInput
                        ? 'Pause reason...'
                        : hasExpedition
                        ? 'Session goal...'
                        : 'What are you working on?'
                    }
                    className="w-full bg-slate-950/80 border border-slate-700 rounded-lg pl-3 pr-7 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 theme-caret"
                  />
                  {headerInputValue.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleHeaderInputChange('')}
                      className="absolute right-2 p-0.5 rounded text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
                      aria-label="Clear input"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Expandable Expedition Picker (No nested floating window) */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Expedition
                </div>
                <button
                  type="button"
                  onClick={() => setMobileExpExpanded((v) => !v)}
                  className={cn(
                    'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer',
                    boundName
                      ? 'bg-indigo-500/10 border-indigo-500/40 text-slate-100'
                      : 'bg-slate-950/80 border-slate-700 text-slate-400 hover:text-slate-200',
                    mobileExpExpanded && 'border-indigo-500/70'
                  )}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Sword
                      size={12}
                      className={cn('shrink-0', boundName ? 'text-indigo-500' : 'text-slate-500')}
                    />
                    <span className="truncate">{boundName || 'Misc / No Expedition'}</span>
                  </span>
                  <ChevronDown
                    size={13}
                    className={cn(
                      'shrink-0 text-slate-400 transition-transform duration-150',
                      mobileExpExpanded && 'rotate-180'
                    )}
                  />
                </button>

                {mobileExpExpanded && (
                  <ExpeditionTreePicker
                    dungeons={dungeons}
                    majorDungeons={majorDungeons}
                    selectedId={boundId}
                    clearOptionLabel="Misc / No Expedition"
                    timePerRoom={timePerRoom}
                    embedded
                    onSelect={(sel) => {
                      handleSelectExpeditionItem(sel);
                      setMobileExpExpanded(false);
                    }}
                  />
                )}
              </div>

              {/* Inline Two-Column Cascading Category -> Tag Picker */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Category & Tag
                  </span>
                  {(selectedCategory || selectedTag) && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300 truncate max-w-[185px]">
                      <span
                        className={cn(
                          'w-1.5 h-1.5 rounded-full shrink-0',
                          tagStyle ? tagStyle.dot : catStyle!.dot
                        )}
                      />
                      <span className="truncate">
                        {selectedCategory && selectedTag
                          ? `${selectedCategory.name} · ${selectedTag.name}`
                          : selectedTag
                          ? selectedTag.name
                          : selectedCategory?.name}
                      </span>
                    </span>
                  )}
                </div>

                {mobileExpExpanded ? (
                  <button
                    type="button"
                    onClick={() => setMobileExpExpanded(false)}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer',
                      tagStyle || catStyle
                        ? 'bg-slate-950/60 border-slate-700/80 text-slate-100'
                        : 'bg-slate-950/80 border-slate-700 text-slate-400 hover:text-slate-200'
                    )}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      {tagStyle || catStyle ? (
                        <span
                          className={cn(
                            'w-2 h-2 rounded-full shrink-0',
                            tagStyle ? tagStyle.dot : catStyle!.dot
                          )}
                        />
                      ) : (
                        <TagIcon size={12} className="shrink-0 text-slate-500" />
                      )}
                      <span className="truncate">
                        {selectedCategory && selectedTag
                          ? `${selectedCategory.name} · ${selectedTag.name}`
                          : selectedTag
                          ? selectedTag.name
                          : selectedCategory
                          ? selectedCategory.name
                          : 'Pick Category or Tag'}
                      </span>
                    </span>
                    <ChevronDown size={13} className="shrink-0 text-slate-400" />
                  </button>
                ) : (
                  <CategoryTagCascaderPanel
                    categories={categories}
                    tags={tags}
                    selectedCategoryId={effectiveCategoryId}
                    selectedTagId={effectiveTagId}
                    onSelect={handleSelectCategoryTag}
                    onCreateTag={onCreateTag}
                    embedded
                  />
                )}
              </div>
            </div>

            {/* Pinned Footer */}
            <div className="flex justify-between items-center px-3.5 py-2.5 border-t border-slate-800 bg-slate-900 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOpenPicker('none');
                  setMobileExpExpanded(false);
                  onOpenExplore();
                }}
                className="text-xs font-bold ld-indigo hover:underline cursor-pointer"
              >
                Detailed Timer
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenPicker('none');
                  setMobileExpExpanded(false);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </PopoverPortal>
      )}
    </div>
  );
};
