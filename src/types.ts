export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

export interface RewardCard {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  type: 'coins' | 'xp' | 'item' | 'text';
  amount?: number;
  itemType?: 'double_xp' | 'death_defying_medal' | 'xp_bonus_percent';
  icon?: string;
  weight: number;
  limitCount?: number; // Max occurrences in the period
  limitPeriodDays?: number; // Period in days
  claimHistory?: string[]; // Timestamps of claims
}

export interface DungeonReward {
  type: 'talentPoint' | 'coins' | 'item' | 'text' | 'xp';
  amount: number;
  itemName?: string;
  rewardText?: string;
  itemType?: 'double_xp' | 'death_defying_medal' | 'xp_bonus_percent';
}

export type TagColor = 'indigo' | 'sky' | 'amber' | 'rose' | 'violet' | 'cyan' | 'teal' | 'fuchsia';

export interface Tag {
  id: string;
  name: string;
  color: TagColor;
  archived?: boolean;
  /** Optional parent LedgerCategory ID for two-way Category <-> Tag linkage. */
  categoryId?: string;
  /** Optional keywords for shorthand paste & Excel import auto-tagging. */
  keywords?: string[];
}

export interface LedgerCategory {
  id: string;
  name: string;
  color: TagColor;
  /** When true, excluded from the Awake Time denominator (e.g. Sleep). */
  isSleep?: boolean;
  /** When true, counted in productive share KPIs (e.g. Work, Study). */
  countsAsProductive?: boolean;
  order: number;
  archived?: boolean;
}

export type LedgerEntrySource =
  | 'stopwatch'
  | 'countdown'
  | 'point'
  | 'paste'
  | 'excel_import'
  | 'legacy_session'
  | 'pause'
  | 'rest';

export interface LedgerEntry {
  id: string;
  /** Settlement date YYYY-MM-DD. */
  settlementDate: string;
  /** Exact ISO 8601 start timestamp (the time point recorded). */
  startedAt: string;
  /** Auto-closed by the next time point or timer stop; undefined when actively running. */
  endedAt?: string;
  /** Short activity label. */
  event: string;
  /** Linked LedgerCategory ID; null allowed during fast logging and filled at End of the Day. */
  categoryId: string | null;
  /** Optional single primary Tag ID (two-way linked with categoryId). */
  tagId?: string;
  /** Optional Expedition (Dungeon) ID — coins only accrue when an Expedition focus is active. */
  dungeonId?: string;
  /** Intended goal for this session. */
  goal?: string;
  /** Tangible deliverable / output. */
  output?: string;
  /** Personal thoughts / context (Think). */
  note?: string;
  /** Optional workstation location. */
  location?: string;
  /** True when split from a mixed interval. */
  estimated?: boolean;
  /** True when auto-recorded from a timer pause interruption (>= 1 min). */
  isPause?: boolean;
  source?: LedgerEntrySource;
  linkedSessionId?: string;
  /** Snapshot of the Expedition-bound duration and rewards already settled. */
  settledDungeonId?: string;
  settledMinutes?: number;
  settledCoins?: number;
  settledXp?: number;
}

export interface LedgerFavorite {
  id: string;
  event: string;
  categoryId: string | null;
  tagId?: string;
  dungeonId?: string;
}

export interface Dungeon {
  id: string;
  name: string;
  description?: string;
  /**
   * Target length in minutes. Open-ended tasks have none. This replaces the old
   * session-count target (`totalSessions`); minutes are the single unit of both
   * target and progress now.
   */
  targetMinutes?: number;
  /**
   * Progress in minutes. Replaces `completedSessions` (a session count). One
   * session's worth of minutes is still added here unconditionally on every
   * completion, so this stays the reliable cumulative figure.
   */
  totalFocusTime?: number;
  isOpenEnded?: boolean;
  rewardCoins: number;
  rewardXP: number;
  rewardText: string;
  rewards?: DungeonReward[];
  isLongTerm: boolean;
  status: 'active' | 'completed' | 'archived';
  parentId?: string; // ID of the Major Dungeon
  completedAt?: string;
  isRoutine?: boolean;
  routineType?: 'daily' | 'weekly' | 'monthly';
  isRoutinePaused?: boolean;
  lastRoutineReset?: string;
  deadline?: string; // YYYY-MM-DD
  tags?: string[];
  /** Optional default workstation location bound to this task (auto-starts check-in on timer start). */
  defaultLocation?: string;

