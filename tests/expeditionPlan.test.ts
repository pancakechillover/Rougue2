/**
 * Expedition tiers used to be a session count (`sessions: 14`), which the app
 * multiplied by the "standard session length" to get minutes. v1.0.0 dropped
 * that unit converter, so a tier stores `targetMinutes` directly. These tests
 * pin the conversion so an old plan or an old prompt cannot produce a target
 * 25 times too small.
 */
import test from 'node:test';
import assert from 'node:assert';

import {
  DEFAULT_TIER_MINUTES,
  MINUTES_PER_SESSION,
  getTierTargetMinutes,
  normalizePlan,
} from '../src/lib/expeditionPlan';

test('targetMinutes wins when present', () => {
  assert.strictEqual(getTierTargetMinutes({ name: 't', requirement: '', reward: { amount: 0, xp: 0 }, targetMinutes: 350 }), 350);
  // and it beats a stale legacy count in the same object
  assert.strictEqual(
    getTierTargetMinutes({ name: 't', requirement: '', reward: { amount: 0, xp: 0 }, targetMinutes: 400, sessions: 14 }),
    400
  );
});

test('a legacy session count is converted at 25 minutes per session', () => {
  assert.strictEqual(MINUTES_PER_SESSION, 25);
  assert.strictEqual(getTierTargetMinutes({ name: 't', requirement: '', reward: { amount: 0, xp: 0 }, sessions: 14 }), 350);
  assert.strictEqual(getTierTargetMinutes({ name: 't', requirement: '', reward: { amount: 0, xp: 0 }, sessions: 1 }), 25);
});

test('a tier with no target at all gets a usable default instead of zero', () => {
  assert.strictEqual(getTierTargetMinutes({ name: 't', requirement: '', reward: { amount: 0, xp: 0 } }), DEFAULT_TIER_MINUTES);
  assert.strictEqual(getTierTargetMinutes(undefined), DEFAULT_TIER_MINUTES);
  assert.strictEqual(getTierTargetMinutes({ name: 't', requirement: '', reward: { amount: 0, xp: 0 }, targetMinutes: 0 }), DEFAULT_TIER_MINUTES);
  assert.strictEqual(getTierTargetMinutes({ name: 't', requirement: '', reward: { amount: 0, xp: 0 }, sessions: 0 }), DEFAULT_TIER_MINUTES);
});

test('garbage targets fall back rather than poisoning the dungeon', () => {
  const tier = { name: 't', requirement: '', reward: { amount: 0, xp: 0 }, targetMinutes: NaN };
  assert.strictEqual(getTierTargetMinutes(tier), DEFAULT_TIER_MINUTES);
  assert.strictEqual(
    getTierTargetMinutes({ name: 't', requirement: '', reward: { amount: 0, xp: 0 }, targetMinutes: -30 }),
    DEFAULT_TIER_MINUTES
  );
});

test('normalizePlan rewrites legacy counts into minutes', () => {
  const plan = normalizePlan({
    title: 'IELTS',
    description: '',
    reward: { amount: 500, xp: 2000 },
    tiers: [
      { name: 'W1', requirement: 'Complete 14 sessions', sessions: 14, reward: { amount: 100, xp: 400 } },
      { name: 'W2', requirement: 'Complete 350 minutes', targetMinutes: 350, reward: { amount: 100, xp: 400 } },
      { name: 'W3', requirement: 'whatever', reward: { amount: 0, xp: 0 } },
    ],
  });

  assert.deepStrictEqual(plan.tiers.map((t) => t.targetMinutes), [350, 350, undefined]);
  // the legacy field is gone, so nothing downstream can read it by accident
  assert.ok(plan.tiers.every((t) => t.sessions === undefined));
  // and nothing else was disturbed
  assert.strictEqual(plan.tiers[0].name, 'W1');
  assert.strictEqual(plan.tiers[0].reward.xp, 400);
  assert.strictEqual(plan.title, 'IELTS');
});

test('normalizePlan survives a plan with no tiers', () => {
  const plan = normalizePlan({ title: 'x', description: '', reward: { amount: 0, xp: 0 }, tiers: undefined as any });
  assert.deepStrictEqual(plan.tiers, []);
});
