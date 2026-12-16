import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Clock, Edit3, MapPin, Trash2, X } from 'lucide-react';
import type { StudySession } from '../../../types';
import { cn } from '../../../lib/utils';
import {
  DeskBlock,
  formatDurationPlain,
  formatMinutesHHMM,
  parseTime24,
  TimeBreakdownFocusItem,
  toSettlementSortMin,
} from '../../../lib/timeBreakdownUtils';
import { LocationIcon, resolveLocationHex } from '../../workstation/LocationIcon';
import { TagBadge } from '../../common/TagBadge';

interface TimeBreakdownIntervalModalProps {
  isOpen: boolean;
  mode: 'add' | 'edit';
  dateLabel: string;
  dayStartHour?: number;
  block: DeskBlock | null;
  allDayFocusItems: TimeBreakdownFocusItem[];
  locations: string[];
  customIcons?: Record<string, string>;
  onClose: () => void;
  onSave: (payload: {
    mode: 'add' | 'edit';
    block: DeskBlock | null;
    startMin: number;
    endMin: number;
    location: string;
  }) => void;
  onResetToAuto?: (block: DeskBlock) => void;
  onDeleteManual?: (block: DeskBlock) => void;
  onEditSession?: (session: StudySession) => void;
  onOpenManageLocations: () => void;
}

const NUDGE_STEPS = [-15, -5, 5, 15] as const;

