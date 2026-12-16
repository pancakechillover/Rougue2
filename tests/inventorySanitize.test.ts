/**
 * Guards the inventory sanitiser.
 *
 * `inventory` stores reward-card ids picked from chests, and the payout loop
 * resolves each id against the live pools. An id whose card is gone — a retired
 * coin card, a card deleted in the pool editor — does nothing forever and gets
 * carried through every cloud sync, so it is stripped on load. The cases below
 * pin the one rule that matters: an id survives only while a card with that id
 * exists in one of the pools.
 */
import test from 'node:test';
import assert from 'node:assert';

import { sanitizeInventory } from '../src/lib/migrations';

const pool = (id: string, extra: Record<string, unknown> = {}) => ({ id, ...extra });

test('ids whose card is gone are stripped, live ones stay in order', () => {
  const pools = [[pool('xp-card'), pool('double-xp'), pool('alive-3')]];
  const out = sanitizeInventory(['double-xp', 'coin_bonus_percent#dead', 'xp-card', 'ghost'], pools);
  assert.deepStrictEqual(out, ['double-xp', 'xp-card']);
});

test('both pools count: an id in the custom pool alone survives', () => {
  const pools = [[pool('fixed-a')], [pool('custom-b')]];
  const out = sanitizeInventory(['custom-b', 'fixed-a', 'dead'], pools);
  assert.deepStrictEqual(out, ['custom-b', 'fixed-a']);
});

test('retired coin cards already filtered out of the pool take their inventory ids with them', () => {
  // What a real save looks like after the retired-card pool filter ran:
  // the pool no longer contains the coin card, so the id has nothing to resolve to.
  const pools = [[pool('double-xp-card'), pool('small-wallet', { type: 'coins' })]];
  const out = sanitizeInventory(['double-xp-card', 'coin_bonus_percent-legacy'], pools);
  assert.deepStrictEqual(out, ['double-xp-card']);
});

test('non-string junk in inventory is dropped, not kept', () => {
  const pools = [[pool('a')]];
  const out = sanitizeInventory(['a', 42, null, {}, 'a'], pools);
  assert.deepStrictEqual(out, ['a', 'a']);
});

test('non-array inventory becomes empty instead of crashing', () => {
  assert.deepStrictEqual(sanitizeInventory('nope', [[pool('a')]]), []);
  assert.deepStrictEqual(sanitizeInventory(null, [[pool('a')]]), []);
  assert.deepStrictEqual(sanitizeInventory(undefined, [[pool('a')]]), []);
});

test('no pool arrays at all: inventory passes through untouched', () => {
  // The save has no pool to check against — the default pool takes over after
  // the merge, so stripping here would delete ids that are about to be valid.
  const inv = ['whatever', 'still-here'];
  assert.deepStrictEqual(sanitizeInventory(inv, []), inv);
  assert.deepStrictEqual(sanitizeInventory(inv, [null, 'garbage']), inv);
});

test('cards without a usable id do not pretend to be matches', () => {
  const pools = [[null, 'garbage', { noId: true }, pool('real')]];
  const out = sanitizeInventory(['real', 'noId-match'], pools);
  assert.deepStrictEqual(out, ['real']);
});
