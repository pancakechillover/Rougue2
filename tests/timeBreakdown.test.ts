import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, Dungeon, MajorDungeon, StudySession, Tag } from '../src/types.ts';
import {
  aggregateTimeBreakdown,
  formatMinutesHHMM,
  getEffectiveTimerLocation,
  inferDayDeskBlocks,
  parseTime24,
} from '../src/lib/timeBreakdownUtils.ts';
import {
  evaluateForgottenWorkstationCheckout,
  getEffectiveDungeonLocation,
  getInheritedDungeonLocation,
  resolveWorkstationSnapEnd,
  resolveWorkstationSnapStart,
} from '../src/lib/workstationUtils.ts';

function isoLocal(dateStr: string, hhmm: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString();
}

function makeSession(
  id: string,
  dateStr: string,
  startHHMM: string,
  endHHMM: string,
  focusDuration: number,
  extra: Partial<StudySession> = {}
): StudySession {
  const startTime = isoLocal(dateStr, startHHMM);
  const endTime = isoLocal(dateStr, endHHMM);
  return {
    id,
    dungeonId: 'd1',
    duration: focusDuration,
    focusDuration,
    restDuration: 0,
    startTime,
    endTime,
    timestamp: endTime,
    assignedDateStr: dateStr,
    coinsEarned: 10,
    xpEarned: 100,
    distractions: { internal: 0, external: 0, unavoidable: 0 },
    ...extra,
  };
}

const baseTags: Tag[] = [
  { id: 't_code', name: 'Coding', color: 'indigo' },
  { id: 't_read', name: 'Reading', color: 'sky' },
];

const baseDungeons: Dungeon[] = [
  {
    id: 'd1',
    name: 'Algorithm Practice',
    rewardCoins: 10,
    rewardXP: 100,
    rewardText: '',
    isLongTerm: false,
    status: 'active',
    tags: ['t_code'],
  },
];

const baseMajors: MajorDungeon[] = [];

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    level: 1,
    xp: 0,
    coins: 0,
    talentPoints: 0,
    deathDefyingMedals: 0,
    currentDungeonId: null,
    history: [],
    rewardHistory: [],
    lastStudyDate: null,
    streak: 0,
    dailyFocusMinutes: 0,
    lastDailyReset: null,
    dailyRerollUsed: false,
    inventory: [],
    rewardPool: [],
    shopItems: [],
    gachaPools: [],
    workstationLocations: ['Home', 'Lab', 'Library'],
    workstationLogs: {},
    activeWorkstationSession: null,
    timeSettings: {
      morning: { start: 8, end: 12 },
      afternoon: { start: 14, end: 18 },
      night: { start: 20, end: 24 },
    },
    ...overrides,
  };
}

test('parseTime24 and formatMinutesHHMM handle standard and compact 24h strings', () => {
  assert.equal(parseTime24('09:30'), 570);
  assert.equal(parseTime24('9:05'), 545);
  assert.equal(parseTime24('1845'), 1125);
  assert.equal(parseTime24('24:00'), null);
  assert.equal(parseTime24('12:60'), null);
  assert.equal(parseTime24('abc'), null);
  assert.equal(formatMinutesHHMM(570), '09:30');
  assert.equal(formatMinutesHHMM(0), '00:00');
  assert.equal(formatMinutesHHMM(1439), '23:59');
});

