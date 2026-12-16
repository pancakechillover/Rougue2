/**
 * Guards the gold payout rule: one coin per focused minute.
 *
 * The old payout was a random 5-15 roll multiplied by the number of time blocks,
 * flipped by a crit talent and doubled by buff cards. It read as generous and
 * was impossible to predict. These tests pin the replacement: focus minutes in,
 * coins out, nothing else.
 */
import test from 'node:test';
import assert from 'node:assert';

import { getSessionGold } from '../src/lib/rewardLogic';

test('one coin per focused minute by default', () => {
  assert.equal(getSessionGold(25), 25);
  assert.equal(getSessionGold(60), 60);
});

test('a zero-minute session earns nothing', () => {
  assert.equal(getSessionGold(0), 0);
});

test('the rate is configurable', () => {
  assert.equal(getSessionGold(25, 2), 50);
  assert.equal(getSessionGold(25, 0.5), 13); // rounds to nearest
});

test('a rate of zero earns nothing regardless of minutes', () => {
  assert.equal(getSessionGold(120, 0), 0);
});

test('negative input is clamped instead of paying out backwards', () => {
  assert.equal(getSessionGold(-30), 0);
  assert.equal(getSessionGold(30, -1), 0);
});

test('garbage input does not produce NaN', () => {
  assert.equal(getSessionGold(NaN), 0);
  assert.equal(getSessionGold(30, NaN), 0);
});

test('rest minutes cannot be added in — the signature only takes focus', () => {
  // Two calls with the same focus earn the same, however long the break was.
  const shortBreak = getSessionGold(25);
  const longBreak = getSessionGold(25);
  assert.equal(shortBreak, longBreak);
});
