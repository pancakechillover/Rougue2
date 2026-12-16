import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Moon, X, Sun, CheckCircle2, Sunrise, AlertCircle } from 'lucide-react';
import { format, parseISO, isValid } from 'date-fns';
import { DatePicker } from '../common/DatePicker';
import { TimePicker } from '../common/TimePicker';
import { useScrollLock } from '../../hooks/useScrollLock';
import { AppState, SleepStatus } from '../../types';
import { cn } from '../../lib/utils';

interface BulkSleepModalProps {
  state: AppState;
  onClose: () => void;
  onSave: (date: string, sleepTime: string, wakeTime: string, sleepDurationMin: number, sleepStatus?: SleepStatus) => void;
  /** Pre-selects the night being edited (from a chart tooltip). Defaults to today. */
  initialDate?: string;
}

export const BulkSleepModal: React.FC<BulkSleepModalProps> = ({ state, onClose, onSave, initialDate }) => {
  useScrollLock(true);
  
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    if (initialDate) {
      const parsed = parseISO(initialDate);
      if (isValid(parsed)) return parsed;
    }
    return new Date();
  });
  const dateStr = format(selectedDate, 'yyyy-MM-dd');
  
  // Load existing if any
  const existingLog = state.dailyLogs?.[dateStr];
  
  const [sleepTime, setSleepTime] = useState(existingLog?.sleepTime || "22:00");
  const [wakeTime, setWakeTime] = useState(existingLog?.wakeTime || "07:00");
  const [sleepStatus, setSleepStatus] = useState<SleepStatus>(existingLog?.sleepStatus || 'slept');
  const isNoSleep = sleepStatus !== 'slept';

  React.useEffect(() => {
     setSleepTime(existingLog?.sleepTime || "22:00");
     setWakeTime(existingLog?.wakeTime || "07:00");
     setSleepStatus(existingLog?.sleepStatus || 'slept');
     setSaved(false);
  }, [dateStr, existingLog?.sleepTime, existingLog?.wakeTime, existingLog?.sleepStatus]);

  const { sleepDurationMin, isTimeValid } = useMemo(() => {
    if (sleepStatus !== 'slept') return { sleepDurationMin: 0, isTimeValid: true };
    if (!sleepTime || !wakeTime) return { sleepDurationMin: 0, isTimeValid: false };
    const [sH, sM] = sleepTime.split(':').map(Number);
    const [wH, wM] = wakeTime.split(':').map(Number);
    let s = sH + sM/60;
    let w = wH + wM/60;
    
    if (s <= w) {
        if (s <= 12) {
            s += 24;
            w += 24;
        }
    } else {
        w += 24; 
    }
    
    const duration = Math.round((w - s) * 60);
    const valid = duration > 0 && duration <= 16 * 60;
    
    return { sleepDurationMin: duration, isTimeValid: valid };
  }, [sleepStatus, sleepTime, wakeTime]);

  const durationHours = Math.floor(sleepDurationMin / 60);
  const durationMins = sleepDurationMin % 60;
  const hasExistingRecord = !!existingLog?.sleepDurationMin
    || (!!existingLog?.sleepStatus && existingLog.sleepStatus !== 'slept');

  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    if (!isTimeValid) return;
    onSave(
      dateStr,
      isNoSleep ? '' : sleepTime,
      isNoSleep ? '' : wakeTime,
      isNoSleep ? 0 : sleepDurationMin,
      sleepStatus
    );
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const modalContent = (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm m-0 border-0">
        <motion.div
           initial={{ opacity: 0, scale: 0.95, y: 10 }}
           animate={{ opacity: 1, scale: 1, y: 0 }}
           exit={{ opacity: 0, scale: 0.95, y: 10 }}
           className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-visible flex flex-col"
        >
          {/* Header Decor */}
          <div className="h-2 w-full bg-indigo-500 rounded-t-3xl shrink-0" />

          {/* Simple header like other modals */}
          <div className="p-6 border-b border-slate-800 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="bg-indigo-500/20 p-2 rounded-xl text-indigo-400">
                <Moon size={20} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white tracking-wide uppercase">Supplement Sleep</h3>
              </div>
            </div>
            
            <button 
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
            >
              <X size={20} />
            </button>
          </div>

          <div className="p-6 space-y-6 overflow-visible">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Select Date</label>
              <DatePicker
                value={dateStr}
                onChange={(str) => setSelectedDate(new Date(str))}
                className="w-full relative z-50"
              />
              {hasExistingRecord ? (
                <p className="text-[11px] font-bold text-amber-400 leading-relaxed">
                  This date already has a record — saving replaces it.
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Sleep Status</label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { value: 'slept' as const, label: 'Slept', icon: Moon },
                  { value: 'allnighter' as const, label: 'All-nighter', icon: Sunrise },
                  { value: 'insomnia' as const, label: 'Insomnia', icon: AlertCircle },
                ]).map((option) => {
                  const Icon = option.icon;
                  const active = sleepStatus === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSleepStatus(option.value)}
                      className={cn(
                        'flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-[10px] font-bold uppercase tracking-wider transition-colors',
                        active
                          ? option.value === 'slept'
                            ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
                            : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                          : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:text-slate-200 hover:bg-slate-700/60'
                      )}
                    >
                      <Icon size={15} />
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {isNoSleep ? (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-5 text-center">
                <p className="text-sm font-bold text-rose-300">
                  {sleepStatus === 'allnighter' ? 'All-nighter' : 'Insomnia'} · 0h sleep
                </p>
                <p className="text-[11px] leading-relaxed text-slate-400 mt-1">
                  No bedtime or wake time will be saved. The night still counts as tracked.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-indigo-400">
                      <Moon size={16} />
                      <span className="text-xs font-bold uppercase tracking-wider">Fell Asleep</span>
                    </div>
                    <TimePicker
                      value={sleepTime}
                      onChange={setSleepTime}
                      className="w-full relative z-40"
                    />
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-amber-400">
                      <Sun size={16} />
                      <span className="text-xs font-bold uppercase tracking-wider">Woke Up</span>
                    </div>
                    <TimePicker
                      value={wakeTime}
                      onChange={setWakeTime}
                      className="w-full relative z-30"
                    />
                  </div>
                </div>

                {/* Quick presets: most nights are one of a handful of patterns, so
                    filling both times with one tap beats opening two pickers. */}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {([['23:00', '07:00'], ['00:00', '08:00'], ['22:30', '06:30']] as const).map(([from, to]) => {
                    const active = sleepTime === from && wakeTime === to;
                    return (
                      <button
                        key={`${from}-${to}`}
                        type="button"
                        onClick={() => {
                          setSleepTime(from);
                          setWakeTime(to);
                        }}
                        className={cn(
                          'px-3 py-1.5 rounded-lg text-[11px] font-bold tabular-nums transition-colors border',
                          active
                            ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
                            : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:text-slate-200 hover:bg-slate-700/60'
                        )}
                      >
                        {from} → {to}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="pt-4 border-t border-slate-800/50 flex flex-col items-center justify-center">
               <span className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Duration</span>
               <div className={cn(
                 "text-4xl font-black tabular-nums tracking-tight",
                 isNoSleep ? "text-rose-300" : isTimeValid ? "text-white" : "text-rose-500"
               )}>
                 {isTimeValid ? (
                   <>
                     {durationHours}<span className="text-xl text-slate-400 mr-2">h</span>
                     {durationMins.toString().padStart(2, '0')}<span className="text-xl text-slate-400">m</span>
                   </>
                 ) : (
                   <span className="text-xl">Invalid</span>
                 )}
               </div>
            </div>
          </div>

          <div className="p-6 border-t border-slate-800/50 bg-slate-900/50 flex-shrink-0 flex flex-col gap-3">
            {!isNoSleep && !isTimeValid && (
              <div className="flex items-center justify-center gap-1.5 text-rose-400 bg-rose-500/10 py-2 rounded-lg text-xs font-bold uppercase tracking-wider">
                <X size={14} /> Sleep must be logically before wake (max 16h)
              </div>
            )}
             <button
              onClick={handleSave}
              disabled={!isTimeValid || saved}
              className={cn(
                "w-full py-4 rounded-xl font-bold uppercase tracking-widest text-sm transition-all shadow-lg flex items-center justify-center gap-2",
                saved ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-500/20"
                : isTimeValid
                  ? "bg-indigo-600 hover:bg-indigo-500 text-white hover:shadow-indigo-500/20"
                  : "bg-slate-800 text-slate-500 cursor-not-allowed"
              )}
             >
               <CheckCircle2 size={18} />
               {saved ? "Saved" : "Save Date"}
             </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
};