test('getEffectiveTimerLocation prioritizes active check-in > task bound > same-day lastSessionLocation > undefined', () => {
  const now = new Date(2026, 10, 28, 14, 0, 0);
  const sameDayIso = new Date(2026, 10, 28, 10, 0, 0).toISOString();
  const prevDayIso = new Date(2026, 10, 27, 15, 0, 0).toISOString();

  assert.equal(
    getEffectiveTimerLocation(
      makeState({
        activeWorkstationSession: { id: 'a1', startTime: sameDayIso, location: 'Library' },
        lastSessionLocation: 'Lab',
        lastSessionLocationAt: sameDayIso,
      }),
      'Home',
      now
    ),
    'Library'
  );
  assert.equal(
    getEffectiveTimerLocation(
      makeState({
        activeWorkstationSession: null,
        lastSessionLocation: 'Lab',
        lastSessionLocationAt: sameDayIso,
      }),
      'Library',
      now
    ),
    'Library'
  );
  assert.equal(
    getEffectiveTimerLocation(
      makeState({
        activeWorkstationSession: null,
        lastSessionLocation: 'Lab',
        lastSessionLocationAt: sameDayIso,
      }),
      undefined,
      now
    ),
    'Lab'
  );
  // Yesterday's lastSessionLocation expires on a new settlement day
  assert.equal(
    getEffectiveTimerLocation(
      makeState({
        activeWorkstationSession: null,
        lastSessionLocation: 'Lab',
        lastSessionLocationAt: prevDayIso,
      }),
      undefined,
      now
    ),
    undefined
  );
  // Never silently fabricates "Home" when no location was chosen
  assert.equal(
    getEffectiveTimerLocation(
      makeState({
        activeWorkstationSession: null,
        lastSessionLocation: undefined,
      }),
      undefined,
      now
    ),
    undefined
  );
});

test('inferDayDeskBlocks auto-merges adjacent same-location focus sessions within threshold and splits on gap or location change', () => {
  const dateStr = '2026-11-28';
  const sessions = [
    makeSession('s1', dateStr, '09:00', '09:45', 45, { location: 'Lab' }),
    // 20m gap at same location -> merges at 30m, splits at 15m
    makeSession('s2', dateStr, '10:05', '10:50', 45, { location: 'Lab' }),
    // 10m gap but DIFFERENT location -> must split
    makeSession('s3', dateStr, '11:00', '11:30', 30, { location: 'Library' }),
    // 45m gap at same location -> splits at 30m, merges at 60m
    makeSession('s4', dateStr, '12:15', '12:45', 30, { location: 'Library' }),
  ];
  const state = makeState({ history: sessions });

  // Default 30m threshold: [s1+s2 at Lab], [s3 at Library], [s4 at Library]
  const blocks30 = inferDayDeskBlocks(dateStr, sessions, state, baseDungeons, baseMajors, baseTags, 30);
  assert.equal(blocks30.length, 3);
  assert.equal(blocks30[0].loc, 'Lab');
  assert.equal(blocks30[0].source, 'auto');
  assert.equal(blocks30[0].duration, 110); // 09:00 -> 10:50
  assert.equal(blocks30[0].focusMins, 90);
  assert.equal(blocks30[0].idleMins, 20);
  assert.equal(blocks30[1].loc, 'Library');
  assert.equal(blocks30[2].loc, 'Library');

  // 15m threshold: s1 and s2 split too -> 4 blocks
  const blocks15 = inferDayDeskBlocks(dateStr, sessions, state, baseDungeons, baseMajors, baseTags, 15);
  assert.equal(blocks15.length, 4);

  // 60m threshold: s3 and s4 merge -> 2 blocks
  const blocks60 = inferDayDeskBlocks(dateStr, sessions, state, baseDungeons, baseMajors, baseTags, 60);
  assert.equal(blocks60.length, 2);
  assert.equal(blocks60[1].loc, 'Library');
  assert.equal(blocks60[1].duration, 105); // 11:00 -> 12:45
  assert.equal(blocks60[1].focusMins, 60);
  assert.equal(blocks60[1].idleMins, 45);
});

