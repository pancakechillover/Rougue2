import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sword, Coffee, Play, Pause, RotateCcw, SkipForward, Square, Trophy, Zap, Coins, Brain, Wind, Package, PenLine } from 'lucide-react';
import { cn, getSessionEndTime, type DungeonProgress } from '../../lib/utils';
import { Dungeon, RewardCard, StudySession } from '../../types';
import { useShallow } from 'zustand/react/shallow';
import { useTimerStore } from '../../hooks/useTimerStore';
import { resolveNoteTargetSession } from '../../lib/sessionJournalSync';
import { useDistractionButton } from '../../hooks/useLongPress';
import { playSound } from '../../lib/sound';
import { DurationText } from '../common/DurationText';
import { TimerStatusWave } from './TimerStatusWave';
import { getStopwatchElapsedMs } from '../../lib/timerMath';

interface CompactTimerProps {
  timerMode?: 'countdown' | 'stopwatch';
  endTime: number | null;
  isActive: boolean;
  isResting: boolean;
  isRestOvertime?: boolean;
  currentDungeon: Dungeon | null;
  _duration: number;
  toggleTimer: () => void;
  resetTimer: () => void;
  skipSession: () => void;
  timerSkipVictoryMode?: 'none' | 'auto_pick_highest' | 'skip_rewards' | 'defer_to_chest';
  _requireFocusConfirmation?: boolean;
  lastCompletionRewards?: any | null;
  pipVictorySummary?: { xp: number, coins: number, ts: number } | null;
  /**
   * Precomputed by the host so the floating timer shows exactly what the header
   * widget shows. It used to multiply the session count by the focus length on
   * its own, which quietly dropped the rest-time setting.
   */
  dungeonProgress?: DungeonProgress | null;
  history?: StudySession[];
  onSaveNote?: (sessionId: string, timestamp: number, duration: number, dungeonName: string, text: string) => void;
  onRewardSelect?: (reward: RewardCard, sessionId: string) => void;
  onInventoryAdd?: (id: string) => void;
  onDeferReward?: (session: StudySession, choices: RewardCard[]) => void;
  onStartFocus?: () => void;
}

const PIP_STYLE = `
  .pip-container { padding: 1rem 1.25rem 0.5rem 1.25rem; justify-content: space-between; }
  .pip-dungeon-mb { margin-bottom: 0.75rem; }
  .pip-icon svg { width: 14px; height: 14px; }
  .pip-title { font-size: 0.75rem; }
  .pip-stats { font-size: 10px; }
  .pip-bar { height: 0.375rem; }
  .pip-countdown-container { flex-direction: column; padding: 0; }
  .pip-time { font-size: 4.25rem; line-height: 1; }
  .pip-time.has-hours { font-size: 2.6rem; }
  .pip-status { font-size: 0.75rem; margin-top: 0.5rem; }
  .pip-status svg { width: 14px; height: 14px; }
  .pip-status-short { display: none; }
  .pip-status-long { display: block; }
  .pip-controls-condensed { display: none; }
  .pip-controls-minimal { display: none; }
  .pip-controls-standard { display: flex; }
  .pip-distractions-standard { display: flex; margin-bottom: 0; }
  .pip-distractions-minimal { display: none; }
  .pip-overlay-standard { display: flex; }
  .pip-overlay-condensed { display: none; }
  .pip-overlay-minimal { display: none; }

  /* Mode 2: Condensed Horizontal Split (166px <= height <= 240px) */
  @media (max-height: 240px) and (min-height: 166px), (max-width: 180px) and (min-height: 166px) {
    .pip-container { padding: 0.5rem 0.625rem 0.25rem 0.625rem; justify-content: space-between; }
    .pip-dungeon-mb { margin-bottom: 0.25rem; }
    .pip-icon svg { width: 10px; height: 10px; }
    .pip-title { font-size: 10px; }
    .pip-stats { font-size: 8px; }
    .pip-bar { height: 0.25rem; }
    .pip-countdown-container { flex-direction: row; justify-content: space-between; padding-left: 0.25rem; padding-right: 0.25rem; }
    .pip-time { font-size: 2.75rem; line-height: 1; }
    .pip-time.has-hours { font-size: 1.9rem; }
    .pip-status { font-size: 8px; margin-top: 0.125rem; }
    .pip-status svg { width: 10px; height: 10px; }
    .pip-status-short { display: block; }
    .pip-status-long { display: none; }
    .pip-controls-condensed { display: flex; }
    .pip-controls-standard { display: none; }
    .pip-distractions-standard { display: flex; margin-top: 0.125rem; margin-bottom: 0; }
    .pip-distractions-minimal { display: none; }
    .pip-overlay-standard { display: none; }
    .pip-overlay-condensed { display: flex; }
    .pip-overlay-minimal { display: none; }
  }

  /* Mode 3: Ultra-Minimalist Strip Mode (height <= 165px) - Task Name, Countdown & 3 Distraction Buttons */
  @media (max-height: 165px) {
    .pip-container { padding: 0.25rem 0.5rem 0.2rem 0.5rem; justify-content: space-between; }
    .pip-dungeon-mb { margin-bottom: 0.15rem; }
    .pip-icon svg { width: 11px; height: 11px; }
    .pip-title { font-size: 11px; font-weight: 600; }
    .pip-stats { font-size: 9.5px; }
    .pip-bar { height: 3.5px; }
    .pip-countdown-container { flex-direction: row; justify-content: space-between; align-items: center; padding: 0; margin-top: auto; margin-bottom: auto; gap: 0.5rem; }
    .pip-time { font-size: 2.85rem; line-height: 1; letter-spacing: -0.04em; }
    .pip-time.has-hours { font-size: 2rem; }
    .pip-status { display: none; }
    .pip-controls-condensed { display: none; }
    .pip-controls-minimal { display: flex; align-items: center; justify-content: center; }
    .pip-play-btn-minimal { width: 2.125rem !important; height: 2.125rem !important; }
    .pip-play-btn-minimal svg { width: 14px !important; height: 14px !important; }
    .pip-controls-standard { display: none; }
    .pip-distractions-standard { display: none; }
    .pip-distractions-minimal { display: flex; padding: 0.3125rem; gap: 0.375rem; border-radius: 0.875rem; }
    .pip-distract-btn { width: 2.125rem !important; height: 2.125rem !important; border-radius: 0.625rem !important; }
    .pip-distract-btn svg { width: 17px !important; height: 17px !important; }
    .pip-note-btn-minimal { height: 2.125rem !important; border-radius: 0.625rem !important; width: 6.75rem !important; }
    .pip-overlay-standard { display: none; }
    .pip-overlay-condensed { display: none; }
    .pip-overlay-minimal { display: flex; }
  }

  @media (max-height: 120px) {
    .pip-container { padding: 0.15rem 0.375rem 0.15rem 0.375rem; }
    .pip-dungeon-mb { margin-bottom: 0.1rem; }
    .pip-bar { height: 3px; }
    .pip-time { font-size: 2.35rem; line-height: 1; }
    .pip-time.has-hours { font-size: 1.75rem; }
    .pip-play-btn-minimal { width: 1.75rem !important; height: 1.75rem !important; }
    .pip-play-btn-minimal svg { width: 12px !important; height: 12px !important; }
    .pip-distractions-minimal { padding: 0.2rem; gap: 0.2rem; border-radius: 0.5rem; }
    .pip-distract-btn { width: 1.625rem !important; height: 1.625rem !important; border-radius: 0.375rem !important; }
    .pip-distract-btn svg { width: 12px !important; height: 12px !important; }
    .pip-note-btn-minimal { height: 1.625rem !important; border-radius: 0.375rem !important; width: 5.25rem !important; }
  }
`;

