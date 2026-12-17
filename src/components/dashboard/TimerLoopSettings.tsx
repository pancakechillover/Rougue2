import React from 'react';
import { cn } from '../../lib/utils';

interface TimerLoopSettingsProps {
  isLooping: boolean;
  setIsLooping: (val: boolean) => void;
  setLoopCount: (val: number) => void;
}

export const TimerLoopSettings: React.FC<TimerLoopSettingsProps> = ({
  isLooping,
  setIsLooping,
  setLoopCount,
}) => {
  return (
    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 leading-none cursor-pointer select-none shrink-0">
      <div
        className={cn(
          'w-8 h-[18px] rounded-full transition-colors relative shrink-0',
          isLooping ? 'bg-indigo-500' : 'bg-slate-700'
        )}
      >
        <div
          className={cn(
            'absolute top-[3px] left-[3px] w-3 h-3 rounded-full bg-[#ffffff] shadow-xs transition-transform',
            isLooping ? 'translate-x-[14px]' : 'translate-x-0'
          )}
        />
      </div>
      <input
        type="checkbox"
        className="hidden"
        checked={isLooping}
        onChange={(e) => {
          setIsLooping(e.target.checked);
          setLoopCount(0);
        }}
      />
      <span>Loop</span>
    </label>
  );
};
