/**
 * Guards the agenda completion numbers shown outside the agenda itself.
 *
 * Two surfaces read these: the Daily card badge and the heatmap popover. Both
 * used to be fed by their own copy of the "is this row done" rule, and the
 * obvious-looking version is wrong in two ways that only show up on real data:
 *
 * 1. An expedition row is not done when the circle is ticked — it is done when
 *    the expedition reaches `completed`. Ticking a Tier does not finish it.
 * 2. Rows written before the `date` field existed carry no date at all. The live
 *    agenda reads those as "today"; a stats function that insists on
 *    `date === dateStr` quietly reports zero and the badge never renders.
 */
import test from 'node:test';
import assert from 'node:assert';

import { getAgendaDayStats, isAgendaRowDone } from '../src/lib/agendaStats';
import type { TodayTodo } from '../src/types';

const todo = (partial: Partial<TodayTodo>): TodayTodo => ({
  id: Math.random().toString(36).slice(2),
  title: 'row',
  completed: false,
  ...partial,
});

const statuses = (map: Record<string, string>) => (id: string) =>
  map[id] ? { status: map[id] } : undefined;

test('a ticked row counts as done even without an expedition', () => {
  const row = todo({ completed: true });
  assert.equal(isAgendaRowDone(row, statuses({})), true);
});

test('an unticked manual row is not done', () => {
  assert.equal(isAgendaRowDone(todo({}), statuses({})), false);
});

test('an unticked expedition row is done once the expedition is completed', () => {
  const row = todo({ dungeonId: 'd-1', completed: false });
  assert.equal(isAgendaRowDone(row, statuses({ 'd-1': 'completed' })), true);
});

test('an unticked expedition row stays open while the expedition is active', () => {
  const row = todo({ dungeonId: 'd-1', completed: false });
  assert.equal(isAgendaRowDone(row, statuses({ 'd-1': 'active' })), false);
});

test('a row pointing at a deleted expedition is not counted as done', () => {
  assert.equal(isAgendaRowDone(todo({ dungeonId: 'gone' }), statuses({})), false);
});

test('stats are scoped to the settlement day', () => {
  const todos = [
    todo({ date: '2026-12-09', completed: true }),
    todo({ date: '2026-12-10', completed: true }),
    todo({ date: '2026-12-10', completed: false }),
  ];
  assert.deepEqual(getAgendaDayStats(todos, '2026-12-10', statuses({})), {
    total: 2,
    completed: 1,
    rate: 0.5,
  });
});

test('legacy dateless rows belong to today and only to today', () => {
  const todos = [todo({ completed: true }), todo({ date: '2026-12-10', completed: false })];

  // told which day is today -> the dateless row counts
  assert.deepEqual(getAgendaDayStats(todos, '2026-12-10', statuses({}), '2026-12-10'), {
    total: 2,
    completed: 1,
    rate: 0.5,
  });
  // looking at yesterday -> the dateless row must not leak into it
  assert.deepEqual(getAgendaDayStats(todos, '2026-12-09', statuses({}), '2026-12-10'), {
    total: 0,
    completed: 0,
    rate: 0,
  });
});

test('a day with no agenda rows reports zero instead of NaN', () => {
  const stats = getAgendaDayStats([], '2026-12-10', statuses({}));
  assert.deepEqual(stats, { total: 0, completed: 0, rate: 0 });
  assert.ok(Number.isFinite(stats.rate));
});

test('completed cannot exceed total', () => {
  const todos = [
    todo({ date: '2026-12-10', dungeonId: 'd-1' }),
    todo({ date: '2026-12-10', dungeonId: 'd-1' }), // same expedition twice
  ];
  const stats = getAgendaDayStats(todos, '2026-12-10', statuses({ 'd-1': 'completed' }));
  assert.equal(stats.completed, 2);
  assert.equal(stats.total, 2);
  assert.equal(stats.rate, 1);
});
