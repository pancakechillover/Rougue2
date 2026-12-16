/**
 * Guards the XP payout rule.
 *
 * XP used to be `base 100 (or a random 50-150) × blocks`, where a block was one
 * "standard session" of a user-configurable length. That made a 24-minute run
 * and a 25-minute run pay wildly different amounts. The replacement is strictly
 * proportional: focused minutes × a per-minute rate, rounded once, at the end.
 *
 * Gold shares the same helper, so the random/fixed mode behaviour verified here
 * applies to coins too.
 */
import test from 'node:test';
import assert from 'node:assert';

import { getSessionXP, getSessionRateAmount } from '../src/lib/rewardLogic';

test('one XP per focused minute by default', () => {
  assert.equal(getSessionXP(25), 25);
  assert.equal(getSessionXP(60), 60);
  assert.equal(getSessionXP(5), 5);
});

test('no block steps: 24 and 26 minutes do not jump to a different tier', () => {
  assert.equal(getSessionXP(24), 24);
  assert.equal(getSessionXP(26), 26);
  // A double-length session is exactly double.
  assert.equal(getSessionXP(50), getSessionXP(25) * 2);
});

test('fixed mode uses the configured rate and ignores min/max', () => {
  assert.equal(getSessionXP(25, { mode: 'fixed', value: 2, min: 5, max: 9 }), 50);
  assert.equal(getSessionXP(25, { mode: 'fixed', value: 0 }), 0);
});

test('random mode stays inside the configured range', () => {
  for (let i = 0; i < 200; i++) {
    const amount = getSessionXP(25, { mode: 'random', min: 1, max: 3 });
    assert.ok(amount >= 25 && amount <= 75, `out of range: ${amount}`);
  }
});

test('random mode tolerates an inverted range', () => {
  for (let i = 0; i < 50; i++) {
    const amount = getSessionXP(10, { mode: 'random', min: 5, max: 1 });
    assert.ok(amount >= 10 && amount <= 50, `out of range: ${amount}`);
  }
});

test('a zero-minute session earns nothing', () => {
  assert.equal(getSessionXP(0), 0);
  assert.equal(getSessionXP(0, { mode: 'random', min: 1, max: 3 }), 0);
});

test('negative and garbage input is clamped instead of paying out backwards', () => {
  assert.equal(getSessionXP(-30), 0);
  assert.equal(getSessionXP(NaN), 0);
  assert.equal(getSessionRateAmount(30, { mode: 'fixed', value: -2 }, 1), 0);
  assert.equal(getSessionRateAmount(30, undefined, NaN as unknown as number), 0);
});

test('a missing config falls back to the supplied default rate', () => {
  assert.equal(getSessionRateAmount(30, undefined, 2), 60);
  assert.equal(getSessionRateAmount(30, {}, 2), 60);
  assert.equal(getSessionXP(30), 30);
});

test('rates are rounded once, at the total — not per minute', () => {
  // 3 minutes at 0.5 = 1.5 → 2 (per-minute flooring would give 0)
  assert.equal(getSessionRateAmount(3, { mode: 'fixed', value: 0.5 }, 1), 2);
});
