import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  Clock,
  MapPin,
  SlidersHorizontal,
  Sparkles,
  Tags,
} from 'lucide-react';
import type { Tag } from '../../../types';
import { cn } from '../../../lib/utils';
import { TAG_COLOR_STYLES } from '../../../lib/tags';
import {
  MERGE_GAP_OPTIONS,
  MergeGapOption,
  TimeBreakdownRange,
  UNTAGGED_HEX,
  UNTAGGED_ID,
} from '../../../lib/timeBreakdownUtils';
import { LocationIcon, resolveLocationHex } from '../../workstation/LocationIcon';

interface TimeBreakdownFilterMenuProps {
  range: TimeBreakdownRange;
  dayMode: 'clock' | 'share';
  onDayModeChange: (m: 'clock' | 'share') => void;
  weekMode: 'dial' | 'share';
  onWeekModeChange: (m: 'dial' | 'share') => void;
  showLocRing: boolean;
  showTagRing: boolean;
  showIdle: boolean;
  onRingLayersChange: (next: { showLocRing?: boolean; showTagRing?: boolean; showIdle?: boolean }) => void;
  allLocations: string[];
  selectedLocs: Set<string>;
  onToggleLoc: (loc: string) => void;
  onResetLocs: () => void;
  onOpenManageLocations: () => void;
  customIcons?: Record<string, string>;
  mergeGapMins: MergeGapOption;
  onMergeGapChange: (gap: MergeGapOption) => void;
  availableTags: Array<{ id: string; name: string; tag?: Tag; hex: string }>;
  selectedTags: Set<string>;
  onToggleTag: (tagId: string) => void;
  onResetTags: () => void;
}

