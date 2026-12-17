import React from 'react';
import { motion } from 'motion/react';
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
const HOP_ANIMATE = { y: [0, -8, 0] };
const IDLE_ANIMATE = { y: 0 };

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
    const totalItems = chars.length + 1; // +1 for the leading icon
    const repeatDelay = (totalItems - 1) * ANIMATION_DURATION;

    const iconNode =
      icon === 'coffee' ? (
        <Coffee size={iconSize} />
      ) : icon === 'pause' ? (
        <Pause size={iconSize} />
      ) : (
        <Sword size={iconSize} />
      );

    return (
      <>
        {isActive ? (
          <motion.span
            key={`wave-icon-${text}-${icon}`}
            initial={IDLE_ANIMATE}
            animate={HOP_ANIMATE}
            transition={{
              duration: ANIMATION_DURATION,
              repeat: Infinity,
              ease: 'easeInOut',
              delay: 0,
              repeatDelay,
            }}
            className={cn(
              'inline-flex items-center justify-center mr-1 shrink-0',
              iconClassName
            )}
          >
            {iconNode}
          </motion.span>
        ) : (
          <span
            className={cn(
              'inline-flex items-center justify-center mr-1 shrink-0',
              iconClassName
            )}
          >
            {iconNode}
          </span>
        )}
        <span className={cn('inline-flex', longClassName)}>
          {chars.map((char, i) =>
            isActive ? (
              <motion.span
                key={`wave-char-${text}-${i}`}
                initial={IDLE_ANIMATE}
                animate={HOP_ANIMATE}
                transition={{
                  duration: ANIMATION_DURATION,
                  repeat: Infinity,
                  ease: 'easeInOut',
                  delay: (i + 1) * ANIMATION_DURATION,
                  repeatDelay,
                }}
                className="inline-block shrink-0 whitespace-pre"
              >
                {char}
              </motion.span>
            ) : (
              <span
                key={`idle-char-${i}`}
                className="inline-block shrink-0 whitespace-pre"
              >
                {char}
              </span>
            )
          )}
        </span>
        {shortText !== undefined && (
          <span className="pip-status-short">{shortText}</span>
        )}
      </>
    );
  }
);

TimerStatusWave.displayName = 'TimerStatusWave';