  // ---- Legacy fields, read-only for backward compatibility ----
  // These used to drive target/progress as session counts. They are no longer
  // written, but old saves still carry them; the conversion helpers in
  // src/lib/utils.ts turn them into minutes on read. Do not write these.
  totalSessions?: number;
  completedSessions?: number;
}

export interface MajorDungeon {
  id: string;
  name: string;
  description: string;
  status: 'active' | 'completed' | 'archived';
  isFinalized?: boolean;
  rewards?: DungeonReward[];
  completedAt?: string;
  isRoutine?: boolean;
  routineType?: 'daily' | 'weekly' | 'monthly';
  isRoutinePaused?: boolean;
  lastRoutineReset?: string;
  deadline?: string;
  tags?: string[];
  /** Optional default workstation location bound to this major dungeon (inherited by sub-tasks). */
  defaultLocation?: string;
}

export interface RewardHistoryItem {
  id: string;
  name: string;
  rarity: string;
  color?: string;
  source: 'Explore' | 'Gacha' | 'Shop' | 'LevelUp' | 'Vault' | 'System';
  timestamp: string;
  type: 'coins' | 'xp' | 'item' | 'text';
  amount?: number;
  itemType?: 'double_xp' | 'death_defying_medal' | 'xp_bonus_percent' | 'talentPoint';
  redeemed: boolean;
  rewardText?: string;
  note?: string;
  sessionGoal?: number; 
  sessionDuration?: number;
}

export interface LevelReward {
  level: number;
  type?: 'talentPoint' | 'coins' | 'item' | 'text';
  amount?: number;
  itemName?: string;
  rewardText?: string;
  rewards?: {
    type: 'talentPoint' | 'coins' | 'text';
    amount?: number;
    rewardText?: string;
  }[];
}

export interface TimeSettings {
  morning: { start: number; end: number };
  afternoon: { start: number; end: number };
  night: { start: number; end: number };
}

export interface ReflectionTemplate {
  id: string;
  name: string;
  content: string;
  exampleContent?: string;
  isAutoLoad?: boolean;
}

export interface SageModelConfig {
  id: string;
  name: string;
  provider: 'google' | 'openai' | 'deepseek' | 'doubao' | 'claude' | 'siliconflow' | 'custom';
  apiKey?: string;
  apiUrl?: string;
  modelName: string;
}

export interface SagePromptConfig {
  id: string;
  title: string;
  prompt: string;
}

export interface SageConversation {
  id: string;
  title: string;
  updatedAt: number;
  messages: { role: 'user' | 'assistant'; content: string; timestamp: number; reasoningContent?: string }[];
}

export interface Transaction {
  id: string;
  timestamp: string;
  type: 'coins' | 'xp';
  amount: number;
  reason: string;
}

export interface WorkstationInterval {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // ISO 8601 string
  endTime?: string; // ISO 8601 string (undefined if in-progress)
  durationMinutes?: number;
  location?: string; // e.g. "Office", "Lab", "Home Desk", "Library", etc.
  note?: string;
}

export interface ActiveWorkstationSession {
  id: string;
  startTime: string;
  location?: string;
  note?: string;
}

export interface TimeBreakdownIntervalEdit {
  startMin?: number;
  endMin?: number;
  location?: string;
  /** Removes an auto-inferred interval from the Time Breakdown without deleting sessions. */
  hidden?: boolean;
}