const getRarityConfig = (rarity?: string) => {
  switch (rarity?.toLowerCase()) {
    case 'mythic':
      return {
        badge: 'bg-rose-600 text-white font-bold',
        border: 'border-rose-500/50 hover:border-rose-400',
        bg: 'bg-slate-900 hover:bg-slate-800/90',
        text: 'text-rose-400',
        dot: 'bg-rose-400'
      };
    case 'legendary':
      return {
        badge: 'bg-amber-500 text-slate-950 font-black',
        border: 'border-amber-500/50 hover:border-amber-400',
        bg: 'bg-slate-900 hover:bg-slate-800/90',
        text: 'text-amber-400',
        dot: 'bg-amber-400'
      };
    case 'epic':
      return {
        badge: 'bg-purple-600 text-white font-bold',
        border: 'border-purple-500/50 hover:border-purple-400',
        bg: 'bg-slate-900 hover:bg-slate-800/90',
        text: 'text-purple-400',
        dot: 'bg-purple-400'
      };
    case 'rare':
      return {
        badge: 'bg-blue-600 text-white font-bold',
        border: 'border-blue-500/50 hover:border-blue-400',
        bg: 'bg-slate-900 hover:bg-slate-800/90',
        text: 'text-blue-400',
        dot: 'bg-blue-400'
      };
    case 'uncommon':
      return {
        badge: 'bg-emerald-600 text-white font-bold',
        border: 'border-emerald-500/50 hover:border-emerald-400',
        bg: 'bg-slate-900 hover:bg-slate-800/90',
        text: 'text-emerald-400',
        dot: 'bg-emerald-400'
      };
    default:
      return {
        badge: 'bg-slate-800 text-slate-400 font-bold',
        border: 'border-slate-800 hover:border-slate-600',
        bg: 'bg-slate-900 hover:bg-slate-800/90',
        text: 'text-slate-400',
        dot: 'bg-slate-400'
      };
  }
};

