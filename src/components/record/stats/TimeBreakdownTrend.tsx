import React from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { Clock, LayoutTemplate, RotateCcw, TrendingUp } from 'lucide-react';
import type { Tag } from '../../../types';
import { cn } from '../../../lib/utils';
import { TAG_COLOR_STYLES } from '../../../lib/tags';
import {
  DaySummaryRow,
  TimeBreakdownRange,
  UNTAGGED_HEX,
  UNTAGGED_ID,
} from '../../../lib/timeBreakdownUtils';
import { DurationText } from '../../common/DurationText';
import { PopoverPortal } from '../../common/PopoverPortal';
import { useAnchoredPopover } from '../../../hooks/useAnchoredPopover';
import { STATS_POPOVER_CARD_CLASS, STATS_POPOVER_TITLE_CLASS } from './SharedPopoverContent';
import { PopoverDistractionBlock } from './TimeBreakdownRing';

interface TimeBreakdownTrendProps {
  range: TimeBreakdownRange;
  weekMode: 'dial' | 'share';
  rows: DaySummaryRow[];
  tags: Tag[];
  showIdle: boolean;
  hoveredTagId: string | null;
  focusedWeekDay: number | null;
  onHoverDaySlot: (idx: number | null) => void;
  onSelectWeekDay: (idx: number) => void;
  onJumpToDay?: (dateStr: string) => void;
}

