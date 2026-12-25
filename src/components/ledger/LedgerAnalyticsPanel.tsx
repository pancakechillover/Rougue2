import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { ChevronDown, ChevronRight, Sparkles, Clock, Moon, Activity } from 'lucide-react';
import type { LedgerCategory, LedgerEntry, Tag, TimeSettings } from '../../types';
import { roundedAnnularSector } from '../../lib/timeBreakdownUtils';
import { DurationText } from '../common/DurationText';
import {
  computeCategoryTagBreakdown,
  computeDayLedgerStats,
  formatIsoToHHMM,
  formatMinutesCompact,
  getEntryDurationMinutes,
  LEDGER_CAT_IDS,
  sortLedgerEntries,
} from '../../lib/ledgerUtils';
import { cn } from '../../lib/utils';

import {
  computeHourlyProductivityProfile,
  getCalendarDays,
  getCalendarTone,
  shiftCalendarAnchor,
} from '../../lib/ledgerCalendar';

export type AnalyticsRangeKey =
  | 'day'
  | 'this_week'
  | 'last_week'
  | '7d'
  | '14d'
  | '30d'
  | 'all';

interface LedgerAnalyticsPanelProps {
  entries: LedgerEntry[];
  categories: LedgerCategory[];
  tags: Tag[];
  selectedDate: string;
  range: AnalyticsRangeKey;
  timeSettings?: TimeSettings;
  onSelectDate: (dateStr: string) => void;
  onSelectEntry?: (dateStr: string, entryId: string) => void;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function formatRibbonDayLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = Number.isNaN(dt.getTime()) ? '' : WEEKDAY_SHORT[dt.getDay()];
  return `${dow} ${dateStr.slice(5)}`.trim();
}

function getCatHex(color: Tag['color'] | 'slate'): string {
  if (color === 'slate') return getCalendarTone(null).bar;
  return getCalendarTone(color).bar;
}

function getIsoWeekKey(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

const LedgerChartTooltip: React.FC<any> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-700/80 shadow-xl px-3.5 py-2.5 text-xs space-y-1">
      <div className="font-bold text-slate-100 font-mono">{label}</div>
      {payload.map((entry: any) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4 tabular-nums">
          <span className="flex items-center gap-1.5 text-slate-300">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: entry.color }}
            />
            {entry.name}
          </span>
          <span className="font-bold text-slate-100">
            {entry.dataKey === 'coverage' ? `${entry.value}%` : `${entry.value}h`}
          </span>
        </div>
      ))}
    </div>
  );
};

