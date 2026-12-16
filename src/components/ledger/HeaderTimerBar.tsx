import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Sword,
  Tag as TagIcon,
  Timer as TimerIcon,
  Coins,
  X,
  Check,
} from 'lucide-react';
import type { Dungeon, LedgerCategory, MajorDungeon, Tag } from '../../types';
import { useTimerStore } from '../../hooks/useTimerStore';
import { TAG_COLOR_STYLES } from '../../lib/tags';
import {
  resolveCategoryFromTag,
  resolveTagAndCategoryFromDungeon,
} from '../../lib/ledgerUtils';
import { PopoverPortal } from '../common/PopoverPortal';
import { DurationText } from '../common/DurationText';
import { cn, getDungeonProgress } from '../../lib/utils';

interface HeaderTimerBarProps {
  categories: LedgerCategory[];
  tags: Tag[];
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  isCountdownActive: boolean;
  isCountdownResting: boolean;
  currentDungeon: Dungeon | null;
  onStartStopwatch: () => void;
  onPauseStopwatch: () => void;
  onResumeStopwatch: () => void;
  onStopStopwatch: () => void;
  onSelectExpedition: (dungeonId: string | null) => void;
  onOpenExplore: () => void;
}

function formatClockHMS(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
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
  currentDungeon,
  onStartStopwatch,
  onPauseStopwatch,
  onResumeStopwatch,
  onStopStopwatch,
  onSelectExpedition,
  onOpenExplore,
}) => {
  const { stopwatch, patchStopwatch, timeLeft, setTimerMode } = useTimerStore();
  const [tickNow, setTickNow] = useState(() => Date.now());
  const [openPicker, setOpenPicker] = useState<'none' | 'tag' | 'expedition' | 'mobile'>('none');

  const tagBtnRef = useRef<HTMLButtonElement | null>(null);
  const expBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!stopwatch.isRunning) return;
    const id = window.setInterval(() => setTickNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [stopwatch.isRunning]);

  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived).sort((a, b) => a.order - b.order),
    [categories]
  );
  const activeTags = useMemo(() => tags.filter((t) => !t.archived), [tags]);
  const activeDungeons = useMemo(
    () => dungeons.filter((d) => d.status === 'active'),
    [dungeons]
  );

  const selectedCategory = activeCategories.find((c) => c.id === stopwatch.categoryId) || null;
  const selectedTag = activeTags.find((t) => t.id === stopwatch.tagId) || null;
  const boundDungeon =
    (stopwatch.expeditionId && dungeons.find((d) => d.id === stopwatch.expeditionId)) || null;
  const boundProgress = useMemo(
    () => (boundDungeon ? getDungeonProgress(boundDungeon, dungeons) : null),
    [boundDungeon, dungeons]
  );

  const elapsedSec = useMemo(() => {
    if (!stopwatch.isRunning) return 0;
    if (stopwatch.isPaused && stopwatch.pauseStartMs) {
      return Math.max(0, Math.floor((tickNow - stopwatch.pauseStartMs) / 1000));
    }
    const segSec = stopwatch.segmentStartMs
      ? Math.max(0, Math.floor((tickNow - stopwatch.segmentStartMs) / 1000))
      : 0;
    return stopwatch.accumulatedSec + segSec;
  }, [stopwatch, tickNow]);

  const catStyle = selectedCategory ? TAG_COLOR_STYLES[selectedCategory.color] : null;
  const tagStyle = selectedTag ? TAG_COLOR_STYLES[selectedTag.color] : null;

  const handleTogglePlayPause = () => {
    if (!stopwatch.isRunning) {
      setTimerMode('stopwatch');
      onStartStopwatch();
    } else if (stopwatch.isPaused) {
      onResumeStopwatch();
    } else {
      onPauseStopwatch();
    }
  };

  const handlePickExpedition = (dungeonId: string | null) => {
    onSelectExpedition(dungeonId);
    if (dungeonId) {
      const d = dungeons.find((x) => x.id === dungeonId);
      const resolved = resolveTagAndCategoryFromDungeon(
        dungeonId,
        dungeons,
        majorDungeons,
        activeTags,
        activeCategories
      );
      patchStopwatch({
        expeditionId: dungeonId,
        event: stopwatch.event.trim() ? stopwatch.event : d?.name || '',
        categoryId: resolved.categoryId,
        tagId: resolved.tagId,
      });
    } else {
      patchStopwatch({ expeditionId: null });
    }
    setOpenPicker('none');
  };

  const handlePickTag = (tagId: string | undefined) => {
    const linkedCat = resolveCategoryFromTag(tagId, activeTags, stopwatch.categoryId);
    patchStopwatch({ tagId, categoryId: linkedCat });
    setOpenPicker('none');
  };

  const handlePickCategory = (categoryId: string | null) => {
    const curTag = stopwatch.tagId ? activeTags.find((t) => t.id === stopwatch.tagId) : undefined;
    const shouldClearTag = curTag?.categoryId && categoryId && curTag.categoryId !== categoryId;
    patchStopwatch({
      categoryId,
      ...(shouldClearTag ? { tagId: undefined } : {}),
    });
  };

  // Countdown running and stopwatch idle -> crisp Countdown status pill
  if (isCountdownActive && !stopwatch.isRunning) {
    return (
      <div className="flex items-center gap-2 flex-1 min-w-0 max-w-[540px]">
        <button
          type="button"
          onClick={onOpenExplore}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-indigo-500/45 text-xs font-bold text-slate-100 hover:border-indigo-400 transition-colors min-w-0 cursor-pointer"
        >
          <TimerIcon size={14} className="shrink-0 text-indigo-500" />
          <span className="truncate max-w-[120px] sm:max-w-[200px]">
            {isCountdownResting ? 'Resting' : currentDungeon?.name || 'Countdown Focus'}
          </span>
          <span className="font-mono tabular-nums ld-indigo shrink-0">
            {formatClockHMS(timeLeft)}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0 max-w-[540px]">
      {/* Mobile Compact Pill */}
      <div className="flex sm:hidden items-center gap-1 min-w-0">
        <button
          ref={mobileBtnRef}
          type="button"
          onClick={() => setOpenPicker(openPicker === 'mobile' ? 'none' : 'mobile')}
          className={cn(
            'flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs min-w-0 transition-colors',
            stopwatch.isRunning
              ? stopwatch.isPaused
                ? 'bg-slate-900 border-amber-500/55 text-slate-100'
                : 'bg-slate-900 border-indigo-500/50 text-slate-100'
              : 'bg-slate-900/75 border-slate-800 text-slate-200'
          )}
        >
          <span
            className={cn(
              'w-2 h-2 rounded-full shrink-0',
              stopwatch.isRunning
                ? stopwatch.isPaused
                  ? 'bg-amber-500'
                  : 'bg-indigo-500 animate-pulse'
                : catStyle
                ? catStyle.dot
                : 'bg-slate-500'
            )}
          />
          <span className="truncate max-w-[92px] font-semibold text-slate-100">
            {stopwatch.isPaused
              ? stopwatch.pauseEvent || 'Paused'
              : stopwatch.event.trim() || boundDungeon?.name || 'Track now'}
          </span>
          {stopwatch.isRunning && (
            <span
              className={cn(
                'font-mono text-[11px] font-bold tabular-nums shrink-0',
                stopwatch.isPaused ? 'ld-amber' : 'ld-indigo'
              )}
            >
              {formatClockHMS(elapsedSec)}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={handleTogglePlayPause}
          className={cn(
            'p-1.5 rounded-xl border transition-colors shrink-0',
            stopwatch.isRunning && !stopwatch.isPaused
              ? 'bg-slate-900 border-amber-500/50 ld-amber'
              : 'bg-indigo-600 border-indigo-500 text-white'
          )}
          aria-label={stopwatch.isRunning && !stopwatch.isPaused ? 'Pause' : 'Start'}
        >
          {stopwatch.isRunning && !stopwatch.isPaused ? <Pause size={13} /> : <Play size={13} />}
        </button>

        {stopwatch.isRunning && (
          <button
            type="button"
            onClick={onStopStopwatch}
            className="p-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white shrink-0"
            aria-label="Stop"
          >
            <Square size={12} />
          </button>
        )}
      </div>

      {/* Desktop Airy Toggl-Style Controls */}
      <div className="hidden sm:flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
        {/* Lightweight Activity Input */}
        <div
          className={cn(
            'flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition-colors flex-1 min-w-[84px] max-w-[205px] bg-slate-900/65',
            stopwatch.isPaused
              ? 'border-amber-500/55'
              : stopwatch.isRunning
              ? 'border-indigo-500/50'
              : 'border-slate-800/80 focus-within:border-indigo-500/60'
          )}
        >
          {stopwatch.isPaused && (
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider ld-amber shrink-0">
              <Pause size={10} />
              Pause
            </span>
          )}
          <input
            type="text"
            value={stopwatch.isPaused ? stopwatch.pauseEvent : stopwatch.event}
            onChange={(e) =>
              stopwatch.isPaused
                ? patchStopwatch({ pauseEvent: e.target.value })
                : patchStopwatch({ event: e.target.value })
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !stopwatch.isRunning) {
                handleTogglePlayPause();
              }
            }}
            placeholder={stopwatch.isPaused ? 'Reason...' : 'What are you doing?'}
            className="w-full min-w-0 bg-transparent text-xs font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
        </div>

        {/* Category / Tag Pill */}
        <button
          ref={tagBtnRef}
          type="button"
          onClick={() => setOpenPicker(openPicker === 'tag' ? 'none' : 'tag')}
          className={cn(
            'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors min-w-0 max-w-[110px] shrink overflow-hidden cursor-pointer',
            tagStyle
              ? cn(tagStyle.bg, tagStyle.border, tagStyle.text)
              : catStyle
              ? cn(catStyle.bg, catStyle.border, catStyle.text)
              : 'bg-slate-900/65 border-slate-800/80 text-slate-400 hover:text-slate-100 hover:border-slate-700'
          )}
          title="Pick Category / Tag"
        >
          <span
            className={cn(
              'w-2 h-2 rounded-full shrink-0',
              tagStyle ? tagStyle.dot : catStyle ? catStyle.dot : 'bg-slate-500'
            )}
          />
          <span className="truncate">
            {selectedTag
              ? `#${selectedTag.name}`
              : selectedCategory
              ? selectedCategory.name
              : 'Category'}
          </span>
        </button>

        {/* Expedition Pill (with miniature progress bar when bound) */}
        <button
          ref={expBtnRef}
          type="button"
          onClick={() => setOpenPicker(openPicker === 'expedition' ? 'none' : 'expedition')}
          className={cn(
            'flex items-center gap-1.5 px-2.5 py-1 rounded-xl border transition-colors min-w-0 max-w-[148px] shrink overflow-hidden cursor-pointer',
            boundDungeon
              ? 'bg-slate-900/80 border-indigo-500/45 hover:border-indigo-400 text-slate-100'
              : 'bg-slate-900/65 border-slate-800/80 text-slate-400 hover:text-slate-100 hover:border-slate-700 py-1.5'
          )}
          title={
            boundDungeon
              ? `Expedition active (${boundDungeon.name}): earns 1 coin/focus min`
              : 'Bind an Expedition to earn focus coins'
          }
        >
          <Sword
            size={12}
            className={cn('shrink-0', boundDungeon ? 'text-indigo-500' : 'text-slate-500')}
          />
          {boundDungeon ? (
            <div className="flex flex-col min-w-0 text-left">
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-[11px] font-bold text-slate-100 truncate leading-tight">
                  {boundDungeon.name}
                </span>
                <Coins size={10} className="shrink-0 text-amber-500" />
              </div>
              {boundProgress && (
                <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                  {!boundProgress.isOpenEnded && (
                    <div className="w-10 shrink-0 h-1 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          boundProgress.isComplete ? 'bg-emerald-500' : 'bg-indigo-500'
                        )}
                        style={{ width: `${Math.min(100, boundProgress.percent)}%` }}
                      />
                    </div>
                  )}
                  <span className="text-[9px] text-slate-400 tabular-nums leading-tight whitespace-nowrap">
                    <DurationText minutes={boundProgress.completedMinutes} />
                  </span>
                </div>
              )}
            </div>
          ) : (
            <span className="text-[11px] font-semibold">Misc</span>
          )}
        </button>

        {/* Ticking Clock (click opens Explore) */}
        <button
          type="button"
          onClick={onOpenExplore}
          className={cn(
            'font-mono text-xs font-black tabular-nums px-2 py-1 rounded-lg transition-colors shrink-0 cursor-pointer',
            stopwatch.isRunning
              ? stopwatch.isPaused
                ? 'ld-amber bg-slate-900/80 border border-amber-500/40'
                : 'ld-indigo bg-slate-900/80 border border-indigo-500/40'
              : 'text-slate-400 hover:text-slate-100'
          )}
          title="Open detailed Timer view"
        >
          {formatClockHMS(elapsedSec)}
        </button>

        {/* Play / Pause / Stop */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleTogglePlayPause}
            className={cn(
              'p-1.5 rounded-xl border transition-colors cursor-pointer',
              stopwatch.isRunning && !stopwatch.isPaused
                ? 'bg-slate-900 hover:bg-slate-800 border-amber-500/50 ld-amber'
                : 'bg-indigo-600 hover:bg-indigo-500 border-indigo-500 text-white shadow-sm'
            )}
            title={
              !stopwatch.isRunning
                ? 'Start Stopwatch'
                : stopwatch.isPaused
                ? 'Resume (logs pause if >= 1m)'
                : 'Pause (starts pause entry)'
            }
            aria-label="Play or Pause"
          >
            {stopwatch.isRunning && !stopwatch.isPaused ? <Pause size={13} /> : <Play size={13} />}
          </button>

          {stopwatch.isRunning && (
            <button
              type="button"
              onClick={onStopStopwatch}
              className="p-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white transition-colors shadow-sm cursor-pointer"
              title="Stop & save to Ledger"
              aria-label="Stop"
            >
              <Square size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Category & Tag Popover */}
      {openPicker === 'tag' && (
        <PopoverPortal
          anchorElement={tagBtnRef.current}
          onRequestClose={() => setOpenPicker('none')}
          preferPlacement="below"
          showArrow={false}
        >
          <div className="w-72 rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-100">
              <span className="flex items-center gap-1.5">
                <TagIcon size={13} className="text-indigo-500" />
                Category & Linked Tags
              </span>
              <button
                type="button"
                onClick={() => {
                  patchStopwatch({ categoryId: null, tagId: undefined });
                  setOpenPicker('none');
                }}
                className="text-[11px] font-semibold text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {activeCategories.map((c) => {
                const st = TAG_COLOR_STYLES[c.color];
                const isSel = stopwatch.categoryId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handlePickCategory(c.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer',
                      isSel
                        ? st.activeBg
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                    )}
                  >
                    <span className={cn('w-2 h-2 rounded-full shrink-0', st.dot)} />
                    <span>{c.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2.5 border-t border-slate-800 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Tags (Auto-fills Category)
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {activeTags
                  .filter(
                    (t) => !stopwatch.categoryId || !t.categoryId || t.categoryId === stopwatch.categoryId
                  )
                  .map((t) => {
                    const st = TAG_COLOR_STYLES[t.color];
                    const isSel = stopwatch.tagId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handlePickTag(t.id)}
                        className={cn(
                          'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer',
                          isSel
                            ? st.activeBg
                            : cn(st.bg, st.border, st.text, 'hover:opacity-90')
                        )}
                      >
                        <span className={cn('w-1.5 h-1.5 rounded-full', st.dot)} />
                        <span>#{t.name}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </PopoverPortal>
      )}

      {/* Expedition Popover */}
      {openPicker === 'expedition' && (
        <PopoverPortal
          anchorElement={expBtnRef.current}
          onRequestClose={() => setOpenPicker('none')}
          preferPlacement="below"
          showArrow={false}
        >
          <div className="w-72 rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <Sword size={13} className="text-indigo-500" />
              Bind Expedition Focus
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Coins (1/min) accrue only while an Expedition is active. Choose Misc to log general tasks quietly.
            </p>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              <button
                type="button"
                onClick={() => handlePickExpedition(null)}
                className={cn(
                  'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                  !stopwatch.expeditionId
                    ? 'bg-indigo-600 border-indigo-500 text-white'
                    : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                )}
              >
                <span>Misc / No Expedition (0 coins)</span>
                {!stopwatch.expeditionId && <Check size={13} />}
              </button>
              {activeDungeons.map((d) => {
                const isSel = stopwatch.expeditionId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handlePickExpedition(d.id)}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                      isSel
                        ? 'bg-indigo-600 border-indigo-500 text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-200 hover:border-slate-700'
                    )}
                  >
                    <span className="truncate">{d.name}</span>
                    <Coins size={12} className={isSel ? 'text-white shrink-0' : 'text-amber-500 shrink-0'} />
                  </button>
                );
              })}
            </div>
          </div>
        </PopoverPortal>
      )}

      {/* Mobile Full Config Popover */}
      {openPicker === 'mobile' && (
        <PopoverPortal
          anchorElement={mobileBtnRef.current}
          onRequestClose={() => setOpenPicker('none')}
          preferPlacement="below"
          showArrow={false}
        >
          <div className="w-76 max-w-[calc(100vw-24px)] rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-100">Quick Timer</span>
              <button
                type="button"
                onClick={() => setOpenPicker('none')}
                className="p-1 text-slate-400 hover:text-slate-100"
              >
                <X size={14} />
              </button>
            </div>
            <input
              type="text"
              value={stopwatch.isPaused ? stopwatch.pauseEvent : stopwatch.event}
              onChange={(e) =>
                stopwatch.isPaused
                  ? patchStopwatch({ pauseEvent: e.target.value })
                  : patchStopwatch({ event: e.target.value })
              }
              placeholder={stopwatch.isPaused ? 'Pause reason...' : 'What are you doing?'}
              className="w-full bg-slate-950/80 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Category</div>
              <div className="flex flex-wrap gap-1">
                {activeCategories.map((c) => {
                  const st = TAG_COLOR_STYLES[c.color];
                  const isSel = stopwatch.categoryId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handlePickCategory(c.id)}
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border',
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
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Expedition</div>
              <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
                <button
                  type="button"
                  onClick={() => handlePickExpedition(null)}
                  className={cn(
                    'px-2 py-1 rounded-lg text-[11px] font-bold border',
                    !stopwatch.expeditionId
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300'
                  )}
                >
                  Misc (0 coins)
                </button>
                {activeDungeons.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handlePickExpedition(d.id)}
                    className={cn(
                      'px-2 py-1 rounded-lg text-[11px] font-bold border max-w-[140px] truncate',
                      stopwatch.expeditionId === d.id
                        ? 'bg-indigo-600 border-indigo-500 text-white'
                        : 'bg-slate-950/60 border-slate-800 text-slate-300'
                    )}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-between items-center pt-1 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setOpenPicker('none');
                  onOpenExplore();
                }}
                className="text-xs font-bold ld-indigo hover:underline"
              >
                Detailed Timer
              </button>
              <button
                type="button"
                onClick={() => setOpenPicker('none')}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold"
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
