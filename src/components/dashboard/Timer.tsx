import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Pause, RotateCcw, SkipForward, Trophy, Coins, Zap, Sparkles, Clock, Brain, Wind } from 'lucide-react';
import { TreasureChestIcon } from '../icons/TreasureChestIcon';
import { RewardCard, StudySession, Dungeon } from '../../types';
import { cn, getSessionEndTime } from '../../lib/utils';
import { triggerSimpleConfetti } from '../../lib/effects';
import { createWorkerTimer } from '../../lib/workerTimer';
import { useBackgroundKeepAlive } from '../../lib/keepAlive';
import { generateRewardChoicesForSession } from '../../lib/rewardLogic';
import { useShallow } from 'zustand/react/shallow';
import { useTimerStore } from '../../hooks/useTimerStore';
import { resolveNoteTargetSession } from '../../lib/sessionJournalSync';
import { useDistractionButton } from '../../hooks/useLongPress';
import { DurationText } from '../common/DurationText';
import { TimerStatusWave } from './TimerStatusWave';
import {
  planCountdownComplete,
  planCountdownPause,
  planCountdownResume,
} from '../../lib/timerMath';

interface TimerProps {
  currentDungeon: Dungeon | null;
  rewardPool: RewardCard[];
  timerSkipVictoryMode?: 'none' | 'auto_pick_highest' | 'skip_rewards' | 'defer_to_chest';
  _dailyRerollUsed: boolean;
  _history: StudySession[];
  pendingRewardChest?: { session: StudySession; choices: RewardCard[]; }[];
  /** Focused minutes per reward chest; see Settings → Timer → Session Reward Settings. */
  rewardChestIntervalMinutes?: number;
  onComplete: (duration: number, focusDuration?: number, restDuration?: number, distractions?: { internal: number; external: number; unavoidable: number }, startTimeMs?: number, endTimeMs?: number) => StudySession | null;
  onRestComplete?: (sessionId?: string, restEndMs?: number) => void;
  onInventoryAdd: (id: string) => void;
  _onReroll: () => void;
  onRewardSelect: (reward: RewardCard, sessionId: string) => void;
  onDeferReward: (session: StudySession, choices: RewardCard[]) => void;
  onSaveNote?: (sessionId: string, timestamp: number, duration: number, dungeonName: string, text: string) => void;
  setShowCoinRain: (show: boolean) => void;
  isFullscreen?: boolean;
  authToken?: string;
  userName?: string;
  pushEnabled?: boolean;
  _onTogglePip?: () => void;
  requireFocusConfirmation?: boolean;
  _pipWindow?: Window | null;
  // External Config
  focusDuration: number;
  restDuration: number;
  enableRest: boolean;
  isLooping: boolean;
  loopTarget: number;
  loopCount: number;
  setLoopCount: (val: number) => void;
  setIsResting: (val: boolean) => void;
  isResting: boolean;
  setDuration: (val: number) => void;
  duration: number;
  setIsActive: (val: boolean) => void;
  isActive: boolean;
  setEndTime: (val: number | null) => void;
  endTime: number | null;
  onTimerStart?: () => void;
  /** Unified Countdown pause/resume handler shared with HeaderTimerBar and PiP. */
  onToggleCountdown?: () => boolean;
  /** Called when a paused interval (>= 1m) ends on resume or skip so Ledger logs it cleanly. */
  onPauseSegmentClosed?: (pauseStartMs: number, pauseEndMs: number, label?: string) => void;
  /** True while Stopwatch mode is showing the rest countdown between task sessions. */
  isStopwatchRest?: boolean;
  onStopwatchRestEnd?: () => void;
  /** When enabled, a finished Rest countdown keeps counting up until the next Focus starts. */
  flexibleRest?: boolean;
  /** True while Rest is counting up past its countdown in Flexible Rest mode. */
  isRestOvertime?: boolean;
  onClearRestOvertime?: () => void;
}

export interface TimerRef {
  reset: () => void;
  applyPreset: (focus: number, rest: number) => void;
  handleCustomChange: (focus: number, rest: number) => void;
  isResting: boolean;
  isActive: boolean;
}

