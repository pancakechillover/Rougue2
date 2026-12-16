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

export const PRE_DEMO_BACKUP_KEY = 'scholars_dungeon_pre_demo_backup';
export const DEMO_SEEDED_FLAG_KEY = 'scholars_dungeon_preview_seeded_v1';

export interface PreviewDemoBundle {
  state: AppState;
  dungeons: Dungeon[];
  majorDungeons: MajorDungeon[];
}

/**
 * Showcase dataset for the preview build.
 *
 * The copy here is deliberately short and plain. It is meant to read like a
 * real student's own backlog — a thesis, a part-time coding job, running, and
 * drawing — not like a product brochure. Keep names to a few characters and
 * descriptions to one clause; anything longer starts to look written by a
 * machine rather than lived by a person.
 */
export function buildPreviewDemoData(baseDate: Date = new Date()): PreviewDemoBundle {
  const now = baseDate;
  const todayStr = format(now, 'yyyy-MM-dd');
  const currentWeekStr = format(now, 'yyyy-' + Math.ceil(now.getDate() / 7));
  const currentMonthStr = format(now, 'yyyy-MM');

  // 1. Tags — six are everyday categories, two keep the remaining palette slots.
  const tags: Tag[] = [
    { id: 'tag-research', name: '论文', color: 'indigo' },
    { id: 'tag-coding', name: '代码', color: 'sky' },
    { id: 'tag-fitness', name: '运动', color: 'teal' },
    { id: 'tag-reading', name: '文献', color: 'violet' },
    { id: 'tag-writing', name: '写稿', color: 'amber' },
    { id: 'tag-art', name: '画画', color: 'rose' },
    { id: 'tag-lang', name: '英语', color: 'cyan' },
    { id: 'tag-archived', name: '旧课', color: 'fuchsia', archived: true },
  ];

  // 2. Major Goals (Active finalized, Active routine, Active unfinalized, Completed, Archived)
  const majorDungeons: MajorDungeon[] = [
    {
      id: 'm-thesis',
      name: '毕设',
      description: '细胞实验、数据、写稿，六月前交',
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
      name: '每天',
      description: '跑步、一篇文献、英语、画画',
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
      name: '代码',
      description: 'Admax 的后端，边做边学',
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
      name: '生物制药期中',
      description: '药理、药剂、计算题',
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
      name: '上学期',
      description: '遗传学、植物学，留着不删',
      status: 'archived',
      isFinalized: true,
      completedAt: subDays(now, 24).toISOString(),
      tags: ['tag-archived'],
      rewards: [{ type: 'coins', amount: 200 }],
    },
  ];

  // 3. Multi-Tier Sub-Dungeons (including 3-level nested hierarchy, routines, open-ended, completed, archived)
  const dungeons: Dungeon[] = [
    // Under 毕设: 第一阶段 folder + children
    {
      id: 'd-thesis-p1',
      name: '第一阶段：摸清方法',
      description: '先把师姐的流程跟着走一遍',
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
      name: '精读 15 篇文献',
      description: '读完记三行，攒够写综述',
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
      name: '复现师姐的预实验',
      description: '条件照抄，看能不能重复出来',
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
      tags: ['tag-coding'],
    },
    // Under 毕设: 第二阶段 folder + children
    {
      id: 'd-thesis-p2',
      name: '第二阶段：正式实验',
      description: '三个重复，别手抖',
      targetMinutes: 400,
      totalFocusTime: 150,
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 200 }],
      isLongTerm: true,
      status: 'active',
      parentId: 'm-thesis',
      tags: ['tag-coding'],
    },
    {
      id: 'd-thesis-p2-1',
      name: '跑第三批细胞',
      description: '前一天复苏，别忘了',
      targetMinutes: 250,
      totalFocusTime: 100,
      deadline: format(addDays(now, 6), 'yyyy-MM-dd'),
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [
        { type: 'coins', amount: 180 },
      ],
      isLongTerm: true,
      status: 'active',
      parentId: 'd-thesis-p2',
      tags: ['tag-coding'],
    },
    {
      id: 'd-thesis-p2-2',
      name: '整理 WB 条带',
      description: '灰度值导出来算比值',
      targetMinutes: 150,
      totalFocusTime: 50,
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [{ type: 'coins', amount: 100 }],
      isLongTerm: true,
      status: 'active',
      parentId: 'd-thesis-p2',
    },
    // Direct leaf under 毕设
    {
      id: 'd-thesis-p3',
      name: '写方法部分',
      description: '先照着模板填，写完再改',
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

    // Under 每天: 日常与每周
    {
      id: 'd-routine-run',
      name: '早上跑步',
      description: '五公里，走也算',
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
      name: '读一篇文献',
      description: '一天一篇，三行笔记',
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
      name: '背单词',
      description: '25 分钟，别开手机',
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
      name: '画画练习',
      description: '人体速写，一周三张',
      targetMinutes: 125,
      totalFocusTime: 75,
      rewardCoins: 0,
      rewardXP: 0,
      rewardText: '',
      rewards: [
        { type: 'coins', amount: 120 },
        { type: 'text', amount: 1, rewardText: '解锁 30 分钟翻画册' },
      ],
      isLongTerm: true,
      status: 'active',
      parentId: 'm-routine',
      isRoutine: true,
      routineType: 'weekly',
      lastRoutineReset: currentWeekStr,
      tags: ['tag-art'],
    },

    // Under 代码: Unfinalized Major Goal
    {
      id: 'd-rust-1',
      name: '搭后端框架',
      description: '接口能跑通就行',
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
      name: 'Admax 导出功能',
      description: 'Excel 导出，卡在格式上',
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
      name: '调性能',
      description: '慢就查，没终点',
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

    // Under 生物制药期中
    {
      id: 'd-stat-1',
      name: '药理计算题 1-4 章',
      description: '做完自己对答案',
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
      name: '药剂学思维导图',
      description: '自己画一遍，别抄',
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
      tags: ['tag-coding', 'tag-research'],
    },

    // Under 上学期
    {
      id: 'd-arch-1',
      name: '遗传学课件整理',
      description: '期末整理的，留着以后翻',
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
      name: '每周整理笔记',
      description: '散的东西收一起',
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

  // 4. Generate 30 days of Study Sessions (including 4 sessions today & unbroken 14-day streak)
  const history: StudySession[] = [];
  const dungeonCycle: {
    id: string;
    tags: string[];
    notes: string[];
  }[] = [
    {
      id: 'd-routine-run',
      tags: ['tag-fitness'],
      notes: ['五公里，最后一公里是靠走完的。', '沿着操场跑，今天风小。', '跑完拉伸十分钟，腿不酸了。'],
    },
    {
      id: 'd-routine-paper',
      tags: ['tag-reading', 'tag-research'],
      notes: ['读了篇自噬的综述，记了三行。', '看到睡着，起来硬着头皮看完。', '把两篇方法部分的差异记下来了。'],
    },
    {
      id: 'd-thesis-p2-1',
      tags: ['tag-coding', 'tag-research'],
      notes: ['细胞长得还行，换了次培养液。', '计数又数错一遍。', '传代，这次标记写仔细了。'],
    },
    {
      id: 'd-thesis-p1-2',
      tags: ['tag-coding', 'tag-research'],
      notes: ['按原来的条件重跑一遍。', '数据跟师姐的对不上，再看。', '把参数一条条抄进记录本。'],
    },
    {
      id: 'd-rust-2',
      tags: ['tag-coding'],
      notes: ['导出写了一半，格式还是歪的。', '翻了半天文档，字段对不上。', '把报错贴进搜索框，总算找到原因。'],
    },
    {
      id: 'd-thesis-p3',
      tags: ['tag-writing', 'tag-research'],
      notes: ['方法部分写了两段，删了一段。', '把图注改短了。', '照着模板把材料那节填完。'],
    },
    {
      id: 'd-routine-art',
      tags: ['tag-art'],
      notes: ['画了三张手，还是画不好。', '临了一张人体速写。', '调了半天色，颜色还是脏。'],
    },
    {
      id: 'd-routine-lang',
      tags: ['tag-lang'],
      notes: ['背了 40 个，忘了 15 个。', '听力放两遍才对一半。', '把这周生词过了一遍。'],
    },
  ];

  const rewardCardNames = [
    { name: '学习宝石', icon: 'Gem' },
    { name: '小卷轴', icon: 'Scroll' },
    { name: '铜板袋', icon: 'Coins' },
    { name: '小钱包', icon: 'Wallet' },
    { name: '咖啡豆', icon: 'Coffee' },
    { name: '幸运硬币', icon: 'Coins' },
  ];

  for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
    // Skip a couple of days > 15 days ago so streak is cleanly 14 days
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
      const baseCoins = focusDuration === 50 ? 28 : 14;
      const coinsEarned = baseCoins;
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
        ...(sIdx === sessionsCount - 1 && sessionsCount >= 5
          ? {
              triggeredTalents: {
                perfectTheory: { xp: 180, coins: 90 },
              },
            }
          : {}),
      });
    }
  }

  // Sort history newest-first
  history.sort((a, b) => new Date(b.endTime || b.timestamp).getTime() - new Date(a.endTime || a.timestamp).getTime());

  // 5. Workstation Check-in Logs (past 14 days across 实验室 / 图书馆 / 家)
  const workstationLogs: Record<string, WorkstationInterval[]> = {};
  const locations = ['实验室', '图书馆', '家'];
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
        note: `上午在${loc1}，做实验和看文献`,
      },
      {
        id: `ws-${daysAgo}-pm`,
        date: dateStr,
        startTime: afternoonStart.toISOString(),
        endTime: afternoonEnd.toISOString(),
        durationMinutes: 260,
        location: loc2,
        note: `下午在${loc2}写东西`,
      },
    ];
  }

  // 6. Daily Logs (Sleep Tracker + Mood + Efficiency Rating + Markdown Journals)
  const dailyLogs: Record<string, DailyLog> = {};
  const moodPool = ['focused', 'productive', 'great', 'inspired', 'good'];
  const journalTitles = [
    '跑完步状态好一截',
    '数据能看',
    '读文献读到困',
    '导出跑通了',
    '画了一晚上',
    '方法部分写完了',
    '今天有点摆',
  ];
  // Short, uneven, first-person. Real journals are not four tidy sections.
  const reflectionPool = [
    '早上五公里，回来洗个澡就开始干活，一上午是这周状态最好的。\n\n下午计数又数错一次，重来。烦，但也就那样。\n\n明天先把条带整理完。',
    '读文献读到犯困，趴桌上睡了二十分钟才缓过来。\n\n晚上导出写了一半，格式还是歪的。',
    '今天基本没学习。下午画了三个小时，还是画不好，但挺开心。\n\n明天补回来。',
    '在实验室待了一整天，数据比预想的好。\n\n晚上跟室友出去吃了顿饭，回来倒头就睡。',
    '早起失败，九点才起来。效率一般，但至少把方法那节填完了。',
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
    // The app stores efficiency as a 0-5 rating; the percentage is only a
    // presentation of it (rating / 5 * 100). Writing 82 here made every seeded
    // day render as "1640%", so the scale is converted before it is stored.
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
      title: '早上跑步',
      dungeonId: 'd-routine-run',
      completed: true,
      durationMinutes: 30,
      date: todayStr,
      source: 'routine',
      tags: ['tag-fitness'],
    },
    {
      id: 'todo-2',
      title: '读一篇文献',
      dungeonId: 'd-routine-paper',
      completed: true,
      durationMinutes: 60,
      date: todayStr,
      source: 'routine',
      tags: ['tag-reading', 'tag-research'],
    },
    {
      id: 'todo-3',
      title: '跑第三批细胞',
      dungeonId: 'd-thesis-p2-1',
      completed: true,
      durationMinutes: 50,
      date: todayStr,
      source: 'expedition',
      tags: ['tag-coding', 'tag-research'],
    },
    {
      id: 'todo-4',
      title: '复现师姐的预实验',
      dungeonId: 'd-thesis-p1-2',
      completed: false,
      durationMinutes: 50,
      date: todayStr,
      source: 'ddl',
      tags: ['tag-coding'],
    },
    {
      id: 'todo-5',
      title: '写方法部分',
      dungeonId: 'd-thesis-p3',
      completed: false,
      durationMinutes: 30,
      date: todayStr,
      source: 'manual',
      tags: ['tag-writing'],
    },
  ];


  // 9. Reward History (Vault items: unredeemed coupons + redeemed treasures)
  const rewardHistory: RewardHistoryItem[] = [
    {
      id: 'rh-1',
      name: '五分钟摸鱼卡',
      rarity: 'epic',
      source: 'Explore',
      timestamp: new Date(now.getTime() - 1.5 * 3600 * 1000).toISOString(),
      type: 'text',
      rewardText: '刷五分钟手机，然后回去干活',
      redeemed: false,
      note: '跑第三批细胞',
      sessionGoal: 50,
      sessionDuration: 50,
    },
    {
      id: 'rh-2',
      name: '火锅 / 电影 / 甜品',
      rarity: 'SR',
      color: 'purple',
      source: 'Gacha',
      timestamp: subDays(now, 1).toISOString(),
      type: 'text',
      rewardText: '火锅 / 电影 / 甜品',
      redeemed: false,
    },
    {
      id: 'rh-3',
      name: '一首歌',
      rarity: 'common',
      source: 'Explore',
      timestamp: subDays(now, 1).toISOString(),
      type: 'text',
      rewardText: '听完一首歌再继续',
      redeemed: false,
      note: '读一篇文献',
      sessionGoal: 25,
      sessionDuration: 25,
    },
    {
      id: 'rh-4',
      name: '手冲咖啡 + 可颂',
      rarity: 'rare',
      source: 'Shop',
      timestamp: subDays(now, 2).toISOString(),
      type: 'text',
      rewardText: '下楼买杯手冲，配个可颂',
      redeemed: false,
    },
    {
      id: 'rh-5',
      name: 'B 赏：靠垫 / 桌垫',
      rarity: 'B Prize',
      color: 'purple',
      source: 'Gacha',
      timestamp: subDays(now, 3).toISOString(),
      type: 'text',
      rewardText: '靠垫 / 桌垫',
      redeemed: true,
    },
    {
      id: 'rh-6',
      name: '天赋碎片',
      rarity: 'legendary',
      source: 'Explore',
      timestamp: subDays(now, 4).toISOString(),
      type: 'item',
      amount: 1,
      redeemed: true,
      note: '精读 15 篇文献',
    },
    {
      id: 'rh-7',
      name: '免死金牌',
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
      name: '看场电影',
      rarity: 'common',
      source: 'Shop',
      timestamp: subDays(now, 7).toISOString(),
      type: 'text',
      rewardText: '一整晚不想论文',
      redeemed: true,
    },
  ];

  // 10. Transaction History
  const transactionHistory: Transaction[] = [
    {
      id: 'tx-1',
      timestamp: new Date(now.getTime() - 45 * 60 * 1000).toISOString(),
      type: 'coins',
      amount: 28,
      reason: '专注结束',
    },
    {
      id: 'tx-2',
      timestamp: new Date(now.getTime() - 45 * 60 * 1000).toISOString(),
      type: 'xp',
      amount: 95,
      reason: '专注结束',
    },
    {
      id: 'tx-3',
      timestamp: new Date(now.getTime() - 3 * 3600 * 1000).toISOString(),
      type: 'coins',
      amount: 60,
      reason: '完成：读一篇文献',
    },
    {
      id: 'tx-4',
      timestamp: subDays(now, 1).toISOString(),
      type: 'coins',
      amount: -100,
      reason: '抽卡：常规',
    },
    {
      id: 'tx-5',
      timestamp: subDays(now, 2).toISOString(),
      type: 'coins',
      amount: -180,
      reason: '购买：手冲咖啡 + 可颂',
    },
    {
      id: 'tx-6',
      timestamp: subDays(now, 4).toISOString(),
      type: 'coins',
      amount: 100,
      reason: '完成：精读 15 篇文献',
    },
  ];

  // 11. Pending Reward Chest (1 chest ready to open on Explore view!)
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

  // 12. Fellowship / Guild Preview Data
  const lastTeamData = {
    team: {
      id: 'GUILD-ASTRAL-01',
      name: 'Astral Vanguard',
      description: '一起打卡的研究生和打工人。',
      createdAt: subDays(now, 30).getTime(),
      myUserId: 'demo-scholar-aria',
      config: {
        permission: 'captain_only',
        targetType: 'weekly_time',
        targetValue: 3600, // 60 hours weekly team goal
        rewardType: 'text',
        rewardContent: '周末火锅 + 桌游',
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
          bio: '毕设 + 每天五公里。',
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
          bio: '写后端的，周末打游戏。',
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
          bio: '神经科学 + 画画。',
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
          bio: '统计 + 手冲咖啡。',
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
        content: '刚做完三个番茄，导出终于跑通了。你那边呢？',
        timestamp: now.getTime() - 2 * 3600 * 1000,
      },
      {
        id: 'tm-2',
        userId: 'demo-scholar-aria',
        name: 'Archmage Aria',
        avatar: 'wizard',
        content: '今天数据对上了，下午去实验室补一组。',
        timestamp: now.getTime() - 95 * 60 * 1000,
      },
      {
        id: 'tm-3',
        userId: 'demo-scholar-lyra',
        name: 'Lyra the Scribe',
        avatar: 'sage',
        content: '周目标还差 40 分钟，谁来最后一棒。',
        timestamp: now.getTime() - 40 * 60 * 1000,
      },
    ],
    events: [
      {
        id: 'te-1',
        type: 'focus',
        content: 'Archmage Aria 完成 50 分钟专注（本周 +50）',
        timestamp: now.getTime() - 45 * 60 * 1000,
      },
      {
        id: 'te-2',
        type: 'focus',
        content: 'Sir Kaelen 完成 25 分钟专注（本周 +25）',
        timestamp: now.getTime() - 110 * 60 * 1000,
      },
      {
        id: 'te-3',
        type: 'focus',
        content: 'Lyra the Scribe 完成 50 分钟专注（本周 +50）',
        timestamp: now.getTime() - 3 * 3600 * 1000,
      },
    ],
  };

  // 13. Sage AI Conversations
  const sageConversations = [
    {
      id: 'sage-conv-1',
      title: '这周怎么排',
      updatedAt: now.getTime() - 3 * 3600 * 1000,
      messages: [
        {
          role: 'user' as const,
          content: '这周要交方法部分，还想再补一组实验，怎么排比较好？',
          timestamp: now.getTime() - 3.2 * 3600 * 1000,
        },
        {
          role: 'assistant' as const,
          content:
            '上午给实验，下午给稿子，别反着来。\n\n- 8:30–11:30 实验室。细胞掐着时间点，中间别跑远。\n- 14:00–16:00 写方法。从材料那节开始，不用等数据齐。\n- 晚上不要安排写稿，你晚上写不出来。',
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
    userBio: '毕设、跑步、画画。',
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
        name: '常规复盘',
        content: '### 今天做了什么\n- \n\n### 哪里不行\n- \n\n### 明天\n- ',
      },
      {
        id: 'preset-2',
        name: '3-2-1',
        content:
          '### 做完的 3 件事\n1. \n2. \n3. \n\n### 2 个发现\n1. \n2. \n\n### 明天最想干的 1 件\n1. ',
      },
      {
        id: 'preset-3',
        name: 'KISS 复盘',
        content: '### 保持\n- \n\n### 改进\n- \n\n### 停止\n- \n\n### 开始\n- ',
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
        name: '手冲咖啡 + 可颂',
        price: 180,
        description: '下楼买一杯，配个可颂',
      },
      {
        id: 'shop-2',
        name: '看场电影 / 追番',
        price: 500,
        description: '一整晚不想论文',
      },
      {
        id: 'shop-3',
        name: '买本实体书 / 画册',
        price: 1200,
        description: '从收藏夹里挑一本',
      },
      {
        id: 'shop-4',
        name: '换套键帽 / 轴',
        price: 2500,
        description: '给键盘换个手感',
      },
      {
        id: 'shop-5',
        name: '周末出去玩两天',
        price: 8000,
        description: '不带电脑',
      },
    ],
    gachaPools: [
      {
        id: 'standard_gacha',
        name: '常规抽卡',
        type: 'gacha',
        cost: 100,
        rarities: [
          { id: 'SSR', name: 'SSR', color: 'amber', weight: 5, rarityValue: 5 },
          { id: 'SR', name: 'SR', color: 'purple', weight: 15, rarityValue: 4 },
          { id: 'R', name: 'R', color: 'blue', weight: 80, rarityValue: 3 },
        ],
        items: [
          { rarity: 'SSR', name: '乐高 / 新设备 / 周末旅行', rarityValue: 5 },
          { rarity: 'SR', name: '火锅 / 电影 / 甜品', rarityValue: 4 },
          { rarity: 'R', name: '一小时游戏 / 十五分钟午睡 / 零食', rarityValue: 3 },
        ],
      },
      {
        id: 'ichiban_1',
        name: '一番赏',
        type: 'ichiban',
        cost: 50,
        items: [
          { rarity: 'A Prize', name: '手办 / 画集', count: 1, initialCount: 1, color: 'amber', rarityValue: 5 },
          { rarity: 'B Prize', name: '靠垫 / 桌垫', count: 1, initialCount: 2, color: 'purple', rarityValue: 4 },
          { rarity: 'C Prize', name: '茶叶罐 / 立牌', count: 4, initialCount: 5, color: 'blue', rarityValue: 3 },
          { rarity: 'D Prize', name: '30 分钟游戏券', count: 9, initialCount: 12, color: 'emerald', rarityValue: 2 },
          { rarity: 'LastOne', name: '奖杯 / 降噪耳机', count: 1, initialCount: 1, color: 'rose', rarityValue: 6 },
        ],
      },
    ],
    activeGachaPoolId: 'standard_gacha',
    activeIchibanPoolId: 'ichiban_1',
    sagePrompts: DEFAULT_SAGE_PROMPTS,
    sageConversations,
    activeSageConversationId: 'sage-conv-1',
    workstationLocations: ['实验室', '图书馆', '家'],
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