export interface EfficiencyRatingConfig {
  autoCalculateOnOpen?: boolean;
  maxDistractionsPerHour?: number; // b, default 10
  completionRateWeight?: number; // c, default 70 (%)
  focusQualityWeight?: number; // d, default 30 (%)
  ratingDisplayPreference?: 'efficiency' | 'star';
  targetTimeMode?: 'workstation' | 'daily_goal' | 'manual';
  capMetrics?: boolean; // When true (default), Completion Rate is capped at 1.0 (min(1, actual/target)) and Focus is bounded at 0 (max(0, 1 - dist/max)). When false, Completion Rate can exceed 1 (>100%) and Focus can be negative (<0).
}

export interface TodayTodo {
  id: string;
  title: string;
  dungeonId?: string;
  completed: boolean;
  durationMinutes?: number;
  date?: string; // Format: YYYY-MM-DD
  source?: 'manual' | 'expedition' | 'yesterday' | 'ddl' | 'routine';
  tags?: string[];
}

export type SleepStatus = 'slept' | 'allnighter' | 'insomnia';

export interface DailyLog {
  title?: string;
  rating: number;
  reflection: string;
  mood?: string;
  moodScore?: number;
  sleepTime?: string;
  wakeTime?: string;
  sleepDurationMin?: number;
  sleepStatus?: SleepStatus;
}

