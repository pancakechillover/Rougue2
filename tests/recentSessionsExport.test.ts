import test from 'node:test';
import assert from 'node:assert/strict';
import type { Dungeon, MajorDungeon, StudySession } from '../src/types.ts';
import {
  getSessionsForRecentExport,
  hasActiveRecentSessionFilter,
  resolveMatchingDungeonIds,
} from '../src/lib/recentSessionsFilter.ts';

function makeSession(
  id: string,
  dateStr: string,
  dungeonId: string,
  focusDuration: number,
  note = '',
  location?: string
): StudySession {
  const [y, m, d] = dateStr.split('-').map(Number);
  const startTime = new Date(y, m - 1, d, 10, 0, 0).toISOString();
  const endTime = new Date(y, m - 1, d, 10, focusDuration, 0).toISOString();
  return {
    id,
    dungeonId,
    duration: focusDuration,
    focusDuration,
    restDuration: 0,
    startTime,
    endTime,
    timestamp: endTime,
    assignedDateStr: dateStr,
    coinsEarned: 10,
    xpEarned: 100,
    note,
    location,
  };
}

const majors: MajorDungeon[] = [
  { id: 'm_thesis', name: 'Thesis Project', description: '', status: 'active' },
];

const dungeons: Dungeon[] = [
  {
    id: 'd_ch1',
    name: 'Chapter 1',
    parentId: 'm_thesis',
    rewardCoins: 10,
    rewardXP: 100,
    rewardText: '',
    isLongTerm: false,
    status: 'active',
  },
  {
    id: 'd_ch1_fig',
    name: 'Figure Polishing',
    parentId: 'd_ch1',
    rewardCoins: 10,
    rewardXP: 100,
    rewardText: '',
    isLongTerm: false,
    status: 'active',
  },
  {
    id: 'd_gym',
    name: 'Workout',
    rewardCoins: 10,
    rewardXP: 100,
    rewardText: '',
    isLongTerm: false,
    status: 'active',
  },
];

test('Recent Sessions export: exports all sessions when no filter is active, and only filtered sessions when any filter is set', () => {
  const s1 = makeSession('s1', '2026-11-30', 'd_ch1', 45, '#writing intro', 'Lab');
  const s2 = makeSession('s2', '2026-12-01', 'd_ch1_fig', 30, 'redraw chart', 'Home');
  const s3 = makeSession('s3', '2026-12-02', 'd_gym', 50, 'leg day', 'Gym');
  const allSessions = [s1, s2, s3];

  const emptyCriteria = {
    searchTerm: '',
    filterDungeon: 'all',
    dateRange: { start: '', end: '' },
    durationRange: { min: '', max: '' },
  };
  assert.equal(hasActiveRecentSessionFilter(emptyCriteria), false);
  const resAll = getSessionsForRecentExport({
    allSessions,
    criteria: emptyCriteria,
    dungeons,
    majorDungeons: majors,
  });
  assert.equal(resAll.isFiltered, false);
  assert.deepEqual(
    resAll.sessions.map((s) => s.id),
    ['s1', 's2', 's3']
  );

  // Filtering by Major Dungeon includes child and nested sub-dungeons
  const matchedIds = resolveMatchingDungeonIds('m_thesis', dungeons);
  assert.ok(matchedIds?.has('d_ch1'));
  assert.ok(matchedIds?.has('d_ch1_fig'));

  const resMajor = getSessionsForRecentExport({
    allSessions,
    criteria: { ...emptyCriteria, filterDungeon: 'm_thesis' },
    dungeons,
    majorDungeons: majors,
  });
  assert.equal(resMajor.isFiltered, true);
  assert.deepEqual(
    resMajor.sessions.map((s) => s.id),
    ['s1', 's2']
  );

  // Filtering by inclusive date range
  const resDate = getSessionsForRecentExport({
    allSessions,
    criteria: { ...emptyCriteria, dateRange: { start: '2026-12-01', end: '2026-12-01' } },
    dungeons,
    majorDungeons: majors,
  });
  assert.equal(resDate.isFiltered, true);
  assert.deepEqual(
    resDate.sessions.map((s) => s.id),
    ['s2']
  );

  // Filtering by search term & duration
  const resSearch = getSessionsForRecentExport({
    allSessions,
    criteria: { ...emptyCriteria, searchTerm: '#writing', durationRange: { min: '40', max: '' } },
    dungeons,
    majorDungeons: majors,
  });
  assert.equal(resSearch.isFiltered, true);
  assert.deepEqual(
    resSearch.sessions.map((s) => s.id),
    ['s1']
  );
});
