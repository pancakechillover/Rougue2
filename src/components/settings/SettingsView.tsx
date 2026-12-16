import React from 'react';
import { motion } from 'motion/react';
import { Settings } from './Settings';
import { AppState } from '../../types';

interface SettingsViewProps {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  toggleRewardRedeemed: (id: string) => void;
  consumeInventoryItem: (id: string) => void;
  resetLootPool: () => void;
  addXP: (amount: number) => void;
  getNow: () => Date;
  activeSection: 'menu' | 'general' | 'timer' | 'rewards' | 'shop' | 'gacha' | 'dev' | 'levelRewards' | 'about' | 'level' | 'merchant' | 'cloud' | 'calculator' | 'sage' | 'vault';
  setActiveSection: (section: 'menu' | 'general' | 'timer' | 'rewards' | 'shop' | 'gacha' | 'dev' | 'levelRewards' | 'about' | 'level' | 'merchant' | 'cloud' | 'calculator' | 'sage' | 'vault') => void;
  onOpenAstralArchives?: () => void;
  triggerSyncCheck?: (forceModal?: boolean) => void;
  isSyncing?: boolean;
  hasUnsyncedChanges?: boolean;
  dungeons?: any[];
  majorDungeons?: any[];
  /** Used by the Developer panel's duplicate audit. */
  onDeleteSessions?: (sessionIds: string[]) => void;
  /** Used by the duplicate audit's "adjust times" option. */
  onAdjustSessions?: (updates: { sessionId: string; timestamp: string; startTime?: string; endTime?: string }[]) => void;
  /** Dev-only bulk clean-up: drops every coin reward attached to an expedition. */
  onClearExpeditionCoinRewards?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  setState,
  toggleRewardRedeemed,
  consumeInventoryItem,
  resetLootPool,
  addXP,
  getNow,
  activeSection,
  setActiveSection,
  onOpenAstralArchives,
  triggerSyncCheck,
  isSyncing,
  hasUnsyncedChanges,
  dungeons,
  majorDungeons,
  onDeleteSessions,
  onAdjustSessions,
  onClearExpeditionCoinRewards
}) => {
  return (
    <motion.div
      key="settings"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="w-full"
    >
      <Settings 
        state={state}
        setState={setState}
        toggleRewardRedeemed={toggleRewardRedeemed}
        consumeInventoryItem={consumeInventoryItem}
        rewardPool={state.rewardPool || []}
        shopItems={state.shopItems || []}
        gachaPools={state.gachaPools || []}
        onUpdateRewards={(pool: any) => setState(prev => ({ ...prev, rewardPool: pool }))}
        onUpdateShop={(items: any) => setState(prev => ({ ...prev, shopItems: items }))}
        onUpdateGacha={(pools: any) => setState(prev => ({ ...prev, gachaPools: pools }))}
        onResetRewards={resetLootPool}
        addXP={addXP}
        getNow={getNow}
        activeSection={activeSection}
        setActiveSection={setActiveSection}
        onOpenAstralArchives={onOpenAstralArchives}
        triggerSyncCheck={triggerSyncCheck}
        isSyncing={isSyncing}
        hasUnsyncedChanges={hasUnsyncedChanges}
        dungeons={dungeons}
        majorDungeons={majorDungeons}
        onDeleteSessions={onDeleteSessions}
        onAdjustSessions={onAdjustSessions}
        onClearExpeditionCoinRewards={onClearExpeditionCoinRewards}
      />
    </motion.div>
  );
};