export interface AppState {
  level: number;
  xp: number;
  coins: number;
  talentPoints: number;
  deathDefyingMedals: number;
  doubleXpCards?: number; // Added
  doubleXpActive?: boolean; // Added
  currentDungeonId: string | null;
  history: StudySession[];
  rewardHistory: RewardHistoryItem[];
  transactionHistory?: Transaction[];
  lastStudyDate: string | null;
  streak: number;
  /**
   * Focused minutes logged today, against `dailyProgressGoal`.
   *
   * Called `dailySessions` until v1.0.0, when it had long since started holding
   * minutes instead of a session count. Renamed rather than relabelled so no
   * reader has to remember which unit the name is lying about.
   */
  dailyFocusMinutes: number;
  lastDailyReset: string | null;
  lastStartOfDayPrompt?: string | null;
  enableStartOfDayPrompt?: boolean;
  lastWeeklyReset?: string | null;
  lastMonthlyReset?: string | null;
  patchedDays?: string[];
  dailyRerollUsed: boolean; // Track if Shuffler reroll was used today
  inventory: string[]; // IDs of functional cards active for next session
  userName?: string;
  userUniqueId?: string; // Random short permanent user identifier
  teamId?: string;
  lastTeamData?: any;
  userBio?: string;
  userAvatar?: string;
  userTitle?: string;
  todayTodos?: TodayTodo[];
  // Developer Mode Settings
  devModeEnabled?: boolean;
  /**
   * Per-focused-minute economy. These used to be "per session" drops gated
   * behind developer mode; the engine now scales everything by minutes, so the
   * rate itself is the setting and it always applies.
   */
  xpPerMinuteMode?: 'fixed' | 'random';
  /** XP for one focused minute in fixed mode. */
  xpPerMinute?: number;
  xpPerMinuteMin?: number;
  xpPerMinuteMax?: number;
  coinPerMinuteMode?: 'fixed' | 'random';
  coinPerMinuteMin?: number;
  coinPerMinuteMax?: number;
  theme?: string;
  autoTheme?: boolean;
  dayTheme?: string;
  nightTheme?: string;
  autoThemeNightStart?: string; // HH:mm
  autoThemeDayStart?: string;   // HH:mm
  timezone?: string;
  gachaEffect?: 'card' | 'scratch'; // Deprecated but kept for migration
  gachaAnimation?: 'card' | 'scratch';
  ichibanAnimation?: 'card' | 'scratch';
  gachaAllowOverlap?: boolean;
  soundEnabled?: boolean;
  soundVolume?: number;
  defaultMarkdownEnabled?: boolean;
  timerBannerCompactMode?: boolean;
  /** Show the global left-side timer bar in the top header on the Explore page (default on). */
  exploreHeaderTimerEnabled?: boolean;
  timerSkipVictoryMode?: 'none' | 'auto_pick_highest' | 'skip_rewards' | 'defer_to_chest';
  timerMobileAutoFullscreen?: boolean;
  timerDesktopAutoAction?: 'pip' | 'fullscreen' | 'none';
  heatmapScaleMax?: number; // 0-8 or 0-16 for heatmap max range
  timerBannerShortcuts?: string[];
  requireFocusConfirmation?: boolean;
  /** Auto-pause safety limit in focused minutes (0 disables; undefined defaults to 120m). */
  longTimerAutoPauseMinutes?: number;
  /** Play a chime / notification 10 minutes before auto-pause and when auto-pause fires (default true). */
  longTimerCheckInAlert?: boolean;
  defaultOpenEndedDungeon?: boolean;
  /**
   * Gold per focused minute. Whole numbers only; rest minutes never earn gold.
   * Kept separate from the random-range fields so the fixed mode stays exact.
   */
  coinsPerFocusMinute?: number;
  /**
   * Focused minutes per reward chest. A pace setting, not a payout rate — gold
   * and XP are linear in minutes either way. Absent means 25, the historic
   * rhythm where one 25-minute block opened one chest.
   */
  rewardChestIntervalMinutes?: number;
  pendingRewardChest?: { session: StudySession; choices: RewardCard[]; }[];
  // Editable Pools
  rewardPoolMode?: 'fixed' | 'free'; // Added
  customRewardPool?: RewardCard[]; // Added to preserve user's free pool
  rewardPool: RewardCard[];
  shopItems: ShopItem[];
  gachaPools: GachaPool[];
  activeGachaPoolId?: string;
  activeIchibanPoolId?: string;
  levelRewards?: LevelReward[];
  lastCompletionRewards?: {
    dungeonName: string;
    type: 'dungeon';
    rewards: DungeonReward[];
  } | null;
  dailyLogs?: Record<string, DailyLog>;
  reflectionTemplates?: ReflectionTemplate[];
  autoLoadTemplateId?: string | null;
  autoLoadTemplateMode?: 'empty' | 'example';
  journalBookmarks?: string[]; // Array of bookmarked date strings (YYYY-MM-DD)
  enabledMoods?: string[];
  lastUpdated?: string;
  secretCode?: string;
  isRedisUnlocked?: boolean;
  isGoogleDriveUnlocked?: boolean;
  syncProvider?: 'Redis' | 'Google Drive' | 'WebDAV';
  googleDriveTokens?: {
    access_token: string;
    refresh_token?: string;
    expires_at: number;
  };
  googleDriveFileId?: string;
  webdavSettings?: {
    url: string;
    username: string;
    password?: string; // Stored securely if possible, or we just store an auth token
  };
  autoSyncMode?: 'debounce' | 'interval' | 'manual';
  autoSyncDebounceSeconds?: number;
  autoSyncIntervalMinutes?: number;
  deviceType?: string;
  deviceNickname?: string;
  deviceCode?: string;
  syncHistory?: {
    type: 'login' | 'force_sync' | 'local_to_cloud' | 'cloud_to_local' | 'cancel_login' | 'unbind_local' | 'delete_cloud';
    code: string;
    timestamp: string;
    status: 'success' | 'failed' | 'cancelled' | 'pending';
    error?: string;
    deviceType?: string;
    deviceNickname?: string;
    deviceCode?: string;
    syncMethod?: 'Manual' | 'Immediate' | 'Interval polling' | 'Visibility API Active';
    syncProvider?: 'Redis' | 'Google Drive' | 'WebDAV';
  }[];
  pushEnabled?: boolean;
  pushSubscription?: any;
  timeSettings?: TimeSettings;
  showOtherInActivityLog?: boolean;
  /** Per-weekday goal, in focused minutes. */
  dailyProgressGoalConfig?: Record<number, number>;
  useSameDailyProgressGoalEveryDay?: boolean;
  /** Daily goal in focused minutes. Was a session count before v1.0.0. */
  dailyProgressGoal?: number;
  efficiencyRatingConfig?: EfficiencyRatingConfig;
  workstationLogs?: Record<string, WorkstationInterval[]>;
  activeWorkstationSession?: ActiveWorkstationSession | null;
  workstationLocations?: string[];
  workstationLocationIcons?: Record<string, string>;
  workstationMaxSessionMinutes?: number;
  /** Last location explicitly chosen on the Timer pill or workstation check-in. */
  lastSessionLocation?: string;
  /** ISO timestamp when `lastSessionLocation` was last set (used to expire across settlement days). */
  lastSessionLocationAt?: string;
  /** Threshold (minutes) for auto-merging adjacent same-location focus sessions into an On-Desk interval. */
  timeBreakdownMergeGapMins?: 15 | 30 | 45 | 60;
  /** User edits to auto-inferred On-Desk intervals, keyed by settlement dateStr -> blockId. */
  timeBreakdownIntervalEdits?: Record<string, Record<string, TimeBreakdownIntervalEdit>>;
  limitedMentalEffort?: boolean;
  // Custom Time Mocking
  customTimeEnabled?: boolean;
  customTimeOffset?: number; // Difference in milliseconds (SimulatedTime - RealTime)
  // Sage AI
  sageApiProvider?: 'google' | 'openai' | 'deepseek' | 'doubao' | 'claude' | 'siliconflow' | 'custom';
  sageApiKey?: string;
  sageApiUrl?: string; 
  sageModelName?: string;
  sageModels?: SageModelConfig[];
  activeSageModelId?: string;
  sagePrompts?: SagePromptConfig[];
  sageChatHistory?: { role: 'user' | 'assistant'; content: string; timestamp: number }[];
  sageConversations?: SageConversation[];
  activeSageConversationId?: string;
  sageIsLoading?: boolean;
  sageLoadingStartTime?: number | null;
  sagePersonality?: 'sage' | 'friend' | 'master' | 'custom';
  sagePersonalityPrompts?: Record<string, string>;
  sageAllowGameModifiers?: boolean;
  
