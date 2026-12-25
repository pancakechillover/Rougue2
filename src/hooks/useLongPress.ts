import { useRef, useCallback } from 'react';
import { useTimerStore } from './useTimerStore';
import { playSound } from '../lib/sound';

interface UseLongPressOptions {
  onShortPress: () => void;
  onLongPress: () => void;
  onContinuousPress?: () => void;
  delay?: number;
  interval?: number;
  disabled?: boolean;
}

export function useLongPress({
  onShortPress,
  onLongPress,
  onContinuousPress,
  delay = 800,
  interval = 300,
  disabled = false,
}: UseLongPressOptions) {
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressRef = useRef(false);

  const clear = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (disabled) return;
    if (e.button !== 0) return;

    isLongPressRef.current = false;
    clear();

    timerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      onLongPress();

      if (onContinuousPress) {
        intervalRef.current = setInterval(() => {
          onContinuousPress();
        }, interval);
      }
    }, delay);
  }, [disabled, onLongPress, onContinuousPress, delay, interval, clear]);

  const handlePointerUp = useCallback(() => {
    clear();
  }, [clear]);

  const handlePointerLeave = useCallback(() => {
    clear();
  }, [clear]);

  const handleClick = useCallback((e: React.MouseEvent) => {
    if (disabled) {
      e.preventDefault();
      return;
    }
    if (isLongPressRef.current) {
      e.preventDefault();
      e.stopPropagation();
      isLongPressRef.current = false;
      return;
    }
    onShortPress();
  }, [disabled, onShortPress]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    if (isLongPressRef.current) {
      e.preventDefault();
    }
  }, []);

  return {
    onClick: handleClick,
    onPointerDown: handlePointerDown,
    onPointerUp: handlePointerUp,
    onPointerLeave: handlePointerLeave,
    onPointerCancel: handlePointerUp,
    onContextMenu: handleContextMenu,
  };
}

export function useDistractionButton(
  type: 'internal' | 'external' | 'unavoidable',
  soundType: 'click' | 'pop' | 'error' = 'click',
  disabled = false
) {
  const _setDistractions = useTimerStore((s) => s._setDistractions);

  return useLongPress({
    onShortPress: () => {
      playSound(soundType, 0.5, true);
      _setDistractions((d) => ({ ...d, [type]: d[type] + 1 }));
    },
    onLongPress: () => {
      playSound('pop', 0.4, true);
      _setDistractions((d) => ({ ...d, [type]: Math.max(0, d[type] - 1) }));
    },
    onContinuousPress: () => {
      playSound('pop', 0.3, true);
      _setDistractions((d) => ({ ...d, [type]: Math.max(0, d[type] - 1) }));
    },
    delay: 800,
    interval: 300,
    disabled,
  });
}