test('manual workstation intervals absorb focus sessions with zero double-counting and historical sessions inherit interval location', () => {
  const dateStr = '2026-11-28';
  // Historical sessions without `location`
  const sInside = makeSession('s_in', dateStr, '09:15', '10:00', 45);
  const sOutside = makeSession('s_out', dateStr, '14:00', '14:30', 30);
  const state = makeState({
    history: [sInside, sOutside],
    workstationLogs: {
      [dateStr]: [
        {
          id: 'ws_1',
          date: dateStr,
          startTime: isoLocal(dateStr, '09:00'),
          endTime: isoLocal(dateStr, '11:00'),
          durationMinutes: 120,
          location: 'Library',
        },
      ],
    },
  });

  const blocks = inferDayDeskBlocks(
    dateStr,
    [sInside, sOutside],
    state,
    baseDungeons,
    baseMajors,
    baseTags,
    30
  );

  assert.equal(blocks.length, 2);

  // Manual block absorbs sInside -> total duration stays 120m (not 120+45), idle = 75m
  assert.equal(blocks[0].id, 'ws_1');
  assert.equal(blocks[0].manual, true);
  assert.equal(blocks[0].loc, 'Library');
  assert.equal(blocks[0].duration, 120);
  assert.equal(blocks[0].focusMins, 45);
  assert.equal(blocks[0].idleMins, 75);
  assert.equal(blocks[0].items.length, 1);
  assert.equal(blocks[0].items[0].baseLoc, 'Library');

  // Outside historical session without a chosen location stays unlocated (never forced to "Home")
  assert.equal(blocks[1].manual, false);
  assert.equal(blocks[1].unlocated, true);
  assert.equal(blocks[1].source, 'unlocated');
  assert.equal(blocks[1].loc, '');
  assert.equal(blocks[1].duration, 30);
  assert.equal(blocks[1].focusMins, 30);
  assert.equal(blocks[1].idleMins, 0);

  // Aggregation preserves Focus & Tag minutes for unlocated sessions while excluding them from By Location
  const agg = aggregateTimeBreakdown({
    range: 'day',
    anchorDate: new Date(2026, 10, 28),
    focusedWeekDay: null,
    selectedLocs: new Set(),
    selectedTags: new Set(),
    mergeGapMins: 30,
    state,
    dungeons: baseDungeons,
    majorDungeons: baseMajors,
    tags: baseTags,
  });
  assert.equal(agg.focus, 75); // 45 + 30
  assert.equal(agg.locList.length, 1);
  assert.equal(agg.locList[0].loc, 'Library');
  assert.equal(agg.locList[0].presence, 120);
});

test('explicitly re-assigning a session location decouples it from a different-location manual interval', () => {
  const dateStr = '2026-11-28';
  const sReassigned = makeSession('s_moved', dateStr, '09:15', '10:00', 45, { location: 'Lab' });
  const state = makeState({
    history: [sReassigned],
    workstationLogs: {
      [dateStr]: [
        {
          id: 'ws_home',
          date: dateStr,
          startTime: isoLocal(dateStr, '09:00'),
          endTime: isoLocal(dateStr, '11:00'),
          durationMinutes: 120,
          location: 'Home',
        },
      ],
    },
  });

  const blocks = inferDayDeskBlocks(dateStr, [sReassigned], state, baseDungeons, baseMajors, baseTags, 30);
  assert.equal(blocks.length, 2);
  const homeManual = blocks.find((b) => b.id === 'ws_home')!;
  const labAuto = blocks.find((b) => b.loc === 'Lab')!;
  assert.equal(homeManual.items.length, 0);
  assert.equal(labAuto.items.length, 1);
  assert.equal(labAuto.focusMins, 45);
});

