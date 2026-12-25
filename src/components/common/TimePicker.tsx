import React, { useState, useRef, useEffect } from 'react';
import { Clock, ChevronUp, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { rafThrottle } from '../../lib/timing';
import { parseTime24, formatMinutesHHMM } from '../../lib/timeBreakdownUtils';
import { createPortal } from 'react-dom';

interface TimePickerProps {
  value: string; // 24h HH:mm (e.g. "09:00")
  onChange: (time: string) => void;
  className?: string;
  disabled?: boolean;
  /** Minute wheel granularity: 1 for exact session/workstation edits, 5 for quick schedule slots. */
  minuteStep?: 1 | 5;
}

function normalizeHHMM(raw: string | undefined, fallback = '09:00'): string {
  const mins = parseTime24(raw || '');
  if (mins === null) return fallback;
  const clamped = Math.min(23 * 60 + 59, Math.max(0, mins));
  return formatMinutesHHMM(clamped);
}

export const TimePicker: React.FC<TimePickerProps> = ({
  value,
  onChange,
  className,
  disabled,
  minuteStep = 5,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const hourRef = useRef<HTMLDivElement>(null);
  const minRef = useRef<HTMLDivElement>(null);
  const isScrollingToActive = useRef(false);

  const normalizedValue = normalizeHHMM(value, '00:00');
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({});
  const [hours, setHours] = useState(() => normalizedValue.slice(0, 2));
  const [minutes, setMinutes] = useState(() => normalizedValue.slice(3, 5));
  const [draftText, setDraftText] = useState(() => normalizedValue);
  const [isEditingText, setIsEditingText] = useState(false);

  const stepsPerHour = Math.floor(60 / minuteStep); // 60 for 1m, 12 for 5m
  const minCyclePx = stepsPerHour * 36;

  // Storage for user favorite times (always normalized to 24h HH:mm)
  const [favoriteTimes, setFavoriteTimes] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('saved_common_times');
      const parsed: string[] = saved ? JSON.parse(saved) : ['07:00', '09:00', '14:00', '22:00', '23:30'];
      return parsed.map((t) => normalizeHHMM(t, '09:00'));
    } catch {
      return ['07:00', '09:00', '14:00', '22:00', '23:30'];
    }
  });

  useEffect(() => {
    const norm = normalizeHHMM(value, '00:00');
    setHours(norm.slice(0, 2));
    setMinutes(norm.slice(3, 5));
    if (!isEditingText) {
      setDraftText(norm);
    }
  }, [value, isEditingText]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node) &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const updatePosition = () => {
    if (triggerRef.current && isOpen) {
      const rect = triggerRef.current.getBoundingClientRect();
      const popoverWidth = 250;
      const popoverHeight = 390;

      let top = rect.bottom + 8;
      let left = rect.left;

      if (left + popoverWidth > document.documentElement.clientWidth) {
        left = document.documentElement.clientWidth - popoverWidth - 16;
      }
      if (left < 16) {
        left = 16;
      }
      if (top + popoverHeight > document.documentElement.clientHeight) {
        top = rect.top - popoverHeight - 8;
      }
      if (top < 16) {
        top = 16;
      }

      setPopoverStyle({
        position: 'fixed',
        top: `${top}px`,
        left: `${left}px`,
        width: `${popoverWidth}px`,
        height: `${popoverHeight}px`,
      });
    }
  };

  const scrollToActive = (hVal = hours, mVal = minutes, smooth = false) => {
    isScrollingToActive.current = true;
    setTimeout(() => {
      let count = 2;
      const decrementCount = () => {
        count--;
        if (count === 0) {
          setTimeout(() => {
            isScrollingToActive.current = false;
          }, 100);
        }
      };

      if (hourRef.current) {
        const targetIndex = 24 + (parseInt(hVal, 10) || 0);
        const targetScrollTop = (targetIndex - 1) * 36;
        hourRef.current.scrollTo({
          top: targetScrollTop,
          behavior: smooth ? 'smooth' : 'auto',
        });
        decrementCount();
      } else {
        decrementCount();
      }

      if (minRef.current) {
        const minIdx = Math.round((parseInt(mVal, 10) || 0) / minuteStep) % stepsPerHour;
        const targetIndex = stepsPerHour + minIdx;
        const targetScrollTop = (targetIndex - 1) * 36;
        minRef.current.scrollTo({
          top: targetScrollTop,
          behavior: smooth ? 'smooth' : 'auto',
        });
        decrementCount();
      } else {
        decrementCount();
      }
    }, 20);
  };

  useEffect(() => {
    updatePosition();
    const onViewportChange = rafThrottle(updatePosition);
    if (isOpen) {
      const norm = normalizeHHMM(value, '00:00');
      const currentH = norm.slice(0, 2);
      const currentM = norm.slice(3, 5);
      setHours(currentH);
      setMinutes(currentM);
      window.addEventListener('resize', onViewportChange, { passive: true });
      window.addEventListener('scroll', onViewportChange, true);
      scrollToActive(currentH, currentM, false);
    }
    return () => {
      onViewportChange.cancel();
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [isOpen, minuteStep]);

  const commitDraftText = () => {
    setIsEditingText(false);
    const parsed = parseTime24(draftText);
    if (parsed !== null) {
      const clamped = Math.min(23 * 60 + 59, Math.max(0, parsed));
      const formatted = formatMinutesHHMM(clamped);
      const h = formatted.slice(0, 2);
      const m = formatted.slice(3, 5);
      setHours(h);
      setMinutes(m);
      setDraftText(formatted);
      if (formatted !== normalizedValue) {
        onChange(formatted);
      }
      if (isOpen) {
        scrollToActive(h, m, true);
      }
    } else {
      setDraftText(normalizedValue);
    }
  };

  const emitTime = (h: string, m: string) => {
    const next = `${h}:${m}`;
    setHours(h);
    setMinutes(m);
    setDraftText(next);
    onChange(next);
  };

  const handleHourScroll = () => {
    if (!hourRef.current) return;
    const scrollTop = hourRef.current.scrollTop;

    // Total cycle is 24 * 36 = 864px
    if (scrollTop < 300) {
      hourRef.current.scrollTop = scrollTop + 864;
      return;
    }
    if (scrollTop > 1800) {
      hourRef.current.scrollTop = scrollTop - 864;
      return;
    }

    if (isScrollingToActive.current) return;

    const centeredIndex = Math.round(scrollTop / 36) + 1;
    const currentHour = String(centeredIndex % 24).padStart(2, '0');

    if (currentHour !== hours) {
      emitTime(currentHour, minutes);
    }
  };

  const handleMinScroll = () => {
    if (!minRef.current) return;
    const scrollTop = minRef.current.scrollTop;

    const lowerBound = Math.max(150, Math.floor(minCyclePx * 0.35));
    const upperBound = Math.floor(minCyclePx * 2.15);
    if (scrollTop < lowerBound) {
      minRef.current.scrollTop = scrollTop + minCyclePx;
      return;
    }
    if (scrollTop > upperBound) {
      minRef.current.scrollTop = scrollTop - minCyclePx;
      return;
    }

    if (isScrollingToActive.current) return;

    const centeredIndex = Math.round(scrollTop / 36) + 1;
    const currentMin = String(((centeredIndex % stepsPerHour) * minuteStep) % 60).padStart(2, '0');

    if (currentMin !== minutes) {
      emitTime(hours, currentMin);
    }
  };

  const hourWheelAcc = useRef(0);
  const minWheelAcc = useRef(0);

  const handleHourWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    hourWheelAcc.current += e.deltaY;
    if (Math.abs(hourWheelAcc.current) >= 25) {
      const dir = hourWheelAcc.current > 0 ? 1 : -1;
      hourWheelAcc.current = 0;
      const cur = parseInt(hours, 10) || 0;
      const next = (cur + dir + 24) % 24;
      const formatted = String(next).padStart(2, '0');
      emitTime(formatted, minutes);
      scrollToActive(formatted, minutes, false);
    }
  };

  const handleMinWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    minWheelAcc.current += e.deltaY;
    if (Math.abs(minWheelAcc.current) >= 20) {
      const dir = minWheelAcc.current > 0 ? 1 : -1;
      minWheelAcc.current = 0;
      const cur = parseInt(minutes, 10) || 0;
      const stepIndex = Math.round(cur / minuteStep);
      const next = (((stepIndex + dir + stepsPerHour) % stepsPerHour) * minuteStep) % 60;
      const formatted = String(next).padStart(2, '0');
      emitTime(hours, formatted);
      scrollToActive(hours, formatted, false);
    }
  };

  const handlePrevHour = (e: React.MouseEvent) => {
    e.stopPropagation();
    const prev = ((parseInt(hours, 10) || 0) - 1 + 24) % 24;
    const formatted = String(prev).padStart(2, '0');
    emitTime(formatted, minutes);
    scrollToActive(formatted, minutes, false);
  };

  const handleNextHour = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = ((parseInt(hours, 10) || 0) + 1) % 24;
    const formatted = String(next).padStart(2, '0');
    emitTime(formatted, minutes);
    scrollToActive(formatted, minutes, false);
  };

  const handlePrevMin = (e: React.MouseEvent) => {
    e.stopPropagation();
    const stepIndex = Math.round((parseInt(minutes, 10) || 0) / minuteStep);
    const prev = (((stepIndex - 1 + stepsPerHour) % stepsPerHour) * minuteStep) % 60;
    const formatted = String(prev).padStart(2, '0');
    emitTime(hours, formatted);
    scrollToActive(hours, formatted, false);
  };

  const handleNextMin = (e: React.MouseEvent) => {
    e.stopPropagation();
    const stepIndex = Math.round((parseInt(minutes, 10) || 0) / minuteStep);
    const next = (((stepIndex + 1) % stepsPerHour) * minuteStep) % 60;
    const formatted = String(next).padStart(2, '0');
    emitTime(hours, formatted);
    scrollToActive(hours, formatted, false);
  };

  const useCurrentTime = (e: React.MouseEvent) => {
    e.stopPropagation();
    const now = new Date();
    const formattedH = String(now.getHours()).padStart(2, '0');
    const rawM = now.getMinutes();
    const snappedM = minuteStep === 1 ? rawM : Math.floor(rawM / minuteStep) * minuteStep;
    const formattedM = String(snappedM).padStart(2, '0');
    emitTime(formattedH, formattedM);
    scrollToActive(formattedH, formattedM, false);
  };

  const saveCurrentAsFavorite = (e: React.MouseEvent) => {
    e.stopPropagation();
    const timeStr = `${hours}:${minutes}`;
    if (!favoriteTimes.includes(timeStr)) {
      const updated = [...favoriteTimes, timeStr].sort();
      setFavoriteTimes(updated);
      localStorage.setItem('saved_common_times', JSON.stringify(updated));
    }
  };

  const removeFavorite = (e: React.MouseEvent, timeStr: string) => {
    e.stopPropagation();
    const updated = favoriteTimes.filter((t) => t !== timeStr);
    setFavoriteTimes(updated);
    localStorage.setItem('saved_common_times', JSON.stringify(updated));
  };

  const selectPreset = (e: React.MouseEvent, time: string) => {
    e.stopPropagation();
    const norm = normalizeHHMM(time, '09:00');
    const h = norm.slice(0, 2);
    const m = norm.slice(3, 5);
    emitTime(h, m);
    scrollToActive(h, m, false);
  };

  const ALL_HOURS_INFINITE = Array.from({ length: 72 }, (_, i) => String(i % 24).padStart(2, '0'));
  const ALL_MINS_INFINITE = Array.from({ length: stepsPerHour * 3 }, (_, i) =>
    String(((i % stepsPerHour) * minuteStep) % 60).padStart(2, '0')
  );

  return (
    <>
      <div
        ref={triggerRef}
        onClick={() => {
          if (disabled) return;
          setIsOpen(true);
          inputRef.current?.focus();
        }}
        className={cn(
          'w-full flex items-center justify-between gap-1.5 bg-slate-950/65 border border-slate-800 text-slate-100 rounded-lg px-2.5 py-1.5 transition-colors font-mono tabular-nums',
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-slate-700',
          isOpen && !disabled && 'border-indigo-500',
          className
        )}
      >
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          maxLength={5}
          disabled={disabled}
          value={draftText}
          placeholder="09:00"
          onFocus={(e) => {
            setIsEditingText(true);
            e.currentTarget.select();
          }}
          onChange={(e) => setDraftText(e.target.value)}
          onBlur={commitDraftText}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraftText();
              setIsOpen(false);
              inputRef.current?.blur();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              setIsEditingText(false);
              setDraftText(normalizedValue);
              setIsOpen(false);
              inputRef.current?.blur();
            }
          }}
          className="w-full min-w-0 bg-transparent border-0 outline-none text-inherit font-inherit p-0 m-0 tabular-nums"
          aria-label="Time (24-hour HH:mm)"
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation();
            if (!disabled) setIsOpen((prev) => !prev);
          }}
          className="text-slate-500 hover:text-slate-200 shrink-0 transition-colors cursor-pointer"
          title="24-hour time picker"
        >
          <Clock size={14} />
        </button>
      </div>

      {isOpen &&
        !disabled &&
        createPortal(
          <div
            ref={popoverRef}
            data-floating-picker="true"
            style={popoverStyle}
            className="fixed z-[10050] bg-slate-900 border border-slate-800 rounded-xl shadow-2xl animate-in fade-in zoom-in-95 duration-150 flex flex-col overflow-hidden p-3 select-none"
          >
            {/* Section 1: Column Headings */}
            <div className="grid grid-cols-2 text-center text-[10px] font-semibold text-slate-500 uppercase tracking-wider pb-1 border-b border-slate-800">
              <div>24H</div>
              <div>MIN</div>
            </div>

            {/* Section 2: Increment/Loop Chevrons */}
            <div className="grid grid-cols-2 py-1">
              <button
                type="button"
                onClick={handlePrevHour}
                className="flex items-center justify-center p-1 text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 rounded-md transition-colors cursor-pointer"
              >
                <ChevronUp size={15} />
              </button>
              <button
                type="button"
                onClick={handlePrevMin}
                className="flex items-center justify-center p-1 text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 rounded-md transition-colors cursor-pointer"
              >
                <ChevronUp size={15} />
              </button>
            </div>

            {/* Section 3: Value Columns */}
            <div className="flex h-[108px] overflow-hidden relative bg-slate-950/50 border border-slate-800 rounded-lg font-mono tabular-nums">
              <div className="absolute top-[36px] left-0 right-0 h-[36px] bg-indigo-500/12 border-y border-indigo-500/30 pointer-events-none" />

              {/* Hours Scroll Column (00-23) */}
              <div
                ref={hourRef}
                onScroll={handleHourScroll}
                onWheel={handleHourWheel}
                className="flex-1 overflow-y-auto overflow-x-hidden select-none touch-pan-y no-scrollbar"
              >
                {ALL_HOURS_INFINITE.map((h, i) => {
                  const isSelected = h === hours;
                  return (
                    <div
                      key={`h-${i}`}
                      data-hour={h}
                      onClick={(e) => {
                        e.stopPropagation();
                        emitTime(h, minutes);
                        scrollToActive(h, minutes, true);
                      }}
                      className={cn(
                        'h-[36px] flex items-center justify-center cursor-pointer text-base transition-colors select-none',
                        isSelected
                          ? 'active-h ld-indigo font-bold'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                      )}
                    >
                      {h}
                    </div>
                  );
                })}
              </div>

              <div className="w-px bg-slate-800" />

              {/* Minutes Scroll Column */}
              <div
                ref={minRef}
                onScroll={handleMinScroll}
                onWheel={handleMinWheel}
                className="flex-1 overflow-y-auto overflow-x-hidden select-none touch-pan-y no-scrollbar"
              >
                {ALL_MINS_INFINITE.map((m, i) => {
                  const isSelected = m === minutes;
                  return (
                    <div
                      key={`m-${i}`}
                      data-minute={m}
                      onClick={(e) => {
                        e.stopPropagation();
                        emitTime(hours, m);
                        scrollToActive(hours, m, true);
                      }}
                      className={cn(
                        'h-[36px] flex items-center justify-center cursor-pointer text-base transition-colors select-none',
                        isSelected
                          ? 'active-m ld-indigo font-bold'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                      )}
                    >
                      {m}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section 4: Decrement/Loop Chevrons */}
            <div className="grid grid-cols-2 py-1">
              <button
                type="button"
                onClick={handleNextHour}
                className="flex items-center justify-center p-1 text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 rounded-md transition-colors cursor-pointer"
              >
                <ChevronDown size={15} />
              </button>
              <button
                type="button"
                onClick={handleNextMin}
                className="flex items-center justify-center p-1 text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 rounded-md transition-colors cursor-pointer"
              >
                <ChevronDown size={15} />
              </button>
            </div>

            {/* Section 5: Direct Now & Favorite Actions */}
            <div className="grid grid-cols-2 gap-1.5 mt-1.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={useCurrentTime}
                className="flex items-center justify-center gap-1 h-7 px-2 bg-indigo-500/12 ld-indigo border border-indigo-500/25 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                <Clock size={12} />
                Now
              </button>
              <button
                type="button"
                onClick={saveCurrentAsFavorite}
                className="flex items-center justify-center gap-1 h-7 px-2 bg-slate-800/70 text-slate-300 hover:text-slate-100 hover:bg-slate-800 rounded-lg text-xs font-semibold transition-colors cursor-pointer border border-slate-800"
              >
                <Plus size={12} />
                Save
              </button>
            </div>

            {/* Section 6: Presets / Fast Choice List */}
            <div className="mt-2.5 flex-1 flex flex-col min-h-0">
              <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 flex justify-between items-center">
                <span>Presets</span>
              </div>
              <div className="flex flex-wrap gap-1.5 overflow-y-auto max-h-[85px] py-0.5 no-scrollbar font-mono tabular-nums">
                {favoriteTimes.map((time) => (
                  <div
                    key={time}
                    onClick={(e) => selectPreset(e, time)}
                    className={cn(
                      'px-2 py-1 border rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1',
                      normalizedValue === time
                        ? 'border-indigo-500/60 bg-indigo-500/12 ld-indigo'
                        : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700 hover:text-slate-100 hover:bg-slate-800/60'
                    )}
                  >
                    <span>{time}</span>
                    {favoriteTimes.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => removeFavorite(e, time)}
                        className="text-slate-500 hover:text-rose-500 transition-colors p-0.5 rounded hover:bg-slate-800/70 cursor-pointer"
                        title="Remove preset"
                      >
                        <Trash2 size={10} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