  // Task Tags Registry
  tags?: Tag[];

  // Lyubishev Time Ledger (3.0)
  ledgerCategories?: LedgerCategory[];
  ledgerEntries?: LedgerEntry[];
  ledgerFavorites?: LedgerFavorite[];
  ledgerDefaultsSeeded?: boolean;

  // Record View Options
  statsViewOpts?: {
    showDailyBar?: boolean;
    showWeeklyBar?: boolean;
    showRoutineTracker?: boolean;
    showTimeBreakdown?: boolean;
    showWorkstationTracker?: boolean;
    showSleepTracker?: boolean;
    showTagTracker?: boolean;
    showHeatmap?: boolean;
    hiddenRoutines?: string[];
    averageCalculationBase?: 'active_days' | 'total_days';
    yAxisMaxMode?: 'dynamic' | 'fixed';
  };

  /**
   * Unified Scholar Account state (null or undefined when in Guest Mode).
   */
  account?: ScholarAccount | null;

  /**
   * Version of the persisted save format. Absent means the save predates
   * versioning (treated as v0). See src/lib/migrations.ts.
   */
  schemaVersion?: number;
}

export interface ScholarAccount {
  userId: string;
  username: string;
  displayName?: string;
  token: string;
  createdAt?: string;
  lastLoginAt?: string;
  lastSyncedAt?: string | null;
  teamId?: string;
}

