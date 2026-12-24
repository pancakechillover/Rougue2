import React from 'react';
import { Coffee, Pause, Sword } from 'lucide-react';
import { cn } from '../../lib/utils';

interface TimerStatusWaveProps {
  text: string;
  icon: 'sword' | 'coffee' | 'pause';
  isActive: boolean;
  iconSize?: number;
  iconClassName?: string;
  longClassName?: string;
  shortText?: string;
}

const ANIMATION_DURATION = 0.6;
const WAVE_CYCLE_SEC = 9;

const hopStyle = (delaySec: number): React.CSSProperties => ({
  animationName: 'timer-status-hop',
  animationDuration: `${WAVE_CYCLE_SEC}s`,
  animationTimingFunction: 'ease-in-out',
  animationDelay: `${delaySec}s`,
  animationIterationCount: 'infinite',
  animationFillMode: 'both',
  willChange: 'transform',
});

export const TimerStatusWave: React.FC<TimerStatusWaveProps> = React.memo(
  ({
    text,
    icon,
    isActive,
    iconSize = 14,
    iconClassName,
    longClassName,
    shortText,
  }) => {
    const chars = Array.from(text);

    const iconNode =
      icon === 'coffee' ? (
        <Coffee size={iconSize} />
      ) : icon === 'pause' ? (
        <Pause size={iconSize} />
      ) : (
        <Sword size={iconSize} />
      );

    const iconClasses = cn(
      'inline-flex items-center justify-center mr-1 shrink-0',
      iconClassName
    );

    return (
      <>
        {isActive ? (
          <span style={hopStyle(0)} className={iconClasses}>
            {iconNode}
          </span>
        ) : (
          <span className={iconClasses}>{iconNode}</span>
        )}
        <span className={cn('inline-flex', longClassName)}>
          {chars.map((char, i) => (
            <span
              key={`wave-char-${i}`}
              style={isActive ? hopStyle((i + 1) * ANIMATION_DURATION) : undefined}
              className="inline-block shrink-0 whitespace-pre"
            >
              {char}
            </span>
          ))}
        </span>
        {shortText !== undefined && (
          <span className="pip-status-short">{shortText}</span>
        )}
      </>
    );
  }
);

TimerStatusWave.displayName = 'TimerStatusWave';
