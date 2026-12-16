import { useState, useMemo, useEffect } from 'react';
import { StudySession, Dungeon, AppState, MajorDungeon } from '../../types';
import {
  cn,
  getSessionSettlementDate,
  getSettlementDay,
  getRoutineResetHour,
  getDescendantDungeonIds,
  getSessionEffectiveMinutes,
  getSessionStartTime,
  getSessionEndTime,
  inferSessionStartTime,
  DEFAULT_FOCUS_MINUTES,
  DEFAULT_REST_MINUTES,
} from '../../lib/utils';
import { Check, Clock, Trash2, Edit2, MapPin, Plus } from 'lucide-react';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, parseISO } from 'date-fns';
import { getEffectiveDungeonLocation } from '../../lib/workstationUtils';
import { DatePicker } from '../common/DatePicker';
import { TimePicker } from '../common/TimePicker';

export const RoutineCellEditor = ({
  date,
  routineId,
  mode = 'daily',
  history,
  dungeons,
  majorDungeons,
  onUpdateState,
  deleteSession,
  onEditSession,
  completeSession,
  timezone,
  timeSettings,
  locations = [],
  defaultLocation,
  onClose,
}: {
  date: Date;
  routineId: string;
  mode?: 'daily' | 'weekly' | 'monthly';
  history: StudySession[];
  dungeons: Dungeon[];
  majorDungeons?: MajorDungeon[];
  onUpdateState?: (updates: any) => void;
  deleteSession?: (id: string) => void;
  onEditSession?: (session: StudySession) => void;
  completeSession?: (
    dungeonId: string | null,
    duration: number,
    focusDuration?: number,
    restDuration?: number,
    customTimestamp?: number,
    distractions?: any,
    assignedDateStr?: string,
    startTimeMs?: number,
    location?: string,
    note?: string
  ) => void;
  timezone?: string;
  timeSettings?: AppState['timeSettings'];
  locations?: string[];
  defaultLocation?: string;
  onClose?: () => void;
}) => {
  const defaultFocus = DEFAULT_FOCUS_MINUTES;
  const defaultRest = DEFAULT_REST_MINUTES;

  const routine = dungeons.find(d => d.id === routineId) || majorDungeons?.find(m => m.id === routineId);
  const descendantIds = useMemo(() => getDescendantDungeonIds(routineId, dungeons), [routineId, dungeons]);

  // Active child sub-dungeons (excluding the routine itself) for optional sub-task selection
  const childOptions = useMemo(() => {
    return dungeons.filter(
      d => d.id !== routineId && descendantIds.has(d.id) && d.status !== 'archived'
    );
  }, [dungeons, routineId, descendantIds]);

  const weekStart = useMemo(() => startOfWeek(date, { weekStartsOn: 1 }), [date]);
  const weekEnd = useMemo(() => endOfWeek(date, { weekStartsOn: 1 }), [date]);
  const weekStartStr = format(weekStart, 'yyyy-MM-dd');
  const weekEndStr = format(weekEnd, 'yyyy-MM-dd');
  const monthStartStr = format(startOfMonth(date), 'yyyy-MM-dd');
  const monthEndStr = format(endOfMonth(date), 'yyyy-MM-dd');
  const dayDateStr = format(date, 'yyyy-MM-dd');
  const monthPrefix = format(date, 'yyyy-MM');

  const todaySettlementStr = useMemo(() => {
    let localNow = new Date();
    if (timezone) {
      try {
        localNow = new Date(localNow.toLocaleString('en-US', { timeZone: timezone }));
      } catch {}
    }
    return getSettlementDay(localNow, timeSettings);
  }, [timezone, timeSettings]);

  const initialDateStr = useMemo(() => {
    if (mode === 'weekly') {
      return todaySettlementStr >= weekStartStr && todaySettlementStr <= weekEndStr
        ? todaySettlementStr
        : weekStartStr;
    }
    if (mode === 'monthly') {
      return todaySettlementStr.startsWith(monthPrefix)
        ? todaySettlementStr
        : monthStartStr;
    }
    return dayDateStr;
  }, [mode, todaySettlementStr, weekStartStr, weekEndStr, monthPrefix, monthStartStr, dayDateStr]);

  const getDefaultEndTime = (dateStr: string) => {
    if (dateStr === todaySettlementStr) {
      return format(new Date(), 'HH:mm');
    }
    return '12:00';
  };

  const routineBoundLocation = useMemo(
    () => getEffectiveDungeonLocation(routineId, dungeons, majorDungeons),
    [routineId, dungeons, majorDungeons]
  );

  const [targetObjectiveId, setTargetObjectiveId] = useState<string>(routineId);
  const [selectedDateStr, setSelectedDateStr] = useState<string>(initialDateStr);
  const [endTimeStr, setEndTimeStr] = useState<string>(() => getDefaultEndTime(initialDateStr));
  const [focusStr, setFocusStr] = useState<string>(String(defaultFocus));
  const [restStr, setRestStr] = useState<string>(String(defaultRest));
  const [selectedLocation, setSelectedLocation] = useState<string>(
    routineBoundLocation || defaultLocation || ''
  );
  const [note, setNote] = useState<string>('');

  // Reset form cleanly whenever the user clicks a different cell or routine
  useEffect(() => {
    setTargetObjectiveId(routineId);
    setSelectedDateStr(initialDateStr);
    setEndTimeStr(getDefaultEndTime(initialDateStr));
    setFocusStr(String(defaultFocus));
    setRestStr(String(defaultRest));
    setSelectedLocation(routineBoundLocation || defaultLocation || '');
    setNote('');
  }, [routineId, initialDateStr, defaultFocus, defaultRest, routineBoundLocation, defaultLocation]);

  const headerDateLabel =
    mode === 'monthly'
      ? format(date, 'MMM yyyy')
      : mode === 'weekly'
      ? `${format(weekStart, 'MMM d')} – ${format(weekEnd, 'MMM d')}`
      : format(date, 'MMM d');

  // Find sessions matching this cell's period for this routine (and its descendants)
  const sessions = useMemo(() => {
    return history
      .filter(s => {
        if (!descendantIds.has(s.dungeonId)) return false;
        const dayStr = getSessionSettlementDate(s, timeSettings, timezone);
        if (mode === 'monthly') return dayStr.startsWith(monthPrefix);
        if (mode === 'weekly') return dayStr >= weekStartStr && dayStr <= weekEndStr;
        return dayStr === dayDateStr;
      })
      .map(s => {
        const startIso = getSessionStartTime(s);
        const endIso = getSessionEndTime(s);
        let span = '';
        try {
          span = `${format(parseISO(startIso), 'HH:mm')}–${format(parseISO(endIso), 'HH:mm')}`;
        } catch {
          span = '';
        }
        const subName =
          s.dungeonId !== routineId
            ? dungeons.find(d => d.id === s.dungeonId)?.name
            : undefined;
        return {
          session: s,
          dayStr: getSessionSettlementDate(s, timeSettings, timezone),
          minutes: getSessionEffectiveMinutes(s),
          focusMins: s.focusDuration ?? s.duration ?? 0,
          restMins: s.restDuration ?? 0,
          span,
          subName,
        };
      });
  }, [
    history,
    descendantIds,
    routineId,
    dungeons,
    mode,
    dayDateStr,
    weekStartStr,
    weekEndStr,
    monthPrefix,
    timezone,
    timeSettings,
  ]);

  if (!routine) return null;

  const focusMins = Math.max(0, parseInt(focusStr, 10) || 0);
  const restMins = Math.max(0, parseInt(restStr, 10) || 0);
  const totalMins = focusMins + restMins;

  const handleAdd = () => {
    if (focusMins <= 0) return;

    const safeDateStr = selectedDateStr || initialDateStr;
    const [y, m, d] = safeDateStr.split('-').map(Number);
    const [hh, mm] = (endTimeStr || '12:00').split(':').map(n => parseInt(n, 10));
    const safeHour = Number.isFinite(hh) ? hh : 12;
    const safeMin = Number.isFinite(mm) ? mm : 0;
    const resetHour = getRoutineResetHour(timeSettings);
    const dayOffset = resetHour > 0 && safeHour < resetHour ? 1 : 0;
    const endDate = new Date(y, m - 1, d + dayOffset, safeHour, safeMin, 0, 0);
    const endMs = endDate.getTime();
    const startMs = endMs - Math.max(1, totalMins) * 60_000;
    const trimmedNote = note.trim() || undefined;
    const chosenDungeonId = targetObjectiveId || routineId;

    const chosenLocation = selectedLocation.trim() || undefined;

    if (completeSession) {
      completeSession(
        chosenDungeonId,
        totalMins,
        focusMins,
        restMins,
        endMs,
        { internal: 0, external: 0, unavoidable: 0 },
        safeDateStr,
        startMs,
        chosenLocation,
        trimmedNote
      );
    } else if (onUpdateState) {
      const endIso = endDate.toISOString();
      const newSession: StudySession = {
        id: 'SD-' + Math.random().toString(36).substr(2, 9).toUpperCase(),
        dungeonId: chosenDungeonId,
        timestamp: endIso,
        startTime: Number.isFinite(startMs)
          ? new Date(startMs).toISOString()
          : inferSessionStartTime(endIso, focusMins, totalMins),
        endTime: endIso,
        assignedDateStr: safeDateStr,
        duration: totalMins,
        focusDuration: focusMins,
        restDuration: restMins,
        distractions: { internal: 0, external: 0, unavoidable: 0 },
        coinsEarned: 0,
        xpEarned: 0,
        location: chosenLocation,
        note: trimmedNote,
      };
      onUpdateState({ history: [...history, newSession] });
    }
    setNote('');
    if (onClose) onClose();
  };

  const canAdd = Boolean(completeSession || onUpdateState);
  const locationChoices = locations.length > 0 ? locations : ['Home'];

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="shared-popover-content animate-popover-enter bg-slate-900/95 backdrop-blur-md border border-slate-700/50 shadow-xl shadow-indigo-500/10 rounded-xl p-3.5 flex flex-col gap-3 w-[276px] max-w-[calc(100vw-24px)] pointer-events-auto"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
        <span className="text-xs font-bold text-slate-100 truncate max-w-[165px]" title={routine.name}>
          {routine.name}
        </span>
        <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
          {headerDateLabel}
        </span>
      </div>

      {sessions.length > 0 && (
        <div className="flex flex-col gap-1.5 max-h-[140px] overflow-y-auto pr-0.5 custom-scrollbar">
          {sessions.map(({ session: s, dayStr, focusMins: sFocus, restMins: sRest, span, subName }) => (
            <div key={s.id} className="flex items-center justify-between gap-2 bg-slate-800/50 px-2.5 py-1.5 rounded-lg">
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400 min-w-0">
                  <Check size={12} className="shrink-0" />
                  <span className="tabular-nums whitespace-nowrap">
                    {sFocus}m{sRest > 0 ? ` + ${sRest}m` : ''}
                  </span>
                  {mode !== 'daily' && (
                    <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
                      {format(parseISO(dayStr), 'MMM d')}
                    </span>
                  )}
                  {span && (
                    <span className="text-[10px] font-medium text-slate-500 tabular-nums truncate">
                      {span}
                    </span>
                  )}
                </div>
                {(subName || s.location) && (
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400 truncate mt-0.5 pl-4">
                    {subName && <span className="truncate text-indigo-300/80">{subName}</span>}
                    {s.location && <span className="truncate opacity-75">· {s.location}</span>}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                {onEditSession && (
                  <button
                    type="button"
                    onClick={() => {
                      onEditSession(s);
                      onClose?.();
                    }}
                    className="text-slate-500 hover:text-indigo-400 p-1 rounded-md transition-colors"
                    title="Edit session"
                  >
                    <Edit2 size={12} />
                  </button>
                )}
                {deleteSession && (
                  <button
                    type="button"
                    onClick={() => deleteSession(s.id)}
                    className="text-slate-500 hover:text-red-400 p-1 rounded-md transition-colors"
                    title="Delete session"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {canAdd && (
        <div className="flex flex-col gap-2">
          {childOptions.length > 0 && (
            <select
              value={targetObjectiveId}
              onChange={(e) => setTargetObjectiveId(e.target.value)}
              className="w-full bg-slate-950/90 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-200 outline-none focus:border-indigo-500 transition-colors"
            >
              <option value={routineId}>{routine.name} (General)</option>
              {childOptions.map(child => (
                <option key={child.id} value={child.id}>
                  ↳ {child.name}
                </option>
              ))}
            </select>
          )}

          {/* Focus & Rest (defaults to 1 standard session) */}
          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Focus (m)</span>
              <div className="relative">
                <Clock size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                <input
                  type="number"
                  min={1}
                  value={focusStr}
                  onChange={(e) => setFocusStr(e.target.value)}
                  className="w-full bg-slate-950/90 border border-slate-800 rounded-lg pl-7 pr-2 py-1 text-xs font-bold text-slate-100 outline-none focus:border-indigo-500 transition-colors tabular-nums"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAdd();
                    }
                  }}
                />
              </div>
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Rest (m)</span>
              <input
                type="number"
                min={0}
                value={restStr}
                onChange={(e) => setRestStr(e.target.value)}
                className="w-full bg-slate-950/90 border border-slate-800 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-100 outline-none focus:border-indigo-500 transition-colors tabular-nums"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAdd();
                  }
                }}
              />
            </label>
          </div>

          {/* Date (in weekly/monthly mode) & End Time */}
          <div className={cn("grid gap-1.5", mode !== 'daily' ? "grid-cols-2" : "grid-cols-1")}>
            {mode !== 'daily' && (
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Date</span>
                <DatePicker
                  value={selectedDateStr}
                  minDate={mode === 'weekly' ? weekStartStr : monthStartStr}
                  maxDate={mode === 'weekly' ? weekEndStr : monthEndStr}
                  onChange={(next) => {
                    setSelectedDateStr(next);
                    setEndTimeStr(getDefaultEndTime(next));
                  }}
                  className="w-full bg-slate-950/90 border-slate-800 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-200 tabular-nums"
                />
              </div>
            )}
            <div className="flex flex-col gap-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">End Time</span>
              <TimePicker
                value={endTimeStr}
                minuteStep={1}
                onChange={setEndTimeStr}
                className="w-full bg-slate-950/90 border-slate-800 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-200 tabular-nums"
              />
            </div>
          </div>

          {/* Soft location pills (optional — never forces "Home") */}
          {locationChoices.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap">
              <MapPin size={11} className="text-slate-500 shrink-0 mr-0.5" />
              <button
                type="button"
                onClick={() => setSelectedLocation('')}
                className={cn(
                  "px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors cursor-pointer",
                  !selectedLocation
                    ? "bg-slate-700/80 text-white"
                    : "bg-slate-800/50 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                )}
              >
                None
              </button>
              {locationChoices.map(loc => {
                const active = selectedLocation === loc;
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setSelectedLocation(active ? '' : loc)}
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors cursor-pointer",
                      active
                        ? "bg-indigo-500/20 text-indigo-300"
                        : "bg-slate-800/50 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    )}
                  >
                    {loc}
                  </button>
                );
              })}
            </div>
          )}

          {/* Optional note */}
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional session note..."
            className="w-full bg-slate-950/90 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 outline-none focus:border-indigo-500 transition-colors"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
          />

          <button
            type="button"
            onClick={handleAdd}
            disabled={focusMins <= 0}
            className="w-full flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
          >
            <Plus size={13} />
            Log Session ({focusMins}m{restMins > 0 ? ` + ${restMins}m` : ''})
          </button>
        </div>
      )}
    </div>
  );
};