export const LedgerAnalyticsPanel: React.FC<LedgerAnalyticsPanelProps> = ({
  entries,
  categories,
  tags,
  selectedDate,
  range,
  timeSettings,
  onSelectDate,
  onSelectEntry,
}) => {
  const [expandedCatId, setExpandedCatId] = useState<string | null>(null);
  const [hoveredDonutKey, setHoveredDonutKey] = useState<string | null>(null);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [ribbonFilterCatId, setRibbonFilterCatId] = useState<string | null>(null);
  const [hoveredSegment, setHoveredSegment] = useState<{
    date: string;
    event: string;
    span: string;
    mins: number;
    catName: string;
  } | null>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const allDates = useMemo(() => {
    const set = new Set(entries.map((e) => e.settlementDate));
    return Array.from(set).sort();
  }, [entries]);

  const activeDates = useMemo(() => {
    if (range === 'day') return [selectedDate];
    if (range === 'this_week') return getCalendarDays(selectedDate, '7d');
    if (range === 'last_week') {
      return getCalendarDays(shiftCalendarAnchor(selectedDate, '7d', -1), '7d');
    }
    if (allDates.length === 0) return [selectedDate];
    if (range === 'all') return allDates;
    const limit = range === '7d' ? 7 : range === '14d' ? 14 : 30;
    return allDates.slice(-limit);
  }, [allDates, range, selectedDate]);

  const activeDateSet = useMemo(() => new Set(activeDates), [activeDates]);

  const filteredEntries = useMemo(
    () => sortLedgerEntries(entries.filter((e) => activeDateSet.has(e.settlementDate))),
    [entries, activeDateSet]
  );

  const hourlyRhythm = useMemo(
    () => computeHourlyProductivityProfile(filteredEntries, categories, Date.now(), timeSettings),
    [filteredEntries, categories, timeSettings]
  );

  const rhythmSummary = useMemo(() => {
    let peakFocusHour: number | null = null;
    let peakFocusMin = 0;
    let peakDriftHour: number | null = null;
    let peakDriftMin = 0;
    let maxTotal = 1;

    for (const b of hourlyRhythm) {
      if (b.totalMinutes > maxTotal) maxTotal = b.totalMinutes;
      if (b.productiveMinutes > peakFocusMin) {
        peakFocusMin = b.productiveMinutes;
        peakFocusHour = b.hour;
      }
      if (b.driftMinutes > peakDriftMin) {
        peakDriftMin = b.driftMinutes;
        peakDriftHour = b.hour;
      }
    }
    return { peakFocusHour, peakFocusMin, peakDriftHour, peakDriftMin, maxTotal };
  }, [hourlyRhythm]);

  const breakdown = useMemo(
    () => computeCategoryTagBreakdown(filteredEntries, categories, tags, Date.now(), timeSettings),
    [filteredEntries, categories, tags, timeSettings]
  );

  const perDayStats = useMemo(
    () =>
      activeDates.map((d) =>
        computeDayLedgerStats(filteredEntries, categories, d, Date.now(), timeSettings)
      ),
    [activeDates, filteredEntries, categories, timeSettings]
  );

  const awakeCategories = useMemo(
    () => categories.filter((c) => !c.archived && !c.isSleep).sort((a, b) => a.order - b.order),
    [categories]
  );

  const driftMinutes = useMemo(() => {
    const driftCat = categories.find(
      (c) => c.id === LEDGER_CAT_IDS.drift || c.name.toLowerCase().includes('drift')
    );
    if (!driftCat) return 0;
    return breakdown.items.find((i) => i.categoryId === driftCat.id)?.minutes || 0;
  }, [breakdown, categories]);

  const avgCoveragePct = useMemo(() => {
    const active = perDayStats.filter((d) => d.entryCount > 0);
    if (active.length === 0) return 0;
    return Math.round(
      (active.reduce((s, d) => s + d.recordedCoverage, 0) / active.length) * 100
    );
  }, [perDayStats]);

  const sleepDaysCount = useMemo(
    () => perDayStats.filter((d) => d.sleepMinutes > 0).length,
    [perDayStats]
  );

  const donutArcs = useMemo(() => {
    const awakeItems = breakdown.items.filter((i) => !i.isSleep && i.minutes > 0);
    if (awakeItems.length === 0 || breakdown.awakeTotal <= 0) return [];
    let deg = 0;
    const gap = awakeItems.length > 1 ? 2.5 : 0;
    return awakeItems.map((item) => {
      const span = (item.minutes / breakdown.awakeTotal) * 360;
      const startDeg = deg + gap / 2;
      const endDeg = deg + Math.max(2, span) - gap / 2;
      deg += span;
      const key = item.categoryId || '__unclassified__';
      return {
        key,
        item,
        hex: getCatHex(item.color),
        path: roundedAnnularSector(110, 110, 60, 92, startDeg, endDeg, 5),
      };
    });
  }, [breakdown]);

  const hoveredDonutItem = useMemo(() => {
    if (!hoveredDonutKey) return null;
    return breakdown.items.find((i) => (i.categoryId || '__unclassified__') === hoveredDonutKey) || null;
  }, [breakdown.items, hoveredDonutKey]);

  const trendChartData = useMemo(() => {
    return perDayStats.map((d) => {
      const row: Record<string, any> = {
        date: d.date.slice(5),
        fullDate: d.date,
        coverage: Math.round(d.recordedCoverage * 100),
      };
      for (const c of awakeCategories) {
        row[c.id] = Number(((d.byCategory[c.id] || 0) / 60).toFixed(2));
      }
      return row;
    });
  }, [perDayStats, awakeCategories]);

  const weeklySummary = useMemo(() => {
    const map = new Map<
      string,
      {
        week: string;
        startDate: string;
        endDate: string;
        days: number;
        awake: number;
        productive: number;
        byCat: Record<string, number>;
      }
    >();
    for (const d of perDayStats) {
      if (d.entryCount === 0) continue;
      const wk = getIsoWeekKey(d.date);
      const cur = map.get(wk) || {
        week: wk,
        startDate: d.date,
        endDate: d.date,
        days: 0,
        awake: 0,
        productive: 0,
        byCat: {},
      };
      cur.startDate = d.date < cur.startDate ? d.date : cur.startDate;
      cur.endDate = d.date > cur.endDate ? d.date : cur.endDate;
      cur.days += 1;
      cur.awake += d.awakeMinutes;
      cur.productive += d.productiveMinutes;
      for (const [cid, mins] of Object.entries(d.byCategory)) {
        cur.byCat[cid] = (cur.byCat[cid] || 0) + mins;
      }
      map.set(wk, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.week.localeCompare(b.week));
  }, [perDayStats]);

  const outputWall = useMemo(() => {
    return [...perDayStats]
      .reverse()
      .filter((d) => d.outputs.length > 0)
      .slice(0, 14);
  }, [perDayStats]);

  const ribbonsByDay = useMemo(() => {
    const daysDesc = [...activeDates].reverse().slice(0, 14);
    return daysDesc.map((dateStr) => {
      const dayEntries = sortLedgerEntries(
        filteredEntries.filter((e) => e.settlementDate === dateStr)
      );
      const [y, m, d] = dateStr.split('-').map(Number);
      const midnightMs = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();

      const segments = dayEntries
        .map((e) => {
          const sMs = new Date(e.startedAt).getTime();
          const mins = getEntryDurationMinutes(e, Date.now(), timeSettings);
          if (mins <= 0) return null;
          let offsetMin = (sMs - midnightMs) / 60_000;
          while (offsetMin < 0) offsetMin += 1440;
          if (offsetMin >= 1440) offsetMin = offsetMin % 1440;
          const clampedWidth = Math.min(mins, 1440 - offsetMin);
          const cat = e.categoryId ? catMap.get(e.categoryId) : undefined;
          return {
            id: e.id,
            categoryId: e.categoryId,
            leftPct: (offsetMin / 1440) * 100,
            widthPct: Math.max(0.4, (clampedWidth / 1440) * 100),
            colorHex: getCatHex(cat ? cat.color : 'slate'),
            event: e.event,
            span: `${formatIsoToHHMM(e.startedAt)}–${formatIsoToHHMM(e.endedAt)}`,
            mins,
            catName: cat ? cat.name : 'Uncategorized',
          };
        })
        .filter((s): s is NonNullable<typeof s> => Boolean(s));

      return { dateStr, segments };
    });
  }, [activeDates, filteredEntries, catMap, timeSettings]);

  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-10 text-center space-y-2">
        <Activity size={28} className="mx-auto text-slate-500" />
        <div className="text-sm font-bold text-slate-200">No Ledger Data Yet</div>
        <p className="text-xs text-slate-400">
          Add time points, use the top timer bar, or import your Excel workbook to inspect your personal analytics.
        </p>
      </div>
    );
  }

  const rangeSummaryLabel =
    activeDates.length > 1
      ? `${activeDates[0].slice(5)} – ${activeDates[activeDates.length - 1].slice(5)}`
      : activeDates[0];

  return (
    <div className="space-y-4">
      {/* Compact Unified KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80 rounded-xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="px-4 py-3.5">
          <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock size={12} className="ld-indigo" />
              Awake
            </span>
            <span className="font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
              {filteredEntries.length} logs
            </span>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-xl font-black text-slate-100 tabular-nums">
              <DurationText minutes={breakdown.awakeTotal} />
            </span>
            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
              {avgCoveragePct}% cov
            </span>
          </div>
        </div>

        <div className="px-4 py-3.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <Sparkles size={12} className="ld-indigo" />
            Productive
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-xl font-black ld-indigo tabular-nums">
              {breakdown.awakeTotal > 0
                ? `${((breakdown.productiveTotal / breakdown.awakeTotal) * 100).toFixed(1)}%`
                : '0.0%'}
            </span>
            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
              {formatMinutesCompact(breakdown.productiveTotal)}
            </span>
          </div>
        </div>

        <div className="px-4 py-3.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <Activity size={12} className="ld-amber" />
            Drift
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-xl font-black ld-amber tabular-nums">
              {breakdown.awakeTotal > 0
                ? `${((driftMinutes / breakdown.awakeTotal) * 100).toFixed(1)}%`
                : '0.0%'}
            </span>
            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
              {formatMinutesCompact(driftMinutes)}
            </span>
          </div>
        </div>

        <div className="px-4 py-3.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <Moon size={12} className="ld-sky" />
            Sleep Avg
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-xl font-black ld-sky tabular-nums">
              {sleepDaysCount > 0
                ? formatMinutesCompact(breakdown.sleepTotal / sleepDaysCount)
                : '—'}
            </span>
            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
              {sleepDaysCount}d
            </span>
          </div>
        </div>
      </div>

      {/* Primary Charts: Category Breakdown & Daily Hours Trend */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Category Donut + Tag Drill-down */}
        <section className="rounded-xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-black text-slate-200 uppercase tracking-wider">
              Category & Tag Breakdown
            </h3>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {rangeSummaryLabel}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            {/* SVG Donut Ring */}
            <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 220 220" className="w-full h-full">
                {donutArcs.length === 0 ? (
                  <circle
                    cx="110"
                    cy="110"
                    r="76"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="26"
                    className="text-slate-800"
                  />
                ) : (
                  donutArcs.map(({ key, path, hex }) => (
                    <path
                      key={key}
                      d={path}
                      fill={hex}
                      opacity={hoveredDonutKey && hoveredDonutKey !== key ? 0.35 : 0.95}
                      className="transition-opacity duration-150 cursor-pointer"
                      onMouseEnter={() => setHoveredDonutKey(key)}
                      onMouseLeave={() => setHoveredDonutKey(null)}
                      onClick={() => setExpandedCatId(expandedCatId === key ? null : key)}
                    />
                  ))
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate max-w-[100px]">
                  {hoveredDonutItem ? hoveredDonutItem.name : 'Awake'}
                </span>
                <span className="text-base font-black text-slate-100 tabular-nums mt-0.5">
                  {hoveredDonutItem
                    ? formatMinutesCompact(hoveredDonutItem.minutes)
                    : formatMinutesCompact(breakdown.awakeTotal)}
                </span>
                {hoveredDonutItem && (
                  <span className="text-[11px] font-bold ld-indigo tabular-nums">
                    {(hoveredDonutItem.awakeShare * 100).toFixed(1)}%
                  </span>
                )}
              </div>
            </div>

            {/* Expandable List */}
            <div className="flex-1 w-full space-y-1.5">
              {breakdown.items.map((item) => {
                const key = item.categoryId || '__unclassified__';
                const isExpanded = expandedCatId === key;
                const hex = getCatHex(item.color);
                const barPct = item.isSleep
                  ? Math.min(
                      100,
                      (item.minutes / Math.max(1, breakdown.awakeTotal + breakdown.sleepTotal)) * 100
                    )
                  : item.awakeShare * 100;

                return (
                  <div
                    key={key}
                    className={cn(
                      'rounded-lg bg-slate-950/45 border border-slate-800/75 overflow-hidden transition-opacity',
                      hoveredDonutKey && hoveredDonutKey !== key && !item.isSleep && 'opacity-60'
                    )}
                    onMouseEnter={() => !item.isSleep && setHoveredDonutKey(key)}
                    onMouseLeave={() => setHoveredDonutKey(null)}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedCatId(isExpanded ? null : key)}
                      className="w-full px-2.5 py-2 text-left hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {item.tags.length > 0 ? (
                            isExpanded ? (
                              <ChevronDown size={12} className="text-slate-400 shrink-0" />
                            ) : (
                              <ChevronRight size={12} className="text-slate-400 shrink-0" />
                            )
                          ) : (
                            <span className="w-3 shrink-0" />
                          )}
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: hex }} />
                          <span className="font-bold text-slate-100 truncate">{item.name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="font-bold text-slate-100">
                            {formatMinutesCompact(item.minutes)}
                          </span>
                          <span className="text-slate-400 w-11 text-right font-semibold text-[11px]">
                            {item.isSleep ? '—' : `${(item.awakeShare * 100).toFixed(1)}%`}
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5 h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${Math.min(100, barPct)}%`, backgroundColor: hex }}
                        />
                      </div>
                    </button>

                    {isExpanded && item.tags.length > 0 && (
                      <div className="px-3 pb-2 pt-1.5 border-t border-slate-800/70 space-y-1 bg-slate-900/60">
                        {item.tags.map((t) => (
                          <div
                            key={t.tagId || '__untagged__'}
                            className="flex items-center justify-between text-[11px] gap-2"
                          >
                            <span className="text-slate-300 font-medium truncate">#{t.name}</span>
                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              <span className="text-slate-100 font-bold">
                                {formatMinutesCompact(t.minutes)}
                              </span>
                              <span className="text-slate-400 w-9 text-right">
                                {(t.shareOfCategory * 100).toFixed(0)}%
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Daily Stacked Trend + Coverage % */}
        <section className="rounded-xl bg-slate-900 border border-slate-800 p-4 sm:p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-black text-slate-200 uppercase tracking-wider">
              Daily Hours & Coverage
            </h3>
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-400">
              <span className="w-3 border-t border-dashed border-slate-400" />
              Coverage %
            </span>
          </div>
          <div className="flex-1 min-h-[248px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendChartData} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#94a3b8' }} unit="h" axisLine={false} tickLine={false} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  unit="%"
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<LedgerChartTooltip />} />
                {awakeCategories.map((c, idx) => (
                  <Bar
                    key={c.id}
                    yAxisId="left"
                    dataKey={c.id}
                    name={c.name}
                    stackId="a"
                    fill={getCatHex(c.color)}
                    radius={idx === awakeCategories.length - 1 ? [3, 3, 0, 0] : [0, 0, 0, 0]}
                  />
                ))}
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="coverage"
                  name="Coverage %"
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  strokeWidth={1.75}
                  dot={{ r: 2.5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Multi-Day 24h Continuous Time Ribbons (Zero-Shift Hover + Category Spotlight) */}
      <section className="rounded-xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <h3 className="text-xs font-black text-slate-200 uppercase tracking-wider shrink-0">
              24h Time Ribbons
            </h3>
            <div className="text-[11px] text-slate-400 tabular-nums truncate">
              {hoveredSegment ? (
                <span>
                  <strong className="ld-indigo">{hoveredSegment.date.slice(5)}</strong>{' '}
                  <span className="font-mono">{hoveredSegment.span}</span> ·{' '}
                  <span className="font-semibold text-slate-100">{hoveredSegment.event}</span>{' '}
                  ({formatMinutesCompact(hoveredSegment.mins)} · {hoveredSegment.catName})
                </span>
              ) : (
                <span>
                  {rangeSummaryLabel} · {filteredEntries.length} intervals
                </span>
              )}
            </div>
          </div>

          {/* Clickable Category Spotlight Legend */}
          <div className="flex flex-wrap items-center gap-1.5">
            {categories
              .filter((c) => !c.archived)
              .sort((a, b) => a.order - b.order)
              .map((c) => {
                const isActive = ribbonFilterCatId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setRibbonFilterCatId((cur) => (cur === c.id ? null : c.id))}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer',
                      isActive
                        ? 'bg-slate-800 text-slate-100 ring-1 ring-indigo-500/60'
                        : ribbonFilterCatId
                        ? 'text-slate-500 opacity-55 hover:opacity-100'
                        : 'text-slate-300 hover:bg-slate-800/60'
                    )}
                  >
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: getCatHex(c.color) }}
                    />
                    {c.name}
                  </button>
                );
              })}
          </div>
        </div>

        <div className="space-y-1.5" onMouseLeave={() => setHoveredSegment(null)}>
          <div className="pl-[86px] pr-0.5 flex justify-between text-[10px] font-mono text-slate-500">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>24:00</span>
          </div>

          {ribbonsByDay.map(({ dateStr, segments }) => (
            <div key={dateStr} className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onSelectDate(dateStr)}
                className={cn(
                  'w-[76px] text-left text-[11px] font-mono tabular-nums shrink-0 transition-colors cursor-pointer',
                  dateStr === selectedDate
                    ? 'ld-indigo font-black'
                    : 'text-slate-400 hover:text-slate-100 font-semibold'
                )}
              >
                {formatRibbonDayLabel(dateStr)}
              </button>
              <div className="relative flex-1 h-6 rounded-md bg-slate-950/65 border border-slate-800/80 overflow-hidden">
                {[25, 50, 75].map((pct) => (
                  <div
                    key={pct}
                    style={{ left: `${pct}%` }}
                    className="absolute top-0 bottom-0 w-px bg-slate-700/35 pointer-events-none z-10"
                  />
                ))}
                {segments.map((seg) => {
                  const dimmed = Boolean(ribbonFilterCatId && seg.categoryId !== ribbonFilterCatId);
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      onMouseEnter={() =>
                        setHoveredSegment({
                          date: dateStr,
                          event: seg.event,
                          span: seg.span,
                          mins: seg.mins,
                          catName: seg.catName,
                        })
                      }
                      onClick={() => onSelectDate(dateStr)}
                      style={{
                        left: `${seg.leftPct}%`,
                        width: `${seg.widthPct}%`,
                        backgroundColor: seg.colorHex,
                      }}
                      className={cn(
                        'absolute top-0 bottom-0 transition-opacity cursor-pointer',
                        dimmed ? 'opacity-15' : 'opacity-90 hover:opacity-100'
                      )}
                      title={`${seg.span} ${seg.event} (${formatMinutesCompact(seg.mins)})`}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 24h Focus vs Drift Circadian Rhythm */}
      <section className="rounded-xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-black text-slate-200 uppercase tracking-wider">
            24h Focus vs Drift Rhythm
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tabular-nums">
            {rhythmSummary.peakFocusHour !== null && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/30 ld-indigo">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                Peak Focus {String(rhythmSummary.peakFocusHour).padStart(2, '0')}:00–
                {String((rhythmSummary.peakFocusHour + 1) % 24).padStart(2, '0')}:00
              </span>
            )}
            {rhythmSummary.peakDriftHour !== null && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 ld-amber">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Peak Drift {String(rhythmSummary.peakDriftHour).padStart(2, '0')}:00–
                {String((rhythmSummary.peakDriftHour + 1) % 24).padStart(2, '0')}:00
              </span>
            )}
          </div>
        </div>

        {/* Fixed-Height Readout / Legend */}
        <div className="flex items-center min-h-[22px] text-[11px]">
          {hoveredHour !== null ? (
            (() => {
              const b = hourlyRhythm[hoveredHour];
              return (
                <div className="inline-flex flex-wrap items-center gap-3 tabular-nums">
                  <span className="font-mono font-bold text-slate-100">
                    {String(b.hour).padStart(2, '0')}:00–{String((b.hour + 1) % 24).padStart(2, '0')}:00
                  </span>
                  <span className="ld-indigo font-bold">
                    Productive {formatMinutesCompact(b.productiveMinutes)}
                  </span>
                  <span className="text-slate-300 font-semibold">
                    Other {formatMinutesCompact(b.otherMinutes)}
                  </span>
                  <span className="ld-amber font-bold">
                    Drift {formatMinutesCompact(b.driftMinutes)}
                  </span>
                </div>
              );
            })()
          ) : (
            <div className="flex items-center gap-4 font-semibold text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-xs bg-indigo-600" />
                Productive
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-xs bg-slate-500/70" />
                Other Awake
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-xs bg-amber-500" />
                Drift
              </span>
            </div>
          )}
        </div>

        {/* 24 Stacked Vertical Bars */}
        <div className="relative pt-1">
          <div className="pointer-events-none absolute inset-x-0 top-1 bottom-5 flex flex-col justify-between">
            <div className="border-t border-dashed border-slate-800/70" />
            <div className="border-t border-dashed border-slate-800/50" />
            <div className="border-t border-slate-800/80" />
          </div>

          <div className="relative grid grid-cols-24 gap-1 sm:gap-1.5 items-end h-28">
            {hourlyRhythm.map((b) => {
              const totalH = (b.totalMinutes / rhythmSummary.maxTotal) * 100;
              const prodPct = b.totalMinutes > 0 ? (b.productiveMinutes / b.totalMinutes) * 100 : 0;
              const otherPct = b.totalMinutes > 0 ? (b.otherMinutes / b.totalMinutes) * 100 : 0;
              const driftPct = b.totalMinutes > 0 ? (b.driftMinutes / b.totalMinutes) * 100 : 0;
              const isHover = hoveredHour === b.hour;

              return (
                <button
                  key={b.hour}
                  type="button"
                  onMouseEnter={() => setHoveredHour(b.hour)}
                  onMouseLeave={() => setHoveredHour(null)}
                  onFocus={() => setHoveredHour(b.hour)}
                  onBlur={() => setHoveredHour(null)}
                  className={cn(
                    'group relative h-full flex flex-col justify-end rounded-t-sm transition-colors cursor-pointer',
                    isHover ? 'bg-slate-800/45' : 'hover:bg-slate-800/25'
                  )}
                  aria-label={`${String(b.hour).padStart(2, '0')}:00`}
                >
                  <div
                    className="w-full rounded-t-sm overflow-hidden flex flex-col-reverse transition-all duration-150"
                    style={{ height: `${b.totalMinutes > 0 ? Math.max(4, totalH) : 0}%` }}
                  >
                    {prodPct > 0 && (
                      <div style={{ height: `${prodPct}%` }} className="w-full bg-indigo-600/95" />
                    )}
                    {otherPct > 0 && (
                      <div style={{ height: `${otherPct}%` }} className="w-full bg-slate-500/65" />
                    )}
                    {driftPct > 0 && (
                      <div style={{ height: `${driftPct}%` }} className="w-full bg-amber-500/95" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-1 grid grid-cols-24 gap-1 sm:gap-1.5 text-[10px] font-mono text-slate-500 text-center">
            {hourlyRhythm.map((b) => (
              <span key={b.hour} className={cn(hoveredHour === b.hour && 'text-slate-200 font-bold')}>
                {b.hour % 3 === 0 || b.hour === 23 ? String(b.hour).padStart(2, '0') : ''}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Weekly Comparison Table */}
      {weeklySummary.length > 0 && (
        <section className="rounded-xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-2.5 overflow-x-auto custom-scrollbar">
          <h3 className="text-xs font-black text-slate-200 uppercase tracking-wider">
            Weekly Summary
          </h3>
          <table className="w-full text-xs text-left border-collapse min-w-[580px]">
            <thead>
              <tr className="border-b border-slate-800 text-[10.5px] uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-3 font-bold">Week</th>
                <th className="py-2 px-2 font-bold">Range</th>
                <th className="py-2 px-2 text-right font-bold">Days</th>
                {awakeCategories.map((c) => (
                  <th key={c.id} className="py-2 px-2 text-right font-bold">
                    {c.name}
                  </th>
                ))}
                <th className="py-2 pl-2 text-right font-bold ld-indigo">Productive</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 tabular-nums">
              {weeklySummary.map((w) => (
                <tr key={w.week} className="hover:bg-slate-800/25">
                  <td className="py-2 pr-3 font-bold text-slate-100">{w.week}</td>
                  <td className="py-2 px-2 text-slate-400 font-mono text-[11px]">
                    {w.startDate.slice(5)}–{w.endDate.slice(5)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-300">{w.days}</td>
                  {awakeCategories.map((c) => (
                    <td key={c.id} className="py-2 px-2 text-right text-slate-200">
                      {formatMinutesCompact(w.byCat[c.id] || 0)}
                    </td>
                  ))}
                  <td className="py-2 pl-2 text-right font-black ld-indigo">
                    {w.awake > 0 ? `${((w.productive / w.awake) * 100).toFixed(1)}%` : '0.0%'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Outputs Log (Clean Single-Line Rows) */}
      {outputWall.length > 0 && (
        <section className="rounded-xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-2.5">
          <h3 className="text-xs font-black text-slate-200 uppercase tracking-wider">
            Outputs Log
          </h3>
          <div className="divide-y divide-slate-800/60">
            {outputWall.map((day) => (
              <div key={day.date} className="py-2 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => onSelectDate(day.date)}
                  className="font-mono font-bold ld-indigo hover:underline w-24 shrink-0 text-left cursor-pointer"
                >
                  {formatRibbonDayLabel(day.date)}
                </button>
                <div className="flex-1 space-y-1">
                  {day.outputs.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() =>
                        onSelectEntry ? onSelectEntry(day.date, o.id) : onSelectDate(day.date)
                      }
                      className="w-full text-left flex items-baseline gap-2.5 rounded-md px-1.5 py-0.5 -mx-1.5 hover:bg-slate-800/60 transition-colors cursor-pointer"
                      title="Open in List view"
                    >
                      <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                        {o.time}
                      </span>
                      <span className="text-slate-200 font-medium">{o.output}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