export const CompactTimer: React.FC<CompactTimerProps> = ({
  timerMode = 'countdown',
  endTime,
  isActive,
  isResting,
  isRestOvertime = false,
  currentDungeon,
  _duration: __duration,
  toggleTimer,
  resetTimer,
  skipSession,
  timerSkipVictoryMode,
  _requireFocusConfirmation: __requireFocusConfirmation,
  lastCompletionRewards,
  pipVictorySummary,
  dungeonProgress,
  history,
  onSaveNote,
  onRewardSelect,
  onInventoryAdd,
  onDeferReward,
  onStartFocus
}) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const {
    timeLeft,
    distractions,
    _setDistractions: __setDistractions,
    activeRewardSession,
    setActiveRewardSession,
    showFocusPrompt,
    setShowFocusPrompt,
    studyNote,
    setStudyNote,
    stopwatch,
  } = useTimerStore(
    useShallow((s) => ({
      timeLeft: s.timeLeft,
      distractions: s.distractions,
      _setDistractions: s._setDistractions,
      activeRewardSession: s.activeRewardSession,
      setActiveRewardSession: s.setActiveRewardSession,
      showFocusPrompt: s.showFocusPrompt,
      setShowFocusPrompt: s.setShowFocusPrompt,
      studyNote: s.studyNote,
      setStudyNote: s.setStudyNote,
      stopwatch: s.stopwatch,
    }))
  );
  const [displayTime, setDisplayTime] = React.useState(timeLeft);
  const [swNow, setSwNow] = React.useState(() => Date.now());
  const isStopwatchTimer = timerMode === 'stopwatch';
  const isStopwatchMode = isStopwatchTimer && !isResting;
  const isStopwatchResting = isStopwatchTimer && isResting;
  const stopwatchPaused = isStopwatchMode && stopwatch.isRunning && stopwatch.isPaused;
  const visuallyActive = isStopwatchMode ? (stopwatch.isRunning && !stopwatch.isPaused) : isActive;
  const [showTransientSummary, setShowTransientSummary] = React.useState(false);
  const [isEditingStandardNote, setIsEditingStandardNote] = React.useState(false);
  const [isEditingMinimalNote, setIsEditingMinimalNote] = React.useState(false);

  React.useEffect(() => {
    if (!isResting) {
      setIsEditingStandardNote(false);
      setIsEditingMinimalNote(false);
    }
  }, [isResting]);

  const handleNoteChange = React.useCallback((newNote: string) => {
    setStudyNote(newNote);
    if (!onSaveNote) return;

    // Same rule as the full timer: the session the box is writing to is the
    // newest one, not the last slot in the array.
    const target = resolveNoteTargetSession(history || [], useTimerStore.getState().lastCompletedSession?.id);
    if (!target) return;
    onSaveNote(
      target.id,
      new Date(getSessionEndTime(target)).getTime(),
      target.duration,
      currentDungeon?.name || 'Free Study',
      newNote
    );
  }, [setStudyNote, onSaveNote, history, currentDungeon?.name]);

  const internalDistraction = useDistractionButton('internal', 'click', isResting);
  const externalDistraction = useDistractionButton('external', 'pop', isResting);
  const unavoidableDistraction = useDistractionButton('unavoidable', 'error', isResting);

  React.useEffect(() => {
    setDisplayTime(timeLeft);
  }, [timeLeft]); // Sync when main thread ticks or prop changes

  React.useEffect(() => {
    if (!isStopwatchMode || !stopwatch.isRunning || stopwatch.isPaused) return;
    const now0 = Date.now();
    setSwNow(now0);
    let lastSec = Math.floor(getStopwatchElapsedMs(stopwatch, now0) / 1000);
    const win = containerRef.current?.ownerDocument.defaultView || window;
    const id = win.setInterval(() => {
      const now = Date.now();
      const nextSec = Math.floor(getStopwatchElapsedMs(stopwatch, now) / 1000);
      if (nextSec !== lastSec) {
        lastSec = nextSec;
        setSwNow(now);
      }
    }, 250);
    return () => win.clearInterval(id);
  }, [isStopwatchMode, stopwatch.isRunning, stopwatch.isPaused, stopwatch.segmentStartMs, stopwatch.accumulatedMs]);

  // Handle Reward Summary Transient State for auto-pick/skip modes
  React.useEffect(() => {
    const hasData = !!(lastCompletionRewards || (pipVictorySummary && pipVictorySummary.ts > Date.now() - 5000));
    if (hasData && timerSkipVictoryMode && timerSkipVictoryMode !== 'none' && !showFocusPrompt && !activeRewardSession) {
      setShowTransientSummary(true);
      const timer = setTimeout(() => setShowTransientSummary(false), 5000);
      return () => clearTimeout(timer);
    } else {
      setShowTransientSummary(false);
    }
  }, [lastCompletionRewards, pipVictorySummary, timerSkipVictoryMode, showFocusPrompt, activeRewardSession]);

  React.useEffect(() => {
    if (!isActive || !endTime) return;
    
    // Tick locally inside the PIP window
    const win = containerRef.current?.ownerDocument.defaultView || window;
    
    let reqId: number;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
      setDisplayTime(remaining);
      reqId = win.requestAnimationFrame(tick);
    };
    
    reqId = win.requestAnimationFrame(tick);
    
    return () => {
      win.cancelAnimationFrame(reqId);
    };
  }, [isActive, endTime]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatStopwatchTime = (seconds: number) => {
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (h > 0) {
      return { text: `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`, hasHours: true };
    }
    return { text: `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`, hasHours: false };
  };

  const stopwatchClock = formatStopwatchTime(
    isStopwatchMode
      ? Math.floor(getStopwatchElapsedMs(stopwatch, swNow) / 1000)
      : isStopwatchResting
      ? displayTime
      : 0
  );
  const clockText = isStopwatchMode || isStopwatchResting ? stopwatchClock.text : formatTime(displayTime);
  const clockHasHours = (isStopwatchMode || isStopwatchResting) && stopwatchClock.hasHours;
  const statusLongText = isResting
    ? isStopwatchResting
      ? 'Resting...'
      : isRestOvertime
      ? 'Resting +'
      : isActive
      ? 'Resting...'
      : 'Ready to Rest'
    : isStopwatchMode
    ? stopwatchPaused
      ? 'Paused'
      : visuallyActive
      ? 'Exploring...'
      : 'Ready to Delve'
    : isActive
    ? 'Exploring...'
    : 'Ready to Delve';
  const statusShortText = isRestOvertime && !isStopwatchResting ? 'Rest +' : statusLongText.replace('...', '');
  const statusIcon = isResting ? 'coffee' : stopwatchPaused ? 'pause' : 'sword';

  const handleSelectRewardCard = (card: RewardCard) => {
    if (!activeRewardSession) return;
    if (onRewardSelect) {
      onRewardSelect(card, activeRewardSession.session.id);
    }
    if (card.type === 'item' && card.itemType !== 'death_defying_medal' && onInventoryAdd) {
      onInventoryAdd(card.id);
    }
    playSound('reward', 0.5, true);
    setActiveRewardSession(null);
  };

  const handleDeferRewardToChest = () => {
    if (!activeRewardSession) return;
    if (onDeferReward) {
      onDeferReward(activeRewardSession.session, activeRewardSession.choices);
    }
    playSound('click', 0.5, true);
    setActiveRewardSession(null);
  };

  const handleStartFocus = () => {
    setShowFocusPrompt(false);
    if (onStartFocus) {
      onStartFocus();
    } else {
      toggleTimer();
    }
  };

  const handleDismissFocusPrompt = () => {
    setShowFocusPrompt(false);
  };

  const xpReward = activeRewardSession?.session?.xpEarned || lastCompletionRewards?.rewards?.find((r: any) => r.type === 'xp')?.amount || pipVictorySummary?.xp || 0;
  const coinReward = activeRewardSession?.session?.coinsEarned || lastCompletionRewards?.rewards?.find((r: any) => r.type === 'coins')?.amount || pipVictorySummary?.coins || 0;

  return (
    <div ref={containerRef} className="pip-container flex flex-col items-center justify-start h-[100dvh] w-[100dvw] bg-slate-950 text-white font-sans overflow-hidden select-none relative">
      <style>{PIP_STYLE}</style>
      <AnimatePresence>
        {/* Victory Screen & Reward Selection Overlay */}
        {!isStopwatchTimer && activeRewardSession && !showFocusPrompt && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur-md text-center overflow-hidden"
          >
            {/* Mode 1: Standard Mode (height > 240px) */}
            <div className="pip-overlay-standard flex-col h-full w-full p-3 justify-between">
              {/* Header */}
              <div className="flex flex-col items-center space-y-1 shrink-0">
                <div className="flex items-center gap-1.5 text-amber-400">
                  <Trophy size={18} />
                  <span className="font-black text-xs uppercase tracking-widest text-white">
                    Victory!
                  </span>
                </div>
                <div className="flex items-center justify-center gap-2 text-[11px] font-black">
                  <span className="text-emerald-400 flex items-center gap-0.5 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                    <Zap size={11} /> +{xpReward} XP
                  </span>
                  <span className="text-amber-400 flex items-center gap-0.5 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    <Coins size={11} /> +{coinReward} Gold
                  </span>
                </div>
              </div>

              {/* 3 Selectable Reward Cards */}
              <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-y-auto my-1.5 scrollbar-hide">
                {activeRewardSession.choices.map((card) => {
                  const rarity = getRarityConfig(card.rarity);
                  return (
                    <button
                      key={card.id}
                      onClick={() => handleSelectRewardCard(card)}
                      className={cn(
                        "w-full text-left p-2 rounded-xl border transition-all flex flex-col gap-0.5 active:scale-95 shrink-0",
                        rarity.bg,
                        rarity.border
                      )}
                    >
                      <div className="flex items-start justify-between w-full gap-1">
                        <span className="text-xs font-bold text-white break-words text-left flex-1 min-w-0">{card.name}</span>
                        <span className={cn("text-[8px] font-black uppercase px-1 py-0.5 rounded shrink-0 whitespace-nowrap", rarity.badge)}>
                          {card.rarity}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-300 leading-tight whitespace-normal break-words text-left">{card.description}</p>
                    </button>
                  );
                })}
              </div>

              {/* Bottom Actions */}
              <button
                onClick={handleDeferRewardToChest}
                className="w-full py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg text-[10px] font-bold border border-slate-800 flex items-center justify-center gap-1 transition-all shrink-0 mt-0.5"
              >
                <Package size={12} />
                Save to Chest
              </button>
            </div>

            {/* Mode 2: Condensed Horizontal Mode (166px <= height <= 240px) */}
            <div className="pip-overlay-condensed flex-col h-full w-full p-2 justify-between">
              <div className="flex items-center justify-between px-1 shrink-0">
                <div className="flex items-center gap-1">
                  <Trophy size={14} className="text-amber-400" />
                  <span className="font-black text-[10px] text-white">Victory!</span>
                  <span className="text-emerald-400 text-[9px] font-bold">+{xpReward}XP</span>
                  <span className="text-amber-400 text-[9px] font-bold">+{coinReward}G</span>
                </div>
                <button
                  onClick={handleDeferRewardToChest}
                  className="px-2 py-0.5 bg-slate-900 text-slate-400 hover:text-white rounded text-[9px] font-bold border border-slate-800 flex items-center gap-1"
                  title="Save to Chest"
                >
                  <Package size={10} />
                  Chest
                </button>
              </div>

              <div className="flex items-stretch gap-1.5 h-full my-1 overflow-x-auto scrollbar-hide">
                {activeRewardSession.choices.map((card) => {
                  const rarity = getRarityConfig(card.rarity);
                  return (
                    <button
                      key={card.id}
                      onClick={() => handleSelectRewardCard(card)}
                      className={cn(
                        "flex-1 h-full min-w-[70px] p-1.5 rounded-lg border text-center flex flex-col justify-between items-center transition-all active:scale-95 overflow-y-auto scrollbar-hide",
                        rarity.bg,
                        rarity.border
                      )}
                    >
                      <span className={cn("text-[7px] font-black uppercase px-1 py-0.2 rounded shrink-0 whitespace-nowrap", rarity.badge)}>
                        {card.rarity}
                      </span>
                      <span className="text-[9px] font-bold text-white whitespace-normal break-words w-full my-0.5 leading-tight">{card.name}</span>
                      <p className="text-[8px] text-slate-300 whitespace-normal break-words w-full leading-tight">{card.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mode 3: Ultra-Minimalist Strip Mode (height <= 165px) */}
            <div className="pip-overlay-minimal flex-col h-full w-full p-1 justify-between">
              <div className="flex items-center justify-between px-1 h-4 shrink-0">
                <div className="flex items-center gap-1 text-[9px] font-black">
                  <Trophy size={10} className="text-amber-400" />
                  <span className="text-white">Victory!</span>
                  <span className="text-emerald-400">+{xpReward}XP</span>
                  <span className="text-amber-400">+{coinReward}G</span>
                </div>
                <button
                  onClick={handleDeferRewardToChest}
                  className="px-1.5 py-0.2 bg-slate-900 text-slate-400 hover:text-white rounded text-[8px] font-bold border border-slate-800 flex items-center gap-0.5"
                >
                  <Package size={8} /> Chest
                </button>
              </div>

              <div className="flex items-center gap-1 flex-1 mt-0.5">
                {activeRewardSession.choices.map((card) => {
                  const rarity = getRarityConfig(card.rarity);
                  return (
                    <button
                      key={card.id}
                      onClick={() => handleSelectRewardCard(card)}
                      className={cn(
                        "flex-1 h-full rounded border flex items-center justify-center gap-1 px-1 transition-all active:scale-95 overflow-hidden",
                        rarity.bg,
                        rarity.border
                      )}
                      title={`${card.name}: ${card.description}`}
                    >
                      <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", rarity.dot)} />
                      <span className="text-[9px] font-bold text-white whitespace-normal break-words line-clamp-1 leading-tight">{card.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {/* Transient Summary Overlay (when auto-skip/deferred without choices) */}
        {!isStopwatchTimer && showTransientSummary && !activeRewardSession && !showFocusPrompt && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur-md text-center overflow-hidden"
          >
            {/* Mode 1: Standard Mode (height > 240px) */}
            <div className="pip-overlay-standard flex-col h-full w-full p-3 items-center justify-center space-y-2">
              <div className="text-amber-400 mb-0.5">
                <Trophy size={22} />
              </div>
              <h4 className="font-black uppercase tracking-widest text-white text-xs">
                Victory!
              </h4>
              <div className="flex flex-col gap-1.5 w-full max-w-[150px]">
                <div className="flex items-center px-2.5 py-1.5 bg-emerald-500/10 rounded-lg border border-emerald-500/20 justify-center gap-1.5">
                  <Zap className="text-emerald-400 w-3.5 h-3.5" />
                  <span className="text-xs font-black text-white">+{xpReward} XP</span>
                </div>
                <div className="flex items-center px-2.5 py-1.5 bg-amber-500/10 rounded-lg border border-amber-500/20 justify-center gap-1.5">
                  <Coins className="text-amber-400 w-3.5 h-3.5" />
                  <span className="text-xs font-black text-white">+{coinReward} Gold</span>
                </div>
              </div>
              <p className="text-[9px] text-slate-500 italic pt-1">Rewards auto-saved</p>
            </div>

            {/* Mode 2: Condensed Horizontal Mode (166px <= height <= 240px) */}
            <div className="pip-overlay-condensed flex-row h-full w-full p-2.5 items-center justify-between">
              <div className="flex items-center gap-1.5 text-left">
                <div className="w-8 h-8 bg-amber-500/15 rounded-lg flex items-center justify-center text-amber-400 shrink-0 border border-amber-500/20">
                  <Trophy size={16} />
                </div>
                <div>
                  <h4 className="text-[11px] font-black text-white uppercase tracking-wider">
                    Victory!
                  </h4>
                  <p className="text-[8px] text-slate-400">Auto-saved</p>
                </div>
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 flex items-center gap-1">
                  <Zap size={10} /> +{xpReward} XP
                </span>
                <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 flex items-center gap-1">
                  <Coins size={10} /> +{coinReward} G
                </span>
              </div>
            </div>

            {/* Mode 3: Ultra-Minimalist Strip Mode (height <= 165px) */}
            <div className="pip-overlay-minimal flex-row h-full w-full px-2 py-1 items-center justify-between">
              <div className="flex items-center gap-1 shrink-0">
                <Trophy size={12} className="text-amber-400" />
                <span className="text-[10px] font-black text-white whitespace-nowrap">
                  Victory!
                </span>
              </div>
              <div className="flex items-center gap-1 overflow-hidden">
                <span className="text-[9px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 flex items-center gap-0.5 shrink-0">
                  <Zap size={9} /> +{xpReward}
                </span>
                <span className="text-[9px] font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 flex items-center gap-0.5 shrink-0">
                  <Coins size={9} /> +{coinReward}
                </span>
                <span className="text-[8px] text-slate-400 font-semibold px-1 py-0.5 bg-slate-900 rounded border border-slate-800 shrink-0">
                  Saved
                </span>
              </div>
            </div>
          </motion.div>
        )}

        {/* Rest Over Prompt Overlay */}
        {!isStopwatchTimer && showFocusPrompt && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            className="absolute inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur-md text-center overflow-hidden"
          >
            {/* Mode 1: Standard Mode (height > 240px) */}
            <div className="pip-overlay-standard flex-col h-full w-full p-4 items-center justify-center space-y-4">
              <div className="w-12 h-12 bg-indigo-500/20 rounded-full flex items-center justify-center text-emerald-400 shrink-0">
                <Coffee size={24} />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-black text-white uppercase tracking-wider">Rest Over!</h4>
                <p className="text-[10px] text-slate-400">Ready to start Focus?</p>
              </div>
              <div className="flex flex-col gap-2 w-full max-w-[180px]">
                <button
                  onClick={handleStartFocus}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black uppercase tracking-widest text-[10px] transition-all shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2"
                >
                  <Play size={12} fill="currentColor" />
                  Start Focus
                </button>
                <button
                  onClick={handleDismissFocusPrompt}
                  className="w-full py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg text-[9px] font-bold transition-all border border-slate-800"
                >
                  Maybe Later
                </button>
              </div>
            </div>

            {/* Mode 2: Condensed Horizontal Mode (166px <= height <= 240px) */}
            <div className="pip-overlay-condensed flex-row h-full w-full p-3 items-center justify-between">
              <div className="flex items-center gap-2 text-left">
                <div className="w-9 h-9 bg-emerald-500/20 rounded-xl flex items-center justify-center text-emerald-500 shrink-0">
                  <Coffee size={18} />
                </div>
                <div>
                  <h4 className="text-xs font-black text-white uppercase tracking-wider">Rest Over!</h4>
                  <p className="text-[9px] text-slate-400">Ready to delve?</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={handleStartFocus}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black uppercase tracking-widest text-[10px] transition-all shadow-lg shadow-indigo-500/20 flex items-center gap-1.5"
                >
                  <Play size={11} fill="currentColor" />
                  Start
                </button>
                <button
                  onClick={handleDismissFocusPrompt}
                  className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl text-[10px] border border-slate-800"
                  title="Later"
                >
                  Later
                </button>
              </div>
            </div>

            {/* Mode 3: Ultra-Minimalist Strip Mode (height <= 165px) */}
            <div className="pip-overlay-minimal flex-row h-full w-full px-2 py-0.5 items-center justify-between">
              <div className="flex items-center gap-1 overflow-hidden">
                <Coffee size={12} className="text-emerald-500 shrink-0" />
                <span className="text-[10px] font-black text-white truncate">Rest Over!</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={handleStartFocus}
                  className="px-2 py-0.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-[9px] font-bold flex items-center gap-1"
                >
                  <Play size={9} fill="currentColor" /> Start
                </button>
                <button
                  onClick={handleDismissFocusPrompt}
                  className="p-0.5 text-slate-500 hover:text-slate-300 text-[10px]"
                >
                  ✕
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dungeon Progress */}
      {currentDungeon && (
        <div className="w-full space-y-1 pip-dungeon-mb">
          <div className="flex justify-between items-center px-1">
            <div className="flex items-center gap-1.5 overflow-hidden">
              <div className="pip-icon text-indigo-400 shrink-0">
                <Sword />
              </div>
              <span className="pip-title font-black truncate tracking-tight">{currentDungeon.name}</span>
            </div>
            <span className="pip-stats font-black text-slate-500 tabular-nums shrink-0">
                {dungeonProgress?.isOpenEnded ? (
                  <>
                    <DurationText minutes={dungeonProgress.completedMinutes} /> focused
                  </>
                ) : (
                  <>
                    <DurationText minutes={dungeonProgress?.completedMinutes ?? 0} />
                    <span className="mx-1 opacity-55">/</span>
                    <DurationText minutes={dungeonProgress?.targetMinutes ?? 0} />
                  </>
                )}
            </span>
          </div>
          <div className="pip-bar w-full bg-slate-800/40 rounded-full overflow-hidden">
            <div 
              className={cn(
                "h-full rounded-full transition-all duration-500 ease-out",
                dungeonProgress?.isComplete
                  ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                  : isResting
                    ? "bg-emerald-500/80"
                    : "bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.4)]"
              )}
              style={{
                width: `${Math.min(100, Math.max(0, dungeonProgress?.percent ?? 0))}%`
              }}
            />
          </div>
        </div>
      )}

      {/* Countdown Module */}
      <div className="pip-countdown-container relative flex items-center w-full">
        <div className="flex flex-col items-center">
          <div 
            onClick={toggleTimer}
            className={cn(
              "pip-time font-black font-mono tracking-tighter tabular-nums text-white cursor-pointer transition-colors",
              clockHasHours && "has-hours"
            )}
            title={isStopwatchResting ? "Click to Start Task" : isRestOvertime ? "Click to Start Focus" : stopwatchPaused ? "Click to Resume" : visuallyActive ? "Click to Pause" : "Click to Start"}
          >
            {clockText}
          </div>
          
          <div className={cn(
              "pip-status font-bold uppercase tracking-widest flex items-center gap-1",
              isResting ? "text-emerald-500" : stopwatchPaused ? "text-slate-400" : "text-indigo-400"
            )}>
            <TimerStatusWave
              text={statusLongText}
              icon={statusIcon}
              isActive={visuallyActive || isRestOvertime || isStopwatchResting}
              iconClassName="pip-status-icon"
              longClassName="pip-status-long flex"
              shortText={statusShortText}
            />
          </div>
        </div>

        {/* Controls (Ultra-Minimalist Strip Mode - Center / Middle) */}
        <div className="pip-controls-minimal items-center justify-center shrink-0">
          <button
            onClick={toggleTimer}
            className={cn(
              "pip-play-btn-minimal w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer border active:scale-95 select-none",
              visuallyActive 
                ? (isResting 
                    ? "bg-slate-800 text-emerald-400 border-emerald-500/40 hover:bg-slate-700" 
                    : "bg-slate-800 text-indigo-400 border-indigo-500/40 hover:bg-slate-700") 
                : (isResting 
                    ? "bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500" 
                    : "bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500")
            )}
            title={isStopwatchResting ? "Start Task" : isRestOvertime ? "Start Focus" : visuallyActive ? "Pause" : stopwatchPaused ? "Resume" : "Start"}
          >
            {visuallyActive ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" className="ml-0.5" />}
          </button>
        </div>

        {/* Controls (Condensed Mode - Right Side) */}
        <div className="pip-controls-condensed flex-col gap-2 w-16">
          <div className="flex gap-2">
            <button
              onClick={resetTimer}
              className="p-1.5 w-full flex justify-center bg-slate-900 text-slate-400 hover:text-white rounded-lg border border-slate-800 transition-all cursor-pointer"
              title="Reset"
            >
              <RotateCcw size={14} />
            </button>
            <button
              onClick={skipSession}
              className="p-1.5 w-full flex justify-center bg-slate-900 text-slate-400 hover:text-white rounded-lg border border-slate-800 transition-all cursor-pointer"
              title={isStopwatchResting ? 'Finish Rest' : isRestOvertime ? 'Start Focus' : isStopwatchTimer ? 'Finish & Save' : 'Skip'}
              aria-label={isStopwatchResting ? 'Finish Rest' : isRestOvertime ? 'Start Focus' : isStopwatchTimer ? 'Finish Session' : 'Skip'}
            >
              {isStopwatchResting ? <Square size={14} fill="currentColor" /> : isRestOvertime ? <Play size={14} fill="currentColor" /> : isStopwatchTimer ? <Square size={14} fill="currentColor" /> : <SkipForward size={14} />}
            </button>
          </div>
          <button
            onClick={toggleTimer}
            className={cn(
              "h-8 w-full rounded-lg flex items-center justify-center transition-all cursor-pointer",
              visuallyActive 
                ? (isResting ? "bg-slate-900 text-emerald-500 border border-emerald-500/50" : "bg-slate-900 text-indigo-400 border border-indigo-500/50") 
                : (isResting ? "bg-emerald-600 hover:bg-emerald-500 text-white" : "bg-indigo-600 hover:bg-indigo-500 text-white")
            )}
            title={isStopwatchResting ? "Start Task" : isRestOvertime ? "Start Focus" : visuallyActive ? "Pause" : stopwatchPaused ? "Resume" : "Start"}
          >
            {visuallyActive ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
          </button>
        </div>

        {/* Ultra-Minimalist Mode Distractions / Rest Study Note (Right Side in Shortest Height) */}
        {isResting && isEditingMinimalNote && (
          <div className="pip-distractions-minimal absolute inset-0 z-20 w-full h-full bg-slate-900 border border-indigo-500/50 !px-2.5 !py-1 items-center gap-1.5">
            <PenLine size={12} className="text-indigo-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={studyNote}
              onChange={(e) => handleNoteChange(e.target.value)}
              onBlur={() => setIsEditingMinimalNote(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  e.currentTarget.blur();
                }
              }}
              placeholder="Write study note..."
              className="w-full bg-transparent text-white placeholder:text-slate-500 outline-none text-[11px] font-medium min-w-0"
            />
          </div>
        )}
        <div className="pip-distractions-minimal items-center gap-1.5 bg-slate-900/90 p-1.5 rounded-2xl border border-slate-800 shrink-0 select-none transition-all">
          {isResting ? (
            <button
              type="button"
              onClick={() => setIsEditingMinimalNote(true)}
              className="pip-note-btn-minimal px-2 bg-slate-800 hover:bg-slate-700/80 rounded-xl flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer touch-manipulation overflow-hidden"
              title="Click to write or edit study note"
            >
              <PenLine size={13} className="text-indigo-400 shrink-0" />
              <span className={cn(
                "text-[9.5px] truncate flex-1 text-left",
                studyNote.trim() ? "text-slate-200 font-medium" : "text-slate-400 italic pr-1"
              )}>
                {studyNote.trim() || "Note..."}
              </span>
            </button>
          ) : (
            <>
              <button 
                {...internalDistraction}
                className="pip-distract-btn w-8.5 h-8.5 bg-slate-800 rounded-xl flex items-center justify-center relative overflow-hidden transition-all select-none text-slate-300 hover:bg-indigo-500/20 hover:text-indigo-400 active:scale-95 cursor-pointer touch-manipulation"
                title="Internal Distraction (Hold 0.8s to decrease)"
              >
                <Brain size={17} className="text-indigo-400" />
                {distractions.internal > 0 && (
                  <span className="absolute bottom-0 right-0 px-1 min-w-[12px] h-[12px] flex items-center justify-center rounded-tl text-[8px] font-black leading-none bg-indigo-500 text-white-pure">
                    {distractions.internal}
                  </span>
                )}
              </button>
              <button 
                {...externalDistraction}
                className="pip-distract-btn w-8.5 h-8.5 bg-slate-800 rounded-xl flex items-center justify-center relative overflow-hidden transition-all select-none text-slate-300 hover:bg-amber-500/20 hover:text-amber-400 active:scale-95 cursor-pointer touch-manipulation"
                title="External Distraction (Hold 0.8s to decrease)"
              >
                <Wind size={17} className="text-amber-400" />
                {distractions.external > 0 && (
                  <span className="absolute bottom-0 right-0 px-1 min-w-[12px] h-[12px] flex items-center justify-center rounded-tl text-[8px] font-black leading-none bg-amber-500 text-white-pure">
                    {distractions.external}
                  </span>
                )}
              </button>
              <button 
                {...unavoidableDistraction}
                className="pip-distract-btn w-8.5 h-8.5 bg-slate-800 rounded-xl flex items-center justify-center relative overflow-hidden transition-all select-none text-slate-300 hover:bg-rose-500/20 hover:text-rose-400 active:scale-95 cursor-pointer touch-manipulation"
                title="Unavoidable Distraction (Hold 0.8s to decrease)"
              >
                <Zap size={17} className="text-rose-400" />
                {distractions.unavoidable > 0 && (
                  <span className="absolute bottom-0 right-0 px-1 min-w-[12px] h-[12px] flex items-center justify-center rounded-tl text-[8px] font-black leading-none bg-rose-500 text-white-pure">
                    {distractions.unavoidable}
                  </span>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Controls (Standard Mode - Middle) */}
      <div className="pip-controls-standard items-center space-x-6 mt-6 mb-1">
        <button
          onClick={resetTimer}
          className="p-3 bg-slate-900 text-slate-400 hover:text-white rounded-full border border-slate-800 transition-all cursor-pointer"
          title="Reset Timer"
        >
          <RotateCcw size={20} />
        </button>
        <button
          onClick={toggleTimer}
          className={cn(
            "w-16 h-16 rounded-full flex items-center justify-center transition-all shadow-2xl shrink-0 outline-none cursor-pointer",
            visuallyActive 
              ? (isResting ? "bg-slate-900 text-emerald-500 border-2 border-emerald-500" : "bg-slate-900 text-indigo-500 border-2 border-indigo-500") 
              : (isResting ? "bg-emerald-600 text-white hover:bg-emerald-500" : "bg-indigo-600 text-white hover:bg-indigo-500")
          )}
          title={isStopwatchResting ? "Start Task" : isRestOvertime ? "Start Focus" : visuallyActive ? "Pause" : stopwatchPaused ? "Resume" : "Start"}
          aria-label={isStopwatchResting ? "Start Task" : isRestOvertime ? "Start Focus" : visuallyActive ? "Pause" : stopwatchPaused ? "Resume" : "Start"}
        >
          {visuallyActive ? <Pause size={28} fill="currentColor" /> : <Play size={28} fill="currentColor" className="ml-1" />}
        </button>
        <button
          onClick={skipSession}
          className="p-3 bg-slate-900 text-slate-400 hover:text-white rounded-full border border-slate-800 transition-all cursor-pointer"
          title={isStopwatchResting ? 'Finish Rest' : isRestOvertime ? 'Start Focus' : isStopwatchTimer ? 'Finish & Save' : 'Skip Session'}
          aria-label={isStopwatchResting ? 'Finish Rest' : isRestOvertime ? 'Start Focus' : isStopwatchTimer ? 'Finish Session' : 'Skip Session'}
        >
          {isStopwatchResting ? <Square size={20} fill="currentColor" /> : isRestOvertime ? <Play size={20} fill="currentColor" /> : isStopwatchTimer ? <Square size={20} fill="currentColor" /> : <SkipForward size={20} />}
        </button>
      </div>

      {/* Distractions Module / Rest Study Note (Below Controls) */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="pip-distractions-standard flex flex-col items-center mt-3 gap-1.5 z-10 w-full select-none"
      >
        <div className="flex items-center justify-between w-full space-x-1 bg-slate-900/50 p-1 rounded-lg border border-slate-800 transition-all">
          {isResting ? (
            isEditingStandardNote ? (
              <div className="w-full py-1.5 px-2.5 bg-slate-800 rounded-md text-[10px] flex items-center gap-1.5 border border-indigo-500/50">
                <PenLine size={11} className="text-indigo-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={studyNote}
                  onChange={(e) => handleNoteChange(e.target.value)}
                  onBlur={() => setIsEditingStandardNote(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Write study note..."
                  className="w-full bg-transparent text-white placeholder:text-slate-500 outline-none text-[10px] font-medium min-w-0"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditingStandardNote(true)}
                className="w-full py-1.5 px-2.5 bg-slate-800 hover:bg-slate-800/90 border border-transparent hover:border-indigo-500/30 rounded-md text-[10px] transition-all flex items-center gap-1.5 cursor-pointer touch-manipulation overflow-hidden text-left"
                title="Click to write or edit study note"
              >
                <PenLine size={11} className="text-indigo-400 shrink-0" />
                <span className={cn(
                  "truncate flex-1",
                  studyNote.trim() ? "text-slate-200 font-medium" : "text-slate-500 italic pr-1"
                )}>
                  {studyNote.trim() || "Add study note..."}
                </span>
              </button>
            )
          ) : (
            <>
              <button 
                {...internalDistraction}
                className="flex-1 py-1.5 bg-slate-800 rounded-md text-[9px] transition-colors flex flex-col items-center justify-center gap-0.5 relative overflow-hidden select-none text-slate-300 hover:bg-indigo-500/20 hover:text-indigo-400 cursor-pointer touch-manipulation"
                title="Internal (Hold 0.8s to decrease)"
              >
                <div className="flex items-center gap-1">
                   <Brain size={12} />
                   <span className="font-bold">INT</span>
                </div>
                {distractions.internal > 0 && <span className="absolute bottom-0 right-0 px-0.5 min-w-[12px] h-[12px] flex items-center justify-center rounded-tl text-[7.5px] font-black leading-none bg-indigo-500 text-white-pure">{distractions.internal}</span>}
              </button>
              <button 
                {...externalDistraction}
                className="flex-1 py-1.5 bg-slate-800 rounded-md text-[9px] transition-colors flex flex-col items-center justify-center gap-0.5 relative overflow-hidden select-none text-slate-300 hover:bg-amber-500/20 hover:text-amber-400 cursor-pointer touch-manipulation"
                title="External (Hold 0.8s to decrease)"
              >
                <div className="flex items-center gap-1">
                   <Wind size={12} />
                   <span className="font-bold">EXT</span>
                </div>
                {distractions.external > 0 && <span className="absolute bottom-0 right-0 px-0.5 min-w-[12px] h-[12px] flex items-center justify-center rounded-tl text-[7.5px] font-black leading-none bg-amber-500 text-white-pure">{distractions.external}</span>}
              </button>
              <button 
                {...unavoidableDistraction}
                className="flex-1 py-1.5 bg-slate-800 rounded-md text-[9px] transition-colors flex flex-col items-center justify-center gap-0.5 relative overflow-hidden select-none text-slate-300 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer touch-manipulation"
                title="Unavoidable (Hold 0.8s to decrease)"
              >
                <div className="flex items-center gap-1">
                   <Zap size={12} />
                   <span className="font-bold">UNA</span>
                </div>
                {distractions.unavoidable > 0 && <span className="absolute bottom-0 right-0 px-0.5 min-w-[12px] h-[12px] flex items-center justify-center rounded-tl text-[7.5px] font-black leading-none bg-rose-500 text-white-pure">{distractions.unavoidable}</span>}
              </button>
            </>
          )}
        </div>
      </motion.div>

    </div>
  );
};