test('edited overrides modify auto blocks while preserving auto bounds for Reset to Auto', () => {
  const dateStr = '2026-11-28';
  const s1 = makeSession('s1', dateStr, '09:00', '09:30', 30, { location: 'Home' });
  const state = makeState({
    history: [s1],
    timeBreakdownIntervalEdits: {
      [dateStr]: {
        'auto-s1': {
          startMin: 8 * 60 + 45,
          endMin: 10 * 60,
          location: 'Lab',
        },
      },
    },
  });

  const blocks = inferDayDeskBlocks(dateStr, [s1], state, baseDungeons, baseMajors, baseTags, 30);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].source, 'edited');
  assert.equal(blocks[0].edited, true);
  assert.equal(blocks[0].loc, 'Lab');
  assert.equal(blocks[0].autoLoc, 'Home');
  assert.equal(blocks[0].s, 8 * 60 + 45);
  assert.equal(blocks[0].e, 10 * 60);
  assert.equal(blocks[0].autoS, 9 * 60);
  assert.equal(blocks[0].autoE, 9 * 60 + 30);
  assert.equal(blocks[0].duration, 75);
  assert.equal(blocks[0].focusMins, 30);
  assert.equal(blocks[0].idleMins, 45);
});

test('aggregateTimeBreakdown supports 7d overview, single-day extraction, and location/tag filters', () => {
  const day1 = '2026-11-27';
  const day2 = '2026-11-28';
  const sessions = [
    makeSession('a', day1, '09:00', '10:00', 60, { location: 'Lab', tags: ['t_code'] }),
    makeSession('b', day2, '10:00', '10:30', 30, { location: 'Home', tags: ['t_read'] }),
    makeSession('c', day2, '10:45', '11:15', 30, { location: 'Home', tags: ['t_code'] }),
  ];
  const state = makeState({ history: sessions });
  const anchor = new Date(2026, 10, 28); // Nov 28, 2026

  // Full 7d aggregation
  const agg7d = aggregateTimeBreakdown({
    range: '7d',
    anchorDate: anchor,
    focusedWeekDay: null,
    selectedLocs: new Set(),
    selectedTags: new Set(),
    mergeGapMins: 30,
    state,
    dungeons: baseDungeons,
    majorDungeons: baseMajors,
    tags: baseTags,
  });
  assert.equal(agg7d.focus, 120);
  assert.equal(agg7d.idle, 15); // 10:30 -> 10:45 gap on day2
  assert.equal(agg7d.presence, 135);
  assert.equal(agg7d.locList.length, 2);

  // Extract day2 (index 6 in 7-day window ending Nov 28)
  const aggExtracted = aggregateTimeBreakdown({
    range: '7d',
    anchorDate: anchor,
    focusedWeekDay: 6,
    selectedLocs: new Set(),
    selectedTags: new Set(),
    mergeGapMins: 30,
    state,
    dungeons: baseDungeons,
    majorDungeons: baseMajors,
    tags: baseTags,
  });
  assert.equal(aggExtracted.focus, 60);
  assert.equal(aggExtracted.idle, 15);
  assert.equal(aggExtracted.presence, 75);
  assert.equal(aggExtracted.locList.length, 1);
  assert.equal(aggExtracted.locList[0].loc, 'Home');

  // Filter by location = Lab
  const aggLab = aggregateTimeBreakdown({
    range: '7d',
    anchorDate: anchor,
    focusedWeekDay: null,
    selectedLocs: new Set(['Lab']),
    selectedTags: new Set(),
    mergeGapMins: 30,
    state,
    dungeons: baseDungeons,
    majorDungeons: baseMajors,
    tags: baseTags,
  });
  assert.equal(aggLab.focus, 60);
  assert.equal(aggLab.presence, 60);
  assert.equal(aggLab.locList.length, 1);
  assert.equal(aggLab.locList[0].loc, 'Lab');
});

