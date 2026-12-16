/**
 * Guards the reward-chest rhythm.
 *
 * One chest used to be hard-wired to 25 focused minutes, which was fine while a
 * "session" was also 25 minutes. Now the interval is a setting: it decides how
 * often the chest opens, never how much gold or XP a minute is worth. These
 * cases pin the two things that are easy to break — the division rule and the
 * floor of one chest per session.
 */
import test from 'node:test';
import assert from 'node:assert';

import {
  getChestDrawCount,
  DEFAULT_CHEST_INTERVAL_MINUTES,
  MIN_CHEST_INTERVAL_MINUTES,
} from '../src/lib/rewardLogic';

test('default interval is the historic 25 minutes', () => {
  assert.equal(DEFAULT_CHEST_INTERVAL_MINUTES, 25);
  assert.equal(getChestDrawCount(25), 1);
  assert.equal(getChestDrawCount(50), 2);
  assert.equal(getChestDrawCount(200), 8);
});

test('a shorter interval opens more chests for the same session', () => {
  assert.equal(getChestDrawCount(90, 15), 6);
  assert.equal(getChestDrawCount(90, 30), 3);
  assert.equal(getChestDrawCount(90, 90), 1);
});

test('a longer interval rounds down, never up', () => {
  // 89 minutes does not buy a 90-minute chest.
  assert.equal(getChestDrawCount(89, 90), 1);
  // 179 minutes buys one 90-minute chest, not two.
  assert.equal(getChestDrawCount(179, 90), 1);
  assert.equal(getChestDrawCount(180, 90), 2);
});

test('a session shorter than the interval still opens exactly one chest', () => {
  assert.equal(getChestDrawCount(5, 120), 1);
  assert.equal(getChestDrawCount(0, 25), 1);
});

test('junk input falls back to the default interval instead of exploding', () => {
  assert.equal(getChestDrawCount(60, NaN), 2);
  assert.equal(getChestDrawCount(60, 0), 2);
  assert.equal(getChestDrawCount(60, -25), 2);
  assert.equal(getChestDrawCount(NaN, 25), 1);
  assert.equal(getChestDrawCount(-40, 25), 1);
});

test('the settings floor is a real number and keeps chest counts sane', () => {
  assert.ok(MIN_CHEST_INTERVAL_MINUTES >= 5);
  // Worst legal case: a 3-hour session at the shortest interval.
  assert.ok(getChestDrawCount(180, MIN_CHEST_INTERVAL_MINUTES) <= 36);
});
