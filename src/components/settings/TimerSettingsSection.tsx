import { RewardCard } from '../../types';
import { INITIAL_REWARD_POOL } from '../../constants';
import { Sparkles, Timer as TimerIcon, Package, Gift, Target, Sword, Eye, History, PictureInPicture, Maximize, Smartphone, Monitor, MinusCircle, Play, PanelTop, ShieldAlert, Bell } from 'lucide-react';
import { cn } from '../../lib/utils';
import { DEFAULT_CHEST_INTERVAL_MINUTES, MIN_CHEST_INTERVAL_MINUTES, getChestDrawCount } from '../../lib/rewardLogic';
import {
  DEFAULT_LONG_TIMER_AUTO_PAUSE_MINUTES,
  MAX_LONG_TIMER_AUTO_PAUSE_MINUTES,
  MIN_LONG_TIMER_AUTO_PAUSE_MINUTES,
} from '../../lib/timerMath';
import { SpinnerInput } from '../common/SpinnerInput';

// Helper to convert VAPID key


import { RewardSettings } from './RewardSettings';

export const TimerSettingsSection = ({ 
  state, 
  setState,
  _rewardPool: __rewardPool,
  _onUpdateRewards: __onUpdateRewards,
  onResetRewards
}: { 
  state: any, 
  setState: (fn: (prev: any) => any) => void,
  _rewardPool: RewardCard[],
  _onUpdateRewards: (p: RewardCard[]) => void,
  onResetRewards?: () => void
}) => {
  const chestInterval = state.rewardChestIntervalMinutes || DEFAULT_CHEST_INTERVAL_MINUTES;
  const chestsPer90 = getChestDrawCount(90, chestInterval);
  const autoPauseMinutes =
    state.longTimerAutoPauseMinutes === undefined
      ? DEFAULT_LONG_TIMER_AUTO_PAUSE_MINUTES
      : state.longTimerAutoPauseMinutes;
  const autoPauseEnabled = autoPauseMinutes > 0;
  const checkInAlertEnabled = state.longTimerCheckInAlert !== false;

  return (
    <div className="space-y-10">

      {/* Target Timer Settings */}
      <div className="space-y-6 border-slate-800">
        <div className="flex items-center gap-2.5 text-indigo-400 mb-6 pb-2">
          <Eye size={20} />
          <h4 className="text-lg font-bold uppercase tracking-widest pr-1">UI Features</h4>
        </div>

        <div className="flex flex-col gap-4 p-4 bg-slate-900/50 rounded-2xl border border-slate-800">
          <div id="setting-banner" className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-xl", state.timerBannerCompactMode ? "bg-indigo-500/10 text-indigo-400" : "bg-slate-800 text-slate-500")}>
                <TimerIcon size={20} />
              </div>
              <div>
                <div className="font-bold text-white">Compact Timer Banner</div>
                <div className="text-xs text-slate-500">Only show Fullscreen/PiP (hide quick navigation shortcuts)</div>
              </div>
            </div>
            <button
              onClick={() => setState(prev => ({ ...prev, timerBannerCompactMode: !prev.timerBannerCompactMode }))}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                state.timerBannerCompactMode ? "bg-indigo-500" : "bg-slate-700"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                  state.timerBannerCompactMode ? "translate-x-6" : "translate-x-1"
                )}
              />
            </button>
          </div>
          
          {!state.timerBannerCompactMode && (
            <div className="pt-4 border-t border-slate-800/50">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest pl-2 mb-3 block">Visible Shortcuts</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'dungeons', name: 'Dungeons', icon: Sword },
                  { id: 'recent', name: 'Recent Sessions', icon: History },
                  { id: 'vault', name: 'Vault', icon: Package }
                ].map(shortcut => {
                  const isVisible = !(state.timerBannerShortcuts) || state.timerBannerShortcuts.includes(shortcut.id);
                  return (
                    <button
                      key={shortcut.id}
                      onClick={() => {
                        setState(prev => {
                          const current = prev.timerBannerShortcuts || ['dungeons', 'recent', 'vault'];
                          if (current.includes(shortcut.id)) {
                            return { ...prev, timerBannerShortcuts: current.filter(id => id !== shortcut.id) };
                          } else {
                            return { ...prev, timerBannerShortcuts: [...current, shortcut.id] };
                          }
                        });
                      }}
                      className={cn(
                        "flex items-center gap-2 p-2 px-3 rounded-lg border transition-all text-sm font-medium",
                        isVisible
                          ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-400"
                          : "bg-slate-900 border-slate-800 text-slate-500 hover:border-slate-700"
                      )}
                    >
                      <shortcut.icon size={14} className={isVisible ? "text-indigo-400" : "text-slate-600"} />
                      {shortcut.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div id="setting-explore-header-timer" className="flex items-center justify-between pt-4 border-t border-slate-800/50">
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-xl", state.exploreHeaderTimerEnabled !== false ? "bg-indigo-500/10 text-indigo-400" : "bg-slate-800 text-slate-500")}>
                <PanelTop size={20} />
              </div>
              <div>
                <div className="font-bold text-white">Explore Header Timer</div>
                <div className="text-xs text-slate-500">Show the global timer bar on the left of the top header while on the Explore page</div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.exploreHeaderTimerEnabled !== false}
              aria-label="Explore Header Timer"
              onClick={() => setState(prev => ({ ...prev, exploreHeaderTimerEnabled: prev.exploreHeaderTimerEnabled === false ? true : false }))}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                state.exploreHeaderTimerEnabled !== false ? "bg-indigo-500" : "bg-slate-700"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                  state.exploreHeaderTimerEnabled !== false ? "translate-x-6" : "translate-x-1"
                )}
              />
            </button>
          </div>

          <div id="setting-manual-start" className="flex items-center justify-between pt-4 border-t border-slate-800/50">
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-xl", state.requireFocusConfirmation ? "bg-amber-500/10 text-amber-500" : "bg-slate-800 text-slate-500")}>
                <Target size={20} />
              </div>
              <div>
                <div className="font-bold text-white">Manual Focus Start</div>
                <div className="text-xs text-slate-500 italic px-0.5 whitespace-normal leading-relaxed">
                  Show "Start Focus" prompt after rest ends in Loop mode
                </div>
              </div>
            </div>
            <button
              onClick={() => setState(prev => ({ ...prev, requireFocusConfirmation: !prev.requireFocusConfirmation }))}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                state.requireFocusConfirmation ? "bg-amber-500" : "bg-slate-700"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                  state.requireFocusConfirmation ? "translate-x-6" : "translate-x-1"
                )}
              />
            </button>
          </div>
        </div>

        {/* Auto-Pause Safety Limit */}
        <div id="setting-auto-pause-limit" className="flex flex-col gap-4 p-4 bg-slate-900/50 rounded-2xl border border-slate-800 mt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className={cn("p-2 rounded-xl shrink-0", autoPauseEnabled ? "bg-amber-500/10 text-amber-500" : "bg-slate-800 text-slate-500")}>
                <ShieldAlert size={20} />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-slate-100">Auto-Pause Safety Limit</div>
                <div className="text-xs text-slate-500">
                  Automatically pause a forgotten timer after continuous focus and open the trim recovery prompt
                </div>
              </div>
            </div>
            {autoPauseEnabled && (
              <div className="flex items-center gap-1.5 shrink-0">
                <SpinnerInput
                  value={autoPauseMinutes}
                  min={MIN_LONG_TIMER_AUTO_PAUSE_MINUTES}
                  max={MAX_LONG_TIMER_AUTO_PAUSE_MINUTES}
                  step={15}
                  onChange={(val) =>
                    setState((prev) => ({
                      ...prev,
                      longTimerAutoPauseMinutes: Math.min(
                        MAX_LONG_TIMER_AUTO_PAUSE_MINUTES,
                        Math.max(
                          MIN_LONG_TIMER_AUTO_PAUSE_MINUTES,
                          Math.round(Number(val) || DEFAULT_LONG_TIMER_AUTO_PAUSE_MINUTES)
                        )
                      ),
                    }))
                  }
                  className="w-20"
                />
                <span className="text-xs font-bold text-slate-500">min</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pt-3 border-t border-slate-800/50">
            {[
              { value: 60, label: '60m' },
              { value: 90, label: '90m' },
              { value: 120, label: '2h' },
              { value: 180, label: '3h' },
              { value: 240, label: '4h' },
              { value: 0, label: 'Off' },
            ].map((preset) => {
              const selected = autoPauseMinutes === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() =>
                    setState((prev) => ({ ...prev, longTimerAutoPauseMinutes: preset.value }))
                  }
                  className={cn(
                    "h-8 rounded-lg border text-xs font-semibold transition-colors cursor-pointer",
                    selected
                      ? "bg-indigo-600 border-indigo-500 text-white shadow-xs"
                      : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-100 hover:border-slate-700"
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {autoPauseEnabled && (
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-800/50">
              <div className="flex items-center gap-2.5 min-w-0">
                <Bell
                  size={15}
                  className={cn("shrink-0", checkInAlertEnabled ? "text-amber-500" : "text-slate-500")}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-100">Pre-Pause Reminder & Alert</div>
                  <div className="text-[11px] text-slate-500">
                    Chime and notify 10 minutes before auto-pause (when limit ≥ 30m) and when auto-pause triggers
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checkInAlertEnabled}
                aria-label="Pre-Pause Reminder and Alert"
                onClick={() =>
                  setState((prev) => ({
                    ...prev,
                    longTimerCheckInAlert: prev.longTimerCheckInAlert === false ? true : false,
                  }))
                }
                className={cn(
                  "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer",
                  checkInAlertEnabled ? "bg-indigo-500" : "bg-slate-700"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                    checkInAlertEnabled ? "translate-x-6" : "translate-x-1"
                  )}
                />
              </button>
            </div>
          )}
        </div>

        <div id="setting-skip-victory" className="flex flex-col gap-4 p-4 bg-slate-900/50 rounded-2xl border border-slate-800 mt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-xl", state.timerSkipVictoryMode && state.timerSkipVictoryMode !== 'none' ? "bg-amber-500/10 text-amber-400" : "bg-slate-800 text-slate-500")}>
                <Sparkles size={20} />
              </div>
              <div>
                <div className="font-bold text-white">Skip Victory Screen</div>
                <div className="text-xs text-slate-500">Automatically handle rewards when a session finishes</div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 border-t border-slate-800/50 pt-4">
            <button
              onClick={() => setState(prev => ({ ...prev, timerSkipVictoryMode: 'none' }))}
              className={cn("px-2 py-2 rounded-xl border text-sm font-medium transition-all text-center flex flex-col items-center justify-center gap-1", (!state.timerSkipVictoryMode || state.timerSkipVictoryMode === 'none') ? "bg-indigo-600/20 border-indigo-500/30 text-indigo-400" : "bg-slate-800/50 border-slate-700/50 text-slate-400 hover:bg-slate-800")}
            >
              <span>Show Screen</span>
              <span className="text-[10px] font-normal opacity-80">Default behavior</span>
            </button>
            <button
              onClick={() => setState(prev => ({ ...prev, timerSkipVictoryMode: 'defer_to_chest' }))}
              className={cn("px-2 py-2 rounded-xl border text-sm font-medium transition-all text-center flex flex-col items-center justify-center gap-1", state.timerSkipVictoryMode === 'defer_to_chest' ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-400" : "bg-slate-800/50 border-slate-700/50 text-slate-400 hover:bg-slate-800")}
            >
              <span>Defer to Chest</span>
              <span className="text-[10px] font-normal opacity-80">Store for later</span>
            </button>
            <button
              onClick={() => setState(prev => ({ ...prev, timerSkipVictoryMode: 'auto_pick_highest' }))}
              className={cn("px-2 py-2 rounded-xl border text-sm font-medium transition-all text-center flex flex-col items-center justify-center gap-1", state.timerSkipVictoryMode === 'auto_pick_highest' ? "bg-amber-500/20 border-amber-500/30 text-amber-400" : "bg-slate-800/50 border-slate-700/50 text-slate-400 hover:bg-slate-800")}
            >
              <span>Auto-Pick</span>
              <span className="text-[10px] font-normal opacity-80">Takes highest rarity</span>
            </button>
            <button
              onClick={() => setState(prev => ({ ...prev, timerSkipVictoryMode: 'skip_rewards' }))}
              className={cn("px-2 py-2 rounded-xl border text-sm font-medium transition-all text-center flex flex-col items-center justify-center gap-1", state.timerSkipVictoryMode === 'skip_rewards' ? "bg-rose-500/20 border-rose-500/30 text-rose-400" : "bg-slate-800/50 border-slate-700/50 text-slate-400 hover:bg-slate-800")}
            >
              <span>Skip Rewards</span>
              <span className="text-[10px] font-normal opacity-80">Discard drawn</span>
            </button>
          </div>
        </div>

        {/* Timer Startup Behavior */}
        <div id="setting-timer-startup" className="flex flex-col gap-4 p-4 bg-slate-900/50 rounded-2xl border border-slate-800 mt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400">
                <Play size={20} />
              </div>
              <div>
                <div className="font-bold text-white">Timer Startup Behavior</div>
                <div className="text-xs text-slate-500">Automate window and display mode when the timer starts</div>
              </div>
            </div>
          </div>

          {/* Desktop Startup Action */}
          <div className="pt-4 border-t border-slate-800/50 space-y-3">
            <div className="flex items-center gap-2">
              <Monitor size={15} className="text-indigo-400" />
              <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Desktop / PC Startup Action</label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                onClick={() => setState(prev => ({ ...prev, timerDesktopAutoAction: 'pip' }))}
                className={cn(
                  "p-3 rounded-xl border text-sm font-medium transition-all text-left flex flex-col gap-1",
                  (!state.timerDesktopAutoAction || state.timerDesktopAutoAction === 'pip')
                    ? "bg-indigo-600/20 border-indigo-500/30 text-indigo-300 shadow-sm"
                    : "bg-slate-800/50 border-slate-700/50 text-slate-400 hover:bg-slate-800"
                )}
              >
                <div className="flex items-center gap-2 font-bold">
                  <PictureInPicture size={14} className={(!state.timerDesktopAutoAction || state.timerDesktopAutoAction === 'pip') ? "text-indigo-400" : "text-slate-500"} />
                  <span>Auto PiP</span>
                </div>
                <span className="text-[11px] font-normal opacity-75">Floating mini window (Default)</span>
              </button>

              <button
                onClick={() => setState(prev => ({ ...prev, timerDesktopAutoAction: 'fullscreen' }))}
                className={cn(
                  "p-3 rounded-xl border text-sm font-medium transition-all text-left flex flex-col gap-1",
                  state.timerDesktopAutoAction === 'fullscreen'
                    ? "bg-indigo-600/20 border-indigo-500/30 text-indigo-300 shadow-sm"
                    : "bg-slate-800/50 border-slate-700/50 text-slate-400 hover:bg-slate-800"
                )}
              >
                <div className="flex items-center gap-2 font-bold">
                  <Maximize size={14} className={state.timerDesktopAutoAction === 'fullscreen' ? "text-indigo-400" : "text-slate-500"} />
                  <span>Auto Fullscreen</span>
                </div>
                <span className="text-[11px] font-normal opacity-75">Expand to full screen</span>
              </button>

              <button
                onClick={() => setState(prev => ({ ...prev, timerDesktopAutoAction: 'none' }))}
                className={cn(
                  "p-3 rounded-xl border text-sm font-medium transition-all text-left flex flex-col gap-1",
                  state.timerDesktopAutoAction === 'none'
                    ? "bg-indigo-600/20 border-indigo-500/30 text-indigo-300 shadow-sm"
                    : "bg-slate-800/50 border-slate-700/50 text-slate-400 hover:bg-slate-800"
                )}
              >
                <div className="flex items-center gap-2 font-bold">
                  <MinusCircle size={14} className={state.timerDesktopAutoAction === 'none' ? "text-indigo-400" : "text-slate-500"} />
                  <span>None</span>
                </div>
                <span className="text-[11px] font-normal opacity-75">Remain in standard view</span>
              </button>
            </div>
          </div>

          {/* Mobile Startup Action */}
          <div className="pt-4 border-t border-slate-800/50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-xl", state.timerMobileAutoFullscreen !== false ? "bg-indigo-500/10 text-indigo-400" : "bg-slate-800 text-slate-500")}>
                <Smartphone size={20} />
              </div>
              <div>
                <div className="font-bold text-white">Mobile Auto Fullscreen</div>
                <div className="text-xs text-slate-500">Automatically enter fullscreen mode when starting the timer on mobile</div>
              </div>
            </div>
            <button
              onClick={() => setState(prev => ({ ...prev, timerMobileAutoFullscreen: prev.timerMobileAutoFullscreen === false ? true : false }))}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                state.timerMobileAutoFullscreen !== false ? "bg-indigo-500" : "bg-slate-700"
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                  state.timerMobileAutoFullscreen !== false ? "translate-x-6" : "translate-x-1"
                )}
              />
            </button>
          </div>
        </div>
      </div>

      <div id="setting-session-reward" className="space-y-6 pt-6 border-t border-slate-800">
        <div className="flex items-center gap-2.5 text-amber-400 mb-6 pb-2">
          <Gift size={20} />
          <h4 className="text-lg font-bold uppercase tracking-widest pr-1">Session Reward Settings</h4>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* XP SETTINGS */}
          <div className="space-y-4 p-4 bg-slate-900/50 rounded-2xl border border-slate-800">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase">XP per Focused Minute</label>
              <div className="flex p-1 bg-slate-800 rounded-xl">
                <button
                  onClick={() => setState(prev => ({ ...prev, xpPerMinuteMode: 'fixed' }))}
                  className={cn("flex-1 py-1.5 rounded-lg text-xs font-bold transition-all", state.xpPerMinuteMode !== 'random' ? "bg-indigo-600 text-white" : "text-slate-500")}
                >
                  Fixed
                </button>
                <button
                  onClick={() => setState(prev => ({ ...prev, xpPerMinuteMode: 'random' }))}
                  className={cn("flex-1 py-1.5 rounded-lg text-xs font-bold transition-all", state.xpPerMinuteMode === 'random' ? "bg-indigo-600 text-white" : "text-slate-500")}
                >
                  Random
                </button>
              </div>
            </div>
            {state.xpPerMinuteMode !== 'random' ? (
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase">XP per Minute</label>
                <SpinnerInput
                  value={state.xpPerMinute ?? 1}
                  min={0}
                  step={1}
                  onChange={(val) => setState(prev => ({ ...prev, xpPerMinute: Math.max(0, Math.round(Number(val) || 0)) }))}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase">XP per Minute (Min - Max)</label>
                <div className="flex gap-2">
                  <SpinnerInput
                    value={state.xpPerMinuteMin ?? 1}
                    min={0}
                    step={1}
                    onChange={(val) => setState(prev => ({ ...prev, xpPerMinuteMin: Math.max(0, Math.round(Number(val) || 0)) }))}
                    placeholder="Min"
                  />
                  <span className="text-slate-500 flex items-center">-</span>
                  <SpinnerInput
                    value={state.xpPerMinuteMax ?? 3}
                    min={0}
                    step={1}
                    onChange={(val) => setState(prev => ({ ...prev, xpPerMinuteMax: Math.max(0, Math.round(Number(val) || 0)) }))}
                    placeholder="Max"
                  />
                </div>
              </div>
            )}
            <p className="text-[11px] text-slate-500 italic pr-1">Applies to focused minutes only. Rest minutes never earn XP.</p>
          </div>

          {/* GOLD SETTINGS */}
          <div className="space-y-4 p-4 bg-slate-900/50 rounded-2xl border border-slate-800">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase">Gold per Focused Minute</label>
              <div className="flex p-1 bg-slate-800 rounded-xl">
                <button
                  onClick={() => setState(prev => ({ ...prev, coinPerMinuteMode: 'fixed' }))}
                  className={cn("flex-1 py-1.5 rounded-lg text-xs font-bold transition-all", state.coinPerMinuteMode !== 'random' ? "bg-amber-600 text-white" : "text-slate-500")}
                >
                  Fixed
                </button>
                <button
                  onClick={() => setState(prev => ({ ...prev, coinPerMinuteMode: 'random' }))}
                  className={cn("flex-1 py-1.5 rounded-lg text-xs font-bold transition-all", state.coinPerMinuteMode === 'random' ? "bg-amber-600 text-white" : "text-slate-500")}
                >
                  Random
                </button>
              </div>
            </div>
            {state.coinPerMinuteMode !== 'random' ? (
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase">Gold per Minute</label>
                <SpinnerInput
                  value={state.coinsPerFocusMinute ?? 1}
                  min={0}
                  step={1}
                  onChange={(val) => setState(prev => ({ ...prev, coinsPerFocusMinute: Math.max(0, Math.round(Number(val) || 0)) }))}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase">Gold per Minute (Min - Max)</label>
                <div className="flex gap-2">
                  <SpinnerInput
                    value={state.coinPerMinuteMin ?? 1}
                    min={0}
                    step={1}
                    onChange={(val) => setState(prev => ({ ...prev, coinPerMinuteMin: Math.max(0, Math.round(Number(val) || 0)) }))}
                    placeholder="Min"
                  />
                  <span className="text-slate-500 flex items-center">-</span>
                  <SpinnerInput
                    value={state.coinPerMinuteMax ?? 3}
                    min={0}
                    step={1}
                    onChange={(val) => setState(prev => ({ ...prev, coinPerMinuteMax: Math.max(0, Math.round(Number(val) || 0)) }))}
                    placeholder="Max"
                  />
                </div>
              </div>
            )}
            <p className="text-[11px] text-slate-500 italic pr-1">Rest minutes never earn gold, and no multiplier applies.</p>
          </div>
        </div>

        {/* Reward chest pace */}
        <div id="setting-chest-interval" className="p-4 bg-slate-900/50 rounded-2xl border border-slate-800 flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <label className="text-xs font-bold text-slate-500 uppercase">Reward Chest Interval</label>
            <p className="text-[11px] text-slate-500 italic pr-1">
              One chest per {chestInterval} focused minutes. A 90-minute session opens {chestsPer90} chest{chestsPer90 === 1 ? '' : 's'}.
              Gold and XP stay per-minute either way — this only changes how often you get to choose a card.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 pt-0.5">
            <SpinnerInput
              value={chestInterval}
              min={MIN_CHEST_INTERVAL_MINUTES}
              max={240}
              step={5}
              onChange={(val) => setState(prev => ({
                ...prev,
                rewardChestIntervalMinutes: Math.min(240, Math.max(MIN_CHEST_INTERVAL_MINUTES, Math.round(Number(val) || DEFAULT_CHEST_INTERVAL_MINUTES)))
              }))}
              className="w-20"
            />
            <span className="text-xs font-bold text-slate-500">min</span>
          </div>
        </div>
      </div>

      {/* Rewards Management Section */}
      <div className="space-y-6 pt-10 border-t border-slate-800">
        <RewardSettings 
          pool={state.rewardPool} 
          appState={state} 
          onUpdate={(newPool) => setState((prev: any) => ({ 
            ...prev, 
            rewardPool: newPool, // Keep backward compatibility
            customRewardPool: prev.rewardPoolMode === 'free' ? newPool : prev.customRewardPool 
          }))} 
          onReset={onResetRewards} 
          onModeChange={(mode) => setState((prev: any) => {
            if (mode === 'fixed') {
              const mergedFixedPool = INITIAL_REWARD_POOL.map(initialItem => {
                if (initialItem.type === 'text') {
                  const existing = prev.rewardPool.find((c: any) => c.id === initialItem.id);
                  if (existing) {
                    return { ...existing, type: 'text', weight: initialItem.weight, rarity: initialItem.rarity };
                  }
                }
                return initialItem;
              });
              return { ...prev, rewardPoolMode: 'fixed', customRewardPool: prev.rewardPoolMode === 'free' ? prev.rewardPool : prev.customRewardPool, rewardPool: mergedFixedPool };
            } else {
              return { ...prev, rewardPoolMode: 'free', rewardPool: prev.customRewardPool || prev.rewardPool };
            }
          })}
        />
      </div>
    </div>
  );
};

