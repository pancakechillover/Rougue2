import { useState, useMemo, useEffect, useRef } from 'react';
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
import { Check, Clock, Trash2, Edit2, MapPin, Plus, X } from 'lucide-react';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, parseISO } from 'date-fns';
import { getEffectiveDungeonLocation } from '../../lib/workstationUtils';
import { DatePicker } from '../common/DatePicker';
import { TimePicker } from '../common/TimePicker';

function getBackfillEndTime(
  dateStr: string,
  todaySettlementStr: string,
  lastEndHHMM: string
): string {
  if (dateStr === todaySettlementStr) return format(new Date(), 'HH:mm');
  return lastEndHHMM || '12:00';
}

function formatClockMinutes(totalMinutes: number): string {
  const mod = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(mod / 60)).padStart(2, '0')}:${String(mod % 60).padStart(2, '0')}`;
}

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
  onLogBackfilledSessionToLedger,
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
  ) => StudySession | null | void;
  onLogBackfilledSessionToLedger?: (session: StudySession | null | undefined) => void;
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

  const lastMatchingSession = useMemo(() => {
    let latest: StudySession | null = null;
    let latestMs = -Infinity;
    history.forEach((session) => {
      if (!descendantIds.has(session.dungeonId)) return;
      const endMs = new Date(getSessionEndTime(session)).getTime();
      if (!Number.isFinite(endMs) || endMs <= latestMs) return;
      latest = session;
      latestMs = endMs;
    });
    return latest;
  }, [history, descendantIds]);

  const lastFocusMins = Math.max(
    1,
    lastMatchingSession?.focusDuration ?? lastMatchingSession?.duration ?? defaultFocus
  );
  const lastRestMins = Math.max(0, lastMatchingSession?.restDuration ?? defaultRest);
  const lastEndHHMM = useMemo(() => {
    if (!lastMatchingSession) return '';
    try {
      const parsed = parseISO(getSessionEndTime(lastMatchingSession));
      return Number.isNaN(parsed.getTime()) ? '' : format(parsed, 'HH:mm');
    } catch {
      return '';
    }
  }, [lastMatchingSession]);
  const lastLocation = lastMatchingSession?.location?.trim() || '';

  const routineBoundLocation = useMemo(
    () => getEffectiveDungeonLocation(routineId, dungeons, majorDungeons),
    [routineId, dungeons, majorDungeons]
  );

  const [targetObjectiveId, setTargetObjectiveId] = useState<string>(routineId);
  const [selectedDateStr, setSelectedDateStr] = useState<string>(initialDateStr);
  const [endTimeStr, setEndTimeStr] = useState<string>(() =>
    getBackfillEndTime(initialDateStr, todaySettlementStr, lastEndHHMM)
  );
  const [focusStr, setFocusStr] = useState<string>(String(lastFocusMins));
  const [restStr, setRestStr] = useState<string>(String(lastRestMins));
  const [selectedLocation, setSelectedLocation] = useState<string>(
    routineBoundLocation || lastLocation || defaultLocation || ''
  );
  const [note, setNote] = useState<string>('');
  const formKeyRef = useRef(`${routineId}|${initialDateStr}`);
  const submittedRef = useRef(false);

  // Reset form cleanly whenever the user clicks a different cell or routine.
  // Only key changes trigger a reset so editing/deleting history while this
  // popover stays open does not wipe the in-progress backfill.
  useEffect(() => {
    const nextKey = `${routineId}|${initialDateStr}`;
    if (formKeyRef.current === nextKey) return;
    formKeyRef.current = nextKey;
    submittedRef.current = false;
    setTargetObjectiveId(routineId);
    setSelectedDateStr(initialDateStr);
    setEndTimeStr(getBackfillEndTime(initialDateStr, todaySettlementStr, lastEndHHMM));
    setFocusStr(String(lastFocusMins));
    setRestStr(String(lastRestMins));
    setSelectedLocation(routineBoundLocation || lastLocation || defaultLocation || '');
    setNote('');
  }, [
    routineId,
    initialDateStr,
    routineBoundLocation,
    lastLocation,
    defaultLocation,
    lastFocusMins,
    lastRestMins,
    lastEndHHMM,
    todaySettlementStr,
  ]);

  const handleSelectDate = (nextDateStr: string) => {
    submittedRef.current = false;
    setSelectedDateStr(nextDateStr);
    setEndTimeStr(getBackfillEndTime(nextDateStr, todaySettlementStr, lastEndHHMM));
  };

  const weekDayOptions = useMemo(() => {
    if (mode !== 'weekly') return [];
    return Array.from({ length: 7 }, (_, index) => {
      const day = new Date(weekStart);
      day.setDate(day.getDate() + index);
      const dateStr = format(day, 'yyyy-MM-dd');
      return {
        dateStr,
        shortWeekday: format(day, 'EEEEEE'),
        dayNum: format(day, 'd'),
        isToday: dateStr === todaySettlementStr,
      };
    });
  }, [mode, weekStart, todaySettlementStr]);

  const quickPresets = useMemo(() => {
    const combos = [
      { focus: defaultFocus, rest: defaultRest, isLast: false },
      { focus: 50, rest: 10, isLast: false },
    ];
    if (lastMatchingSession) {
      combos.push({ focus: lastFocusMins, rest: lastRestMins, isLast: true });
    }
    const seen = new Set<string>();
    return combos
      .filter((preset) => {
        const key = `${preset.focus}-${preset.rest}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((preset) => ({
        ...preset,
        key: `${preset.focus}-${preset.rest}`,
        label: `${preset.isLast ? 'Last ' : ''}${preset.focus}+${preset.rest}`,
      }));
  }, [defaultFocus, defaultRest, lastMatchingSession, lastFocusMins, lastRestMins]);

  const locationChoices = useMemo(() => {
    const base = locations.length > 0 ? locations : ['Home'];
    if (selectedLocation && !base.includes(selectedLocation)) {
      return [...base, selectedLocation];
    }
    return base;
  }, [locations, selectedLocation]);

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

  const parsedSelectedDate = parseISO(selectedDateStr);
  const selectedDateShort = Number.isNaN(parsedSelectedDate.getTime())
    ? selectedDateStr
    : format(parsedSelectedDate, 'MMM d');
  const selectedDateTitle = Number.isNaN(parsedSelectedDate.getTime())
    ? selectedDateStr
    : format(parsedSelectedDate, 'EEE, MMM d');

  const endClock = (() => {
    const match = /^(\d{1,2}):(\d{1,2})$/.exec((endTimeStr || '').trim());
    if (!match) return null;
    const hh = Number(match[1]);
    const mm = Number(match[2]);
    if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
      return null;
    }
    return { hh, mm, total: hh * 60 + mm };
  })();

  const timePreview = (() => {
    if (!endClock || focusMins <= 0) return null;
    const startTotal = endClock.total - focusMins;
    return `${selectedDateShort} · ${formatClockMinutes(startTotal)}–${formatClockMinutes(
      endClock.total
    )} · ${focusMins}m${restMins > 0 ? ` + ${restMins}m rest` : ''}`;
  })();

  const handleAdd = () => {
    if (focusMins <= 0 || submittedRef.current) return;
    submittedRef.current = true;

    const safeDateStr = selectedDateStr || initialDateStr;
    const [y, m, d] = safeDateStr.split('-').map(Number);
    const [hh, mm] = (endTimeStr || '12:00').split(':').map(n => parseInt(n, 10));
    const safeHour = Number.isFinite(hh) ? hh : 12;
    const safeMin = Number.isFinite(mm) ? mm : 0;
    const resetHour = getRoutineResetHour(timeSettings);
    const dayOffset = resetHour > 0 && safeHour < resetHour ? 1 : 0;
    const endDate = new Date(y, m - 1, d + dayOffset, safeHour, safeMin, 0, 0);
    const endMs = endDate.getTime();
    const startMs = endMs - Math.max(1, focusMins) * 60_000;
    const trimmedNote = note.trim() || undefined;
    const chosenDungeonId = targetObjectiveId || routineId;

    const chosenLocation = selectedLocation.trim() || undefined;

    if (completeSession) {
      const createdSession = completeSession(
        chosenDungeonId,
        focusMins,
        focusMins,
        restMins,
        endMs,
        { internal: 0, external: 0, unavoidable: 0 },
        safeDateStr,
        startMs,
        chosenLocation,
        trimmedNote
      );
      if (createdSession) {
        onLogBackfilledSessionToLedger?.(createdSession);
      }
    } else if (onUpdateState) {
      const endIso = endDate.toISOString();
      const newSession: StudySession = {
        id: 'SD-' + Math.random().toString(36).substr(2, 9).toUpperCase(),
        dungeonId: chosenDungeonId,
        timestamp: endIso,
        startTime: Number.isFinite(startMs)
          ? new Date(startMs).toISOString()
          : inferSessionStartTime(endIso, focusMins, focusMins),
        endTime: endIso,
        assignedDateStr: safeDateStr,
        duration: focusMins,
        focusDuration: focusMins,
        restDuration: restMins,
        distractions: { internal: 0, external: 0, unavoidable: 0 },
        coinsEarned: 0,
        xpEarned: 0,
        location: chosenLocation,
        note: trimmedNote,
      };
      onUpdateState({ history: [...history, newSession] });
      onLogBackfilledSessionToLedger?.(newSession);
    }
    setNote('');
    if (onClose) onClose();
  };

  const canAdd = Boolean(completeSession || onUpdateState);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="shared-popover-content animate-popover-enter bg-slate-900/95 backdrop-blur-md border border-slate-700/50 shadow-xl shadow-indigo-500/10 rounded-xl p-3.5 flex flex-col gap-3 w-[320px] max-w-[calc(100vw-24px)] pointer-events-auto"
    >
      <div className="flex items-start justify-between gap-2 border-b border-slate-800/80 pb-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-100 truncate" title={routine.name}>
            {routine.name}
          </div>
          <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
            {headerDateLabel}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="-mr-1 -mt-0.5 p-1 rounded-md text-slate-500 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close routine backfill"
          >
            <X size={14} />
          </button>
        )}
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
                  {s.ledgerEntryId && (
                    <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-300/80 shrink-0">
                      Ledger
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
                {!s.ledgerEntryId && onEditSession && (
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
                {!s.ledgerEntryId && deleteSession && (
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
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Goal
              </span>
              <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto custom-scrollbar">
                <button
                  type="button"
                  aria-pressed={targetObjectiveId === routineId}
                  onClick={() => setTargetObjectiveId(routineId)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-colors cursor-pointer',
                    targetObjectiveId === routineId
                      ? 'bg-indigo-500/20 border-indigo-500/60 text-indigo-200'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                  )}
                >
                  <span>{routine.name}</span>
                  <span className="text-[9px] font-semibold opacity-70">General</span>
                </button>
                {childOptions.map((child) => {
                  const selected = targetObjectiveId === child.id;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setTargetObjectiveId(child.id)}
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-colors cursor-pointer',
                        selected
                          ? 'bg-indigo-500/20 border-indigo-500/60 text-indigo-200'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                      )}
                    >
                      ↳ {child.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Focus & Rest (defaults to last log for this routine) */}
          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Focus (m)</span>
              <div className="relative">
                <Clock size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={focusStr}
                  onChange={(e) => setFocusStr(e.target.value)}
                  onFocus={(e) => e.currentTarget.select()}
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
                inputMode="numeric"
                value={restStr}
                onChange={(e) => setRestStr(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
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

          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 mr-0.5">
              Quick
            </span>
            {quickPresets.map((preset) => {
              const active = focusMins === preset.focus && restMins === preset.rest;
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => {
                    setFocusStr(String(preset.focus));
                    setRestStr(String(preset.rest));
                  }}
                  className={cn(
                    'px-2 py-0.5 rounded-md border text-[10px] font-bold tabular-nums transition-colors cursor-pointer',
                    active
                      ? 'bg-indigo-500/20 border-indigo-500/60 text-indigo-200'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {mode === 'weekly' && (
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Date
              </span>
              <div className="grid grid-cols-7 gap-1">
                {weekDayOptions.map((option) => {
                  const selected = selectedDateStr === option.dateStr;
                  const parsedDay = parseISO(option.dateStr);
                  const fullTitle = Number.isNaN(parsedDay.getTime())
                    ? option.dateStr
                    : format(parsedDay, 'EEE, MMM d');
                  return (
                    <button
                      key={option.dateStr}
                      type="button"
                      title={fullTitle}
                      aria-pressed={selected}
                      onClick={() => handleSelectDate(option.dateStr)}
                      className={cn(
                        'flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg border text-[9px] font-bold uppercase tracking-wide transition-colors cursor-pointer',
                        selected
                          ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                          : option.isToday
                          ? 'bg-indigo-500/10 border-indigo-500/40 text-indigo-300 hover:border-indigo-400'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      )}
                    >
                      <span>{option.shortWeekday}</span>
                      <span className="text-[11px] font-black tabular-nums leading-none">
                        {option.dayNum}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {mode === 'monthly' && (
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Date
                </span>
                {todaySettlementStr.startsWith(monthPrefix) &&
                  selectedDateStr !== todaySettlementStr && (
                    <button
                      type="button"
                      onClick={() => handleSelectDate(todaySettlementStr)}
                      className="text-[10px] font-bold ld-indigo hover:underline cursor-pointer"
                    >
                      Today
                    </button>
                  )}
              </div>
              <DatePicker
                value={selectedDateStr}
                minDate={monthStartStr}
                maxDate={monthEndStr}
                onChange={handleSelectDate}
                className="w-full bg-slate-950/90 border-slate-800 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-200 tabular-nums"
              />
            </div>
          )}

          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              End Time
            </span>
            <TimePicker
              value={endTimeStr}
              minuteStep={1}
              onChange={setEndTimeStr}
              className="w-full bg-slate-950/90 border-slate-800 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-200 tabular-nums"
            />
          </div>

          {timePreview && (
            <div
              className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-slate-950/60 border border-slate-800/80 text-[10px] font-mono font-semibold text-slate-400 tabular-nums"
              title={timePreview}
            >
              <Clock size={11} className="shrink-0 text-slate-500" />
              <span className="truncate">{timePreview}</span>
            </div>
          )}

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
            title={`Backfill ${routine.name} · ${selectedDateTitle}`}
            className="w-full flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer"
          >
            <Plus size={13} className="shrink-0" />
            <span className="whitespace-nowrap">
              {mode === 'daily' ? 'Log Session' : `Log on ${selectedDateShort}`}
            </span>
            <span className="opacity-80 font-semibold whitespace-nowrap">
              ({focusMins}m{restMins > 0 ? ` + ${restMins}m` : ''})
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
