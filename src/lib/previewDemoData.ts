import { format, subDays, addDays } from 'date-fns';
import {
  AppState,
  Dungeon,
  MajorDungeon,
  StudySession,
  Tag,
  DailyLog,
  WorkstationInterval,
  RewardHistoryItem,
  Transaction,
  TodayTodo,
} from '../types';
import { INITIAL_REWARD_POOL, DEFAULT_SAGE_PROMPTS } from '../constants';
import { CURRENT_SCHEMA_VERSION } from './migrations';
import { LEDGER_CAT_IDS } from './ledgerUtils';

export const PRE_DEMO_BACKUP_KEY = 'scholars_dungeon_pre_demo_backup';
export const DEMO_SEEDED_FLAG_KEY = 'scholars_dungeon_preview_seeded_v2';

export interface PreviewDemoBundle {
  state: AppState;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
}

/**
 * Concise showcase dataset for the preview build.
 *
 * Names are intentionally 1-2 short words so every Expedition, Tier, Tag, and
 * Workstation location stays crisp and untruncated in the header bar and tree
 * pickers, while remaining pure English to match the app UI.
 */
export function buildPreviewDemoData(baseDate: Date = new Date()): PreviewDemoBundle {
  const now = baseDate;
  const todayStr = format(now, 'yyyy-MM-dd');
  const currentWeekStr = format(now, 'yyyy-' + Math.ceil(now.getDate() / 7));
  const currentMonthStr = format(now, 'yyyy-MM');

  // 1. Tags — short 1-word labels mapped cleanly to default Ledger categories.
  const tags: Tag[] = [
    { id: 'tag-research', name: 'Thesis', color: 'indigo', categoryId: LEDGER_CAT_IDS.work },
    { id: 'tag-coding', name: 'Code', color: 'sky', categoryId: LEDGER_CAT_IDS.study },
    { id: 'tag-fitness', name: 'Run', color: 'teal', categoryId: LEDGER_CAT_IDS.life },
    { id: 'tag-reading', name: 'Read', color: 'violet', categoryId: LEDGER_CAT_IDS.study },
    { id: 'tag-writing', name: 'Write', color: 'amber', categoryId: LEDGER_CAT_IDS.work },
    { id: 'tag-art', name: 'Art', color: 'rose', categoryId: LEDGER_CAT_IDS.leisure },
    { id: 'tag-lang', name: 'English', color: 'cyan', categoryId: LEDGER_CAT_IDS.study },
    { id: 'tag-archived', name: 'Old', color: 'fuchsia', categoryId: LEDGER_CAT_IDS.study, archived: true },
  ];

  // 2. Major Goals (Active finalized, Active routine, Active unfinalized, Completed, Archived)
  const majorDungeons: MajorDungeon[] = [
    {
      id: 'm-thesis',
      name: 'Thesis',
      description: 'Cell assays, data, and draft due June',
      status: 'active',
      isFinalized: true,
      deadline: format(addDays(now, 14), 'yyyy-MM-dd'),
      tags: ['tag-research', 'tag-writing'],
      rewards: [
        { type: 'coins', amount: 500 },
        { type: 'xp', amount: 800 },
        { type: 'talentPoint', amount: 1 },
      ],
    },
    {
      id: 'm-routine',
      name: 'Daily',
      description: 'Run, paper, vocab, and sketch',
      status: 'active',
      isRoutine: true,
      routineType: 'daily',
      lastRoutineReset: todayStr,
      rewards: [
        { type: 'coins', amount: 120 },
        { type: 'xp', amount: 150 },
      ],
    },
    {
      id: 'm-rust',
      name: 'Backend',
      description: 'Side-project API and export tools',
      status: 'active',
      isFinalized: false,
      deadline: format(addDays(now, 21), 'yyyy-MM-dd'),
      tags: ['tag-coding'],
      rewards: [
        { type: 'coins', amount: 400 },
        { type: 'xp', amount: 600 },
      ],
    },
    {
      id: 'm-stat-completed',
      name: 'Midterm',
      description: 'Pharmacology problem sets and review',
      status: 'completed',
      isFinalized: true,
      completedAt: subDays(now, 5).toISOString(),
      tags: ['tag-research', 'tag-reading'],
      rewards: [
        { type: 'coins', amount: 350 },
        { type: 'xp', amount: 500 },
      ],
    },
    {
      id: 'm-seminar-archived',
      name: 'Last Term',
      description: 'Genetics and botany notes archive',
      status: 'archived',
      isFinalized: true,
      completedAt: subDays(now, 24).toISOString(),
      tags: ['tag-archived'],
      rewards: [{ type: 'coins', amount: 200 }],
    },
  ];

  // 3. Multi-Tier Sub-Dungeons (nested hierarchy, routines, open-ended, completed, archived)
  const dungeons: Dungeon[] = [
    // Under Thesis: Phase 1 folder + children
    {
      id: 'd-thesis-p1',
      name: 'Phase 1: Prep',
      description: 'Reproduce lab workflow end to end',
      targetMinutes: 350,
      totalFocusTime: 275,
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 150 }],
      isLongTerm: true,
      status: 'active',
      parentId: 'm-thesis',
      tags: ['tag-reading'],
    },
    {
      id: 'd-thesis-p1-1',
      name: 'Read 15 Papers',
      description: 'Three-line summary per paper',
      targetMinutes: 150,
      totalFocusTime: 150,
      completedAt: subDays(now, 4).toISOString(),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [
        { type: 'coins', amount: 100 },
        { type: 'xp', amount: 150 },
      ],
      isLongTerm: true,
      status: 'completed',
      parentId: 'd-thesis-p1',
      tags: ['tag-reading'],
    },
    {
      id: 'd-thesis-p1-2',
      name: 'Pilot Assay',
      description: 'Match baseline lab controls',
      targetMinutes: 200,
      totalFocusTime: 125,
      deadline: format(addDays(now, 3), 'yyyy-MM-dd'),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [
        { type: 'coins', amount: 120 },
        { type: 'xp', amount: 200 },
      ],
      isLongTerm: true,
      status: 'active',
      parentId: 'd-thesis-p1',
      tags: ['tag-research'],
    },
    // Under Thesis: Phase 2 folder + children
    {
      id: 'd-thesis-p2',
      name: 'Phase 2: Lab',
      description: 'Three clean biological replicates',
      targetMinutes: 400,
      totalFocusTime: 150,
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 200 }],
      isLongTerm: true,
      status: 'active',
      parentId: 'm-thesis',
      tags: ['tag-research'],
    },
    {
      id: 'd-thesis-p2-1',
      name: 'Cell Batch #3',
      description: 'Thaw cells the night before',
      targetMinutes: 250,
      totalFocusTime: 100,
      deadline: format(addDays(now, 6), 'yyyy-MM-dd'),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 180 }],
      isLongTerm: true,
      status: 'active',
      parentId: 'd-thesis-p2',
      tags: ['tag-research'],
    },
    {
      id: 'd-thesis-p2-2',
      name: 'WB Bands',
      description: 'Export band density ratios',
      targetMinutes: 150,
      totalFocusTime: 50,
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 100 }],
      isLongTerm: true,
      status: 'active',
      parentId: 'd-thesis-p2',
      tags: ['tag-research'],
    },
    // Direct leaf under Thesis
    {
      id: 'd-thesis-p3',
      name: 'Draft Methods',
      description: 'Fill template first, trim later',
      targetMinutes: 200,
      totalFocusTime: 75,
      deadline: format(addDays(now, 9), 'yyyy-MM-dd'),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [
        { type: 'coins', amount: 150 },
        { type: 'xp', amount: 250 },
      ],
      isLongTerm: true,
      status: 'active',
      parentId: 'm-thesis',
      tags: ['tag-writing'],
    },

    // Under Daily: daily & weekly routines
    {
      id: 'd-routine-run',
      name: 'Morning Run',
      description: '5 km easy pace',
      targetMinutes: 25,
      totalFocusTime: 25,
      completedAt: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 8, 15).toISOString(),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 50 }],
      isLongTerm: true,
      status: 'completed',
      parentId: 'm-routine',
      isRoutine: true,
      routineType: 'daily',
      lastRoutineReset: todayStr,
      tags: ['tag-fitness'],
    },
    {
      id: 'd-routine-paper',
      name: 'Daily Paper',
      description: 'One paper, three key notes',
      targetMinutes: 50,
      totalFocusTime: 50,
      completedAt: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 45).toISOString(),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [
        { type: 'coins', amount: 60 },
        { type: 'xp', amount: 80 },
      ],
      isLongTerm: true,
      status: 'completed',
      parentId: 'm-routine',
      isRoutine: true,
      routineType: 'daily',
      lastRoutineReset: todayStr,
      tags: ['tag-reading'],
    },
    {
      id: 'd-routine-lang',
      name: 'Vocab Drill',
      description: '25 min, phone out of reach',
      targetMinutes: 50,
      totalFocusTime: 25,
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 45 }],
      isLongTerm: true,
      status: 'active',
      parentId: 'm-routine',
      isRoutine: true,
      routineType: 'daily',
      lastRoutineReset: todayStr,
      tags: ['tag-lang'],
    },
    {
      id: 'd-routine-art',
      name: 'Sketching',
      description: 'Three figure studies a week',
      targetMinutes: 125,
      totalFocusTime: 75,
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [
        { type: 'coins', amount: 120 },
        { type: 'text', amount: 1, rewardText: '30 min artbook break' },
      ],
      isLongTerm: true,
      status: 'active',
      parentId: 'm-routine',
      isRoutine: true,
      routineType: 'weekly',
      lastRoutineReset: currentWeekStr,
      tags: ['tag-art'],
    },

    // Under Backend: Unfinalized Major Goal
    {
      id: 'd-rust-1',
      name: 'API Setup',
      description: 'Core endpoints up and tested',
      targetMinutes: 100,
      totalFocusTime: 100,
      completedAt: subDays(now, 2).toISOString(),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 90 }],
      isLongTerm: true,
      status: 'completed',
      parentId: 'm-rust',
      tags: ['tag-coding'],
    },
    {
      id: 'd-rust-2',
      name: 'CSV Export',
      description: 'Fix column widths and headers',
      targetMinutes: 150,
      totalFocusTime: 75,
      deadline: format(addDays(now, 5), 'yyyy-MM-dd'),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [
        { type: 'coins', amount: 140 },
        { type: 'xp', amount: 220 },
      ],
      isLongTerm: true,
      status: 'active',
      parentId: 'm-rust',
      tags: ['tag-coding'],
    },
    {
      id: 'd-rust-3',
      name: 'Perf Tuning',
      description: 'Profile slow queries as needed',
      isOpenEnded: true,
      totalFocusTime: 185,
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 80 }],
      isLongTerm: true,
      status: 'active',
      parentId: 'm-rust',
      tags: ['tag-coding'],
    },

    // Under Midterm
    {
      id: 'd-stat-1',
      name: 'Problem Sets',
      description: 'Chapters 1-4 self-check',
      targetMinutes: 150,
      totalFocusTime: 150,
      completedAt: subDays(now, 8).toISOString(),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 120 }],
      isLongTerm: true,
      status: 'completed',
      parentId: 'm-stat-completed',
      tags: ['tag-research'],
    },
    {
      id: 'd-stat-2',
      name: 'Concept Map',
      description: 'Redraw pathways from memory',
      targetMinutes: 150,
      totalFocusTime: 150,
      completedAt: subDays(now, 5).toISOString(),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 140 }],
      isLongTerm: true,
      status: 'completed',
      parentId: 'm-stat-completed',
      tags: ['tag-reading', 'tag-research'],
    },

    // Under Last Term
    {
      id: 'd-arch-1',
      name: 'Course Slides',
      description: 'Final review deck archive',
      targetMinutes: 100,
      totalFocusTime: 100,
      completedAt: subDays(now, 24).toISOString(),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 80 }],
      isLongTerm: true,
      status: 'archived',
      parentId: 'm-seminar-archived',
      tags: ['tag-archived'],
    },

    // Standalone Tier (no parent)
    {
      id: 'd-standalone-review',
      name: 'Weekly Notes',
      description: 'Sort loose highlights and memos',
      targetMinutes: 50,
      totalFocusTime: 25,
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 60 }],
      isLongTerm: true,
      status: 'active',
      isRoutine: true,
      routineType: 'weekly',
      lastRoutineReset: currentWeekStr,
      tags: ['tag-writing'],
    },
  ];

  // 4. Generate 30 days of Study Sessions (including 5 sessions today & unbroken 14-day streak)
  const history: StudySession[] = [];
  const dungeonCycle: {
    id: string;
    tags: string[];
    notes: string[];
  }[] = [
    {
      id: 'd-routine-run',
      tags: ['tag-fitness'],
      notes: ['5 km easy pace, walked the last lap.', 'Track loop, light breeze today.', '10 min stretch after the run.'],
    },
    {
      id: 'd-routine-paper',
      tags: ['tag-reading', 'tag-research'],
      notes: ['Autophagy review, wrote three takeaways.', 'Almost nodded off, finished the last page.', 'Logged method differences between two papers.'],
    },
    {
      id: 'd-thesis-p2-1',
      tags: ['tag-research'],
      notes: ['Cells look healthy, refreshed media.', 'Recounted plates after a miscount.', 'Passaged batch #3 and double-checked labels.'],
    },
    {
      id: 'd-thesis-p1-2',
      tags: ['tag-research'],
      notes: ['Re-ran assay with baseline settings.', 'Numbers slightly off, checking dilutions.', 'Copied exact timings into lab notebook.'],
    },
    {
      id: 'd-rust-2',
      tags: ['tag-coding'],
      notes: ['Export runs, column widths still off.', 'Fixed mismatched field names.', 'Tracked down the UTF-8 BOM bug.'],
    },
    {
      id: 'd-thesis-p3',
      tags: ['tag-writing', 'tag-research'],
      notes: ['Drafted two paragraphs, cut one.', 'Shortened figure captions.', 'Filled in the materials section.'],
    },
    {
      id: 'd-routine-art',
      tags: ['tag-art'],
      notes: ['Three hand studies, still tricky.', 'Quick 10-minute gesture sheet.', 'Color study felt muddy, retry tomorrow.'],
    },
    {
      id: 'd-routine-lang',
      tags: ['tag-lang'],
      notes: ['Reviewed 40 cards, missed 15.', 'Listening drill at 1.2x speed.', 'Cleared this week’s saved words.'],
    },
  ];

  const rewardCardNames = [
    { name: 'Study Gem', icon: 'Gem' },
    { name: 'Tiny Scroll', icon: 'Scroll' },
    { name: 'Copper Pouch', icon: 'Coins' },
    { name: 'Small Wallet', icon: 'Wallet' },
    { name: 'Coffee Bean', icon: 'Coffee' },
    { name: 'Lucky Coin', icon: 'Coins' },
  ];

  for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
    // Skip a few days > 15 days ago so streak is cleanly 14 days
    if (daysAgo === 15 || daysAgo === 21 || daysAgo === 26) continue;

    const dayDate = subDays(now, daysAgo);
    const dateStr = format(dayDate, 'yyyy-MM-dd');

    // Number of sessions on this day (today = 5 sessions; recent days = 3 to 6 sessions)
    const sessionsCount =
      daysAgo === 0
        ? 5
        : daysAgo <= 6
        ? 4 + (daysAgo % 3)
        : 3 + ((daysAgo * 7) % 3);

    const slotHours = [8, 10, 14, 16, 19, 21];

    for (let sIdx = 0; sIdx < sessionsCount; sIdx++) {
      const hour = slotHours[sIdx % slotHours.length];
      const minute = (sIdx * 13 + daysAgo * 7) % 35;
      const sessionTimestamp = new Date(
        dayDate.getFullYear(),
        dayDate.getMonth(),
        dayDate.getDate(),
        hour,
        minute,
        0
      );

      // Don't create future timestamps on today
      if (daysAgo === 0 && sessionTimestamp.getTime() > now.getTime()) {
        sessionTimestamp.setHours(Math.max(7, now.getHours() - (sessionsCount - sIdx)), 15, 0);
      }

      const dInfo = dungeonCycle[(daysAgo * 3 + sIdx) % dungeonCycle.length];
      const focusDuration = sIdx === 2 && daysAgo % 2 === 0 ? 50 : 25;
      const restDuration = focusDuration === 50 ? 10 : 5;
      const duration = focusDuration + restDuration;
      const coinsEarned = focusDuration;
      const xpEarned = focusDuration === 50 ? 95 : 48;
      const rewardPick = rewardCardNames[(daysAgo + sIdx) % rewardCardNames.length];
      const period = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'night';

      const endIso = sessionTimestamp.toISOString();
      const startIso = new Date(sessionTimestamp.getTime() - focusDuration * 60_000).toISOString();

      history.push({
        id: `demo-sess-${daysAgo}-${sIdx}`,
        dungeonId: dInfo.id,
        duration,
        focusDuration,
        restDuration,
        distractions: {
          internal: (daysAgo + sIdx) % 4 === 0 ? 1 : 0,
          external: (daysAgo + sIdx) % 7 === 0 ? 1 : 0,
          unavoidable: (daysAgo + sIdx) % 11 === 0 ? 1 : 0,
        },
        timestamp: endIso,
        startTime: startIso,
        endTime: endIso,
        coinsEarned,
        xpEarned,
        rewardName: rewardPick.name,
        rewardIcon: rewardPick.icon,
        note: dInfo.notes[(daysAgo + sIdx) % dInfo.notes.length],
        period,
        assignedDateStr: dateStr,
        tags: dInfo.tags,
      });
    }
  }

  // Sort history newest-first
  history.sort((a, b) => new Date(b.endTime || b.timestamp).getTime() - new Date(a.endTime || a.timestamp).getTime());

  // 5. Workstation Check-in Logs (past 14 days across Lab / Library / Home)
  const workstationLogs: Record<string, WorkstationInterval[]> = {};
  const locations = ['Lab', 'Library', 'Home'];
  for (let daysAgo = 13; daysAgo >= 0; daysAgo--) {
    const d = subDays(now, daysAgo);
    const dateStr = format(d, 'yyyy-MM-dd');
    const morningStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8, 30);
    const morningEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 15);
    const afternoonStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 13, 45);
    const afternoonEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 18, 5);

    const loc1 = locations[daysAgo % locations.length];
    const loc2 = locations[(daysAgo + 1) % locations.length];

    workstationLogs[dateStr] = [
      {
        id: `ws-${daysAgo}-am`,
        date: dateStr,
        startTime: morningStart.toISOString(),
        endTime: morningEnd.toISOString(),
        durationMinutes: 225,
        location: loc1,
        note: `Morning block at ${loc1}`,
      },
      {
        id: `ws-${daysAgo}-pm`,
        date: dateStr,
        startTime: afternoonStart.toISOString(),
        endTime: afternoonEnd.toISOString(),
        durationMinutes: 260,
        location: loc2,
        note: `Afternoon writing at ${loc2}`,
      },
    ];
  }

  // 6. Daily Logs (Sleep Tracker + Mood + Efficiency Rating + Markdown Journals)
  const dailyLogs: Record<string, DailyLog> = {};
  const moodPool = ['focused', 'productive', 'great', 'inspired', 'good'];
  const journalTitles = [
    'Sharp after morning run',
    'Clean assay numbers',
    'Sleepy reading session',
    'CSV export works',
    'Sketching night',
    'Methods draft done',
    'Low-energy day',
  ];
  const reflectionPool = [
    'Ran 5 km early, showered, and got straight to work. Best morning this week.\n\nHad to recount plates once in the afternoon. Wrap up WB bands tomorrow.',
    'Fell asleep over a long review paper and took a 20-minute nap.\n\nGot halfway through CSV export before dinner.',
    'Light study day. Spent three hours sketching—still rough, but fun.\n\nCatch up on lab work tomorrow.',
    'Full day in the lab and the replicates actually lined up.\n\nGrabbed dinner with roommates and crashed early.',
    'Slept past the alarm until 9. Average pace, but finished the methods section.',
  ];

  for (let daysAgo = 13; daysAgo >= 0; daysAgo--) {
    const d = subDays(now, daysAgo);
    const dateStr = format(d, 'yyyy-MM-dd');
    const sleepMin = 440 + ((daysAgo * 17) % 55); // 7h20m - 8h15m
    const sleepH = 23;
    const sleepM = (10 + daysAgo * 7) % 45;
    const wakeTotalMin = (sleepH * 60 + sleepM + sleepMin) % (24 * 60);
    const wakeH = Math.floor(wakeTotalMin / 60);
    const wakeM = wakeTotalMin % 60;

    const sleepTime = `${String(sleepH).padStart(2, '0')}:${String(sleepM).padStart(2, '0')}`;
    const wakeTime = `${String(wakeH).padStart(2, '0')}:${String(wakeM).padStart(2, '0')}`;
    const mood = moodPool[daysAgo % moodPool.length];
    const ratingPct = 82 + ((daysAgo * 5) % 15);
    const rating = Math.round(ratingPct / 2) / 10;
    const title = journalTitles[daysAgo % journalTitles.length].trim();

    dailyLogs[dateStr] = {
      title,
      rating,
      mood,
      moodScore: ratingPct >= 90 ? 5 : 4,
      sleepTime,
      wakeTime,
      sleepDurationMin: sleepMin,
      reflection: reflectionPool[daysAgo % reflectionPool.length],
    };
  }

  const journalBookmarks = [
    todayStr,
    format(subDays(now, 2), 'yyyy-MM-dd'),
    format(subDays(now, 5), 'yyyy-MM-dd'),
  ];

  // 7. Today's Todos
  const todayTodos: TodayTodo[] = [
    {
      id: 'todo-1',
      title: 'Morning Run',
      dungeonId: 'd-routine-run',
      completed: true,
      durationMinutes: 30,
      date: todayStr,
      source: 'routine',
      tags: ['tag-fitness'],
    },
    {
      id: 'todo-2',
      title: 'Daily Paper',
      dungeonId: 'd-routine-paper',
      completed: true,
      durationMinutes: 50,
      date: todayStr,
      source: 'routine',
      tags: ['tag-reading', 'tag-research'],
    },
    {
      id: 'todo-3',
      title: 'Cell Batch #3',
      dungeonId: 'd-thesis-p2-1',
      completed: true,
      durationMinutes: 50,
      date: todayStr,
      source: 'expedition',
      tags: ['tag-research'],
    },
    {
      id: 'todo-4',
      title: 'Pilot Assay',
      dungeonId: 'd-thesis-p1-2',
      completed: false,
      durationMinutes: 50,
      date: todayStr,
      source: 'ddl',
      tags: ['tag-research'],
    },
    {
      id: 'todo-5',
      title: 'Draft Methods',
      dungeonId: 'd-thesis-p3',
      completed: false,
      durationMinutes: 30,
      date: todayStr,
      source: 'manual',
      tags: ['tag-writing'],
    },
  ];

  // 8. Reward History (Vault items: unredeemed coupons + redeemed treasures)
  const rewardHistory: RewardHistoryItem[] = [
    {
      id: 'rh-1',
      name: '5-Min Break Scroll',
      rarity: 'epic',
      source: 'Explore',
      timestamp: new Date(now.getTime() - 1.5 * 3600 * 1000).toISOString(),
      type: 'text',
      rewardText: 'Five guilt-free minutes off desk',
      redeemed: false,
      note: 'Cell Batch #3',
      sessionGoal: 50,
      sessionDuration: 50,
    },
    {
      id: 'rh-2',
      name: 'Hotpot / Movie / Dessert',
      rarity: 'SR',
      color: 'purple',
      source: 'Gacha',
      timestamp: subDays(now, 1).toISOString(),
      type: 'text',
      rewardText: 'Hotpot / Movie / Dessert',
      redeemed: false,
    },
    {
      id: 'rh-3',
      name: 'One Song Break',
      rarity: 'common',
      source: 'Explore',
      timestamp: subDays(now, 1).toISOString(),
      type: 'text',
      rewardText: 'Finish one song before resuming',
      redeemed: false,
      note: 'Daily Paper',
      sessionGoal: 25,
      sessionDuration: 25,
    },
    {
      id: 'rh-4',
      name: 'Pour-Over + Croissant',
      rarity: 'rare',
      source: 'Shop',
      timestamp: subDays(now, 2).toISOString(),
      type: 'text',
      rewardText: 'Coffee run downstairs',
      redeemed: false,
    },
    {
      id: 'rh-5',
      name: 'B Prize: Desk Mat',
      rarity: 'B Prize',
      color: 'purple',
      source: 'Gacha',
      timestamp: subDays(now, 3).toISOString(),
      type: 'text',
      rewardText: 'New desk mat or cushion',
      redeemed: true,
    },
    {
      id: 'rh-6',
      name: 'Talent Shard',
      rarity: 'legendary',
      source: 'Explore',
      timestamp: subDays(now, 4).toISOString(),
      type: 'item',
      amount: 1,
      redeemed: true,
      note: 'Read 15 Papers',
    },
    {
      id: 'rh-7',
      name: 'Streak Shield',
      rarity: 'legendary',
      source: 'Explore',
      timestamp: subDays(now, 6).toISOString(),
      type: 'item',
      itemType: 'death_defying_medal',
      amount: 1,
      redeemed: true,
    },
    {
      id: 'rh-8',
      name: 'Movie Night',
      rarity: 'common',
      source: 'Shop',
      timestamp: subDays(now, 7).toISOString(),
      type: 'text',
      rewardText: 'Full evening off from thesis',
      redeemed: true,
    },
  ];

  // 9. Transaction History
  const transactionHistory: Transaction[] = [
    {
      id: 'tx-1',
      timestamp: new Date(now.getTime() - 45 * 60 * 1000).toISOString(),
      type: 'coins',
      amount: 50,
      reason: 'Focus session completed',
    },
    {
      id: 'tx-2',
      timestamp: new Date(now.getTime() - 45 * 60 * 1000).toISOString(),
      type: 'xp',
      amount: 95,
      reason: 'Focus session completed',
    },
    {
      id: 'tx-3',
      timestamp: new Date(now.getTime() - 3 * 3600 * 1000).toISOString(),
      type: 'coins',
      amount: 60,
      reason: 'Completed: Daily Paper',
    },
    {
      id: 'tx-4',
      timestamp: subDays(now, 1).toISOString(),
      type: 'coins',
      amount: -100,
      reason: 'Gacha: Standard',
    },
    {
      id: 'tx-5',
      timestamp: subDays(now, 2).toISOString(),
      type: 'coins',
      amount: -180,
      reason: 'Shop: Pour-Over + Croissant',
    },
    {
      id: 'tx-6',
      timestamp: subDays(now, 4).toISOString(),
      type: 'coins',
      amount: 100,
      reason: 'Completed: Read 15 Papers',
    },
  ];

  // 10. Pending Reward Chest (1 chest ready to open on Explore view)
  const pendingRewardChest = [
    {
      session: history[0],
      choices: [
        INITIAL_REWARD_POOL[7], // Tiny Scroll (rare, 30 XP)
        INITIAL_REWARD_POOL[9], // Small Wallet (epic, 5 Gold Coins)
        INITIAL_REWARD_POOL[12], // Talent Shard (legendary)
        INITIAL_REWARD_POOL[11], // Five-Minute Scroll (epic)
      ],
    },
  ];

  // 11. Fellowship / Guild Preview Data
  const lastTeamData = {
    team: {
      id: 'GUILD-ASTRAL-01',
      name: 'Astral Vanguard',
      description: 'Grad students & builders checking in daily.',
      createdAt: subDays(now, 30).getTime(),
      myUserId: 'demo-scholar-aria',
      config: {
        permission: 'captain_only',
        targetType: 'weekly_time',
        targetValue: 3600,
        rewardType: 'text',
        rewardContent: 'Weekend hotpot & board games',
        joinRule: 'direct',
        resetTime: '04:00',
      },
      members: [
        {
          userId: 'demo-scholar-aria',
          uniqueId: 'ID-ARIA7',
          name: 'Archmage Aria',
          avatar: 'wizard',
          title: 'Grand Chronomancer',
          bio: 'Thesis & daily 5k.',
          level: 42,
          joinedAt: subDays(now, 30).getTime(),
          totalFocusTime: 4280,
          cycleFocusTime: 1120,
          cycleKey: currentWeekStr,
          isCaptain: true,
          lastActive: now.getTime() - 10 * 60 * 1000,
        },
        {
          userId: 'demo-scholar-kaelen',
          uniqueId: 'ID-KAEL2',
          name: 'Sir Kaelen',
          avatar: 'knight',
          title: 'Iron Vanguard',
          bio: 'Backend dev & weekend gamer.',
          level: 38,
          joinedAt: subDays(now, 28).getTime(),
          totalFocusTime: 3890,
          cycleFocusTime: 960,
          cycleKey: currentWeekStr,
          isCaptain: false,
          lastActive: now.getTime() - 35 * 60 * 1000,
        },
        {
          userId: 'demo-scholar-lyra',
          uniqueId: 'ID-LYRA9',
          name: 'Lyra the Scribe',
          avatar: 'sage',
          title: 'Lorekeeper',
          bio: 'Neuroscience & sketching.',
          level: 35,
          joinedAt: subDays(now, 25).getTime(),
          totalFocusTime: 3420,
          cycleFocusTime: 850,
          cycleKey: currentWeekStr,
          isCaptain: false,
          lastActive: now.getTime() - 2 * 3600 * 1000,
        },
        {
          userId: 'demo-scholar-orion',
          uniqueId: 'ID-ORIO4',
          name: 'Orion Vance',
          avatar: 'alchemist',
          title: 'Arcane Alchemist',
          bio: 'Stats & pour-over coffee.',
          level: 31,
          joinedAt: subDays(now, 19).getTime(),
          totalFocusTime: 2760,
          cycleFocusTime: 620,
          cycleKey: currentWeekStr,
          isCaptain: false,
          lastActive: now.getTime() - 4 * 3600 * 1000,
        },
      ],
    },
    messages: [
      {
        id: 'tm-1',
        userId: 'demo-scholar-kaelen',
        name: 'Sir Kaelen',
        avatar: 'knight',
        content: 'Finished three blocks—CSV export finally passes.',
        timestamp: now.getTime() - 2 * 3600 * 1000,
      },
      {
        id: 'tm-2',
        userId: 'demo-scholar-aria',
        name: 'Archmage Aria',
        avatar: 'wizard',
        content: 'Replicates lined up today! Heading to the lab after lunch.',
        timestamp: now.getTime() - 95 * 60 * 1000,
      },
      {
        id: 'tm-3',
        userId: 'demo-scholar-lyra',
        name: 'Lyra the Scribe',
        avatar: 'sage',
        content: 'Only 40 min left for our weekly goal—who takes the anchor leg?',
        timestamp: now.getTime() - 40 * 60 * 1000,
      },
    ],
    events: [
      {
        id: 'te-1',
        type: 'focus',
        content: 'Archmage Aria completed 50 min focus (+50m this week)',
        timestamp: now.getTime() - 45 * 60 * 1000,
      },
      {
        id: 'te-2',
        type: 'focus',
        content: 'Sir Kaelen completed 25 min focus (+25m this week)',
        timestamp: now.getTime() - 110 * 60 * 1000,
      },
      {
        id: 'te-3',
        type: 'focus',
        content: 'Lyra the Scribe completed 50 min focus (+50m this week)',
        timestamp: now.getTime() - 3 * 3600 * 1000,
      },
    ],
  };

  // 12. Sage AI Conversations
  const sageConversations = [
    {
      id: 'sage-conv-1',
      title: 'Weekly Schedule',
      updatedAt: now.getTime() - 3 * 3600 * 1000,
      messages: [
        {
          role: 'user' as const,
          content: 'Methods draft is due this week and I still need one more cell batch. How should I split my days?',
          timestamp: now.getTime() - 3.2 * 3600 * 1000,
        },
        {
          role: 'assistant' as const,
          content:
            'Keep mornings for bench work and afternoons for writing:\n\n- **08:30–11:30 Lab**: Run cell batch #3 while timing is strict.\n- **14:00–16:00 Write**: Fill the materials & methods template without waiting for final plots.\n- **Evenings**: Keep light—vocab or sketching instead of heavy drafting.',
          timestamp: now.getTime() - 3.1 * 3600 * 1000,
        },
      ],
    },
  ];

  const state: AppState = {
    level: 42,
    xp: 840,
    coins: 4850,
    talentPoints: 5,
    deathDefyingMedals: 3,
    doubleXpCards: 2,
    doubleXpActive: true,
    currentDungeonId: 'd-thesis-p2-1',
    history,
    rewardHistory,
    transactionHistory,
    lastStudyDate: todayStr,
    streak: 14,
    dailyFocusMinutes: 150,
    lastDailyReset: todayStr,
    lastWeeklyReset: currentWeekStr,
    lastMonthlyReset: currentMonthStr,
    patchedDays: [format(subDays(now, 9), 'yyyy-MM-dd')],
    dailyRerollUsed: false,
    inventory: ['coffee_bean', 'bookmark'],
    userName: 'Archmage Aria',
    userUniqueId: 'ID-ARIA7',
    userTitle: 'Grand Chronomancer',
    userBio: 'Thesis, running, sketching.',
    userAvatar: 'wizard',
    todayTodos,
    devModeEnabled: false,
    xpPerMinuteMode: 'fixed',
    xpPerMinute: 1,
    coinPerMinuteMode: 'fixed',
    coinsPerFocusMinute: 1,
    rewardChestIntervalMinutes: 25,
    theme: 'daylight',
    autoTheme: false,
    dayTheme: 'daylight',
    nightTheme: 'night',
    autoThemeDayStart: '08:00',
    autoThemeNightStart: '20:00',
    heatmapScaleMax: 8,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    gachaAnimation: 'card',
    ichibanAnimation: 'scratch',
    gachaAllowOverlap: false,
    defaultMarkdownEnabled: true,
    efficiencyRatingConfig: {
      autoCalculateOnOpen: true,
      maxDistractionsPerHour: 10,
      completionRateWeight: 70,
      focusQualityWeight: 30,
      ratingDisplayPreference: 'efficiency',
      targetTimeMode: 'daily_goal',
      capMetrics: true,
    },
    requireFocusConfirmation: false,
    timerBannerCompactMode: false,
    timerSkipVictoryMode: 'none',
    timerBannerShortcuts: ['pomodoro', 'short_break', 'long_break'],
    dailyLogs,
    journalBookmarks,
    reflectionTemplates: [
      {
        id: 'preset-1',
        name: 'Daily Review',
        content: '### Done Today\n- \n\n### Friction\n- \n\n### Tomorrow\n- ',
      },
      {
        id: 'preset-2',
        name: '3-2-1',
        content:
          '### 3 Wins\n1. \n2. \n3. \n\n### 2 Takeaways\n1. \n2. \n\n### 1 Focus Tomorrow\n1. ',
      },
      {
        id: 'preset-3',
        name: 'KISS Retro',
        content: '### Keep\n- \n\n### Improve\n- \n\n### Stop\n- \n\n### Start\n- ',
      },
    ],
    autoLoadTemplateId: 'preset-1',
    autoLoadTemplateMode: 'empty',
    rewardPoolMode: 'fixed',
    rewardPool: INITIAL_REWARD_POOL,
    pendingRewardChest,
    shopItems: [
      {
        id: 'shop-1',
        name: 'Pour-Over + Croissant',
        price: 180,
        description: 'Coffee run downstairs',
      },
      {
        id: 'shop-2',
        name: 'Movie / Anime Night',
        price: 500,
        description: 'One evening off from thesis',
      },
      {
        id: 'shop-3',
        name: 'Artbook / Paperback',
        price: 1200,
        description: 'Pick one off the wishlist',
      },
      {
        id: 'shop-4',
        name: 'New Keycap Set',
        price: 2500,
        description: 'Fresh desk feel',
      },
      {
        id: 'shop-5',
        name: 'Weekend Getaway',
        price: 8000,
        description: 'Two days, no laptop',
      },
    ],
    gachaPools: [
      {
        id: 'standard_gacha',
        name: 'Standard Pool',
        type: 'gacha',
        cost: 100,
        rarities: [
          { id: 'SSR', name: 'SSR', color: 'amber', weight: 5, rarityValue: 5 },
          { id: 'SR', name: 'SR', color: 'purple', weight: 15, rarityValue: 4 },
          { id: 'R', name: 'R', color: 'blue', weight: 80, rarityValue: 3 },
        ],
        items: [
          { rarity: 'SSR', name: 'Lego / New Gear / Weekend Trip', rarityValue: 5 },
          { rarity: 'SR', name: 'Hotpot / Movie / Dessert', rarityValue: 4 },
          { rarity: 'R', name: '1h Gaming / 15m Nap / Snack', rarityValue: 3 },
        ],
      },
      {
        id: 'ichiban_1',
        name: 'Ichiban Kuji',
        type: 'ichiban',
        cost: 50,
        items: [
          { rarity: 'A Prize', name: 'Figure / Artbook', count: 1, initialCount: 1, color: 'amber', rarityValue: 5 },
          { rarity: 'B Prize', name: 'Desk Mat / Cushion', count: 1, initialCount: 2, color: 'purple', rarityValue: 4 },
          { rarity: 'C Prize', name: 'Tea Tin / Standee', count: 4, initialCount: 5, color: 'blue', rarityValue: 3 },
          { rarity: 'D Prize', name: '30m Gaming Pass', count: 9, initialCount: 12, color: 'emerald', rarityValue: 2 },
          { rarity: 'LastOne', name: 'ANC Headphones', count: 1, initialCount: 1, color: 'rose', rarityValue: 6 },
        ],
      },
    ],
    activeGachaPoolId: 'standard_gacha',
    activeIchibanPoolId: 'ichiban_1',
    sagePrompts: DEFAULT_SAGE_PROMPTS,
    sageConversations,
    activeSageConversationId: 'sage-conv-1',
    workstationLocations: ['Lab', 'Library', 'Home'],
    workstationLogs,
    dailyProgressGoal: 200,
    useSameDailyProgressGoalEveryDay: true,
    statsViewOpts: {
      showDailyBar: true,
      showWeeklyBar: true,
      showRoutineTracker: true,
      showWorkstationTracker: true,
      showSleepTracker: true,
      showTagTracker: true,
      showHeatmap: true,
      averageCalculationBase: 'active_days',
      yAxisMaxMode: 'dynamic',
    },
    tags,
    lastTeamData,
    account: null,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };

  return { state, dungeons, majorDungeons };
}

