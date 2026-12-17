import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { createPortal } from 'react-dom';
import { X, Edit2, Check, Clock, Brain, Wind, Zap, Hash, RotateCcw, Target, ChevronDown, PencilLine, MapPin } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { StudySession, Dungeon, MajorDungeon } from '../../types';
import { cn, getSessionStartTime, getSessionEndTime } from '../../lib/utils';
import { DEFAULT_WORKSTATION_LOCATIONS } from '../../lib/workstationUtils';
import { LocationIcon } from '../workstation/LocationIcon';
import { SpinnerInput } from '../common/SpinnerInput';
import { ExpeditionSelect } from '../common/ExpeditionSelect';
import { DateTime24Picker } from '../common/DateTime24Picker';

interface EditSessionModalProps {
  session: StudySession | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (sessionId: string, updates: Partial<StudySession>) => void;
  dungeons: Dungeon[];
  majorDungeons?: MajorDungeon[];
  allHashtags?: string[];
  locations?: string[];
  locationIcons?: Record<string, string>;
}

export const EditSessionModal: React.FC<EditSessionModalProps> = ({
  session,
  isOpen,
  onClose,
  onSave,
  dungeons,
  majorDungeons = [],
  allHashtags = [],
  locations = [...DEFAULT_WORKSTATION_LOCATIONS],
  locationIcons
}) => {
  const [dungeonId, setDungeonId] = useState('free_study');
  const [startTimeInput, setStartTimeInput] = useState('');
  const [endTimeInput, setEndTimeInput] = useState('');
  const [initialStartTimeInput, setInitialStartTimeInput] = useState('');
  const [initialEndTimeInput, setInitialEndTimeInput] = useState('');
  const [flashedField, setFlashedField] = useState<'start' | 'end' | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const [focusDuration, setFocusDuration] = useState<number>(25);
  const [restDuration, setRestDuration] = useState<number>(5);
  const [internalDistractions, setInternalDistractions] = useState<number>(0);
  const [externalDistractions, setExternalDistractions] = useState<number>(0);
  const [unavoidableDistractions, setUnavoidableDistractions] = useState<number>(0);
  const [note, setNote] = useState('');
  const [location, setLocation] = useState<string>('');

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (session && isOpen) {
      setDungeonId(session.dungeonId || 'free_study');
      try {
        const startIso = getSessionStartTime(session);
        const endIso = getSessionEndTime(session);
        const initStart = format(parseISO(startIso), "yyyy-MM-dd'T'HH:mm");
        const initEnd = format(parseISO(endIso), "yyyy-MM-dd'T'HH:mm");
        setStartTimeInput(initStart);
        setEndTimeInput(initEnd);
        setInitialStartTimeInput(initStart);
        setInitialEndTimeInput(initEnd);
        const startMs = new Date(initStart).getTime();
        const endMs = new Date(initEnd).getTime();
        if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
          setFocusDuration(Math.max(0, Math.round((endMs - startMs) / 60_000)));
        } else {
          setFocusDuration(session.focusDuration !== undefined ? session.focusDuration : (session.duration || 0));
        }
      } catch {
        const fallback = format(new Date(), "yyyy-MM-dd'T'HH:mm");
        setStartTimeInput(fallback);
        setEndTimeInput(fallback);
        setInitialStartTimeInput(fallback);
        setInitialEndTimeInput(fallback);
        setFocusDuration(session.focusDuration !== undefined ? session.focusDuration : (session.duration || 0));
      }
      setFlashedField(null);
      setRestDuration(session.restDuration !== undefined ? session.restDuration : 0);
      setInternalDistractions(session.distractions?.internal || 0);
      setExternalDistractions(session.distractions?.external || 0);
      setUnavoidableDistractions(session.distractions?.unavoidable || 0);
      setNote(session.note || '');
      setLocation(session.location?.trim() || '');
    }
  }, [session, isOpen]);

  if (!isOpen || !session) return null;

  const isTimeRangeInvalid = Boolean(
    startTimeInput &&
    endTimeInput &&
    !Number.isNaN(new Date(startTimeInput).getTime()) &&
    !Number.isNaN(new Date(endTimeInput).getTime()) &&
    new Date(endTimeInput).getTime() < new Date(startTimeInput).getTime()
  );

  const selectedDungeon = dungeonId !== 'free_study'
    ? (dungeons.find(d => d.id === dungeonId) || majorDungeons.find(m => m.id === dungeonId))
    : null;

  const totalDuration = (Number(focusDuration) || 0) + (Number(restDuration) || 0);
  const totalDistractions = internalDistractions + externalDistractions + unavoidableDistractions;
  const focusMins = Math.max(1, Number(focusDuration) || totalDuration || 1);
  const distractionRate = totalDistractions / focusMins;
  const formattedRate = distractionRate < 0.1 ? distractionRate.toFixed(2) : (distractionRate >= 10 ? Math.round(distractionRate).toString() : distractionRate.toFixed(1));

  const handleSave = () => {
    if (isTimeRangeInvalid) return;

    const updatedDistractions = {
      internal: Number(internalDistractions) || 0,
      external: Number(externalDistractions) || 0,
      unavoidable: Number(unavoidableDistractions) || 0
    };

    let isoStartTime = getSessionStartTime(session);
    let isoEndTime = getSessionEndTime(session);
    try {
      if (startTimeInput) {
        isoStartTime = new Date(startTimeInput).toISOString();
      }
      if (endTimeInput) {
        isoEndTime = new Date(endTimeInput).toISOString();
      }
    } catch (e) {
      console.error('Invalid session time format:', e);
    }

    const finalStartMs = new Date(isoStartTime).getTime();
    const finalEndMs = new Date(isoEndTime).getTime();
    const resolvedFocusDuration =
      Number.isFinite(finalStartMs) && Number.isFinite(finalEndMs) && finalEndMs >= finalStartMs
        ? Math.max(0, Math.round((finalEndMs - finalStartMs) / 60_000))
        : Math.max(0, Number(focusDuration) || 0);

    onSave(session.id, {
      dungeonId,
      startTime: isoStartTime,
      endTime: isoEndTime,
      timestamp: isoEndTime,
      focusDuration: resolvedFocusDuration,
      restDuration: Number(restDuration) || 0,
      duration: resolvedFocusDuration,
      distractions: updatedDistractions,
      note: note.trim() || undefined,
      location: location.trim() || undefined
    });
    onClose();
  };

  const insertHashtag = (tag: string) => {
    if (!note.includes(tag)) {
      setNote(prev => prev ? `${prev} ${tag}` : tag);
    }
  };

  const handleResetDistractions = () => {
    setInternalDistractions(0);
    setExternalDistractions(0);
    setUnavoidableDistractions(0);
  };

  const triggerFlash = (field: 'start' | 'end') => {
    setFlashedField(field);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlashedField(null), 900);
  };

  const canCalcFromEnd = Boolean(endTimeInput && !Number.isNaN(new Date(endTimeInput).getTime()));
  const canCalcFromStart = Boolean(startTimeInput && !Number.isNaN(new Date(startTimeInput).getTime()));
  const isStartChanged = startTimeInput !== initialStartTimeInput;
  const isEndChanged = endTimeInput !== initialEndTimeInput;

  const handleAutoStartFromEnd = () => {
    if (!canCalcFromEnd) return;
    const endMs = new Date(endTimeInput).getTime();
    const focusMin = Math.max(0, Number(focusDuration) || 0);
    setStartTimeInput(format(new Date(endMs - focusMin * 60_000), "yyyy-MM-dd'T'HH:mm"));
    triggerFlash('start');
  };

  const handleAutoEndFromStart = () => {
    if (!canCalcFromStart) return;
    const startMs = new Date(startTimeInput).getTime();
    const focusMin = Math.max(0, Number(focusDuration) || 0);
    setEndTimeInput(format(new Date(startMs + focusMin * 60_000), "yyyy-MM-dd'T'HH:mm"));
    triggerFlash('end');
  };

  const canCalcFocusFromSpan = canCalcFromStart && canCalcFromEnd && !isTimeRangeInvalid;

  const handleStartTimeChange = (val: string) => {
    setStartTimeInput(val);
    const startMs = new Date(val).getTime();
    const endMs = new Date(endTimeInput).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
      setFocusDuration(Math.max(0, Math.round((endMs - startMs) / 60_000)));
    }
  };

  const handleEndTimeChange = (val: string) => {
    setEndTimeInput(val);
    const startMs = new Date(startTimeInput).getTime();
    const endMs = new Date(val).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
      setFocusDuration(Math.max(0, Math.round((endMs - startMs) / 60_000)));
    }
  };

  const handleFocusDurationChange = (val: number | string) => {
    const safeFocus = typeof val === 'number' ? Math.max(0, Math.round(val)) : 0;
    setFocusDuration(safeFocus);
    if (canCalcFromStart) {
      const startMs = new Date(startTimeInput).getTime();
      setEndTimeInput(format(new Date(startMs + safeFocus * 60_000), "yyyy-MM-dd'T'HH:mm"));
      triggerFlash('end');
    }
  };

  const handleAutoFocusFromSpan = () => {
    if (!canCalcFocusFromSpan) return;
    const startMs = new Date(startTimeInput).getTime();
    const endMs = new Date(endTimeInput).getTime();
    const spanMins = Math.round((endMs - startMs) / 60_000);
    setFocusDuration(Math.max(0, spanMins));
  };

  return createPortal(
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/90 backdrop-blur-md m-0 p-0">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0"
        />

        <motion.div
          initial={{ scale: 0.98, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.98, opacity: 0, y: 10 }}
          transition={{ duration: 0.2 }}
          className="bg-slate-900 border-0 rounded-none w-screen h-screen h-[100dvh] shadow-2xl overflow-hidden relative flex flex-col z-10"
        >
          {/* Top Full-Screen Header (Matches Start of the Day / End of the Day) */}
          <div className="py-4 px-6 sm:px-8 border-b border-slate-800 flex justify-between items-center bg-gradient-to-r from-indigo-500/10 to-transparent relative overflow-hidden flex-shrink-0">
            <div className="absolute top-0 right-0 p-4 opacity-[0.03] pointer-events-none z-0">
              <Edit2 size={80} />
            </div>

            <div className="flex justify-between items-center relative z-10 w-full">
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tighter uppercase italic pr-1 flex items-center gap-3">
                Edit Session <Edit2 className="text-indigo-400" size={24} />
              </h2>

              <button
                onClick={onClose}
                className="w-10 h-10 rounded-2xl bg-slate-800/50 hover:bg-slate-700/50 text-slate-400 hover:text-slate-200 flex items-center justify-center transition-colors"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Full-Screen Body */}
          <div className="p-4 sm:p-6 lg:p-8 overflow-y-auto flex-grow custom-scrollbar lg:grid lg:grid-cols-2 lg:gap-8 space-y-6 lg:space-y-0 relative">
            {/* Left Column: Objective, Start Time, Duration & Distractions */}
            <div className="space-y-4 flex flex-col max-w-xl mx-auto w-full">
              {/* Objective & Start Time Card */}
              <div className="bg-slate-800/20 rounded-2xl p-4 sm:p-5 border border-slate-700/30 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-300 flex items-center gap-2">
                      <Target size={15} className="text-indigo-400" />
                      Dungeon Objective
                    </label>
                    {dungeonId !== 'free_study' && (
                      <button
                        type="button"
                        onClick={() => setDungeonId('free_study')}
                        className="text-xs text-slate-500 hover:text-amber-400 transition-colors font-medium flex items-center gap-1"
                      >
                        <RotateCcw size={12} />
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <ExpeditionSelect
                      dungeons={dungeons}
                      majorDungeons={majorDungeons}
                      selectedId={dungeonId}
                      includeCompleted
                      allowFreeStudy
                      matchTriggerWidth
                      zIndexClassName="z-[10000]"
                      onSelect={(item) => setDungeonId(item.id)}
                      renderTrigger={({ open, toggle, triggerRef }) => (
                        <button
                          ref={triggerRef}
                          type="button"
                          onClick={toggle}
                          className={cn(
                            'w-full bg-slate-950/70 border rounded-xl py-2.5 px-3.5 text-sm text-left flex items-center justify-between transition-all',
                            open
                              ? 'border-indigo-500 ring-2 ring-indigo-500/30 text-white'
                              : 'border-slate-800 text-white hover:border-slate-700'
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {selectedDungeon ? (
                              <span className="truncate font-semibold text-white">
                                {selectedDungeon.name}
                              </span>
                            ) : (
                              <span className="truncate font-semibold text-slate-200">
                                Free Study
                              </span>
                            )}
                          </div>
                          <ChevronDown
                            size={15}
                            className={cn(
                              'text-slate-400 transition-transform duration-200 shrink-0 ml-1',
                              open && 'rotate-180'
                            )}
                          />
                        </button>
                      )}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-300 flex items-center gap-2">
                      <Clock size={15} className="text-indigo-400" />
                      Start Time
                    </label>
                    <button
                      type="button"
                      onClick={handleAutoStartFromEnd}
                      disabled={!canCalcFromEnd}
                      title={`Calculate from End Time (−${Math.max(0, Number(focusDuration) || 0)}m Focus)`}
                      className="text-xs text-slate-500 hover:text-indigo-400 transition-colors font-medium flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <PencilLine size={12} />
                      Auto from End
                    </button>
                  </div>
                  <DateTime24Picker
                    value={startTimeInput}
                    onChange={handleStartTimeChange}
                    tone={isStartChanged || flashedField === 'start' ? 'indigo' : 'default'}
                    flashed={flashedField === 'start'}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-300 flex items-center gap-2">
                      <Clock size={15} className="text-emerald-400" />
                      End Time
                    </label>
                    <button
                      type="button"
                      onClick={handleAutoEndFromStart}
                      disabled={!canCalcFromStart}
                      title={`Calculate from Start Time (+${Math.max(0, Number(focusDuration) || 0)}m Focus)`}
                      className="text-xs text-slate-500 hover:text-indigo-400 transition-colors font-medium flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <PencilLine size={12} />
                      Auto from Start
                    </button>
                  </div>
                  <DateTime24Picker
                    value={endTimeInput}
                    onChange={handleEndTimeChange}
                    tone={
                      isTimeRangeInvalid
                        ? 'rose'
                        : isEndChanged || flashedField === 'end'
                          ? 'emerald'
                          : 'default'
                    }
                    flashed={!isTimeRangeInvalid && flashedField === 'end'}
                  />
                  {isTimeRangeInvalid && (
                    <p className="text-[11px] text-rose-400 font-medium">
                      End time cannot be earlier than start time.
                    </p>
                  )}
                </div>
              </div>

              {/* Duration & Distractions Card */}
              <div className="bg-slate-800/20 rounded-2xl p-4 sm:p-5 border border-slate-700/30 space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-indigo-400">
                        Focus Time (min)
                      </label>
                      <button
                        type="button"
                        onClick={handleAutoFocusFromSpan}
                        disabled={!canCalcFocusFromSpan}
                        title="Calculate as End − Start"
                        className="text-xs text-slate-500 hover:text-indigo-400 transition-colors font-medium flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <PencilLine size={12} />
                        Auto
                      </button>
                    </div>
                    <SpinnerInput
                      value={focusDuration}
                      onChange={handleFocusDurationChange}
                      className="w-full bg-slate-950/70"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-400 block">
                      Rest Time (min)
                    </label>
                    <SpinnerInput
                      value={restDuration}
                      onChange={(val) => setRestDuration(typeof val === 'number' ? Math.max(0, val) : 0)}
                      className="w-full bg-slate-950/70"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 pt-4 border-t border-slate-800/70">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-300">Distractions</span>
                      {totalDistractions > 0 && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-400 font-bold font-mono">
                          {totalDistractions} ({formattedRate}/m)
                        </span>
                      )}
                    </div>
                    {totalDistractions > 0 && (
                      <button
                        type="button"
                        onClick={handleResetDistractions}
                        className="text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1 transition-colors"
                      >
                        <RotateCcw size={12} />
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 flex flex-col items-center gap-1.5">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-indigo-400">
                        <Brain size={12} />
                        <span>Internal</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setInternalDistractions((prev) => Math.max(0, prev - 1))}
                          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                        >
                          -
                        </button>
                        <span className="text-sm font-mono font-bold text-white w-5 text-center">
                          {internalDistractions}
                        </span>
                        <button
                          type="button"
                          onClick={() => setInternalDistractions((prev) => prev + 1)}
                          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 flex flex-col items-center gap-1.5">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-orange-400">
                        <Wind size={12} />
                        <span>External</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setExternalDistractions((prev) => Math.max(0, prev - 1))}
                          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                        >
                          -
                        </button>
                        <span className="text-sm font-mono font-bold text-white w-5 text-center">
                          {externalDistractions}
                        </span>
                        <button
                          type="button"
                          onClick={() => setExternalDistractions((prev) => prev + 1)}
                          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 flex flex-col items-center gap-1.5">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-rose-400">
                        <Zap size={12} />
                        <span>Unavoidable</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setUnavoidableDistractions((prev) => Math.max(0, prev - 1))}
                          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                        >
                          -
                        </button>
                        <span className="text-sm font-mono font-bold text-white w-5 text-center">
                          {unavoidableDistractions}
                        </span>
                        <button
                          type="button"
                          onClick={() => setUnavoidableDistractions((prev) => prev + 1)}
                          className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Study Note & Save Button (Matches End of the Day Right Column) */}
            <div className="space-y-4 flex flex-col max-w-xl mx-auto w-full">
              <div className="bg-slate-800/20 rounded-2xl p-4 sm:p-5 border border-slate-700/30 space-y-3 flex flex-col flex-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <Hash size={14} className="text-indigo-400" />
                    Study Note
                  </label>
                  <span className="text-xs text-slate-500 font-mono">{note.length} chars</span>
                </div>

                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add notes, context, or #hashtags..."
                  className="w-full flex-1 bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 text-sm text-slate-200 focus:border-indigo-500 outline-none resize-none placeholder:text-slate-600 min-h-[160px] transition-all leading-relaxed"
                />

                {allHashtags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {allHashtags.slice(0, 8).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => insertHashtag(tag)}
                        className={cn(
                          'px-2.5 py-1 text-xs rounded-lg transition-all border',
                          note.includes(tag)
                            ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                            : 'bg-slate-800/70 text-slate-400 border-slate-700/50 hover:text-white'
                        )}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Location Selector */}
              <div className="bg-slate-800/20 rounded-2xl p-4 border border-slate-700/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <MapPin size={14} className="text-indigo-400" />
                    Location
                  </label>
                  <span className="text-[11px] text-slate-500">
                    {location || 'Unspecified'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLocation('')}
                    className={cn(
                      'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                      !location
                        ? 'bg-slate-700/80 text-white'
                        : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    )}
                  >
                    None
                  </button>
                  {(location && !locations.includes(location) ? [location, ...locations] : locations).map((loc) => {
                    const active = location === loc;
                    return (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => setLocation(active ? '' : loc)}
                        className={cn(
                          'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                          active
                            ? 'bg-indigo-500/20 text-indigo-200'
                            : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                        )}
                      >
                        <LocationIcon locName={loc} customIcons={locationIcons} size={12} />
                        <span>{loc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={handleSave}
                disabled={isTimeRangeInvalid}
                className={cn(
                  "w-full py-4 rounded-2xl font-black uppercase tracking-widest text-sm transition-all flex items-center justify-center gap-2 shrink-0",
                  isTimeRangeInvalid
                    ? "bg-slate-800 text-slate-500 cursor-not-allowed"
                    : "bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-500/20"
                )}
              >
                <Check size={18} />
                Save Changes
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
};