test('getEffectiveDungeonLocation resolves own location and inherits from parent sub/major dungeon', () => {
  const majors: MajorDungeon[] = [
    { id: 'm1', name: 'Research', description: '', status: 'active', defaultLocation: 'Lab' },
    { id: 'm2', name: 'Reading', description: '', status: 'active' },
  ];
  const dgs: Dungeon[] = [
    { id: 'd1', name: 'Experiments', parentId: 'm1', rewardCoins: 0, rewardXP: 0, rewardText: '', isLongTerm: false, status: 'active' },
    { id: 'd2', name: 'Writeup', parentId: 'd1', rewardCoins: 0, rewardXP: 0, rewardText: '', isLongTerm: false, status: 'active', defaultLocation: 'Library' },
    { id: 'd3', name: 'Deep Child', parentId: 'd1', rewardCoins: 0, rewardXP: 0, rewardText: '', isLongTerm: false, status: 'active' },
    { id: 'd4', name: 'Unbound', parentId: 'm2', rewardCoins: 0, rewardXP: 0, rewardText: '', isLongTerm: false, status: 'active' },
  ];

  assert.equal(getEffectiveDungeonLocation('m1', dgs, majors), 'Lab');
  assert.equal(getEffectiveDungeonLocation('d1', dgs, majors), 'Lab');
  assert.equal(getEffectiveDungeonLocation('d2', dgs, majors), 'Library');
  assert.equal(getEffectiveDungeonLocation('d3', dgs, majors), 'Lab');
  assert.equal(getEffectiveDungeonLocation('d4', dgs, majors), undefined);
  assert.equal(getInheritedDungeonLocation('d1', dgs, majors), 'Lab');
  assert.equal(getInheritedDungeonLocation('m2', dgs, majors), undefined);
});

test('resolveWorkstationSnapStart snaps within 1h to running timer or recent unlocated session without crossing prior intervals', () => {
  const dateStr = '2026-11-28';
  const now = new Date(isoLocal(dateStr, '14:20'));

  // 1. Snaps backward to active timer started 20m ago (within 1h)
  const timerStartMs = new Date(isoLocal(dateStr, '14:00')).getTime();
  const resTimer = resolveWorkstationSnapStart({
    now,
    runStartTimeMs: timerStartMs,
    location: 'Library',
  });
  assert.equal(resTimer.snappedFrom, 'timer');
  assert.equal(resTimer.startTime.getTime(), timerStartMs);

  // 2. Does NOT snap to timer started > 1h ago (13:10 -> 70m ago)
  const oldTimerMs = new Date(isoLocal(dateStr, '13:10')).getTime();
  const resOld = resolveWorkstationSnapStart({
    now,
    runStartTimeMs: oldTimerMs,
    location: 'Library',
  });
  assert.equal(resOld.snappedFrom, 'now');
  assert.equal(resOld.startTime.getTime(), now.getTime());

  // 3. Snaps to recent unlocated completed session within 1h and returns its id for location backfill
  const recentUnlocated = makeSession('s_recent', dateStr, '13:45', '14:10', 25);
  const diffLocSession = makeSession('s_other', dateStr, '13:30', '13:40', 10, { location: 'Home' });
  const resSess = resolveWorkstationSnapStart({
    now,
    runStartTimeMs: null,
    history: [diffLocSession, recentUnlocated],
    location: 'Library',
  });
  assert.equal(resSess.snappedFrom, 'session');
  assert.equal(resSess.startTime.getTime(), new Date(isoLocal(dateStr, '13:45')).getTime());
  assert.deepEqual(resSess.snappedSessionIds, ['s_recent']);
});