export const TimeBreakdownTrend: React.FC<TimeBreakdownTrendProps> = ({
  range,
  weekMode,
  rows,
  tags,
  showIdle,
  hoveredTagId,
  focusedWeekDay,
  onHoverDaySlot,
  onSelectWeekDay,
  onJumpToDay,
}) => {
  const barTip = useAnchoredPopover({ openDelay: 120, closeDelay: 250 });

  if (range !== '7d' && range !== '30d') return null;

  const maxVal = Math.max(60, ...rows.map((r) => (showIdle ? r.presence : r.focus)));
  const HPX = 136;
  const narrow = rows.length > 10;

  const getTagMeta = (tagId: string) => {
    if (tagId === UNTAGGED_ID) return { name: 'Untagged', hex: UNTAGGED_HEX };
    const t = tags.find((x) => x.id === tagId);
    if (!t) return { name: 'Untagged', hex: UNTAGGED_HEX };
    return { name: t.name, hex: (TAG_COLOR_STYLES[t.color] || TAG_COLOR_STYLES.indigo).hex };
  };

  const activeIdx = barTip.target ? Number(barTip.target.key) : null;
  const activeRow =
    activeIdx !== null && Number.isFinite(activeIdx) ? rows[activeIdx] ?? null : null;

  const activeParsed = activeRow ? parseISO(activeRow.dateStr) : null;
  const activeLabel =
    activeRow && activeParsed && isValid(activeParsed)
      ? format(activeParsed, 'EEE, MMM d, yyyy')
      : activeRow?.dateStr || '';
  const activeTimestamp =
    activeParsed && isValid(activeParsed) ? activeParsed.getTime() : undefined;
  const activeDistRate =
    activeRow && activeRow.focus > 0
      ? (Math.round((activeRow.dist / (activeRow.focus / 60)) * 10) / 10).toFixed(1)
      : String(activeRow?.dist ?? 0);

  return (
    <div className="pt-4 border-t border-slate-800/50">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
          Daily Trend
        </span>
      </div>

      <div className="relative">
        <div
          className="flex items-end justify-between gap-1 sm:gap-2 px-1 border-b border-slate-800/70"
          style={{ height: `${HPX + 22}px` }}
        >
          {rows.map((r, idx) => {
            const entries = Object.entries(r.tags)
              .filter(([, v]) => v > 0)
              .sort((a, b) => b[1] - a[1]);
            const idleH = showIdle && r.idle > 0 ? Math.max(2, (r.idle / maxVal) * HPX) : 0;
            const isFocusedBar = range === '7d' && focusedWeekDay === idx;
            const dimOtherBar = range === '7d' && focusedWeekDay !== null && !isFocusedBar;
            const totalBarVal = showIdle ? r.presence : r.focus;

            return (
              <div
                key={r.dateStr}
                onMouseEnter={(e) => {
                  barTip.hoverAt({
                    key: String(idx),
                    point: { x: 0, y: 0 },
                    element: e.currentTarget,
                  });
                  if (range === '7d' && weekMode === 'dial') onHoverDaySlot(idx);
                }}
                onMouseLeave={() => {
                  barTip.leave();
                  if (range === '7d' && weekMode === 'dial') onHoverDaySlot(null);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (range === '7d' && weekMode === 'dial') {
                    onSelectWeekDay(idx);
                  }
                  barTip.pressAt({
                    key: String(idx),
                    point: { x: 0, y: 0 },
                    element: e.currentTarget,
                  });
                }}
                style={{ opacity: dimOtherBar ? 0.35 : 1 }}
                className="flex-1 flex flex-col items-center justify-end h-full min-w-0 cursor-pointer group transition-opacity"
              >
                {!narrow && r.presence > 0 && (
                  <span
                    className={cn(
                      'text-[10px] font-mono font-bold mb-1 transition-colors',
                      isFocusedBar ? 'text-indigo-400' : 'text-slate-500 group-hover:text-slate-300'
                    )}
                  >
                    {r.conv}%
                  </span>
                )}
                <div
                  className={cn(
                    'w-full rounded-t-md overflow-hidden flex flex-col-reverse transition-transform duration-150 group-hover:scale-x-105',
                    narrow ? 'max-w-[14px]' : 'max-w-[36px]',
                    totalBarVal === 0 && 'bg-slate-800/60'
                  )}
                  style={{
                    height: totalBarVal === 0 ? '3px' : undefined,
                    boxShadow: isFocusedBar ? '0 0 0 2px var(--color-indigo-500, #6366f1)' : undefined,
                  }}
                >
                  {entries.map(([tagId, mins]) => {
                    const meta = getTagMeta(tagId);
                    const segDim = hoveredTagId !== null && hoveredTagId !== tagId;
                    return (
                      <div
                        key={tagId}
                        style={{
                          height: `${Math.max(2, (mins / maxVal) * HPX)}px`,
                          backgroundColor: meta.hex,
                          opacity: segDim ? 0.2 : 1,
                          transition: 'opacity 150ms ease',
                        }}
                      />
                    );
                  })}
                  {idleH > 0 && (
                    <div
                      className="tb-hatch"
                      style={{
                        height: `${idleH}px`,
                        opacity: hoveredTagId !== null && hoveredTagId !== 'Idle' ? 0.2 : 1,
                        transition: 'opacity 150ms ease',
                      }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* X-Axis Labels (strictly sans-serif tabular-nums) */}
        <div className="flex justify-between gap-1 sm:gap-2 px-1 mt-1.5">
          {rows.map((r, i) => (
            <span
              key={r.dateStr}
              className="flex-1 text-center text-[10px] font-sans font-semibold tabular-nums text-slate-500 truncate"
            >
              {narrow ? (i % 5 === 4 || i === rows.length - 1 ? r.short : '') : r.short}
            </span>
          ))}
        </div>

        {/* Interactive Portal Popover (identical hover-intent + move-into-card contract as Weekly / Heatmap) */}
        {barTip.target?.element && activeRow && (
          <PopoverPortal
            anchorElement={barTip.target.element}
            onRequestClose={barTip.close}
            preferPlacement="above"
            offsetY={8}
            showArrow={false}
          >
            <div
              className={barTip.skipEnterClass}
              {...barTip.cardHandlers}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={STATS_POPOVER_CARD_CLASS}>
                <p className={STATS_POPOVER_TITLE_CLASS}>{activeLabel}</p>

                <div className="space-y-1.5 text-xs text-slate-300">
                  {activeRow.presence === 0 ? (
                    <p className="text-slate-500 italic">No activity</p>
                  ) : (
                    <>
                      <div className="flex justify-between gap-4">
                        <span className="flex items-center gap-1 text-amber-400">
                          <Clock size={11} />
                          On Desk
                        </span>
                        <span className="text-slate-50 font-bold">
                          <DurationText minutes={activeRow.presence} />
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="flex items-center gap-1 text-emerald-400">
                          <TrendingUp size={11} />
                          Focus
                        </span>
                        <span className="text-slate-200">
                          <DurationText minutes={activeRow.focus} />
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-400">Idle</span>
                        <span className="text-slate-200">
                          <DurationText minutes={activeRow.idle} />
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-indigo-400 font-medium">Conversion</span>
                        <span className="text-slate-50 font-bold font-mono">{activeRow.conv}%</span>
                      </div>

                      {Object.keys(activeRow.tags).length > 0 && (
                        <div className="border-t border-slate-800/50 my-1.5 pt-1.5 space-y-1">
                          {Object.entries(activeRow.tags)
                            .sort((a, b) => b[1] - a[1])
                            .map(([tagId, mins]) => {
                              const meta = getTagMeta(tagId);
                              return (
                                <div
                                  key={tagId}
                                  className="flex justify-between items-center gap-4 text-xs"
                                >
                                  <span className="flex items-center gap-1.5 text-slate-400 truncate">
                                    <span
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{ backgroundColor: meta.hex }}
                                    />
                                    <span className="truncate">{meta.name}</span>
                                  </span>
                                  <span className="text-slate-200 shrink-0">
                                    <DurationText minutes={mins} />
                                  </span>
                                </div>
                              );
                            })}
                        </div>
                      )}

                      {activeRow.dist > 0 && (
                        <PopoverDistractionBlock
                          count={activeRow.dist}
                          hourlyRate={activeDistRate}
                          internal={activeRow.distInternal}
                          external={activeRow.distExternal}
                          unavoidable={activeRow.distUnavoidable}
                        />
                      )}
                    </>
                  )}

                  {/* Footer Actions (identical lightweight style to SharedPopoverContent) */}
                  {(activeTimestamp !== undefined || onJumpToDay) && (
                    <div className="mt-3 pt-2 border-t border-slate-800/50 space-y-1">
                      {activeTimestamp !== undefined && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            barTip.close();
                            window.dispatchEvent(
                              new CustomEvent('statsShowDailySessionsModal', {
                                detail: { timestamp: activeTimestamp, period: 'total' },
                              })
                            );
                          }}
                          className="w-full text-emerald-400 hover:text-emerald-300 font-medium text-xs text-center transition-colors hover:bg-slate-800/30 rounded px-2 py-1 flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <LayoutTemplate size={12} />
                          <span>Show Daily Sessions</span>
                        </button>
                      )}
                      {onJumpToDay && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            barTip.close();
                            onJumpToDay(activeRow.dateStr);
                          }}
                          className="w-full text-indigo-400 hover:text-indigo-300 font-medium text-xs text-center transition-colors hover:bg-slate-800/30 rounded px-2 py-1 flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw size={12} />
                          <span>Return to Day</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </PopoverPortal>
        )}
      </div>
    </div>
  );
};