export interface StudySession {
  id: string;
  dungeonId: string;
  duration: number; // total minutes
  focusDuration?: number; // focus minutes
  restDuration?: number;
  distractions?: { internal: number; external: number; unavoidable: number };
  /** ISO — when the focus run actually started (survives pause/resume). */
  startTime?: string;
  /** ISO — when the run finished (including rest when enabled). */
  endTime?: string;
  /**
   * Legacy field (previously held the end time). Kept optional for backward
   * compatibility with pre-v3 saves; all readers go through
   * `getSessionStartTime` / `getSessionEndTime` in src/lib/utils.ts.
   */
  timestamp?: string;
  coinsEarned: number;
  xpEarned: number;
  rewardName?: string;
  rewardIcon?: string;
  note?: string;
  period?: string;
  assignedDateStr?: string;
  tags?: string[];
  /** Desk / study location where this session took place (e.g. "Home", "Lab", "Library"). */
  location?: string;
  /** Timer source that created this session ('countdown' default, or 'stopwatch'). */
  source?: 'countdown' | 'stopwatch';
  /** Optional custom activity label entered in Stopwatch mode. */
  activityName?: string;
  /**
   * Transient marker on Ledger-derived focus rows (no backing StudySession):
   * holds the source Ledger entry id so UI treats the row as read-only.
   */
  ledgerEntryId?: string;
}

export interface TeamMember {
  userId: string;
  name: string;
  avatar: string;
  title?: string;
  bio?: string;
  level?: number;
  joinedAt: number;
  totalFocusTime: number; // minutes contributed
  cycleFocusTime?: number; // minutes contributed in the current active cycle limit
  cycleStart?: number; // timestamp representing the start of the current cycle bounds
  cycleTargetType?: string; // targetType at the time cycleFocusTime was incremented
  cycleKey?: string; // Deterministic cycle identifier (e.g. YYYY-MM-DD or W-YYYY-MM-DD)
  isCaptain: boolean;
  lastActive?: number;
  uniqueId?: string; // Short permanent identifier
}

export interface TeamMessage {
  id: string;
  userId: string;
  name: string;
  avatar: string;
  content: string;
  timestamp: number;
}

export interface TeamEvent {
  id: string;
  type: 'join' | 'leave' | 'focus' | 'target_change' | 'reward_change';
  content: string;
  timestamp: number;
}

export interface TeamSettingProposal {
  id: string;
  proposerId: string;
  targetType: 'total_time' | 'daily_time' | 'weekly_time' | 'monthly_time' | 'yearly_time';
  targetValue: number;
  rewardType: 'item' | 'text';
  rewardContent: string;
  votes: Record<string, boolean>; // userId -> boolean (true: accept, false: reject)
  status: 'pending' | 'approved' | 'rejected';
  expiresAt: number;
}

export interface TeamConfig {
  permission: 'captain_only' | 'unanimous';
  targetType: 'total_time' | 'daily_time' | 'weekly_time' | 'monthly_time' | 'yearly_time';
  targetValue: number; // stored in minutes
  rewardType: 'item' | 'text' | 'coins' | 'xp' | string;
  rewardContent: string; // e.g. "Pizza party!" or "{ type: 'item', id: '123' }"
  joinRule?: 'direct' | 'approval' | string;
  resetTime?: string; // e.g. "00:00" or "04:00"
}

export interface Team {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  members: TeamMember[];
  config: TeamConfig;
  currentProposal?: TeamSettingProposal;
  applicants?: TeamMember[] | any[];
  myUserId?: string;
  avatar?: string;
}

export interface ShopItem {
  id: string;
  name: string;
  price: number;
  description: string;
  stock?: number; // -1 for infinite
  icon?: string; // Lucide icon name
}

export interface GachaPool {
  id: string;
  name: string;
  type: 'gacha' | 'ichiban';
  cost: number;
  weights?: Record<string, number>;
  rarities?: {
    id: string;
    name: string;
    color: string;
    weight: number;
    rarityValue?: number;
  }[];
  items: {
    rarity: string;
    name: string;
    count?: number; // For Ichiban
    initialCount?: number; // For Ichiban
    color?: string; // For Ichiban custom colors
    rarityValue?: number; // numeric value (1-6)
  }[];
}

export interface ChartLayerSelection {
  time: boolean;
  totalDistractions: boolean;
  internal: boolean;
  external: boolean;
  unavoidable: boolean;
}