test('resolveWorkstationSnapEnd & evaluateForgottenWorkstationCheckout snap forgotten check-outs to last session end (±1h)', () => {
  const dateStr = '2026-11-28';
  const activeSession = {
    id: 'ws_active',
    startTime: isoLocal(dateStr, '09:00'),
    location: 'Library',
  };
  const s1 = makeSession('s1', dateStr, '09:05', '09:50', 45, { location: 'Library' });
  const s2 = makeSession('s2', dateStr, '10:00', '10:45', 45, { location: 'Library' });

  // Manual checkout 25m after last session -> snaps to 10:45
  const manualWithin = resolveWorkstationSnapEnd({
    activeSession,
    history: [s1, s2],
    now: new Date(isoLocal(dateStr, '11:10')),
    mode: 'manual',
  });
  assert.equal(manualWithin.snapped, true);
  assert.equal(manualWithin.endTime.getTime(), new Date(isoLocal(dateStr, '10:45')).getTime());
  assert.equal(manualWithin.durationMinutes, 105);

  // Manual checkout 80m after last session -> outside ±1h manual snap window
  const manualOutside = resolveWorkstationSnapEnd({
    activeSession,
    history: [s1, s2],
    now: new Date(isoLocal(dateStr, '12:05')),
    mode: 'manual',
  });
  assert.equal(manualOutside.snapped, false);

  // Forgotten checkout: 65m idle after last session while timer NOT running -> auto-closes snapped to 10:45
  const forgotten = evaluateForgottenWorkstationCheckout({
    activeSession,
    history: [s1, s2],
    isTimerRunning: false,
    now: new Date(isoLocal(dateStr, '11:50')),
  });
  assert.ok(forgotten);
  assert.equal(forgotten.reason, 'idle_after_session');
  assert.equal(forgotten.snappedToLastSession, true);
  assert.equal(forgotten.endTime.getTime(), new Date(isoLocal(dateStr, '10:45')).getTime());
  assert.equal(forgotten.durationMinutes, 105);

  // While timer IS actively running, idle check never auto-closes prematurely
  const whileRunning = evaluateForgottenWorkstationCheckout({
    activeSession,
    history: [s1, s2],
    isTimerRunning: true,
    now: new Date(isoLocal(dateStr, '11:50')),
  });
  assert.equal(whileRunning, null);

  // No sessions recorded during check-in -> falls back to max cap (4h) cleanly
  const noSessionsCap = evaluateForgottenWorkstationCheckout({
    activeSession,
    history: [],
    isTimerRunning: false,
    now: new Date(isoLocal(dateStr, '13:05')),
    maxSessionMinutes: 240,
  });
  assert.ok(noSessionsCap);
  assert.equal(noSessionsCap.reason, 'max_duration');
  assert.equal(noSessionsCap.snappedToLastSession, false);
  assert.equal(noSessionsCap.durationMinutes, 240);
});

test('aggregateTimeBreakdown exposes per-day blocks on dayRows in 7d mode even without focusedWeekDay', () => {
  const mon = '2026-11-30';
  const tue = '2026-12-01';
  const anchor = new Date(2026, 11, 2, 12, 0, 0); // 2026-12-02

  const sMon = makeSession('s_mon', mon, '15:35', '16:40', 65, { location: 'Lab' });
  const sTue1 = makeSession('s_tue1', tue, '09:00', '10:40', 100, { location: 'Library' });
  const sTue2 = makeSession('s_tue2', tue, '10:55', '12:35', 100, { location: 'Library' });

  const agg = aggregateTimeBreakdown({
    range: '7d',
    anchorDate: anchor,
    focusedWeekDay: null,
    selectedLocs: new Set(),
    selectedTags: new Set(),
    mergeGapMins: 30,
    state: makeState({ history: [sMon, sTue1, sTue2] }),
    dungeons: baseDungeons,
    majorDungeons: baseMajors,
    tags: baseTags,
    now: anchor,
  });

  // In 7d overview (focusedWeekDay === null), top-level dayBlocks is empty,
  // while every dayRow carries its own blocks + items for direct popover editing.
  assert.equal(agg.dayBlocks.length, 0);

  const monRow = agg.dayRows.find((r) => r.dateStr === mon);
  assert.ok(monRow);
  assert.equal(monRow.blocks.length, 1);
  assert.equal(monRow.blocks[0].loc, 'Lab');
  assert.equal(monRow.blocks[0].items.length, 1);
  assert.equal(monRow.blocks[0].items[0].id, 's_mon');

  const tueRow = agg.dayRows.find((r) => r.dateStr === tue);
  assert.ok(tueRow);
  assert.equal(tueRow.blocks.length, 1);
  assert.equal(tueRow.blocks[0].loc, 'Library');
  assert.equal(tueRow.blocks[0].items.length, 2);
});
