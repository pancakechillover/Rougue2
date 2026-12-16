import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Sword,
  Coins,
  Pin,
  Tag as TagIcon,
  AlertCircle,
  ChevronDown,
  Check,
} from 'lucide-react';
import type {
  Dungeon,
  LedgerCategory,
  LedgerFavorite,
  MajorDungeon,
  Tag,
} from '../../types';
import { useTimerStore } from '../../hooks/useTimerStore';
import { TAG_COLOR_STYLES } from '../../lib/tags';
import {
  generateLedgerId,
  resolveCategoryFromTag,
  resolveTagAndCategoryFromDungeon,
} from '../../lib/ledgerUtils';
import { PopoverPortal } from '../common/PopoverPortal';
import { cn } from '../../lib/utils';

interface StopwatchPanelProps {
  categories: LedgerCategory[];
  tags: Tag[];
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  favorites: LedgerFavorite[];
  onUpdateFavorites: (next: LedgerFavorite[]) => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onSelectExpedition: (dungeonId: string | null) => void;
  onResolveIdle?: (action: 'keep' | 'split' | 'discard', idleStartMs: number) => void;
}

const IDLE_THRESHOLD_MS = 20 * 60_000;

function formatHMS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const StopwatchPanel: React.FC<StopwatchPanelProps> = ({
  categories,
  tags,
  dungeons,
  majorDungeons,
  favorites,
  onUpdateFavorites,
  onStart,
  onPause,
  onResume,
  onStop,
  onSelectExpedition,
  onResolveIdle,
}) => {
  const { stopwatch, patchStopwatch } = useTimerStore();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [idleAlert, setIdleAlert] = useState<{ awayMs: number; leftAtMs: number } | null>(null);
  const [openMenu, setOpenMenu] = useState<'none' | 'category' | 'tag' | 'expedition'>('none');

  const hiddenAtRef = useRef<number | null>(null);
  const catBtnRef = useRef<HTMLButtonElement | null>(null);
  const tagBtnRef = useRef<HTMLButtonElement | null>(null);
  const expBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!stopwatch.isRunning) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [stopwatch.isRunning]);

  useEffect(() => {
    const onVisChange = () => {
      if (document.hidden) {
        if (stopwatch.isRunning && !stopwatch.isPaused) {
          hiddenAtRef.current = Date.now();
        }
      } else if (hiddenAtRef.current && stopwatch.isRunning && !stopwatch.isPaused) {
        const away = Date.now() - hiddenAtRef.current;
        if (away >= IDLE_THRESHOLD_MS) {
          setIdleAlert({ awayMs: away, leftAtMs: hiddenAtRef.current });
        }
        hiddenAtRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [stopwatch.isRunning, stopwatch.isPaused]);

  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived).sort((a, b) => a.order - b.order),
    [categories]
  );
  const activeTags = useMemo(() => tags.filter((t) => !t.archived), [tags]);
  const activeDungeons = useMemo(() => dungeons.filter((d) => d.status === 'active'), [dungeons]);

  const activeElapsedSec = useMemo(() => {
    if (!stopwatch.isRunning) return 0;
    if (stopwatch.isPaused) return stopwatch.accumulatedSec;
    const seg = stopwatch.segmentStartMs
      ? Math.max(0, Math.floor((nowMs - stopwatch.segmentStartMs) / 1000))
      : 0;
    return stopwatch.accumulatedSec + seg;
  }, [stopwatch, nowMs]);

  const pauseElapsedSec = useMemo(() => {
    if (!stopwatch.isRunning || !stopwatch.isPaused || !stopwatch.pauseStartMs) return 0;
    return Math.max(0, Math.floor((nowMs - stopwatch.pauseStartMs) / 1000));
  }, [stopwatch, nowMs]);

  const boundDungeon = stopwatch.expeditionId
    ? dungeons.find((d) => d.id === stopwatch.expeditionId) || null
    : null;
  const selectedCategory = activeCategories.find((c) => c.id === stopwatch.categoryId) || null;
  const selectedTag = activeTags.find((t) => t.id === stopwatch.tagId) || null;

  const catStyle = selectedCategory ? TAG_COLOR_STYLES[selectedCategory.color] : null;
  const tagStyle = selectedTag ? TAG_COLOR_STYLES[selectedTag.color] : null;

  const isPinned = favorites.some(
    (f) => f.event.trim().toLowerCase() === stopwatch.event.trim().toLowerCase()
  );

  const handlePinFavorite = () => {
    const label = stopwatch.event.trim();
    if (!label || isPinned) return;
    onUpdateFavorites([
      ...favorites,
      {
        id: generateLedgerId('fav'),
        event: label,
        categoryId: stopwatch.categoryId,
        tagId: stopwatch.tagId,
        dungeonId: stopwatch.expeditionId || undefined,
      },
    ]);
  };

  return (
    <div className="w-full max-w-xl mx-auto flex flex-col items-center space-y-6 py-2">
      {/* Idle Detection Banner */}
      {idleAlert && (
        <div className="w-full p-3.5 rounded-2xl bg-slate-800/80 border border-amber-500/45 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-100">
            <AlertCircle size={16} className="shrink-0 ld-amber" />
            <span>
              Away for <strong>{Math.round(idleAlert.awayMs / 60_000)}m</strong> while tracking.
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                onResolveIdle?.('keep', idleAlert.leftAtMs);
                setIdleAlert(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-bold"
            >
              Keep All
            </button>
            <button
              type="button"
              onClick={() => {
                onResolveIdle?.('split', idleAlert.leftAtMs);
                setIdleAlert(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold"
            >
              Split Idle
            </button>
            <button
              type="button"
              onClick={() => {
                onResolveIdle?.('discard', idleAlert.leftAtMs);
                setIdleAlert(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Mode Badge + Main Clock (clean monochrome digits matching Timer.tsx) */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/70 border border-slate-700/70 text-[11px] font-bold">
          {boundDungeon ? (
            <>
              <Sword size={12} className="text-indigo-500 shrink-0" />
              <span className="text-slate-100">{boundDungeon.name}</span>
              <span className="inline-flex items-center gap-1 ld-amber">
                <Coins size={11} className="text-amber-500 shrink-0" /> 1/min
              </span>
            </>
          ) : (
            <span className="text-slate-300">Misc Stopwatch · Ledger Only (0 coins)</span>
          )}
        </div>

        <div className="text-6xl sm:text-7xl font-black font-mono tracking-tighter tabular-nums text-white leading-none">
          {formatHMS(activeElapsedSec)}
        </div>

        {stopwatch.isPaused ? (
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-800/80 border border-amber-500/45 text-xs">
            <span className="inline-flex items-center gap-1 font-mono font-black tabular-nums ld-amber">
              <Pause size={12} />
              Paused {formatHMS(pauseElapsedSec)}
            </span>
            <input
              type="text"
              value={stopwatch.pauseEvent}
              onChange={(e) => patchStopwatch({ pauseEvent: e.target.value })}
              placeholder="Pause reason..."
              className="w-36 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <span className="text-[11px] text-slate-400">Logs break if ≥ 1m</span>
          </div>
        ) : (
          <div
            className={cn(
              'text-[11px] font-bold uppercase tracking-widest',
              stopwatch.isRunning ? 'ld-indigo' : 'text-slate-400'
            )}
          >
            {stopwatch.isRunning ? 'Tracking Time...' : 'Ready to Track'}
          </div>
        )}
      </div>

      {/* Primary Circular / Pill Controls (matching Timer.tsx presence & weight) */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {!stopwatch.isRunning ? (
          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-black uppercase tracking-wider shadow-lg shadow-indigo-500/20 transition-all cursor-pointer"
          >
            <Play size={18} fill="currentColor" />
            <span>Start Tracking</span>
          </button>
        ) : stopwatch.isPaused ? (
          <>
            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-black shadow-lg shadow-indigo-500/20 transition-all cursor-pointer"
            >
              <Play size={16} fill="currentColor" />
              <span>Resume</span>
            </button>
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-sm font-black shadow-lg transition-all cursor-pointer"
            >
              <Square size={14} fill="currentColor" />
              <span>Stop & Close</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onPause}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-slate-800 hover:bg-slate-700 border border-amber-500/50 ld-amber text-sm font-black transition-all cursor-pointer"
            >
              <Pause size={16} />
              <span>Pause (Log Break)</span>
            </button>
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-sm font-black shadow-lg transition-all cursor-pointer"
            >
              <Square size={14} fill="currentColor" />
              <span>Stop & Save</span>
            </button>
          </>
        )}
      </div>

      {/* Activity Input + Native Custom Pickers */}
      <div className="w-full space-y-3 pt-4 border-t border-slate-800/70">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={stopwatch.event}
            onChange={(e) => patchStopwatch({ event: e.target.value })}
            placeholder="What are you working on or doing right now?"
            className="flex-1 min-w-0 bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <button
            type="button"
            onClick={handlePinFavorite}
            disabled={!stopwatch.event.trim() || isPinned}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors shrink-0',
              isPinned
                ? 'bg-indigo-500/15 border-indigo-500/40 ld-indigo'
                : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700/70 text-slate-200 disabled:opacity-45 cursor-pointer'
            )}
            title="Pin as a Favorite shortcut"
          >
            <Pin size={13} />
            <span>{isPinned ? 'Pinned' : 'Pin'}</span>
          </button>
        </div>

        {/* 3 Custom Popover Pickers (Zero native <select>) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {/* Category Trigger */}
          <button
            ref={catBtnRef}
            type="button"
            onClick={() => setOpenMenu(openMenu === 'category' ? 'none' : 'category')}
            className={cn(
              'flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer',
              catStyle
                ? cn(catStyle.bg, catStyle.border, catStyle.text)
                : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
            )}
          >
            <span className="flex items-center gap-2 min-w-0 truncate">
              <span className={cn('w-2 h-2 rounded-full shrink-0', catStyle ? catStyle.dot : 'bg-slate-500')} />
              <span className="truncate">{selectedCategory ? selectedCategory.name : 'Category'}</span>
            </span>
            <ChevronDown size={13} className="shrink-0 opacity-70" />
          </button>

          {/* Tag Trigger */}
          <button
            ref={tagBtnRef}
            type="button"
            onClick={() => setOpenMenu(openMenu === 'tag' ? 'none' : 'tag')}
            className={cn(
              'flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer',
              tagStyle
                ? cn(tagStyle.bg, tagStyle.border, tagStyle.text)
                : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
            )}
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <TagIcon size={12} className="shrink-0 opacity-80" />
              <span className="truncate">{selectedTag ? `#${selectedTag.name}` : 'Linked Tag'}</span>
            </span>
            <ChevronDown size={13} className="shrink-0 opacity-70" />
          </button>

          {/* Expedition Trigger */}
          <button
            ref={expBtnRef}
            type="button"
            onClick={() => setOpenMenu(openMenu === 'expedition' ? 'none' : 'expedition')}
            className={cn(
              'flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer',
              boundDungeon
                ? 'bg-slate-800/80 border-indigo-500/45 text-slate-100'
                : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
            )}
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <Sword size={12} className={cn('shrink-0', boundDungeon ? 'text-indigo-500' : 'text-slate-500')} />
              <span className="truncate">{boundDungeon ? boundDungeon.name : 'Misc (0 coins)'}</span>
            </span>
            <ChevronDown size={13} className="shrink-0 opacity-70" />
          </button>
        </div>
      </div>

      {/* Category Popover */}
      {openMenu === 'category' && (
        <PopoverPortal
          anchorElement={catBtnRef.current}
          onRequestClose={() => setOpenMenu('none')}
          preferPlacement="below"
          showArrow={false}
        >
          <div className="w-60 rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-2 space-y-1">
            <button
              type="button"
              onClick={() => {
                patchStopwatch({ categoryId: null, tagId: undefined });
                setOpenMenu('none');
              }}
              className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              Uncategorized
            </button>
            {activeCategories.map((c) => {
              const st = TAG_COLOR_STYLES[c.color];
              const active = stopwatch.categoryId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    const curTag = stopwatch.tagId ? activeTags.find((t) => t.id === stopwatch.tagId) : undefined;
                    const clearTag = curTag?.categoryId && curTag.categoryId !== c.id;
                    patchStopwatch({ categoryId: c.id, ...(clearTag ? { tagId: undefined } : {}) });
                    setOpenMenu('none');
                  }}
                  className={cn(
                    'w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer',
                    active ? 'bg-indigo-600 text-white' : 'text-slate-200 hover:bg-slate-800'
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className={cn('w-2 h-2 rounded-full', st.dot)} />
                    {c.name}
                  </span>
                  {active && <Check size={13} />}
                </button>
              );
            })}
          </div>
        </PopoverPortal>
      )}

      {/* Tag Popover */}
      {openMenu === 'tag' && (
        <PopoverPortal
          anchorElement={tagBtnRef.current}
          onRequestClose={() => setOpenMenu('none')}
          preferPlacement="below"
          showArrow={false}
        >
          <div className="w-64 rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
              <span>Select Linked Tag</span>
              <button
                type="button"
                onClick={() => {
                  patchStopwatch({ tagId: undefined });
                  setOpenMenu('none');
                }}
                className="text-slate-400 hover:text-slate-100"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
              {activeTags
                .filter((t) => !stopwatch.categoryId || !t.categoryId || t.categoryId === stopwatch.categoryId)
                .map((t) => {
                  const st = TAG_COLOR_STYLES[t.color];
                  const active = stopwatch.tagId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        const linkedCat = resolveCategoryFromTag(t.id, activeTags, stopwatch.categoryId);
                        patchStopwatch({ tagId: t.id, categoryId: linkedCat });
                        setOpenMenu('none');
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer',
                        active ? st.activeBg : cn(st.bg, st.border, st.text)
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

      {/* Expedition Popover */}
      {openMenu === 'expedition' && (
        <PopoverPortal
          anchorElement={expBtnRef.current}
          onRequestClose={() => setOpenMenu('none')}
          preferPlacement="below"
          showArrow={false}
        >
          <div className="w-72 rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-2.5 space-y-1 max-h-64 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                onSelectExpedition(null);
                patchStopwatch({ expeditionId: null });
                setOpenMenu('none');
              }}
              className={cn(
                'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold cursor-pointer',
                !stopwatch.expeditionId
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-200 hover:bg-slate-800'
              )}
            >
              <span>Misc / No Expedition (0 coins)</span>
              {!stopwatch.expeditionId && <Check size={13} />}
            </button>
            {activeDungeons.map((d) => {
              const active = stopwatch.expeditionId === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    onSelectExpedition(d.id);
                    const resolved = resolveTagAndCategoryFromDungeon(
                      d.id,
                      dungeons,
                      majorDungeons,
                      activeTags,
                      activeCategories
                    );
                    patchStopwatch({
                      expeditionId: d.id,
                      event: stopwatch.event.trim() ? stopwatch.event : d.name,
                      categoryId: resolved.categoryId,
                      tagId: resolved.tagId,
                    });
                    setOpenMenu('none');
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer',
                    active ? 'bg-indigo-600 text-white' : 'text-slate-200 hover:bg-slate-800'
                  )}
                >
                  <span className="truncate">{d.name}</span>
                  <Coins size={12} className={active ? 'text-white shrink-0' : 'text-amber-500 shrink-0'} />
                </button>
              );
            })}
          </div>
        </PopoverPortal>
      )}
    </div>
  );
};
