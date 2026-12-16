import React, { useMemo, useState } from 'react';
import { AppState, StudySession, Dungeon, MajorDungeon } from '../../types';
import { X, Target, Clock, Calendar } from 'lucide-react';
import { DatePicker } from '../common/DatePicker';
import {
  cn,
  getSessionSettlementDate,
  getSettlementDay,
  getDescendantDungeonIds,
  getSessionEffectiveMinutes,
} from '../../lib/utils';
import { createPortal } from 'react-dom';
import {
  startOfYear,
  subDays,
  format,
  parseISO,
  differenceInCalendarDays,
  eachWeekOfInterval,
  eachMonthOfInterval,
  startOfWeek,
} from 'date-fns';

interface RoutineDetailModalProps {
  routineId: string;
  history: StudySession[];
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
  timeSettings?: AppState['timeSettings'];
  timezone?: string;
  onClose: () => void;
}

type Preset = 'last_7' | 'last_30' | 'this_year' | 'custom';

export const RoutineDetailModal: React.FC<RoutineDetailModalProps> = ({
  routineId,
  history,
  dungeons,
  majorDungeons,
  timeSettings,
  timezone,
  onClose,
}) => {
  const todayDate = useMemo(() => {
    let localNow = new Date();
    if (timezone) {
      try {
        localNow = new Date(localNow.toLocaleString('en-US', { timeZone: timezone }));
      } catch {}
    }
    return parseISO(getSettlementDay(localNow, timeSettings));
  }, [timezone, timeSettings]);

  const routine = useMemo(() => {
    return dungeons.find(d => d.id === routineId) || majorDungeons.find(m => m.id === routineId);
  }, [routineId, dungeons, majorDungeons]);

  const routineType = routine?.routineType || 'daily';

  const [preset, setPreset] = useState<Preset>(
    routineType === 'monthly' ? 'this_year' : routineType === 'weekly' ? 'last_30' : 'last_7'
  );

  const todayStr = format(todayDate, 'yyyy-MM-dd');
  const [customStart, setCustomStart] = useState<string>(format(subDays(todayDate, 6), 'yyyy-MM-dd'));
  const [customEnd, setCustomEnd] = useState<string>(todayStr);

  const { start, end } = useMemo(() => {
    switch (preset) {
      case 'this_year':
        return { start: startOfYear(todayDate), end: todayDate };
      case 'last_7':
        return { start: subDays(todayDate, 6), end: todayDate };
      case 'last_30':
        return { start: subDays(todayDate, 29), end: todayDate };
      case 'custom': {
        const s = parseISO(customStart);
        const e = parseISO(customEnd);
        if (isNaN(s.getTime()) || isNaN(e.getTime())) {
          return { start: subDays(todayDate, 6), end: todayDate };
        }
        return s <= e ? { start: s, end: e } : { start: e, end: s };
      }
    }
  }, [preset, customStart, customEnd, todayDate]);

  const stats = useMemo(() => {
    const validDungeonIds = routine ? getDescendantDungeonIds(routine.id, dungeons) : new Set<string>();

    let totalDuration = 0;
    const completedPeriodsSet = new Set<string>();

    const startStr = format(start, 'yyyy-MM-dd');
    const endStr = format(end, 'yyyy-MM-dd');

    history.forEach(session => {
      if (!validDungeonIds.has(session.dungeonId)) return;

      const dayStr = getSessionSettlementDate(session, timeSettings, timezone);
      if (dayStr < startStr || dayStr > endStr) return;

      totalDuration += getSessionEffectiveMinutes(session);

      if (routineType === 'monthly') {
        completedPeriodsSet.add(dayStr.substring(0, 7));
      } else if (routineType === 'weekly') {
        const parsed = parseISO(dayStr);
        if (!isNaN(parsed.getTime())) {
          completedPeriodsSet.add(format(startOfWeek(parsed, { weekStartsOn: 1 }), 'yyyy-MM-dd'));
        }
      } else {
        completedPeriodsSet.add(dayStr);
      }
    });

    let totalPeriods = 1;
    let unitPlural = 'Days';
    let avgUnit = 'min/day';

    if (routineType === 'monthly') {
      totalPeriods = Math.max(1, eachMonthOfInterval({ start, end }).length);
      unitPlural = 'Months';
      avgUnit = 'min/mo';
    } else if (routineType === 'weekly') {
      totalPeriods = Math.max(1, eachWeekOfInterval({ start, end }, { weekStartsOn: 1 }).length);
      unitPlural = 'Weeks';
      avgUnit = 'min/wk';
    } else {
      totalPeriods = Math.max(1, differenceInCalendarDays(end, start) + 1);
      unitPlural = 'Days';
      avgUnit = 'min/day';
    }

    const completedPeriods = completedPeriodsSet.size;
    const checkInRate = validDungeonIds.size > 0 ? (completedPeriods / totalPeriods) * 100 : 0;
    const avgDuration = completedPeriods > 0 ? totalDuration / completedPeriods : 0;

    return {
      checkInRate: Math.min(100, checkInRate).toFixed(1),
      avgDuration: Math.round(avgDuration),
      totalDuration,
      completedPeriods,
      totalPeriods,
      unitPlural,
      avgUnit,
    };
  }, [history, routine, routineType, start, end, timeSettings, timezone, dungeons]);

  if (!routine) return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[110] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 rounded-3xl border border-slate-800 w-full max-w-lg shadow-2xl flex flex-col md:max-h-[90vh]"
      >
        <div className="p-5 border-b border-slate-800 flex items-start justify-between bg-slate-800/20">
          <div className="min-w-0 pr-3">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-black text-slate-100 pr-1 truncate">{routine.name}</h2>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300">
                {routineType}
              </span>
            </div>
            <p className="text-sm font-medium text-slate-400 mt-1">Detailed Statistics &amp; Data</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-6 overflow-y-auto">
          {/* Timeframe Selector */}
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'last_7', label: 'Last 7 Days' },
                { id: 'last_30', label: 'Last 30 Days' },
                { id: 'this_year', label: 'This Year' },
                { id: 'custom', label: 'Custom' },
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id as Preset)}
                  className={cn(
                    "px-3 py-1.5 text-xs font-bold rounded-lg transition-colors capitalize",
                    preset === p.id ? "bg-indigo-600 text-white shadow-lg" : "bg-slate-800 text-slate-400 hover:text-slate-200"
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {preset === 'custom' && (
              <div className="flex items-center gap-2 p-3 bg-slate-800/50 rounded-xl">
                <Calendar size={16} className="text-indigo-400" />
                <div className="flex-1 relative">
                  <DatePicker value={customStart} onChange={setCustomStart}>
                    <div className="text-sm font-bold text-slate-200 bg-slate-900 border border-slate-700 rounded-md px-3 py-1.5 text-center cursor-pointer hover:bg-slate-800">
                      {customStart}
                    </div>
                  </DatePicker>
                </div>
                <span className="text-slate-500 font-bold">-</span>
                <div className="flex-1 relative">
                  <DatePicker value={customEnd} onChange={setCustomEnd}>
                    <div className="text-sm font-bold text-slate-200 bg-slate-900 border border-slate-700 rounded-md px-3 py-1.5 text-center cursor-pointer hover:bg-slate-800">
                      {customEnd}
                    </div>
                  </DatePicker>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-800/40 border border-slate-800 rounded-2xl p-4 flex flex-col justify-center">
              <div className="text-slate-400 flex items-center gap-2 mb-2 font-bold text-sm tracking-wide uppercase">
                <Target size={16} className="text-indigo-400" /> Completion Rate
              </div>
              <div className="text-3xl font-black text-white tabular-nums">{stats.checkInRate}%</div>
              <div className="text-xs text-slate-500 font-bold mt-2 tracking-wide uppercase">
                {stats.completedPeriods} out of {stats.totalPeriods} {stats.unitPlural}
              </div>
            </div>

            <div className="bg-slate-800/40 border border-slate-800 rounded-2xl p-4 flex flex-col justify-center">
              <div className="text-slate-400 flex items-center gap-2 mb-2 font-bold text-sm tracking-wide uppercase">
                <Clock size={16} className="text-amber-400" /> Avg Time Spent
              </div>
              <div className="text-3xl font-black text-white tabular-nums">
                {stats.avgDuration} <span className="text-sm text-slate-500">{stats.avgUnit}</span>
              </div>
              <div className="text-xs text-slate-500 font-bold mt-2 tracking-wide uppercase">
                Total {Math.round(stats.totalDuration)} min
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
