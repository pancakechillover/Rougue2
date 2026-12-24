import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countWorkstationLocationReferences,
  mergeWorkstationLocations,
} from '../src/lib/workstationUtils';

function makeState(overrides: Record<string, any> = {}): any {
  return {
    workstationLocations: ['Home', 'Lab', 'Library'],
    workstationLocationIcons: { Home: 'home', Lab: 'flask' },
    history: [
      { id: 's1', location: 'Lab', duration: 25 },
      { id: 's2', location: 'Home', duration: 10 },
      { id: 's3', duration: 5 },
      { id: 's4', location: '  Lab  ', duration: 15 },
    ],
    workstationLogs: {
      '2026-12-18': [
        { id: 'iv1', date: '2026-12-18', startTime: '2026-12-18T01:00:00.000Z', location: 'Lab' },
        { id: 'iv2', date: '2026-12-18', startTime: '2026-12-18T03:00:00.000Z', location: 'Home' },
      ],
    },
    timeBreakdownIntervalEdits: {
      '2026-12-18': {
        'auto-s1': { location: 'Lab', startMin: 600 },
        'auto-s2': { location: 'Home' },
        'auto-s3': { hidden: true },
      },
    },
    activeWorkstationSession: {
      id: 'active-1',
      startTime: '2026-12-18T05:00:00.000Z',
      location: 'Lab',
    },
    lastSessionLocation: 'Lab',
    ...overrides,
  };
}

test('mergeWorkstationLocations rewrites every reference and removes the source', () => {
  const state = makeState();
  const result = mergeWorkstationLocations(state, 'Lab', 'Home');

  assert.deepEqual(result.state.workstationLocations, ['Home', 'Library']);
  assert.equal(result.state.workstationLocationIcons?.Home, 'home');
  assert.equal(result.state.workstationLocationIcons?.Lab, undefined);
  assert.deepEqual(
    result.state.history?.map((s: any) => s.location),
    ['Home', 'Home', undefined, 'Home']
  );
  assert.equal(result.state.history?.[0].duration, 25);
  assert.deepEqual(
    result.state.workstationLogs?.['2026-12-18'].map((iv: any) => iv.location),
    ['Home', 'Home']
  );
  const edits = result.state.timeBreakdownIntervalEdits?.['2026-12-18'];
  assert.equal(edits?.['auto-s1'].location, 'Home');
  assert.equal(edits?.['auto-s1'].startMin, 600);
  assert.equal(edits?.['auto-s2'].location, 'Home');
  assert.equal(edits?.['auto-s3'].hidden, true);
  assert.equal(result.state.activeWorkstationSession?.location, 'Home');
  assert.equal(result.state.lastSessionLocation, 'Home');
  assert.deepEqual(result.counts, {
    sessions: 2,
    intervals: 1,
    edits: 1,
    activeSession: 1,
    lastSession: 1,
  });
  assert.equal(typeof result.state.lastUpdated, 'string');
});

test('mergeWorkstationLocations keeps target order and icon when both are configured', () => {
  const state = makeState({
    workstationLocationIcons: { Home: undefined, Lab: 'flask', Library: 'book' },
    history: [],
    workstationLogs: {},
    timeBreakdownIntervalEdits: {},
    activeWorkstationSession: null,
    lastSessionLocation: undefined,
  });
  const result = mergeWorkstationLocations(state, 'Home', 'Library');
  assert.deepEqual(result.state.workstationLocations, ['Lab', 'Library']);
  assert.equal(result.state.workstationLocationIcons?.Library, 'book');
  assert.equal(result.state.workstationLocationIcons?.Home, undefined);
});

test('mergeWorkstationLocations adds a historical target at the source position', () => {
  const state = makeState({
    history: [
      { id: 's1', location: 'Lab' },
      { id: 's2', location: 'Office' },
    ],
    workstationLogs: {},
    timeBreakdownIntervalEdits: {},
    activeWorkstationSession: null,
    lastSessionLocation: undefined,
  });
  const result = mergeWorkstationLocations(state, 'Lab', 'Office');
  assert.deepEqual(result.state.workstationLocations, ['Home', 'Office', 'Library']);
  assert.equal(result.state.workstationLocationIcons?.Lab, undefined);
  assert.deepEqual(
    result.state.history?.map((s: any) => s.location),
    ['Office', 'Office']
  );
  assert.equal(result.counts.sessions, 1);
});

test('mergeWorkstationLocations rewrites a historical source not present in configured locations', () => {
  const state = makeState({
    workstationLocations: ['Home', 'Lab'],
    history: [
      { id: 's1', location: 'Old Lab' },
      { id: 's2', location: 'Lab' },
    ],
    workstationLogs: {
      '2026-12-18': [
        { id: 'iv1', date: '2026-12-18', startTime: '2026-12-18T01:00:00.000Z', location: 'Old Lab' },
      ],
    },
    timeBreakdownIntervalEdits: {},
    activeWorkstationSession: null,
    lastSessionLocation: 'Old Lab',
  });
  const result = mergeWorkstationLocations(state, 'Old Lab', 'Home');
  assert.deepEqual(result.state.workstationLocations, ['Home', 'Lab']);
  assert.deepEqual(
    result.state.history?.map((s: any) => s.location),
    ['Home', 'Lab']
  );
  assert.equal(result.state.workstationLogs?.['2026-12-18'][0].location, 'Home');
  assert.equal(result.state.lastSessionLocation, 'Home');
  assert.equal(result.counts.sessions, 1);
  assert.equal(result.counts.intervals, 1);
  assert.equal(result.counts.lastSession, 1);
});

test('mergeWorkstationLocations appends a non-configured target when source is also historical', () => {
  const state = makeState({
    workstationLocations: ['Home'],
    workstationLocationIcons: {},
    history: [{ id: 's1', location: 'Old' }],
    workstationLogs: {},
    timeBreakdownIntervalEdits: {},
    activeWorkstationSession: null,
    lastSessionLocation: undefined,
  });
  const result = mergeWorkstationLocations(state, 'Old', 'NewPlace');
  assert.deepEqual(result.state.workstationLocations, ['Home', 'NewPlace']);
  assert.equal(result.state.history?.[0].location, 'NewPlace');
});

test('mergeWorkstationLocations and count references treat same/empty names as no-ops', () => {
  const state = makeState();
  const same = mergeWorkstationLocations(state, ' Home ', 'Home');
  assert.equal(same.state, state);
  assert.deepEqual(same.counts, {
    sessions: 0,
    intervals: 0,
    edits: 0,
    activeSession: 0,
    lastSession: 0,
  });

  const empty = mergeWorkstationLocations(state, '', 'Home');
  assert.equal(empty.state, state);
  assert.deepEqual(countWorkstationLocationReferences(state, 'Lab'), {
    sessions: 2,
    intervals: 1,
    edits: 1,
    activeSession: 1,
    lastSession: 1,
  });
  assert.deepEqual(countWorkstationLocationReferences(state, ''), {
    sessions: 0,
    intervals: 0,
    edits: 0,
    activeSession: 0,
    lastSession: 0,
  });
});
