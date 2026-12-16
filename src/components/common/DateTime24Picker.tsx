import React from 'react';
import { format } from 'date-fns';
import { cn } from '../../lib/utils';
import { DatePicker } from './DatePicker';
import { TimePicker } from './TimePicker';

interface DateTime24PickerProps {
  /** Local datetime string in "yyyy-MM-dd'T'HH:mm" format. */
  value: string;
  onChange: (nextValue: string) => void;
  tone?: 'default' | 'indigo' | 'emerald' | 'rose';
  flashed?: boolean;
  disabled?: boolean;
  className?: string;
}

function splitDateTimeValue(raw: string): { dateStr: string; timeStr: string } {
  const fallbackNow = new Date();
  const fallbackDate = format(fallbackNow, 'yyyy-MM-dd');
  const fallbackTime = format(fallbackNow, 'HH:mm');
  if (!raw) return { dateStr: fallbackDate, timeStr: fallbackTime };

  const match = raw.trim().match(/^(\d{4}-\d{2}-\d{2})[T\s]+(\d{1,2}:\d{2})/);
  if (match) {
    const [h, m] = match[2].split(':');
    return {
      dateStr: match[1],
      timeStr: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    };
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return {
      dateStr: format(parsed, 'yyyy-MM-dd'),
      timeStr: format(parsed, 'HH:mm'),
    };
  }
  return { dateStr: fallbackDate, timeStr: fallbackTime };
}

export const DateTime24Picker: React.FC<DateTime24PickerProps> = ({
  value,
  onChange,
  tone = 'default',
  flashed = false,
  disabled = false,
  className,
}) => {
  const { dateStr, timeStr } = splitDateTimeValue(value);

  const cellToneClass =
    tone === 'rose'
      ? 'text-rose-400 font-semibold border-rose-500/70'
      : tone === 'indigo'
        ? 'text-indigo-400 font-semibold border-indigo-500/50'
        : tone === 'emerald'
          ? 'text-emerald-400 font-semibold border-emerald-500/50'
          : 'text-slate-100 border-slate-800';

  const ringClass =
    flashed && tone === 'indigo'
      ? 'ring-2 ring-indigo-500/30 rounded-xl'
      : flashed && tone === 'emerald'
        ? 'ring-2 ring-emerald-500/30 rounded-xl'
        : '';

  return (
    <div className={cn('grid grid-cols-[1.25fr_1fr] gap-2 items-stretch', ringClass, className)}>
      <DatePicker
        value={dateStr}
        onChange={(nextDate) => onChange(`${nextDate}T${timeStr}`)}
        className={cn(
          'w-full bg-slate-950/70 rounded-xl py-2 px-3 text-xs sm:text-sm font-mono tabular-nums',
          cellToneClass,
          disabled && 'opacity-50 pointer-events-none'
        )}
      />
      <TimePicker
        value={timeStr}
        minuteStep={1}
        disabled={disabled}
        onChange={(nextTime) => onChange(`${dateStr}T${nextTime}`)}
        className={cn(
          'w-full bg-slate-950/70 rounded-xl py-2 px-3 text-xs sm:text-sm font-mono tabular-nums',
          cellToneClass
        )}
      />
    </div>
  );
};