export const TimeBreakdownFilterMenu: React.FC<TimeBreakdownFilterMenuProps> = ({
  range,
  dayMode,
  onDayModeChange,
  weekMode,
  onWeekModeChange,
  showLocRing,
  showTagRing,
  showIdle,
  onRingLayersChange,
  allLocations,
  selectedLocs,
  onToggleLoc,
  onResetLocs,
  onOpenManageLocations,
  customIcons,
  mergeGapMins,
  onMergeGapChange,
  availableTags,
  selectedTags,
  onToggleTag,
  onResetTags,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);

  const isAllLocs =
    selectedLocs.size === 0 || allLocations.every((l) => selectedLocs.has(l));
  const hasCustomFilter =
    !isAllLocs || selectedTags.size > 0 || !showIdle || !showLocRing || !showTagRing;

  const updatePos = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const margin = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popW = Math.min(284, vw - margin * 2);
    const popH = Math.min(menuRef.current?.offsetHeight || 440, vh - margin * 2);

    let left = rect.left;
    if (left + popW > vw - margin) left = vw - margin - popW;
    if (left < margin) left = margin;

    let top = rect.bottom + 8;
    if (top + popH > vh - margin && rect.top > popH + margin) {
      top = rect.top - popH - 8;
    }
    top = Math.max(margin, Math.min(top, vh - popH - margin));
    setPos({ top: Math.round(top), left: Math.round(left), width: popW });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePos();
    const rafId = requestAnimationFrame(updatePos);

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleOutside, true);
    document.addEventListener('touchstart', handleOutside, true);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', handleOutside, true);
      document.removeEventListener('touchstart', handleOutside, true);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [isOpen, updatePos]);

  const isBoth = showLocRing && showTagRing;
  const isLocOnly = showLocRing && !showTagRing;
  const isTagOnly = !showLocRing && showTagRing;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((v) => !v);
        }}
        title="Display layers & filters"
        aria-label="Display layers & filters"
        aria-expanded={isOpen}
        className={cn(
          'p-1.5 rounded-lg bg-slate-800/50 hover:bg-slate-700 text-slate-400 hover:text-indigo-400 transition-colors flex items-center justify-center cursor-pointer select-none relative',
          (isOpen || hasCustomFilter) && 'bg-slate-700 text-indigo-400'
        )}
      >
        <SlidersHorizontal size={14} className="shrink-0 transition-colors" />
        {hasCustomFilter && (
          <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-indigo-500 border border-slate-900" />
        )}
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && pos && (
              <motion.div
                ref={menuRef}
                initial={{ opacity: 0, scale: 0.95, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -4 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                onClick={(e) => e.stopPropagation()}
                style={{ top: pos.top, left: pos.left, width: pos.width }}
                className="fixed z-[9990] p-3 rounded-2xl border border-slate-700/80 bg-slate-900/95 backdrop-blur-xl text-slate-100 shadow-2xl shadow-black/50 flex flex-col gap-2.5 max-h-[calc(100vh-24px)] overflow-y-auto custom-scrollbar"
              >
            {/* Ring Mode (Day / 7 Days) */}
            {range === 'day' && (
              <div className="flex flex-col gap-1.5 border-b border-slate-800 pb-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Clock size={12} className="text-indigo-400" />
                    <span>Ring Mode</span>
                  </span>
                  <span className="text-[9px] font-mono text-slate-500 uppercase tracking-tight">
                    Day View
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-950/60 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => onDayModeChange('clock')}
                    className={cn(
                      'py-1 px-2 rounded-md text-[10px] font-bold transition-all cursor-pointer',
                      dayMode === 'clock'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    )}
                  >
                    24h Clock
                  </button>
                  <button
                    type="button"
                    onClick={() => onDayModeChange('share')}
                    className={cn(
                      'py-1 px-2 rounded-md text-[10px] font-bold transition-all cursor-pointer',
                      dayMode === 'share'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    )}
                  >
                    Share Ring
                  </button>
                </div>
              </div>
            )}

            {range === '7d' && (
              <div className="flex flex-col gap-1.5 border-b border-slate-800 pb-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Clock size={12} className="text-indigo-400" />
                    <span>Ring Mode</span>
                  </span>
                  <span className="text-[9px] font-mono text-slate-500 uppercase tracking-tight">
                    7-Day View
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-950/60 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => onWeekModeChange('dial')}
                    className={cn(
                      'py-1 px-2 rounded-md text-[10px] font-bold transition-all cursor-pointer',
                      weekMode === 'dial'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    )}
                  >
                    7-Day Dial
                  </button>
                  <button
                    type="button"
                    onClick={() => onWeekModeChange('share')}
                    className={cn(
                      'py-1 px-2 rounded-md text-[10px] font-bold transition-all cursor-pointer',
                      weekMode === 'share'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    )}
                  >
                    Share Ring
                  </button>
                </div>
              </div>
            )}

            {/* Display Layers */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Sparkles size={12} className="text-indigo-400" />
                <span>Display Layers</span>
              </span>
              <span className="text-[9px] font-mono text-slate-500 uppercase tracking-tight">
                Multi-Select
              </span>
            </div>

            {/* Presets: Both | Location | Tag */}
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['both', 'Both', isBoth],
                  ['loc', 'Location', isLocOnly],
                  ['tag', 'Tag', isTagOnly],
                ] as const
              ).map(([preset, label, active]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    onRingLayersChange({
                      showLocRing: preset !== 'tag',
                      showTagRing: preset !== 'loc',
                    })
                  }
                  className={cn(
                    'px-2 py-1 text-[10px] font-bold rounded-md border transition-all text-center cursor-pointer',
                    active
                      ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-400'
                      : 'bg-slate-800 border-transparent text-slate-300 hover:text-slate-100'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* 3 Layer Toggles */}
            <div className="flex flex-col gap-1.5">
              <LayerToggleRow
                title="Location Ring"
                sub="Outer · On-desk presence"
                checked={showLocRing}
                icon={
                  <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 border border-rose-500/30 bg-rose-500/10">
                    <MapPin size={13} className="text-rose-400" />
                  </div>
                }
                onClick={() => {
                  if (showLocRing && !showTagRing) return;
                  onRingLayersChange({ showLocRing: !showLocRing });
                }}
              />
              <LayerToggleRow
                title="Tag Ring"
                sub="Inner · Focus by tag"
                checked={showTagRing}
                icon={
                  <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 border border-indigo-500/30 bg-indigo-500/10">
                    <Tags size={13} className="text-indigo-400" />
                  </div>
                }
                onClick={() => {
                  if (showTagRing && !showLocRing) return;
                  onRingLayersChange({ showTagRing: !showTagRing });
                }}
              />
              <LayerToggleRow
                title="Idle Layer"
                sub="On-desk without focus"
                checked={showIdle}
                disabled={!showTagRing}
                icon={
                  <div className="w-6 h-6 rounded-md shrink-0 border border-dashed border-slate-600 tb-hatch" />
                }
                onClick={() => {
                  if (!showTagRing) return;
                  onRingLayersChange({ showIdle: !showIdle });
                }}
              />
            </div>

            {/* Filter by Location */}
            <div className="flex flex-col gap-1.5 border-t border-slate-800 pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <MapPin size={12} className="text-indigo-400" />
                  <span>Filter by Location</span>
                </span>
                <div className="flex items-center gap-2">
                  {!isAllLocs && (
                    <button
                      type="button"
                      onClick={onResetLocs}
                      className="text-[10px] font-bold text-indigo-400 hover:underline uppercase cursor-pointer"
                    >
                      All ({selectedLocs.size}/{allLocations.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onOpenManageLocations();
                    }}
                    className="text-[10px] font-bold text-slate-400 hover:underline uppercase cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-0.5 custom-scrollbar">
                {allLocations.map((loc) => {
                  const hex = resolveLocationHex(loc, customIcons);
                  const on = selectedLocs.size === 0 || selectedLocs.has(loc);
                  const subset = !isAllLocs;
                  return (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => onToggleLoc(loc)}
                      style={
                        on
                          ? {
                              backgroundColor: `${hex}${subset ? '2e' : '1a'}`,
                              borderColor: `${hex}${subset ? 'cc' : '55'}`,
                              boxShadow: subset ? `0 0 0 1px ${hex}44` : undefined,
                            }
                          : undefined
                      }
                      className={cn(
                        'inline-flex items-center gap-1 border font-bold leading-none h-6 px-2 rounded-md text-[11px] transition-all cursor-pointer select-none whitespace-nowrap',
                        on
                          ? 'text-slate-100'
                          : 'bg-slate-800/50 border-slate-800 text-slate-500 opacity-60'
                      )}
                    >
                      <LocationIcon locName={loc} customIcons={customIcons} size={11} />
                      <span>{loc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Auto-Merge Gap */}
            <div className="flex flex-col gap-1.5 border-t border-slate-800 pt-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Clock size={12} className="tb-amber" />
                  <span>Auto-Merge Gap</span>
                </span>
                <span className="text-[9px] font-mono text-slate-500">
                  Same Loc ≤ {mergeGapMins}m
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-950/60 border border-slate-800">
                {MERGE_GAP_OPTIONS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onMergeGapChange(g)}
                    className={cn(
                      'py-1 rounded-md text-[10px] font-mono font-bold transition-all cursor-pointer',
                      mergeGapMins === g
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    )}
                  >
                    {g}m
                  </button>
                ))}
              </div>
            </div>

            {/* Filter by Tag */}
            {availableTags.length > 0 && (
              <div className="flex flex-col gap-1.5 border-t border-slate-800 pt-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Tags size={12} className="text-indigo-400" />
                    <span>Filter by Tag</span>
                  </span>
                  {selectedTags.size > 0 && (
                    <button
                      type="button"
                      onClick={onResetTags}
                      className="text-[10px] font-bold text-indigo-400 hover:underline uppercase cursor-pointer"
                    >
                      Reset ({selectedTags.size})
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-0.5 custom-scrollbar">
                  {availableTags.map((t) => {
                    const active = selectedTags.has(t.id);
                    const style =
                      t.tag && TAG_COLOR_STYLES[t.tag.color]
                        ? TAG_COLOR_STYLES[t.tag.color]
                        : null;
                    const hex = t.id === UNTAGGED_ID ? UNTAGGED_HEX : t.hex;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onToggleTag(t.id)}
                        style={
                          !style
                            ? {
                                backgroundColor: active ? `${hex}38` : `${hex}1c`,
                                borderColor: active ? hex : `${hex}48`,
                              }
                            : undefined
                        }
                        className={cn(
                          'inline-flex items-center gap-1 border font-bold leading-none h-6 px-2 rounded-md text-[11px] transition-all cursor-pointer select-none',
                          style
                            ? active
                              ? style.activeBg
                              : cn(
                                  style.bg,
                                  style.text,
                                  style.border,
                                  selectedTags.size > 0 && 'opacity-60'
                                )
                            : cn(
                                'text-slate-200',
                                selectedTags.size > 0 && !active && 'opacity-60'
                              )
                        )}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: hex }}
                        />
                        <span>{t.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};

interface LayerToggleRowProps {
  title: string;
  sub: string;
  checked: boolean;
  disabled?: boolean;
  icon: React.ReactNode;
  onClick: () => void;
}

const LayerToggleRow: React.FC<LayerToggleRowProps> = ({
  title,
  sub,
  checked,
  disabled = false,
  icon,
  onClick,
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={cn(
      'w-full flex items-center justify-between p-2 rounded-xl border transition-all text-left select-none',
      disabled
        ? 'opacity-45 cursor-not-allowed bg-slate-800/30 border-slate-800/60'
        : checked
          ? 'cursor-pointer bg-slate-800/80 border-slate-700/80'
          : 'cursor-pointer bg-slate-800/30 border-slate-800/60 hover:bg-slate-800/60'
    )}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      {icon}
      <div className="flex flex-col min-w-0">
        <span
          className={cn(
            'text-xs font-bold leading-snug truncate',
            checked ? 'text-slate-100' : 'text-slate-400'
          )}
        >
          {title}
        </span>
        <span className="text-[9px] text-slate-500 leading-tight truncate">{sub}</span>
      </div>
    </div>
    <div
      className={cn(
        'w-4 h-4 rounded flex items-center justify-center border transition-all shrink-0 ml-2',
        checked
          ? 'bg-indigo-600 border-indigo-500 text-white'
          : 'border-slate-600 bg-slate-800/60'
      )}
    >
      {checked && <Check size={11} strokeWidth={3} />}
    </div>
  </button>
);