export const Timer = React.memo<TimerProps>(({ 
  currentDungeon, 
  rewardPool, 
  timerSkipVictoryMode,
  _dailyRerollUsed: __dailyRerollUsed,
  _history: __history,
  pendingRewardChest,
  rewardChestIntervalMinutes,
  onComplete, 
  onRestComplete,
  onInventoryAdd,
  _onReroll: __onReroll,
  onRewardSelect,
  onDeferReward,
  onSaveNote,
  setShowCoinRain,
  isFullscreen = false,
  authToken,
  userName,
  pushEnabled,
  _onTogglePip: __onTogglePip,
  requireFocusConfirmation = false,
  _pipWindow: __pipWindow,
  focusDuration,
  restDuration,
  enableRest,
  isLooping,
  loopTarget,
  loopCount,
  setLoopCount,
  setIsResting,
  isResting,
  setDuration,
  duration,
  setIsActive,
  isActive,
  setEndTime,
  endTime,
  onTimerStart,
  onToggleCountdown,
  onPauseSegmentClosed,
  isStopwatchRest = false,
  onStopwatchRestEnd,
  flexibleRest = false,
  isRestOvertime = false,
  onClearRestOvertime,
}) => {
  const {
    timeLeft,
    setTimeLeft,
    pausedAt,
    distractions,
    _setDistractions,
    activeRewardSession,
    setActiveRewardSession,
    showFocusPrompt: storeFocusPrompt,
    setShowFocusPrompt: setStoreFocusPrompt,
    studyNote,
    setStudyNote,
    setLastCompletedSession,
  } = useTimerStore(
    useShallow((s) => ({
      timeLeft: s.timeLeft,
      setTimeLeft: s.setTimeLeft,
      pausedAt: s.pausedAt,
      distractions: s.distractions,
      _setDistractions: s._setDistractions,
      activeRewardSession: s.activeRewardSession,
      setActiveRewardSession: s.setActiveRewardSession,
      showFocusPrompt: s.showFocusPrompt,
      setShowFocusPrompt: s.setShowFocusPrompt,
      studyNote: s.studyNote,
      setStudyNote: s.setStudyNote,
      setLastCompletedSession: s.setLastCompletedSession,
    }))
  );
  const isPaused = !isActive && !isResting && pausedAt !== null;
  const [showRewards, setShowRewards] = useState<{ session: StudySession; choices: RewardCard[] } | null>(null);
  const [showFocusPrompt, setShowFocusPrompt] = useState(false);
  const [hasRerolled, setHasRerolled] = useState(false);

  const internalDistraction = useDistractionButton('internal', 'click', isResting);
  const externalDistraction = useDistractionButton('external', 'pop', isResting);
  const unavoidableDistraction = useDistractionButton('unavoidable', 'error', isResting);

  // Sync activeRewardSession and showFocusPrompt with store for PiP integration
  useEffect(() => {
    if (!activeRewardSession && showRewards) {
      setShowRewards(null);
    }
  }, [activeRewardSession, showRewards]);

  useEffect(() => {
    if (!showRewards && activeRewardSession) {
      setActiveRewardSession(null);
    }
  }, [showRewards, activeRewardSession, setActiveRewardSession]);

  useEffect(() => {
    if (storeFocusPrompt !== showFocusPrompt) {
      setShowFocusPrompt(storeFocusPrompt);
    }
  }, [storeFocusPrompt]);

  // Long press to skip
  const [skipProgress, setSkipProgress] = useState(0);
  const skipTimerRef = useRef<number | null>(null);
  const skipStartTimeRef = useRef<number>(0);
  const durationRef = useRef(duration);
  const timeLeftRef = useRef(timeLeft);
  const isLoopingRef = useRef(isLooping);

  useEffect(() => { durationRef.current = duration; }, [duration]);
  useEffect(() => { timeLeftRef.current = timeLeft; }, [timeLeft]);
  useEffect(() => { isLoopingRef.current = isLooping; }, [isLooping]);

  useBackgroundKeepAlive(isActive, isResting, duration, timeLeft);

  // Sync to localStorage moved to App.tsx or handled via state setters passed down

  useEffect(() => {
    if (isActive) {
      setShowFocusPrompt(false);
      setStoreFocusPrompt(false);
    }
  }, [isActive, setStoreFocusPrompt]);

  // Push Notification Scheduling
  useEffect(() => {
    // Reminders are keyed by the signed-in account, so without a session there
    // is nobody to schedule one for; skip instead of firing a guaranteed 401.
    if (!pushEnabled || !authToken) return;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
    };

    if (isActive && endTime) {
      const delayMinutes = (endTime - Date.now()) / (60 * 1000);
      if (delayMinutes > 0.1) { // Only schedule if more than 6 seconds left
        fetch('/api/push/schedule', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            delayMinutes,
            title: isResting ? `Rest Over, ${userName || 'Seeker'}!` : `Focus Over, ${userName || 'Seeker'}!`,
            body: isResting ? "Time to return to the dungeon." : "You have cleared the room. Take a rest?",
            type: isResting ? 'rest_end' : 'timer_end'
          })
        }).catch(err => console.debug('Push schedule skipped or failed:', err));
      }
    } else {
      fetch('/api/push/cancel', {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      }).catch(err => console.debug('Push cancel skipped or failed:', err));
    }
  }, [isActive, endTime, pushEnabled, authToken, isResting]);

  const handleRewardSelection = useCallback((card: RewardCard | null, session: StudySession) => {
    if (card) {
      onRewardSelect(card, session.id);
      if (card.type === 'item' && card.itemType !== 'death_defying_medal') {
        onInventoryAdd(card.id);
      }
    }
    
    setShowRewards(null);
    setActiveRewardSession(null);
  }, [onRewardSelect, onInventoryAdd, setActiveRewardSession]);

  const completingRef = useRef(false);

  const cancelSkipCharge = useCallback(() => {
    if (skipTimerRef.current) {
      cancelAnimationFrame(skipTimerRef.current);
      skipTimerRef.current = null;
    }
    setSkipProgress(0);
  }, []);

  const handleNoteChange = useCallback((newNote: string, explicitSession?: StudySession) => {
    setStudyNote(newNote);
    if (!onSaveNote) return;

    if (explicitSession) {
      onSaveNote(
        explicitSession.id,
        new Date(getSessionEndTime(explicitSession)).getTime(),
        explicitSession.duration,
        currentDungeon?.name || 'Free Study',
        newNote
      );
      return;
    }

    // The box belongs to the session it is writing, i.e. the one at the top of
    // Recent Sessions — resolved by time, not by array position.
    const target = resolveNoteTargetSession(__history || [], useTimerStore.getState().lastCompletedSession?.id);
    if (!target) return;
    onSaveNote(
      target.id,
      new Date(getSessionEndTime(target)).getTime(),
      target.duration,
      currentDungeon?.name || 'Free Study',
      newNote
    );
  }, [setStudyNote, onSaveNote, currentDungeon?.name, __history]);

  const submitStudyNote = useCallback((session: StudySession) => {
    if (studyNote.trim() && onSaveNote) {
      onSaveNote(
        session.id,
        new Date(getSessionEndTime(session)).getTime(),
        session.duration,
        currentDungeon?.name || 'Free Study',
        studyNote.trim()
      );
    }
  }, [studyNote, onSaveNote, currentDungeon?.name]);

  const handleComplete = useCallback((silent: boolean = false, kind: 'natural' | 'partial_skip' | 'full_skip' = 'natural') => {
    if (completingRef.current) return;
    completingRef.current = true;
    setTimeout(() => { completingRef.current = false; }, 1000);
    
    const wasActiveAtComplete = isActive;
    const endTimeAtComplete = endTime;
    setIsActive(false);
    setEndTime(null);

    // Show local notification if possible
    if (!silent && pushEnabled && 'serviceWorker' in navigator && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      navigator.serviceWorker.ready.then(reg => {
        reg.showNotification(isResting ? `Rest Over, ${userName || 'Seeker'}!` : `Focus Over, ${userName || 'Seeker'}!`, {
          body: isResting ? "Time to return to the dungeon." : "You have cleared the room. Take a rest?",
          icon: '/pwa-icon.svg',
          tag: 'timer_complete',
          renotify: true,
          vibrate: [200, 100, 200],
          actions: [
            { action: 'open', title: 'Back to Dungeon' }
          ]
        } as any);
      }).catch(err => console.error('Local notification failed:', err));
    }
    
    cancelSkipCharge(); // Ensure skip is cleared on complete

    if (isResting) {
      useTimerStore.getState().setPausedAt(null);
      useTimerStore.getState().setRemainingMs(null);
      const restEndMs = Date.now();
      const prevCompleted = useTimerStore.getState().lastCompletedSession;
      if (isStopwatchRest) {
        // Stopwatch rest is owned by App: it starts the next Count-up task.
        setIsResting(false);
        setStudyNote('');
        setDuration(focusDuration);
        setTimeLeft(focusDuration * 60);
        if (onRestComplete) {
          onRestComplete(prevCompleted?.id, restEndMs);
        }
        onStopwatchRestEnd?.();
        return;
      }
      // Rest is deliberately excluded from the session's recorded span:
      // endTime stays at startTime + focusDuration. `restEndMs` is kept for
      // the last-completed-session UI only.
      if (prevCompleted) {
        setLastCompletedSession({ ...prevCompleted, timestamp: restEndMs });
      }
      setIsResting(false);
      setStudyNote('');
      setDuration(focusDuration);
      setTimeLeft(focusDuration * 60);
      
      if (onRestComplete) {
        onRestComplete(prevCompleted?.id, restEndMs);
      }
      
      let safeLoopCount = loopCount;
      if (isLooping && loopTarget > 0 && safeLoopCount >= loopTarget) safeLoopCount = 0;

      const nextLoopCount = safeLoopCount + 1;
      setLoopCount(nextLoopCount);
      const shouldContinueLoop = isLooping && (loopTarget === 0 || nextLoopCount < loopTarget);
      
      if (shouldContinueLoop) {
        if (requireFocusConfirmation) {
          // Pause and show prompt
          setShowFocusPrompt(true);
          setStoreFocusPrompt(true);
          setIsActive(false);
          setEndTime(null);
        } else {
          // Automatically start the next loop
          useTimerStore.getState().setRunStartTime(Date.now());
          useTimerStore.getState().setPausedAt(null);
          setIsActive(true);
          setEndTime(Date.now() + focusDuration * 60 * 1000);
        }
      } else {
        // done, keep loopCount as is to show n/n loops
        setIsActive(false);
        setEndTime(null);
      }
    } else {
      // Finished focus
      const nowMs = Date.now();
      const store = useTimerStore.getState();
      const actualRestDuration = (enableRest && restDuration > 0) ? restDuration : 0;
      const liveDistractions = store.distractions || distractions || { internal: 0, external: 0, unavoidable: 0 };
      const recordedDistractions = {
        internal: Number(liveDistractions.internal) || 0,
        external: Number(liveDistractions.external) || 0,
        unavoidable: Number(liveDistractions.unavoidable) || 0
      };
      const pauseLabel = store.pauseReason.trim() || 'Paused';
      const completePlan = planCountdownComplete({
        kind,
        focusDurationMinutes: focusDuration,
        durationMinutes: duration,
        isActive: wasActiveAtComplete,
        endTime: endTimeAtComplete,
        remainingMs: store.remainingMs,
        timeLeft: store.timeLeft,
        runStartTime: store.runStartTime,
        pausedAt: store.pausedAt,
        nowMs,
      });

      store.setRunStartTime(null);
      store.setPausedAt(null);
      store.setRemainingMs(null);
      store.setPauseReason('');
      store._setDistractions({ internal: 0, external: 0, unavoidable: 0 });

      const session = completePlan.focusSpan
        ? onComplete(
            completePlan.focusSpan.focusMinutes,
            completePlan.focusSpan.focusMinutes,
            actualRestDuration,
            recordedDistractions,
            completePlan.focusSpan.startMs,
            completePlan.focusSpan.endMs
          )
        : null;
      if (completePlan.pauseSpan) {
        onPauseSegmentClosed?.(completePlan.pauseSpan.startMs, completePlan.pauseSpan.endMs, pauseLabel);
      }
      if (session) {
        setLastCompletedSession({
          id: session.id,
          timestamp: new Date(getSessionEndTime(session)).getTime(),
          duration: session.duration,
          dungeonName: currentDungeon?.name || 'Free Study'
        });
        setStudyNote('');
        const hasSessionRewards =
          (session.coinsEarned || 0) > 0 || (session.xpEarned || 0) > 0;
        const generated = hasSessionRewards
          ? generateRewardChoicesForSession(session, {
              rewardPool,
              pendingRewardChest,
              chestIntervalMinutes: rewardChestIntervalMinutes
            })
          : [];
        const choicesList = generated;

        if (hasSessionRewards && timerSkipVictoryMode && timerSkipVictoryMode !== 'none') {
          if (timerSkipVictoryMode === 'auto_pick_highest') {
            const getRarityValue = (r: any) => {
              switch(r) {
                case 'mythic': return 6;
                case 'legendary': return 5;
                case 'epic': return 4;
                case 'rare': return 3;
                case 'uncommon': return 2;
                default: return 1;
              }
            };
            for (const item of choicesList) {
               if (item.choices.length > 0) {
                 const sortedChoices = [...item.choices].sort((a, b) => getRarityValue(b.rarity) - getRarityValue(a.rarity));
                 handleRewardSelection(sortedChoices[0], item.session);
               } else {
                 handleRewardSelection(null, item.session);
               }
            }
          } else if (timerSkipVictoryMode === 'defer_to_chest') {
            for (const item of choicesList) {
               if (item.choices.length > 0) {
                 onDeferReward(item.session, item.choices);
               }
               handleRewardSelection(null, item.session);
            }
          } else {
            for (const item of choicesList) {
               handleRewardSelection(null, item.session);
            }
          }
        } else {
          // Unconditionally defer ALL to chest first so they are not lost if user refreshes
          for (const item of choicesList) {
            onDeferReward(item.session, item.choices);
          }
          if (choicesList.length > 0) {
            // Only popup the first one directly. The others can be opened from the chest sequentially.
            setShowRewards(choicesList[0]);
            setActiveRewardSession(choicesList[0]);
            setHasRerolled(false);
            triggerSimpleConfetti();
          }
        }
      }

      if (enableRest && restDuration > 0) {
        setIsResting(true);
        setDuration(restDuration);
        setTimeLeft(restDuration * 60);
        setIsActive(true);
        setEndTime(Date.now() + restDuration * 60 * 1000);
      } else {
        // No rest period. Handle loop increment immediately.
        let safeLoopCount = loopCount;
        if (isLooping && loopTarget > 0 && safeLoopCount >= loopTarget) safeLoopCount = 0;

        const nextLoopCount = safeLoopCount + 1;
        setLoopCount(nextLoopCount);
        const shouldContinueLoop = isLooping && (loopTarget === 0 || nextLoopCount < loopTarget);
        
        if (shouldContinueLoop) {
          setDuration(focusDuration);
          setTimeLeft(focusDuration * 60);
          if (requireFocusConfirmation) {
            setShowFocusPrompt(true);
            setIsActive(false);
            setEndTime(null);
          } else {
            useTimerStore.getState().setRunStartTime(Date.now());
            useTimerStore.getState().setPausedAt(null);
            setIsActive(true);
            setEndTime(Date.now() + focusDuration * 60 * 1000);
          }
        } else {
          setIsActive(false);
          setEndTime(null);
          setDuration(focusDuration);
          setTimeLeft(focusDuration * 60);
        }
      }
    }
  }, [duration, isActive, endTime, isResting, isStopwatchRest, focusDuration, restDuration, enableRest, isLooping, loopCount, loopTarget, onComplete, onPauseSegmentClosed, onRestComplete, onStopwatchRestEnd, rewardPool, setShowCoinRain, setIsActive, setEndTime, setIsResting, setDuration, setTimeLeft, pushEnabled, timerSkipVictoryMode, handleRewardSelection, onDeferReward, requireFocusConfirmation, setLoopCount, setShowFocusPrompt]);

  const handleCompleteRef = useRef(handleComplete);
  useEffect(() => {
    handleCompleteRef.current = handleComplete;
  }, [handleComplete]);

  useEffect(() => {
    let worker: Worker | null = null;
    let isDone = false;
    
    const checkTime = () => {
      if (!isActive || !endTime || isDone) return;
      const now = Date.now();
      const remaining = Math.max(0, Math.ceil((endTime - now) / 1000));
      
      if (useTimerStore.getState().timeLeft !== remaining) {
        setTimeLeft(remaining);
      }
      
      if (remaining === 0) {
        isDone = true;
        if (worker) {
          worker.postMessage({ command: 'stop' });
          worker.terminate();
          worker = null;
        }
        if (isStopwatchRest) {
          // App's stopwatch-rest effect starts the next task session.
          return;
        }
        if (isResting && flexibleRest) {
          // App's global ticker turns the finished Rest countdown into Flexible Rest overtime.
          return;
        }
        setIsActive(false);
        setEndTime(null);
        
        handleCompleteRef.current(false, 'natural');
      }
    };

    if (isActive && endTime) {
      checkTime(); // Check immediately
      if (!isDone) {
        worker = createWorkerTimer();
        worker.onmessage = checkTime;
        worker.postMessage({ command: 'start', interval: 1000 });
      }
    }
    
    return () => {
      isDone = true;
      if (worker) {
        worker.postMessage({ command: 'stop' });
        worker.terminate();
      }
    };
  }, [isActive, endTime, isStopwatchRest, isResting, flexibleRest, setIsActive, setEndTime, setTimeLeft]);

  const skipDidTriggerRef = useRef(false);

  const startSkipCharge = useCallback((e: React.PointerEvent) => {
    // Only capture primary click/touch
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.isDefaultPrevented()) return;
    
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    skipStartTimeRef.current = Date.now();
    skipDidTriggerRef.current = false;
    cancelSkipCharge(); // clear any existing

    const updateProgress = () => {
      const elapsed = Date.now() - skipStartTimeRef.current;
      const progress = Math.min(100, (elapsed / 3000) * 100);
      setSkipProgress(progress);

      if (progress >= 100) {
        skipDidTriggerRef.current = true;
        cancelSkipCharge();
        if (isResting && isRestOvertime) {
          const started = onToggleCountdown?.();
          if (started) onTimerStart?.();
          return;
        }
        if (!isActive && !isResting && isLoopingRef.current && loopTarget > 0 && loopCount >= loopTarget) {
           setLoopCount(0);
        }
        
        handleComplete(false, isResting ? 'natural' : 'partial_skip');
      } else {
        skipTimerRef.current = requestAnimationFrame(updateProgress);
      }
    };
    
    skipTimerRef.current = requestAnimationFrame(updateProgress);
  }, [cancelSkipCharge, setLoopCount, isActive, isResting, isRestOvertime, loopTarget, loopCount, handleComplete, onToggleCountdown, onTimerStart]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    const elapsed = Date.now() - skipStartTimeRef.current;
    
    // Process short click before cancelling entirely
    if (!skipDidTriggerRef.current && skipStartTimeRef.current !== 0 && elapsed > 0 && elapsed < 500) {
      if (isResting && isRestOvertime) {
        const started = onToggleCountdown?.();
        if (started) onTimerStart?.();
      } else {
        if (!isActive && !isResting && isLoopingRef.current && loopTarget > 0 && loopCount >= loopTarget) {
           setLoopCount(0);
        }
        
        handleComplete(false, isResting ? 'natural' : 'full_skip');
      }
    }
    
    skipDidTriggerRef.current = false;
    skipStartTimeRef.current = 0;
    cancelSkipCharge();
  }, [cancelSkipCharge, setLoopCount, isActive, isResting, isRestOvertime, loopTarget, loopCount, handleComplete, onToggleCountdown, onTimerStart]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (skipTimerRef.current) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      // Add a small 10px buffer margin just in case
      const isInside = (
        e.clientX >= rect.left - 10 &&
        e.clientX <= rect.right + 10 &&
        e.clientY >= rect.top - 10 &&
        e.clientY <= rect.bottom + 10
      );
      if (!isInside) {
        cancelSkipCharge();
        skipStartTimeRef.current = 0;
      }
    }
  }, [cancelSkipCharge]);


  const toggleTimer = () => {
    if (onToggleCountdown) {
      const started = onToggleCountdown();
      if (started) {
        onTimerStart?.();
      }
      return;
    }

    const store = useTimerStore.getState();
    const nowMs = Date.now();
    if (isActive) {
      const plan = planCountdownPause({
        isActive: true,
        isResting,
        durationMinutes: duration,
        endTime,
        remainingMs: store.remainingMs,
        timeLeft: store.timeLeft,
        runStartTime: store.runStartTime,
        nowMs,
      });
      if (!plan.changed) return;
      store.setRemainingMs(plan.remainingMs);
      store.setTimeLeft(plan.timeLeftSec);
      store.setRunStartTime(plan.runStartTimeMs);
      store.setPausedAt(plan.pausedAtMs);
      store.setPauseReason('');
      setIsActive(false);
      setEndTime(null);
    } else {
      const pauseLabel = store.pauseReason.trim() || 'Paused';
      const plan = planCountdownResume({
        isActive: false,
        isResting,
        durationMinutes: duration,
        remainingMs: store.remainingMs,
        timeLeft: store.timeLeft,
        runStartTime: store.runStartTime,
        pausedAt: store.pausedAt,
        nowMs,
      });
      if (!plan.changed) return;
      if (!isResting && isLooping && loopTarget > 0 && loopCount >= loopTarget) {
        setLoopCount(0);
      }
      store.setPausedAt(null);
      store.setRemainingMs(null);
      store.setPauseReason('');
      store.setRunStartTime(plan.nextRunStartTimeMs);
      setIsActive(true);
      setEndTime(plan.nextEndTimeMs);
      if (plan.pauseSpan) {
        onPauseSegmentClosed?.(plan.pauseSpan.startMs, plan.pauseSpan.endMs, pauseLabel);
      }
      onTimerStart?.();
    }
  };

  const resetTimer = () => {
    onClearRestOvertime?.();
    setIsActive(false);
    setEndTime(null);
    setIsResting(false);
    setShowFocusPrompt(false);
    setDuration(focusDuration);
    setTimeLeft(focusDuration * 60);
    setLoopCount(0);
    setStudyNote('');
    useTimerStore.getState().setRemainingMs(null);
    useTimerStore.getState().setRunStartTime(null);
    useTimerStore.getState().setPausedAt(null);
    useTimerStore.getState().setPauseReason('');
    _setDistractions({ internal: 0, external: 0, unavoidable: 0 });
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const isFlexibleOvertime = isResting && isRestOvertime;
  const ringTotalSec = Math.max(1, (isRestOvertime ? restDuration : (duration || 25)) * 60);
  const ringRatio = Math.max(0, Math.min(1, timeLeft / ringTotalSec));

  return (
    <div className={cn(
      "relative flex flex-col items-center justify-center w-full h-full min-h-0 flex-1 select-none",
      isFullscreen ? "gap-4 sm:gap-6 max-h-full py-0" : "gap-3 sm:gap-3.5 lg:gap-4"
    )}>
      {/* Timer Display */}
      <div className={cn(
        "relative flex-1 min-h-0 w-full flex items-center justify-center",
        isFullscreen
          ? "h-full max-h-[min(46vh,460px)]"
          : "h-[248px] sm:h-[280px] lg:h-full max-h-[288px] xl:max-h-[304px]"
      )}>
        <div className="relative h-full w-auto max-w-full aspect-square">
          <svg viewBox="0 0 320 320" className="w-full h-full transform -rotate-90">
            <circle
              cx="160"
              cy="160"
              r="148"
              stroke="currentColor"
              strokeWidth="12"
              fill="transparent"
              className="text-slate-800"
            />
            <motion.circle
              cx="160"
              cy="160"
              r="148"
              stroke="currentColor"
              strokeWidth="12"
              strokeLinecap="round"
              fill="transparent"
              strokeDasharray={2 * Math.PI * 148}
              initial={{ strokeDashoffset: -(2 * Math.PI * 148) * (1 - ringRatio) }}
              animate={{ strokeDashoffset: -(2 * Math.PI * 148) * (1 - ringRatio) }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className={
                isResting
                  ? isActive || isRestOvertime ? "text-emerald-500" : "text-emerald-500/45"
                  : isPaused
                  ? "text-indigo-500/40"
                  : isActive
                  ? "text-indigo-500"
                  : "text-indigo-500/70"
              }
            />
          </svg>
          <div className="absolute inset-x-0 top-[18%] sm:top-[20%] flex flex-col items-center justify-end z-10 pointer-events-none pb-1">
            {isLooping && (
              <span className="text-[10px] sm:text-[11px] font-bold tracking-wider text-slate-400 tabular-nums">
                Loop {loopCount} / {loopTarget > 0 ? loopTarget : '∞'}
              </span>
            )}
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div
              className={cn(
                "font-black font-mono tracking-tight tabular-nums leading-none flex items-center justify-center transition-colors",
                isPaused ? "text-slate-300" : "text-white",
                isFullscreen ? "text-6xl sm:text-7xl md:text-8xl" : "text-[2.75rem] sm:text-5xl xl:text-[3.35rem]"
              )}
            >
              {formatTime(timeLeft)}
            </div>
            <div
              className={cn(
                "font-bold uppercase tracking-widest text-xs sm:text-sm mt-2 sm:mt-3 flex items-center gap-1 transition-colors",
                isResting
                  ? "text-emerald-500"
                  : isPaused
                  ? "text-slate-400"
                  : isActive
                  ? "ld-indigo"
                  : "text-slate-400"
              )}
            >
              <TimerStatusWave
                text={
                  isResting
                    ? isFlexibleOvertime
                      ? 'Resting +'
                      : isActive
                      ? 'Resting...'
                      : 'Ready to Rest'
                    : isPaused
                    ? 'Paused'
                    : isActive
                    ? 'Exploring...'
                    : 'Ready to Delve'
                }
                icon={isResting ? 'coffee' : isPaused ? 'pause' : 'sword'}
                isActive={isActive || isFlexibleOvertime}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Primary Circular Controls (Unified across Pomodoro & Stopwatch) */}
      <div className={cn("flex items-center shrink-0", isFullscreen ? "space-x-6 sm:space-x-8" : "space-x-5 sm:space-x-6")}>
        <button
          onClick={resetTimer}
          className="w-12 h-12 rounded-full bg-slate-900/80 text-slate-400 hover:text-slate-100 hover:border-slate-700 border border-slate-800 flex items-center justify-center transition-all cursor-pointer active:scale-95"
          title="Reset Timer"
          aria-label="Reset Timer"
        >
          <RotateCcw size={18} />
        </button>
        <button
          onClick={toggleTimer}
          className={cn(
            "rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95",
            isFullscreen ? "w-20 h-20 sm:w-22 sm:h-22" : "w-[68px] h-[68px] sm:w-[72px] sm:h-[72px]",
            isActive
              ? isResting
                ? "bg-slate-900/90 text-emerald-500 border-2 border-emerald-500 hover:bg-emerald-500/10 shadow-lg"
                : "bg-slate-900/90 text-indigo-500 border-2 border-indigo-500 hover:bg-indigo-500/10 shadow-lg"
              : isResting
              ? "bg-emerald-600 text-white hover:bg-emerald-500 shadow-lg shadow-emerald-500/20"
              : "bg-indigo-600 text-white hover:bg-indigo-500 shadow-lg shadow-indigo-500/20"
          )}
          title={isFlexibleOvertime ? 'Start Focus' : isActive ? 'Pause' : isPaused ? 'Resume' : 'Start'}
          aria-label={isFlexibleOvertime ? 'Start Focus' : isActive ? 'Pause' : isPaused ? 'Resume' : 'Start'}
        >
          {isActive ? (
            <Pause size={isFullscreen ? 32 : 28} fill="currentColor" />
          ) : (
            <Play size={isFullscreen ? 32 : 28} fill="currentColor" className="ml-1" />
          )}
        </button>
        <button
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={startSkipCharge}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerMove={handlePointerMove}
          className="w-12 h-12 rounded-full bg-slate-900/80 text-slate-400 hover:text-slate-100 hover:border-slate-700 border border-slate-800 flex items-center justify-center transition-all select-none relative overflow-hidden group skip-btn-area cursor-pointer active:scale-95"
          title={isFlexibleOvertime ? 'Start Focus' : 'Click to Skip, Hold 3s for Partial Skip'}
          aria-label={isFlexibleOvertime ? 'Start Focus' : 'Skip Session'}
          style={{ touchAction: 'none' }}
        >
          {skipProgress > 0 && (
            <div className="absolute inset-0 z-0 pointer-events-none">
              <svg viewBox="0 0 56 56" className="w-full h-full -rotate-90">
                <circle cx="28" cy="28" r="26" fill="none" strokeWidth="4" className="text-indigo-500/20 stroke-current" />
                <circle
                  cx="28" cy="28" r="26"
                  fill="none"
                  strokeWidth="4"
                  className="text-indigo-500 stroke-current drop-shadow-md"
                  strokeDasharray="163.3"
                  strokeDashoffset={163.3 - (163.3 * skipProgress) / 100}
                  strokeLinecap="round"
                />
              </svg>
            </div>
          )}
          {isFlexibleOvertime ? (
            <Play size={18} fill="currentColor" className="relative z-10" />
          ) : (
            <SkipForward size={18} className={cn("relative z-10 transition-transform", skipProgress > 0 && "scale-110 text-indigo-400")} />
          )}
        </button>
      </div>

      {/* Fixed Distraction Controls */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn(
          "flex flex-col items-center shrink-0 z-20 gap-1 transition-opacity",
          isResting && "opacity-45"
        )}
      >
        <span className="text-[9px] uppercase tracking-[0.18em] font-bold text-slate-500">
          Distractions
        </span>
        <div className="flex items-center gap-1 bg-slate-900/50 p-1 rounded-2xl border border-slate-800/80 select-none transition-all">
          <button
            type="button"
            disabled={isResting}
            {...internalDistraction}
            className={cn(
              "px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none touch-manipulation",
              isResting
                ? "text-slate-500 cursor-not-allowed"
                : distractions.internal > 0
                ? "bg-indigo-500/15 ld-indigo cursor-pointer"
                : "text-slate-400 hover:bg-slate-800/80 hover:text-slate-200 cursor-pointer"
            )}
            title={isResting ? "Distractions are disabled during rest" : "Internal: Distracted by your own thoughts (Hold 0.8s to decrease)"}
          >
            <Brain size={12.5} className="shrink-0" />
            <span>Internal</span>
            {!isResting && distractions.internal > 0 && (
              <span className="min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full text-[9px] font-black shrink-0 bg-indigo-500 text-white-pure tabular-nums">
                {distractions.internal}
              </span>
            )}
          </button>
          <button
            type="button"
            disabled={isResting}
            {...externalDistraction}
            className={cn(
              "px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none touch-manipulation",
              isResting
                ? "text-slate-500 cursor-not-allowed"
                : distractions.external > 0
                ? "bg-amber-500/15 ld-amber cursor-pointer"
                : "text-slate-400 hover:bg-slate-800/80 hover:text-slate-200 cursor-pointer"
            )}
            title={isResting ? "Distractions are disabled during rest" : "External: Interrupted by environment (Hold 0.8s to decrease)"}
          >
            <Wind size={12.5} className="shrink-0" />
            <span>External</span>
            {!isResting && distractions.external > 0 && (
              <span className="min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full text-[9px] font-black shrink-0 bg-amber-500 text-white-pure tabular-nums">
                {distractions.external}
              </span>
            )}
          </button>
          <button
            type="button"
            disabled={isResting}
            {...unavoidableDistraction}
            className={cn(
              "px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none touch-manipulation",
              isResting
                ? "text-slate-500 cursor-not-allowed"
                : distractions.unavoidable > 0
                ? "bg-rose-500/15 ld-rose cursor-pointer"
                : "text-slate-400 hover:bg-slate-800/80 hover:text-slate-200 cursor-pointer"
            )}
            title={isResting ? "Distractions are disabled during rest" : "Unavoidable: Forced to interrupt (Hold 0.8s to decrease)"}
          >
            <Zap size={12.5} className="shrink-0" />
            <span>Unavoidable</span>
            {!isResting && distractions.unavoidable > 0 && (
              <span className="min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full text-[9px] font-black shrink-0 bg-rose-500 text-white-pure tabular-nums">
                {distractions.unavoidable}
              </span>
            )}
          </button>
        </div>
      </motion.div>

      {/* Timer Settings UI removed from here - moved to TimerSettings.tsx */}


      {/* Reward Modal */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {showRewards && (
            <div className="fixed inset-0 z-[100] flex flex-col items-center justify-start sm:justify-center bg-slate-950 px-4 py-8 sm:py-12 overflow-y-auto no-scrollbar overflow-x-hidden">
              {/* Background Atmosphere */}
              <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 1 }}
                  className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-[1200px] aspect-square bg-indigo-500/10 rounded-full blur-[120px]" 
                />
                <div className="absolute top-0 left-0 w-full h-full bg-slate-950/80 [mask-image:radial-gradient(circle_at_50%_50%,transparent_0%,black_100%)]" />
              </div>

              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 1.05, opacity: 0 }}
                className="w-full max-w-6xl space-y-4 md:space-y-6 lg:space-y-8 text-center relative z-10 py-2 md:py-4"
              >
              <div className="space-y-2 md:space-y-4">
                <motion.div
                  initial={{ y: -40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.2, type: "spring", stiffness: 100 }}
                  className="inline-block p-3 md:p-4 rounded-full border mb-1 bg-indigo-500/20 border-indigo-500/30 text-indigo-400"
                >
                  <Trophy className="w-5 h-5 md:w-8 md:h-8" />
                </motion.div>
                <div className="space-y-1 md:space-y-2">
                  <motion.h2 
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.3 }}
                    className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-black tracking-tighter italic uppercase text-white pr-1"
                  >
                    Victory!
                  </motion.h2>
                  <motion.p 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.5 }}
                    className="text-xs md:text-sm text-slate-400 px-4 font-medium"
                  >
                    Dungeon room cleared. Claim your rewards.
                  </motion.p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row justify-center gap-3 md:gap-6 lg:gap-8 px-4">
                <motion.div 
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.55 }}
                  className="flex flex-col items-center justify-center bg-slate-900/50 backdrop-blur-md px-6 py-2 rounded-xl border border-indigo-500/20"
                >
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">Session Intel</p>
                  <div className="flex items-center gap-3 text-white">
                    <div className="flex items-center gap-1">
                      <Clock size={14} className="text-indigo-400" />
                      <span className="text-sm"><DurationText minutes={showRewards.session.duration} digitClassName="font-black" /></span>
                    </div>
                    <div className="w-[1px] h-3 bg-slate-700" />
                    <div className="flex items-center gap-1">
                      <Trophy size={14} className="text-amber-400" />
                      <span className="text-sm font-black">{showRewards.session.focusDuration || '??'}m Goal</span>
                    </div>
                  </div>
                </motion.div>
              </div>

              <div className="flex flex-col sm:flex-row justify-center gap-3 md:gap-6 lg:gap-8 px-4 mb-4">
                <motion.div 
                  initial={{ x: -20, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: 0.6 }}
                  className="flex items-center gap-2 md:gap-3 bg-slate-900/50 backdrop-blur-md px-4 md:px-6 py-2 md:py-3 rounded-xl md:rounded-2xl border border-emerald-500/30"
                >
                  <Zap className="text-emerald-400 w-4 h-4 md:w-6 md:h-6" />
                  <div className="text-left">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">XP Gained</p>
                    <p className="text-lg md:text-xl lg:text-2xl font-black text-white">+{showRewards.session.xpEarned}</p>
                  </div>
                </motion.div>
                <motion.div 
                  initial={{ x: 20, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: 0.6 }}
                  className="flex items-center gap-2 md:gap-3 bg-slate-900/50 backdrop-blur-md px-4 md:px-6 py-2 md:py-3 rounded-xl md:rounded-2xl border transition-all border-amber-500/30"
                >
                  <Coins className="text-amber-400 w-4 h-4 md:w-6 md:h-6" />
                  <div className="text-left">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">Gold Found</p>
                    <p className="text-lg md:text-xl lg:text-2xl font-black text-white">+{showRewards.session.coinsEarned}</p>
                  </div>
                </motion.div>
              </div>

              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.7 }}
                className="px-4 max-w-xl mx-auto w-full mb-6"
              >
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2 text-left">Study Note (Optional)</p>
                <input
                  type="text"
                  value={studyNote}
                  onChange={(e) => handleNoteChange(e.target.value, showRewards.session)}
                  placeholder="e.g. Cleared chapter 1, grasped core concepts..."
                  className="w-full bg-slate-900/50 backdrop-blur-md border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-indigo-500 transition-colors placeholder:text-slate-600 shadow-inner"
                />
              </motion.div>

              <div className="space-y-4 px-4 max-w-6xl mx-auto w-full">
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.8 }}
                  className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-white/5 pb-4"
                >
                  <h3 className="text-xs md:text-sm lg:text-base font-bold text-slate-500 uppercase tracking-widest">Rewards Selection</h3>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => {
                        submitStudyNote(showRewards.session);
                        setActiveRewardSession(null);
                        setShowRewards(null);
                      }}
                      className="flex items-center gap-2 px-5 py-2.5 bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-slate-600 text-slate-200 hover:text-white rounded-full font-bold uppercase text-[10px] md:text-xs transition-all shadow-sm group"
                    >
                      <TreasureChestIcon size={14} className="text-amber-400 group-hover:scale-110 transition-transform" />
                      <span>Defer to Chest</span>
                    </button>
                  </div>
                </motion.div>
                <div className={cn(
                  "grid gap-4 justify-center pb-4",
                  showRewards.choices.length === 3 ? "grid-cols-1 sm:grid-cols-3 max-w-5xl mx-auto" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
                )}>
                  {showRewards.choices.map((card, idx) => {
                    const now = Date.now();
                    const periodMs = (card.limitPeriodDays || 1) * 24 * 60 * 60 * 1000;
                    const claimsInPeriod = (card.claimHistory || []).filter(ts => (now - new Date(ts).getTime()) < periodMs).length;
                    
                    return (
                      <motion.button
                        key={card.id + idx + (hasRerolled ? "_rerolled" : "")}
                        initial={hasRerolled ? { opacity: 0, scale: 0.8, rotateY: -90 } : { y: 20, opacity: 0 }}
                        animate={hasRerolled ? { opacity: 1, scale: 1, rotateY: 0 } : { y: 0, opacity: 1 }}
                        transition={hasRerolled ? { type: "spring", stiffness: 200, damping: 15, delay: idx * 0.1 } : { delay: 0.9 }}
                        whileHover={{ y: -5, scale: 1.01 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => {
                          triggerSimpleConfetti();
                          
                          submitStudyNote(showRewards.session);
                          setActiveRewardSession(null);
                          setShowRewards(null);
                          onRewardSelect(card, showRewards.session.id);
                          if (card.type === 'item' && card.itemType !== 'death_defying_medal') {
                            onInventoryAdd(card.id);
                          }
                        }}
                        className={cn(
                          "group relative p-4 md:p-5 lg:p-6 rounded-2xl md:rounded-3xl border-2 text-left transition-all h-full flex flex-col min-h-[140px] md:min-h-[160px] overflow-hidden",
                          card.rarity === 'common' ? "bg-slate-900 border-slate-800 hover:border-slate-600" :
                          card.rarity === 'uncommon' ? "bg-slate-900 border-emerald-500/50 hover:border-emerald-400" :
                          card.rarity === 'rare' ? "bg-slate-900 border-blue-500/50 hover:border-blue-400" :
                          card.rarity === 'epic' ? "bg-slate-900 border-purple-500/50 hover:border-purple-400" :
                          card.rarity === 'legendary' ? "bg-slate-900 border-amber-500/50 hover:border-amber-400" :
                          "bg-slate-900 border-rose-500/50 hover:border-rose-400"
                        )}
                      >
                        {/* Gorgeous Subdued Effects */}
                        {card.rarity !== 'common' && (
                          <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden rounded-2xl md:rounded-3xl">
                            {card.rarity === 'rare' && (
                              <motion.div
                                animate={{ x: ['-200%', '200%'] }}
                                transition={{ repeat: Infinity, duration: 3, ease: "linear", repeatDelay: 2 }}
                                className="absolute inset-0 w-3/4 bg-gradient-to-r from-transparent via-blue-400/10 to-transparent skew-x-[25deg]"
                              />
                            )}
                            {card.rarity === 'epic' && (
                              <>
                                <motion.div
                                  animate={{ x: ['-200%', '200%'] }}
                                  transition={{ repeat: Infinity, duration: 3, ease: "linear", repeatDelay: 1.5 }}
                                  className="absolute inset-0 w-3/4 bg-gradient-to-r from-transparent via-purple-400/10 to-transparent skew-x-[25deg]"
                                />
                                <motion.div
                                  animate={{ scale: [0.8, 1.2, 0.8], rotate: [0, 90, 180] }}
                                  transition={{ repeat: Infinity, duration: 8, ease: "linear" }}
                                  className="absolute -top-6 -right-6 text-purple-400/20"
                                >
                                  <Sparkles size={80} strokeWidth={1} />
                                </motion.div>
                              </>
                            )}
                            {card.rarity === 'legendary' && (
                              <>
                                <motion.div
                                  animate={{ x: ['-200%', '200%'] }}
                                  transition={{ repeat: Infinity, duration: 2.5, ease: "linear", repeatDelay: 1 }}
                                  className="absolute inset-0 w-3/4 bg-gradient-to-r from-transparent via-amber-400/20 to-transparent skew-x-[25deg]"
                                />
                                <motion.div
                                  animate={{ rotate: 360 }}
                                  transition={{ repeat: Infinity, duration: 15, ease: "linear" }}
                                  className="absolute -top-10 -right-10 text-amber-500/20"
                                >
                                  <Sparkles size={120} strokeWidth={1} />
                                </motion.div>
                                <motion.div
                                  animate={{ rotate: -360 }}
                                  transition={{ repeat: Infinity, duration: 20, ease: "linear" }}
                                  className="absolute -bottom-8 -left-8 text-amber-500/20"
                                >
                                  <Sparkles size={100} strokeWidth={1} />
                                </motion.div>
                                <motion.div
                                  animate={{ opacity: [0, 1, 0] }}
                                  transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                                  className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-transparent via-amber-400/50 to-transparent blur-sm"
                                />
                              </>
                            )}
                          </div>
                        )}
                        <div className="relative z-10 flex flex-col h-full">
                          <div className="mb-3 md:mb-4 flex items-center justify-between">
                            <span className={cn(
                              "text-[10px] md:text-xs font-bold uppercase px-2 py-0.5 rounded",
                              card.rarity === 'common' ? "bg-slate-800 text-slate-400" :
                              card.rarity === 'uncommon' ? "bg-emerald-600 text-white" :
                              card.rarity === 'rare' ? "bg-blue-600 text-white" :
                              card.rarity === 'epic' ? "bg-purple-600 text-white" : 
                              card.rarity === 'legendary' ? "bg-amber-500 text-slate-900" :
                              "bg-rose-600 text-white"
                            )}>
                              {card.rarity}
                            </span>
                            
                            {card.limitCount && card.limitCount > 0 ? (
                              <span className="text-xs font-bold text-slate-500 uppercase tracking-tighter">
                                {claimsInPeriod}/{card.limitCount} Lmt
                              </span>
                            ) : null}
                          </div>
                          <h4 className="text-base md:text-lg font-bold text-white mb-1 md:mb-2 leading-tight">{card.name}</h4>
                          <p className="text-xs md:text-sm text-slate-400 flex-grow leading-relaxed">{card.description}</p>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

            </motion.div>
          </div>
          )}
        </AnimatePresence>,
        document.body
      )}


      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {showFocusPrompt && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-slate-900 w-full max-w-sm rounded-3xl border border-indigo-500/30 overflow-hidden shadow-2xl p-8 text-center space-y-6"
              >
                <div className="w-20 h-20 bg-indigo-500/20 rounded-full flex items-center justify-center mx-auto text-indigo-400">
                  <Play size={40} fill="currentColor" className="ml-1" />
                </div>
                
                <div className="space-y-2">
                  <h3 className="text-2xl font-black text-white tracking-tight">Rest Over!</h3>
                  <p className="text-slate-400 text-sm">Ready to start the next focus session?</p>
                </div>

                <div className="pt-4 flex flex-col gap-3">
                  <button
                    onClick={() => {
                      setShowFocusPrompt(false);
                      setStoreFocusPrompt(false);
                      useTimerStore.getState().setRunStartTime(Date.now());
                      useTimerStore.getState().setPausedAt(null);
                      setIsActive(true);
                      setEndTime(Date.now() + focusDuration * 60 * 1000);
                      onTimerStart?.();
                    }}
                    className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-black uppercase tracking-widest text-sm transition-all shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2"
                  >
                    <Play size={18} fill="currentColor" />
                    Start Focus
                  </button>
                  <button
                    onClick={() => setShowFocusPrompt(false)}
                    className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-2xl font-bold text-xs transition-colors"
                  >
                    Maybe Later
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
});