export const TimeBreakdownIntervalModal: React.FC<TimeBreakdownIntervalModalProps> = ({
  isOpen,
  mode,
  dateLabel,
  dayStartHour = 0,
  block,
  allDayFocusItems,
  locations,
  customIcons,
  onClose,
  onSave,
  onResetToAuto,
  onDeleteManual,
  onEditSession,
  onOpenManageLocations,
}) => {
  const defaultLoc = locations[0] || 'Home';
  const [startStr, setStartStr] = useState('09:00');
  const [endStr, setEndStr] = useState('11:00');
  const [selectedLoc, setSelectedLoc] = useState(defaultLoc);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && block) {
      setStartStr(formatMinutesHHMM(block.s));
      setEndStr(formatMinutesHHMM(block.e));
      setSelectedLoc(block.loc || defaultLoc);
    } else {
      setStartStr('18:00');
      setEndStr('19:00');
      setSelectedLoc((prev) => (locations.includes(prev) ? prev : defaultLoc));
    }
  }, [isOpen, mode, block, defaultLoc, locations]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  if (mode === 'edit' && !block) return null;

  const isAdd = mode === 'add';
  const curLoc = selectedLoc || defaultLoc;
  const locHex = resolveLocationHex(curLoc, customIcons);

  const sMin = parseTime24(startStr);
  const eMin = parseTime24(endStr);
  const sortS = sMin !== null ? toSettlementSortMin(sMin, dayStartHour) : null;
  const sortE = eMin !== null ? toSettlementSortMin(eMin, dayStartHour) : null;
  const valid = sortS !== null && sortE !== null && sortE > sortS;

  // Live preview metrics (settlement-day aware so post-midnight spans like 23:30 -> 00:30 work cleanly)
  const focusMins = isAdd
    ? valid
      ? allDayFocusItems
          .filter((f) => f.sortS >= sortS! - 1 && f.sortE <= sortE! + 1)
          .reduce((acc, f) => acc + f.focusMins, 0)
      : 0
    : block!.focusMins;
  const previewDur = valid ? Math.max(focusMins, sortE! - sortS!) : 0;
  const previewIdle = valid ? Math.max(0, previewDur - focusMins) : 0;
  const previewConv =
    previewDur > 0 ? Math.min(100, Math.round((focusMins / previewDur) * 100)) : 0;

  const isManual = isAdd || Boolean(block?.manual);
  const isEdited = !isAdd && Boolean(block?.edited);
  const badgeTxt = isManual ? 'manual' : isEdited ? 'edited' : 'auto';
  const badgeStyle = isManual
    ? { backgroundColor: '#14b8a624', color: '#14b8a6' }
    : isEdited
      ? { backgroundColor: '#fbbf2424', color: '#f59e0b' }
      : { backgroundColor: '#6366f124', color: '#818cf8' };

  const nudge = (side: 's' | 'e', delta: number) => {
    const raw = side === 's' ? startStr : endStr;
    const parsed = parseTime24(raw);
    if (parsed === null) return;
    const next = Math.max(0, Math.min(1439, parsed + delta));
    const formatted = formatMinutesHHMM(next);
    if (side === 's') setStartStr(formatted);
    else setEndStr(formatted);
  };

  const reformatSide = (side: 's' | 'e') => {
    const raw = side === 's' ? startStr : endStr;
    const parsed = parseTime24(raw);
    if (parsed !== null) {
      const formatted = formatMinutesHHMM(parsed);
      if (side === 's') setStartStr(formatted);
      else setEndStr(formatted);
    }
  };

  const handleSubmit = () => {
    if (!valid || sMin === null || eMin === null) return;
    onSave({
      mode,
      block,
      startMin: sMin,
      endMin: eMin,
      location: curLoc,
    });
  };

  // Ensure current location is always selectable even if legacy/custom
  const displayLocations = locations.includes(curLoc)
    ? locations
    : [curLoc, ...locations];

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] rounded-2xl border border-slate-700/60 bg-slate-900/95 backdrop-blur-md text-slate-100 shadow-2xl p-4 sm:p-5 space-y-4 max-h-[90vh] overflow-y-auto custom-scrollbar animate-popover-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800/50 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors"
              style={{
                backgroundColor: `${locHex}22`,
                border: `1px solid ${locHex}55`,
              }}
            >
              <LocationIcon locName={curLoc} customIcons={customIcons} size={15} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-black tracking-wide text-slate-100 truncate">
                  {isAdd ? 'Add Desk Interval' : 'Edit Desk Interval'}
                </h3>
                <span
                  style={badgeStyle}
                  className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-full leading-none shrink-0"
                >
                  {badgeTxt}
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-400">
                {dateLabel}
                {valid ? ` · ${formatDurationPlain(previewDur)}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800/80 border border-slate-700/60 text-slate-400 hover:text-slate-100 cursor-pointer shrink-0 transition-colors"
            title="Close"
          >
            <X size={14} />
          </button>
        </div>

        {/* Time Window (24h custom inputs + ±5 / ±15m nudges, NO native <input type="time">) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Clock size={11} className="text-indigo-400" />
              <span>Time Window (24h)</span>
            </span>
            {!isAdd && block && !block.manual && (
              <span className="text-[10px] font-mono text-slate-500">
                Auto: {formatMinutesHHMM(block.autoS)} – {formatMinutesHHMM(block.autoE)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            {/* Arrived */}
            <div className="rounded-xl border border-slate-800/60 bg-slate-950/40 p-2.5 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-center">
                Arrived
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={5}
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                onBlur={() => reformatSide('s')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') reformatSide('s');
                }}
                placeholder="09:00"
                className="w-full text-center font-mono text-lg font-black text-slate-100 bg-transparent outline-none rounded-lg py-0.5 border border-transparent focus:border-indigo-400/60"
              />
              <div className="grid grid-cols-4 gap-1">
                {NUDGE_STEPS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => nudge('s', d)}
                    className="py-1 rounded-md text-[10px] font-mono font-bold bg-slate-800/50 hover:bg-slate-700 text-slate-300 hover:text-slate-100 cursor-pointer transition-colors"
                  >
                    {d > 0 ? `+${d}` : d}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col items-center justify-center text-slate-500 px-0.5">
              <ArrowRight size={14} />
            </div>

            {/* Left */}
            <div className="rounded-xl border border-slate-800/60 bg-slate-950/40 p-2.5 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 text-center">
                Left
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={5}
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
                onBlur={() => reformatSide('e')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') reformatSide('e');
                }}
                placeholder="11:30"
                className="w-full text-center font-mono text-lg font-black text-slate-100 bg-transparent outline-none rounded-lg py-0.5 border border-transparent focus:border-indigo-400/60"
              />
              <div className="grid grid-cols-4 gap-1">
                {NUDGE_STEPS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => nudge('e', d)}
                    className="py-1 rounded-md text-[10px] font-mono font-bold bg-slate-800/50 hover:bg-slate-700 text-slate-300 hover:text-slate-100 cursor-pointer transition-colors"
                  >
                    {d > 0 ? `+${d}` : d}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Metrics Preview Strip */}
          <div
            className={cn(
              'rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-mono border',
              valid
                ? 'bg-slate-800/50 border-slate-700/60'
                : 'bg-rose-500/10 border-rose-500/35'
            )}
          >
            {valid ? (
              <>
                <span className="tb-amber font-bold">Desk {formatDurationPlain(previewDur)}</span>
                <span className="tb-emerald font-bold">Focus {formatDurationPlain(focusMins)}</span>
                <span className="text-slate-400">Idle {formatDurationPlain(previewIdle)}</span>
                <span className="text-indigo-400 font-bold">{previewConv}%</span>
              </>
            ) : (
              <span className="tb-rose font-bold">
                Enter valid 24h times where Left is later than Arrived
              </span>
            )}
          </div>
        </div>

        {/* Adaptive-width flex-wrap Location Picker (never truncates long location names) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <MapPin size={11} className="text-indigo-400" />
              <span>Location</span>
            </span>
            <button
              type="button"
              onClick={onOpenManageLocations}
              className="text-[10px] font-bold text-indigo-400 hover:underline cursor-pointer"
            >
              + Manage Locations
            </button>
          </div>
          <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-0.5 custom-scrollbar">
            {displayLocations.map((loc) => {
              const hex = resolveLocationHex(loc, customIcons);
              const on = loc === curLoc;
              return (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setSelectedLoc(loc)}
                  title={loc}
                  style={
                    on
                      ? {
                          backgroundColor: `${hex}22`,
                          borderColor: hex,
                          boxShadow: `0 0 0 1px ${hex}44`,
                        }
                      : undefined
                  }
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border transition-all cursor-pointer whitespace-nowrap',
                    on
                      ? 'text-slate-100'
                      : 'bg-slate-800/40 border-slate-700/55 text-slate-300 hover:bg-slate-800/80'
                  )}
                >
                  <LocationIcon locName={loc} customIcons={customIcons} size={13} />
                  <span className="text-xs font-bold">{loc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Included Focus Sessions Reference */}
        {!isAdd && block && block.items.length > 0 && (
          <div className="space-y-1.5 pt-1 border-t border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Focus Sessions Inside ({block.items.length})
            </span>
            <div className="space-y-1 max-h-24 overflow-y-auto pr-0.5 custom-scrollbar">
              {block.items.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded-lg bg-slate-800/40"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {f.tag ? (
                      <TagBadge tag={f.tag} size="xs" />
                    ) : (
                      <span className="inline-flex items-center gap-1 border border-slate-700 bg-slate-800 text-slate-400 font-bold h-5 px-1.5 rounded text-[10px] shrink-0">
                        Untagged
                      </span>
                    )}
                    <span className="text-slate-300 truncate">{f.questName}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-[10px] text-slate-400">
                      {formatMinutesHHMM(f.s)}–{formatMinutesHHMM(f.e)}
                    </span>
                    {onEditSession && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEditSession(f.session);
                        }}
                        title="Edit focus session"
                        className="p-1 rounded-md text-slate-400 hover:text-indigo-400 hover:bg-slate-700/60 transition-colors cursor-pointer"
                      >
                        <Edit3 size={11} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer Action Bar */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800">
          <div>
            {!isAdd && block?.manual && !block.isLive && onDeleteManual && (
              <button
                type="button"
                onClick={() => onDeleteManual(block)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800/80 border border-slate-700/60 tb-rose hover:bg-rose-500/10 inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Trash2 size={12} />
                <span>Delete</span>
              </button>
            )}
            {!isAdd && block?.edited && onResetToAuto && (
              <button
                type="button"
                onClick={() => onResetToAuto(block)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800/80 border border-slate-700/60 text-slate-300 hover:text-slate-100 cursor-pointer transition-colors"
              >
                Reset to Auto
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800/80 border border-slate-700/60 text-slate-300 hover:text-slate-100 cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!valid}
              onClick={handleSubmit}
              className={cn(
                'px-4 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition-all',
                valid ? 'cursor-pointer shadow-sm' : 'opacity-40 cursor-not-allowed'
              )}
            >
              {isAdd ? 'Add Interval' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
