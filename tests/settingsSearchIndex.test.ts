/**
 * Every search result must point at a section that actually exists.
 *
 * This is the guard for a whole class of bug: a settings block gets deleted or
 * rewritten, the entry in the index stays behind, and searching for it opens
 * nothing at all. v1.0.0 removed "Time-Based Calculation" and left exactly that
 * dead link behind — nobody noticed because nothing checked.
 *
 * The anchors are read out of the settings source rather than hard-coded, so an
 * id is only "real" if some component still renders it.
 */
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

import { SETTINGS_SEARCH_INDEX } from '../src/components/settings/SettingsSearchIndex';

const SETTINGS_DIR = path.join(process.cwd(), 'src', 'components', 'settings');

function collectAnchors(): Set<string> {
  const anchors = new Set<string>();
  for (const file of fs.readdirSync(SETTINGS_DIR)) {
    if (!file.endsWith('.tsx')) continue;
    const source = fs.readFileSync(path.join(SETTINGS_DIR, file), 'utf8');
    for (const match of source.matchAll(/id="(setting-[a-z0-9-]+)"/g)) {
      anchors.add(match[1]);
    }
  }
  return anchors;
}

const ANCHORS = collectAnchors();

test('the anchor scan actually found settings blocks', () => {
  assert.ok(ANCHORS.size > 10, `only ${ANCHORS.size} anchors found — the scan is broken`);
  assert.ok(ANCHORS.has('setting-session-reward'));
});

test('every search entry resolves to a rendered section', () => {
  const dead = SETTINGS_SEARCH_INDEX.filter((item) => !ANCHORS.has(item.id));
  assert.deepStrictEqual(
    dead.map((item) => item.id),
    [],
    `search entries pointing at nothing: ${dead.map((item) => `${item.id} (${item.title})`).join(', ')}`
  );
});

test('entry ids are unique', () => {
  const ids = SETTINGS_SEARCH_INDEX.map((item) => item.id);
  assert.strictEqual(new Set(ids).size, ids.length);
});

test('Time-Based Calculation is not offered anywhere', () => {
  const hits = SETTINGS_SEARCH_INDEX.filter(
    (item) =>
      item.id === 'setting-time-based' ||
      /time-based calculation/i.test(item.title) ||
      /time-based calculation/i.test(item.description)
  );
  assert.deepStrictEqual(hits.map((item) => item.id), []);
});

test('the per-minute rates are findable', () => {
  const entry = SETTINGS_SEARCH_INDEX.find((item) => item.id === 'setting-session-reward');
  assert.ok(entry, 'Session Reward Settings missing from the index');
  assert.strictEqual(entry!.tab, 'timer');
  assert.ok(entry!.keywords.includes('xp per minute'), 'searching "xp per minute" must hit this entry');
  assert.ok(entry!.keywords.includes('gold per minute'));
  assert.ok(/per focused minute/i.test(entry!.description));
});

test('the daily goal is described in minutes, not session counts', () => {
  const entry = SETTINGS_SEARCH_INDEX.find((item) => item.id === 'setting-daily-goal');
  assert.ok(entry);
  assert.ok(/minute/i.test(entry!.description), `description reads: ${entry!.description}`);
  assert.ok(!/session count/i.test(entry!.description));
  assert.ok(entry!.keywords.includes('minutes'));
  assert.ok(!entry!.keywords.includes('sessions'));
});

test('no entry advertises a feature that was removed', () => {
  const removed = /talent shard|crit chance|crit multiplier|\bquests?\b/i;
  const hits = SETTINGS_SEARCH_INDEX.filter((item) =>
    removed.test([item.title, item.description, ...item.keywords].join(' '))
  );
  assert.deepStrictEqual(hits.map((item) => item.id), []);
});

test('entries are complete enough to be searched', () => {
  for (const item of SETTINGS_SEARCH_INDEX) {
    assert.ok(item.title.trim().length > 2, `${item.id} has no title`);
    assert.ok(item.description.trim().length > 5, `${item.id} has no description`);
    assert.ok(item.keywords.length > 0, `${item.id} has no keywords`);
  }
});