export function loadPreviewDemoDataIntoStorage(): void {
  const existingMain = localStorage.getItem('scholars_dungeon_state');
  const existingDungeons = localStorage.getItem('scholars_dungeon_state_dungeons');
  const existingMajors = localStorage.getItem('scholars_dungeon_state_major_dungeons');

  // Preserve non-demo backup if not already backed up
  if (existingMain && !localStorage.getItem(PRE_DEMO_BACKUP_KEY)) {
    try {
      const parsed = JSON.parse(existingMain);
      if (parsed?.userUniqueId !== 'ID-ARIA7') {
        localStorage.setItem(
          PRE_DEMO_BACKUP_KEY,
          JSON.stringify({
            state: existingMain,
            dungeons: existingDungeons || '[]',
            majorDungeons: existingMajors || '[]',
          })
        );
      }
    } catch {
      // ignore parse errors
    }
  }

  const demo = buildPreviewDemoData(new Date());
  localStorage.setItem('scholars_dungeon_state', JSON.stringify(demo.state));
  localStorage.setItem('scholars_dungeon_state_dungeons', JSON.stringify(demo.dungeons));
  localStorage.setItem('scholars_dungeon_state_major_dungeons', JSON.stringify(demo.majorDungeons));
  // Clear any cached header stopwatch event name so the new concise demo loads cleanly
  localStorage.removeItem('timer_stopwatch_state');
  localStorage.setItem(DEMO_SEEDED_FLAG_KEY, 'true');
}

export function restorePreDemoBackupFromStorage(): boolean {
  const raw = localStorage.getItem(PRE_DEMO_BACKUP_KEY);
  if (!raw) return false;
  try {
    const backup = JSON.parse(raw);
    if (backup.state) {
      localStorage.setItem('scholars_dungeon_state', backup.state);
      localStorage.setItem('scholars_dungeon_state_dungeons', backup.dungeons || '[]');
      localStorage.setItem('scholars_dungeon_state_major_dungeons', backup.majorDungeons || '[]');
      localStorage.removeItem(PRE_DEMO_BACKUP_KEY);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function downloadPreviewDemoJsonFile(): void {
  const demo = buildPreviewDemoData(new Date());
  const exportPayload = {
    ...demo.state,
    dungeons: demo.dungeons,
    majorDungeons: demo.majorDungeons,
  };
  const dataStr =
    'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportPayload, null, 2));
  const downloadAnchorNode = document.createElement('a');
  downloadAnchorNode.setAttribute('href', dataStr);
  downloadAnchorNode.setAttribute('download', 'scholars_dungeon_preview_demo.json');
  document.body.appendChild(downloadAnchorNode);
  downloadAnchorNode.click();
  downloadAnchorNode.remove();
}
