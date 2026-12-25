export interface SettingsSearchItem {
  id: string;
  tab: string;
  title: string;
  description: string;
  keywords: string[];
}

export const SETTINGS_SEARCH_INDEX: SettingsSearchItem[] = [
  // General Themes & Styling
  { id: 'setting-themes', tab: 'general', title: 'Themes', description: 'Appearance themes and colors', keywords: ['color', 'dark mode', 'light mode'] },
  { id: 'setting-auto-sync', tab: 'general', title: 'Auto Sync System', description: 'Switch Day/Night themes automatically', keywords: ['time', 'schedule theme', 'auto'] },
  { id: 'setting-timezone', tab: 'general', title: 'Timezone Selection', description: 'Configure timezone for daily reset', keywords: ['time zone', 'local system time', 'utc', 'region'] },
  
  // General Audio
  { id: 'setting-sound', tab: 'general', title: 'Sound Effects', description: 'Play sounds for actions like gacha and rewards', keywords: ['audio', 'music', 'volume'] },

  // General Time-Based Calculation (the block itself was removed in v1.0.0;
  // the only thing left to find is where the per-minute rates live)
  { id: 'setting-workstation', tab: 'general', title: 'Workstation Check-in', description: 'Configure workstation auto-cutoff limit and check-in locations', keywords: ['workstation', 'desk', 'check in', 'auto cutoff', 'locations', 'presence'] },
  { id: 'setting-open-ended', tab: 'general', title: 'Tasks Default to Open-Ended', description: 'Tasks default to tracking total time with no specific session limits', keywords: ['rooms', 'endless', 'open-ended', 'default'] },
  
  // General Heatmap
  
  // General End of the Day
  { id: 'setting-markdown', tab: 'general', title: 'Default Markdown', description: 'Enable Markdown in Daily Reflection by default', keywords: ['editor', 'text formatting'] },
  { id: 'setting-start-of-day', tab: 'general', title: 'Start of the Day Prompt', description: 'Sunrise animation and the Start of the Day screen on a new day', keywords: ['sunrise', 'morning', 'new day', 'startup', 'prompt'] },
  { id: 'setting-moods', tab: 'general', title: 'Mood Configuration', description: 'Selected moods available in daily summary', keywords: ['emoji', 'emotion', 'feeling'] },
  { id: 'setting-daily-goal', tab: 'general', title: 'Daily Progress Goal', description: 'Daily focus target, measured in minutes', keywords: ['target', 'minutes', 'goal', 'objective', 'daily'] },
  
  // General Push Notifications
  { id: 'setting-push', tab: 'general', title: 'Push Notifications', description: 'Receive browser notifications for events', keywords: ['alerts', 'mobile push', 'service worker'] },
  
  // Data Management
  { id: 'setting-data-management', tab: 'cloud', title: 'Data Management', description: 'Export backup, import JSON file, reset local data', keywords: ['download data', 'upload data', 'wipe data', 'clear storage', 'reset'] },

  // Log
  { id: 'setting-vault', tab: 'vault', title: 'Reward Log', description: 'Rewards, inventory, and the economy log', keywords: ['vault', 'reward log', 'rewards', 'inventory', 'economy log', 'treasures', 'redeem', 'gold', 'xp'] },

  // Timer Settings
  { id: 'setting-banner', tab: 'timer', title: 'Compact Timer Banner', description: 'Display a minimalist floating countdown banner globally', keywords: ['floating timer', 'minimal', 'overlay', 'global'] },
  { id: 'setting-explore-header-timer', tab: 'timer', title: 'Explore Header Timer', description: 'Show the global timer bar in the top header while on the Explore page', keywords: ['explore', 'header', 'top bar', 'timer bar', 'toggle'] },
  { id: 'setting-manual-start', tab: 'timer', title: 'Manual Focus Start', description: 'Require explicit button click to begin next focus', keywords: ['auto start', 'continuous', 'pause', 'wait'] },
  { id: 'setting-auto-pause-limit', tab: 'timer', title: 'Auto-Pause Safety Limit', description: 'Automatically pause a forgotten timer after a custom duration and offer trim recovery', keywords: ['auto pause', 'forgot', 'safety limit', 'overtime', 'trim', 'reminder', 'max duration', 'long timer'] },
  { id: 'setting-skip-victory', tab: 'timer', title: 'Skip Victory Screen', description: 'Bypass the victory screen after focus finishes', keywords: ['auto resume', 'finish', 'end screen'] },
  { id: 'setting-timer-startup', tab: 'timer', title: 'Timer Startup Behavior', description: 'Automate window and display mode when the timer starts', keywords: ['pip', 'fullscreen', 'auto window', 'startup', 'desktop'] },
  { id: 'setting-session-reward', tab: 'timer', title: 'Session Reward Settings', description: 'XP and Gold per focused minute, fixed or random', keywords: ['xp per minute', 'gold per minute', 'coin rate', 'xp rate', 'payout', 'reward settings', 'random'] },
  { id: 'setting-chest-interval', tab: 'timer', title: 'Reward Chest Interval', description: 'How many focused minutes buy one reward chest', keywords: ['chest', 'chests per session', 'chest frequency', 'loot', 'draw', 'interval'] },

  // Level Rewards
  { id: 'setting-milestones', tab: 'level', title: 'Milestone List', description: 'Customize level-up bonuses, gold, and talent scrolls', keywords: ['levels', 'rewards', 'experience', 'xp requirement'] },

  // Merchant & Gacha
  { id: 'setting-shop', tab: 'merchant', title: 'Merchant Shop Shelves', description: 'Edit merchant shop listing shelves and prices', keywords: ['items', 'buy', 'merchant', 'inventory'] },
  { id: 'setting-gacha', tab: 'merchant', title: 'Gacha Summon Pools', description: 'Summon pool draw rates and items', keywords: ['loot boxes', 'drop rate', 'summon', 'probability', 'chest'] },

  // Balance Calculator
  { id: 'setting-calculator', tab: 'calculator', title: 'Economy Simulation Calculator', description: 'Mathematical simulations for expected economy drops', keywords: ['expected value', 'gold expected', 'xp', 'simulation', 'math'] },

  // Sage AI
  { id: 'setting-sage', tab: 'sage', title: 'Sage AI Assistant', description: 'Configure Sage personality modes and API integration', keywords: ['assistant', 'prompt', 'gemini ai', 'openai', 'claude', 'personality'] },

  // Data Management & Cloud Sync
  { id: 'setting-sync-status', tab: 'cloud', title: 'Cloud Sync Status', description: 'Sync game progression to Scholar Passport Cloud', keywords: ['backup', 'save data', 'cross device', 'account', 'passport', 'login'] },
  { id: 'setting-webdav', tab: 'cloud', title: 'WebDAV Integration', description: 'Sync via personal WebDAV server', keywords: ['owncloud', 'nextcloud', 'custom host'] },

  // Developer Panel
  { id: 'setting-dev', tab: 'dev', title: 'Developer Control', description: 'Access developer console commands and hard overrides', keywords: ['cheats', 'testing', 'override', 'debug'] },
  { id: 'setting-rewards', tab: 'timer', title: 'Reward Pool Management', description: 'Configure random rewards from chests and focus sessions', keywords: ['drop pool', 'items', 'copper bag', 'energy drink', 'rates'] }
];
