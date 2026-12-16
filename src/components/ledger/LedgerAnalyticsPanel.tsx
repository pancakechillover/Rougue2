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
import type { LedgerCategory, LedgerEntry, Tag } from '../../types';
import { TAG_COLOR_STYLES } from '../../lib/tags';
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

interface LedgerAnalyticsPanelProps {
  entries: LedgerEntry[];
  categories: LedgerCategory[];
  tags: Tag[];
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
}

type RangeKey = 'day' | '7d' | '14d' | '30d' | 'all';

function getCatHex(color: Tag['color'] | 'slate'): string {
  if (color === 'slate') return '#64748b';
  return TAG_COLOR_STYLES[color]?.hex || '#6366f1';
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
  onSelectDate,
}) => {
  const [range, setRange] = useState<RangeKey>('14d');
  const [expandedCatId, setExpandedCatId] = useState<string | null>(null);
  const [hoveredDonutKey, setHoveredDonutKey] = useState<string | null>(null);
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

  const breakdown = useMemo(
    () => computeCategoryTagBreakdown(filteredEntries, categories, tags),
    [filteredEntries, categories, tags]
  );

  const perDayStats = useMemo(
    () => activeDates.map((d) => computeDayLedgerStats(filteredEntries, categories, d)),
    [activeDates, filteredEntries, categories]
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
          const mins = getEntryDurationMinutes(e);
          if (mins <= 0) return null;
          let offsetMin = (sMs - midnightMs) / 60_000;
          while (offsetMin < 0) offsetMin += 1440;
          if (offsetMin >= 1440) offsetMin = offsetMin % 1440;
          const clampedWidth = Math.min(mins, 1440 - offsetMin);
          const cat = e.categoryId ? catMap.get(e.categoryId) : undefined;
          return {
            id: e.id,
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
  }, [activeDates, filteredEntries, catMap]);

  if (entries.length === 0) {
    return (
      <div className="rounded-3xl border border-slate-800 bg-slate-900 p-10 text-center space-y-2">
        <Activity size={28} className="mx-auto text-slate-500" />
        <div className="text-sm font-bold text-slate-200">No Ledger Data Yet</div>
        <p className="text-xs text-slate-400">
          Add time points, use the top timer bar, or import your Excel workbook to inspect your personal analytics.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Range Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-bold text-slate-400 tabular-nums">
          {activeDates.length} day(s) · {filteredEntries.length} recorded intervals
        </div>
        <div className="inline-flex rounded-xl bg-slate-800/50 border border-slate-800 p-1 gap-1">
          {([
            ['day', 'Selected Day'],
            ['7d', '7D'],
            ['14d', '14D'],
            ['30d', '30D'],
            ['all', 'All'],
          ] as [RangeKey, string][]).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setRange(k)}
              className={cn(
                'px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                range === k
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Clock size={13} className="ld-indigo" />
            Awake Time
          </div>
          <div className="mt-1.5 text-xl font-black text-slate-100 tabular-nums">
            <DurationText minutes={breakdown.awakeTotal} />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            Avg coverage {avgCoveragePct}% / day
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Sparkles size={13} className="ld-indigo" />
            Productive Share
          </div>
          <div className="mt-1.5 text-xl font-black ld-indigo tabular-nums">
            {breakdown.awakeTotal > 0
              ? `${((breakdown.productiveTotal / breakdown.awakeTotal) * 100).toFixed(1)}%`
              : '0.0%'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {formatMinutesCompact(breakdown.productiveTotal)} focused
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Activity size={13} className="ld-amber" />
            Drift Share
          </div>
          <div className="mt-1.5 text-xl font-black ld-amber tabular-nums">
            {breakdown.awakeTotal > 0
              ? `${((driftMinutes / breakdown.awakeTotal) * 100).toFixed(1)}%`
              : '0.0%'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {formatMinutesCompact(driftMinutes)} unconscious
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Moon size={13} className="ld-sky" />
            Sleep Avg
          </div>
          <div className="mt-1.5 text-xl font-black ld-sky tabular-nums">
            {sleepDaysCount > 0
              ? formatMinutesCompact(breakdown.sleepTotal / sleepDaysCount)
              : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Across {sleepDaysCount} sleep day(s)
          </div>
        </div>
      </div>

      {/* Multi-Day 24h Continuous Time Ribbons */}
      <section className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-100 uppercase tracking-wider">
              24h Continuous Time Ribbons
            </h3>
            <p className="text-xs text-slate-400">
              Click any date or color block to jump straight to that day&apos;s point chain.
            </p>
          </div>
          {/* Color Legend */}
          <div className="flex flex-wrap items-center gap-2">
            {categories
              .filter((c) => !c.archived)
              .sort((a, b) => a.order - b.order)
              .map((c) => (
                <span key={c.id} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: getCatHex(c.color) }}
                  />
                  {c.name}
                </span>
              ))}
          </div>
        </div>

        {hoveredSegment && (
          <div className="px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-200 tabular-nums inline-block">
            <strong className="ld-indigo">{hoveredSegment.date}</strong> · {hoveredSegment.span} ·{' '}
            <span className="font-semibold text-slate-100">{hoveredSegment.event}</span> (
            {formatMinutesCompact(hoveredSegment.mins)} · {hoveredSegment.catName})
          </div>
        )}

        <div className="space-y-2">
          <div className="pl-16 pr-1 flex justify-between text-[10px] font-mono text-slate-500">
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
                  'w-14 text-left text-xs font-mono tabular-nums shrink-0 transition-colors cursor-pointer',
                  dateStr === selectedDate
                    ? 'ld-indigo font-black'
                    : 'text-slate-400 hover:text-slate-100 font-semibold'
                )}
              >
                {dateStr.slice(5)}
              </button>
              <div className="relative flex-1 h-7 rounded-lg bg-slate-950/70 border border-slate-800/80 overflow-hidden">
                {[25, 50, 75].map((pct) => (
                  <div
                    key={pct}
                    style={{ left: `${pct}%` }}
                    className="absolute top-0 bottom-0 w-px bg-slate-700/35 pointer-events-none z-10"
                  />
                ))}
                {segments.map((seg) => (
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
                    className="absolute top-0 bottom-0 opacity-90 hover:opacity-100 transition-opacity cursor-pointer"
                    title={`${seg.span} ${seg.event} (${formatMinutesCompact(seg.mins)})`}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Donut + Category -> Tag Drill-down & Trend Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Category Donut + Drill-down */}
        <section className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-100 uppercase tracking-wider">
              Category & Tag Breakdown
            </h3>
            <p className="text-xs text-slate-400">
              Awake time denominator (Sleep excluded). Click any row to drill into linked tags.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6">
            {/* SVG Donut Ring */}
            <div className="relative w-52 h-52 shrink-0 flex items-center justify-center">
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
                      opacity={hoveredDonutKey && hoveredDonutKey !== key ? 0.45 : 0.95}
                      className="transition-opacity cursor-pointer"
                      onMouseEnter={() => setHoveredDonutKey(key)}
                      onMouseLeave={() => setHoveredDonutKey(null)}
                      onClick={() => setExpandedCatId(expandedCatId === key ? null : key)}
                    />
                  ))
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {hoveredDonutItem ? hoveredDonutItem.name : 'Awake Total'}
                </span>
                <span className="text-lg font-black text-slate-100 tabular-nums mt-0.5">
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
            <div className="flex-1 w-full space-y-2">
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
                    className="rounded-xl bg-slate-950/50 border border-slate-800/80 overflow-hidden"
                    onMouseEnter={() => !item.isSleep && setHoveredDonutKey(key)}
                    onMouseLeave={() => setHoveredDonutKey(null)}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedCatId(isExpanded ? null : key)}
                      className="w-full p-2.5 text-left hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {isExpanded ? (
                            <ChevronDown size={13} className="text-slate-400" />
                          ) : (
                            <ChevronRight size={13} className="text-slate-400" />
                          )}
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: hex }} />
                          <span className="font-bold text-slate-100 truncate">{item.name}</span>
                          {item.isSleep && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-semibold">
                              Sleep
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="font-bold text-slate-100">
                            {formatMinutesCompact(item.minutes)}
                          </span>
                          <span className="text-slate-400 w-12 text-right font-semibold">
                            {item.isSleep ? '—' : `${(item.awakeShare * 100).toFixed(1)}%`}
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${Math.min(100, barPct)}%`, backgroundColor: hex }}
                        />
                      </div>
                    </button>

                    {isExpanded && item.tags.length > 0 && (
                      <div className="px-3 pb-2.5 pt-1.5 border-t border-slate-800/70 space-y-1.5 bg-slate-900/60">
                        {item.tags.map((t) => (
                          <div
                            key={t.tagId || '__untagged__'}
                            className="flex items-center justify-between text-[11px] gap-2"
                          >
                            <span className="text-slate-300 font-semibold truncate">#{t.name}</span>
                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              <span className="text-slate-100 font-bold">
                                {formatMinutesCompact(t.minutes)}
                              </span>
                              <span className="text-slate-400 w-10 text-right">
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
        <section className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 flex flex-col">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-100 uppercase tracking-wider">
              Daily Hours & Recorded Coverage
            </h3>
            <p className="text-xs text-slate-400">
              Stacked awake hours by category with dashed recorded-day coverage (%).
            </p>
          </div>
          <div className="flex-1 min-h-[270px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendChartData} margin={{ top: 8, right: 6, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#94a3b8' }} unit="h" />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  unit="%"
                />
                <Tooltip content={<LedgerChartTooltip />} />
                {awakeCategories.map((c) => (
                  <Bar
                    key={c.id}
                    yAxisId="left"
                    dataKey={c.id}
                    name={c.name}
                    stackId="a"
                    fill={getCatHex(c.color)}
                  />
                ))}
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="coverage"
                  name="Coverage %"
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  strokeWidth={2}
                  dot={{ r: 2.5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Weekly Comparison Table */}
      {weeklySummary.length > 0 && (
        <section className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-3 overflow-x-auto">
          <h3 className="text-base font-bold text-slate-100 uppercase tracking-wider">
            Weekly Comparison
          </h3>
          <table className="w-full text-xs text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3 font-bold">Week</th>
                <th className="py-2 px-2 font-bold">Range</th>
                <th className="py-2 px-2 text-right font-bold">Days</th>
                {awakeCategories.map((c) => (
                  <th key={c.id} className="py-2 px-2 text-right font-bold">
                    {c.name}
                  </th>
                ))}
                <th className="py-2 pl-2 text-right font-bold ld-indigo">Productive %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 tabular-nums">
              {weeklySummary.map((w) => (
                <tr key={w.week} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3 font-bold text-slate-100">{w.week}</td>
                  <td className="py-2.5 px-2 text-slate-400 font-mono text-[11px]">
                    {w.startDate.slice(5)}–{w.endDate.slice(5)}
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-300">{w.days}</td>
                  {awakeCategories.map((c) => (
                    <td key={c.id} className="py-2.5 px-2 text-right text-slate-200">
                      {formatMinutesCompact(w.byCat[c.id] || 0)}
                    </td>
                  ))}
                  <td className="py-2.5 pl-2 text-right font-black ld-indigo">
                    {w.awake > 0 ? `${((w.productive / w.awake) * 100).toFixed(1)}%` : '0.0%'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Outputs Log */}
      {outputWall.length > 0 && (
        <section className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-3">
          <h3 className="text-base font-bold text-slate-100 uppercase tracking-wider">
            Outputs Log
          </h3>
          <div className="space-y-3">
            {outputWall.map((day) => (
              <div key={day.date} className="flex flex-col sm:flex-row sm:items-start gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onSelectDate(day.date)}
                  className="font-mono font-bold ld-indigo hover:underline w-24 shrink-0 text-left cursor-pointer"
                >
                  {day.date}
                </button>
                <div className="flex flex-wrap gap-1.5 flex-1">
                  {day.outputs.map((o) => (
                    <span
                      key={o.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-slate-100 font-medium"
                    >
                      <span className="font-mono text-[10px] ld-indigo font-bold">{o.time}</span>
                      <span>{o.output}</span>
                    </span>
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
