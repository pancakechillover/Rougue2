import React from 'react';
import { motion } from 'motion/react';
import { RewardHistory } from '../modals/RewardHistory';
import { AppState } from '../../types';
import { playSound } from '../../lib/sound';

interface VaultViewProps {
  state: AppState;
  toggleRewardRedeemed: (id: string) => void;
  consumeInventoryItem: (id: string) => void;
  embedded?: boolean;
}

export const VaultView: React.FC<VaultViewProps> = ({ state, toggleRewardRedeemed, consumeInventoryItem, embedded = false }) => {
  return (
    <motion.div
      key="vault"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className={embedded ? 'w-full' : 'w-full p-4 sm:p-6 lg:p-8'}
    >
      <RewardHistory 
        history={state.rewardHistory} 
        transactionHistory={state.transactionHistory || []}
        appState={state}
        embedded={embedded}
        onToggleRedeemed={(id) => {
          toggleRewardRedeemed(id);
          playSound('redeem', state.soundVolume, state.soundEnabled);
        }}
        consumeInventoryItem={(id) => {
          consumeInventoryItem(id);
          playSound('reward', state.soundVolume, state.soundEnabled);
        }}
      />
    </motion.div>
  );
};
