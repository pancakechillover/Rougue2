import test from 'node:test';
import assert from 'node:assert/strict';
import type { StopwatchDraft } from '../src/hooks/useTimerStore.ts';
import {
  computeSpanFocusMinutes,
  resolveCountdownRemainingMs,
  remainingMsToDisplaySeconds,
  getStopwatchElapsedMs,
  getStopwatchUncommittedMs,
  planCountdownPause,
  planCountdownResume,
  planCountdownComplete,
  planStopwatchPause,
  planStopwatchResume,
  planStopwatchStop,
  planCountdownToStopwatch,
  planStopwatchToCountdown,
} from '../src/lib/timerMath.ts';

function makeStopwatch(overrides: Partial<StopwatchDraft> = {}): StopwatchDraft {
  return {
    isRunning: false,
    isPaused: false,
    segmentStartMs: null,
    pauseStartMs: null,
    pauseEvent: 'Paused',
    event: 'Drafting',
    categoryId: 'cat_research',
    tagId: undefined,
    expeditionId: 'd1',
    accumulatedSec: 0,
    accumulatedMs: 0,
    uncommittedMs: 0,
    ...overrides,
  };
}

test('Countdown pause and resume keeps exact sub-second remaining time with zero drift', () => {
  const start = 1_000_000;
  let endTime: number | null = start + 25 * 60_000;
  let isActive = true;
  let remainingMs: number | null = null;
  let timeLeft = 1500;

  // Pause at 12.4 seconds elapsed
  const pause1 = start + 12_400;
  remainingMs = resolveCountdownRemainingMs({ isActive, endTime, remainingMs, timeLeft, nowMs: pause1 });
  timeLeft = remainingMsToDisplaySeconds(remainingMs);
  isActive = false;
  endTime = null;

  assert.equal(remainingMs, 1_487_600);
  assert.equal(timeLeft, 1488); // 24:48

  // Resume 65 seconds later
  const resume1 = pause1 + 65_000;
  isActive = true;
  endTime = resume1 + remainingMs;
  remainingMs = null;

  // Immediately upon resume, displayed second matches pre-pause exactly
  const immediatelyAfter = resolveCountdownRemainingMs({
    isActive,
    endTime,
    remainingMs,
    timeLeft,
    nowMs: resume1,
  });
  assert.equal(remainingMsToDisplaySeconds(immediatelyAfter), 1488);

  // Pause again 300ms later, then resume — still zero drift
  const pause2 = resume1 + 300;
  remainingMs = resolveCountdownRemainingMs({ isActive, endTime, remainingMs, timeLeft, nowMs: pause2 });
  assert.equal(remainingMs, 1_487_300);
  assert.equal(remainingMsToDisplaySeconds(remainingMs), 1488);
});

test('Stopwatch elapsed preserves sub-second precision across pause and resume', () => {
  const start = 500_000;
  const swRunning = makeStopwatch({
    isRunning: true,
    isPaused: false,
    segmentStartMs: start,
    accumulatedMs: 0,
    uncommittedMs: 0,
  });

  // Pause at 12.9s
  const pauseAt = start + 12_900;
  const elapsedAtPause = getStopwatchElapsedMs(swRunning, pauseAt);
  assert.equal(elapsedAtPause, 12_900);
  assert.equal(Math.floor(elapsedAtPause / 1000), 12);

  // While paused, elapsed stays frozen at 12_900ms
  const swPaused = makeStopwatch({
    isRunning: true,
    isPaused: true,
    segmentStartMs: null,
    pauseStartMs: pauseAt,
    accumulatedMs: elapsedAtPause,
    accumulatedSec: Math.floor(elapsedAtPause / 1000),
    uncommittedMs: elapsedAtPause,
  });
  assert.equal(getStopwatchElapsedMs(swPaused, pauseAt + 45_000), 12_900);

  // Resume and advance 100ms -> immediately reaches 13_000ms (13s)
  const resumeAt = pauseAt + 45_000;
  const swResumed = makeStopwatch({
    isRunning: true,
    isPaused: false,
    segmentStartMs: resumeAt,
    pauseStartMs: null,
    accumulatedMs: elapsedAtPause,
    accumulatedSec: Math.floor(elapsedAtPause / 1000),
    uncommittedMs: elapsedAtPause,
  });
  assert.equal(getStopwatchElapsedMs(swResumed, resumeAt), 12_900);
  assert.equal(Math.floor(getStopwatchElapsedMs(swResumed, resumeAt + 100) / 1000), 13);
});

test('Seamless switch: running Countdown -> Stopwatch carries exact elapsed time', () => {
  const now = 2_000_000;
  // 25m countdown with 16m37s remaining -> 8m23s elapsed
  const remaining = (16 * 60 + 37) * 1000;
  const plan = planCountdownToStopwatch({
    isActive: true,
    isResting: false,
    durationMinutes: 25,
    endTime: now + remaining,
    remainingMs: null,
    timeLeft: 16 * 60 + 37,
    pausedAt: null,
    nowMs: now,
  });

  assert.equal(plan.kind, 'transfer');
  assert.equal(plan.isRunning, true);
  assert.equal(plan.isPaused, false);
  assert.equal(plan.elapsedMs, (8 * 60 + 23) * 1000);
  assert.equal(plan.pauseStartMs, null);
});

test('Seamless switch: paused Countdown -> Stopwatch stays paused with original pausedAt', () => {
  const now = 2_000_000;
  const pausedAt = now - 30_000;
  const remaining = 20 * 60_000;
  const plan = planCountdownToStopwatch({
    isActive: false,
    isResting: false,
    durationMinutes: 25,
    endTime: null,
    remainingMs: remaining,
    timeLeft: 1200,
    pausedAt,
    nowMs: now,
  });

  assert.equal(plan.kind, 'transfer');
  assert.equal(plan.isRunning, true);
  assert.equal(plan.isPaused, true);
  assert.equal(plan.elapsedMs, 5 * 60_000);
  assert.equal(plan.pauseStartMs, pausedAt);
});

test('Seamless switch: resting Countdown -> Stopwatch resets to idle Stopwatch', () => {
  const now = 2_000_000;
  const plan = planCountdownToStopwatch({
    isActive: true,
    isResting: true,
    durationMinutes: 5,
    endTime: now + 180_000,
    remainingMs: null,
    timeLeft: 180,
    pausedAt: null,
    nowMs: now,
  });

  assert.equal(plan.kind, 'idle');
  assert.equal(plan.isRunning, false);
  assert.equal(plan.elapsedMs, 0);
});

test('Seamless switch: running Stopwatch -> Countdown preserves elapsed time without double-counting', () => {
  const now = 3_000_000;
  // Total 19m elapsed, of which 15m was already committed before a long pause and 4m is uncommitted
  const sw = makeStopwatch({
    isRunning: true,
    isPaused: false,
    segmentStartMs: now - 4 * 60_000,
    accumulatedMs: 15 * 60_000,
    accumulatedSec: 15 * 60,
    uncommittedMs: 0,
  });

  assert.equal(getStopwatchUncommittedMs(sw, now), 4 * 60_000);

  const plan = planStopwatchToCountdown({
    stopwatch: sw,
    focusDurationMinutes: 25,
    nowMs: now,
  });

  assert.equal(plan.kind, 'transfer');
  assert.equal(plan.shouldCommitStopwatchFirst, false);
  assert.equal(plan.countdownActive, true);
  assert.equal(plan.remainingMs, 21 * 60_000);
  assert.equal(plan.timeLeftSec, 21 * 60);
  assert.equal(plan.runStartTimeMs, now - 4 * 60_000);
  assert.equal(plan.endTimeMs, now + 21 * 60_000);
});

test('Seamless switch: Stopwatch exceeding Pomodoro duration commits first and starts fresh Pomodoro', () => {
  const now = 4_000_000;
  const sw = makeStopwatch({
    isRunning: true,
    isPaused: false,
    segmentStartMs: now - 30 * 60_000,
    accumulatedMs: 0,
    uncommittedMs: 0,
  });

  const plan = planStopwatchToCountdown({
    stopwatch: sw,
    focusDurationMinutes: 25,
    nowMs: now,
  });

  assert.equal(plan.kind, 'commit_and_fresh');
  assert.equal(plan.shouldCommitStopwatchFirst, true);
  assert.equal(plan.countdownActive, true);
  assert.equal(plan.remainingMs, 25 * 60_000);
  assert.equal(plan.timeLeftSec, 25 * 60);
  assert.equal(plan.runStartTimeMs, now);
});

test('Round-trip: Stopwatch 5m -> Countdown 3m -> Stopwatch totals exact 8m', () => {
  const t0 = 5_000_000;
  const t1 = t0 + 5 * 60_000;
  const sw1 = makeStopwatch({
    isRunning: true,
    isPaused: false,
    segmentStartMs: t0,
    accumulatedMs: 0,
    uncommittedMs: 0,
  });

  const toCountdown = planStopwatchToCountdown({
    stopwatch: sw1,
    focusDurationMinutes: 25,
    nowMs: t1,
  });
  assert.equal(toCountdown.timeLeftSec, 20 * 60);

  // Run 3 more minutes in Countdown
  const t2 = t1 + 3 * 60_000;
  const backToStopwatch = planCountdownToStopwatch({
    isActive: true,
    isResting: false,
    durationMinutes: toCountdown.durationMinutes,
    endTime: toCountdown.endTimeMs,
    remainingMs: null,
    timeLeft: 17 * 60,
    pausedAt: null,
    nowMs: t2,
  });

  assert.equal(backToStopwatch.kind, 'transfer');
  assert.equal(backToStopwatch.elapsedMs, 8 * 60_000);
  assert.equal(backToStopwatch.isRunning, true);
  assert.equal(backToStopwatch.isPaused, false);
});

test('Pomodoro pause >= 1m splits cleanly into non-overlapping focus + pause + focus segments summing to 25m', () => {
  const t0 = 10_000_000; // 10:00:00
  const endTime1 = t0 + 25 * 60_000;

  // Focus 10m (10:00 -> 10:10), then pause
  const pauseAt = t0 + 10 * 60_000;
  const pausePlan = planCountdownPause({
    isActive: true,
    isResting: false,
    durationMinutes: 25,
    endTime: endTime1,
    remainingMs: null,
    timeLeft: 15 * 60,
    runStartTime: t0,
    nowMs: pauseAt,
  });
  assert.equal(pausePlan.changed, true);
  assert.equal(pausePlan.remainingMs, 15 * 60_000);
  assert.equal(pausePlan.pausedAtMs, pauseAt);
  assert.equal(pausePlan.runStartTimeMs, t0);

  // Resume 5m later (10:15)
  const resumeAt = pauseAt + 5 * 60_000;
  const resumePlan = planCountdownResume({
    isActive: false,
    isResting: false,
    durationMinutes: 25,
    remainingMs: pausePlan.remainingMs,
    timeLeft: pausePlan.timeLeftSec,
    runStartTime: pausePlan.runStartTimeMs,
    pausedAt: pausePlan.pausedAtMs,
    nowMs: resumeAt,
  });
  assert.equal(resumePlan.changed, true);
  assert.deepEqual(resumePlan.commitFocusSpan, {
    startMs: t0,
    endMs: pauseAt,
    focusMinutes: 10,
  });
  assert.deepEqual(resumePlan.pauseSpan, {
    startMs: pauseAt,
    endMs: resumeAt,
  });
  assert.equal(resumePlan.nextRunStartTimeMs, resumeAt);
  assert.equal(resumePlan.nextEndTimeMs, resumeAt + 15 * 60_000);

  // Finish remaining 15m naturally at 10:30
  const finishAt = resumeAt + 15 * 60_000;
  const completePlan = planCountdownComplete({
    kind: 'natural',
    focusDurationMinutes: 25,
    durationMinutes: 25,
    isActive: true,
    endTime: resumePlan.nextEndTimeMs,
    remainingMs: null,
    timeLeft: 0,
    runStartTime: resumePlan.nextRunStartTimeMs,
    pausedAt: null,
    nowMs: finishAt,
  });
  assert.deepEqual(completePlan.focusSpan, {
    startMs: resumeAt,
    endMs: finishAt,
    focusMinutes: 15,
  });
  assert.equal(completePlan.pauseSpan, null);

  // Verify strict non-overlap and focus === end - start invariant across all segments
  assert.equal(resumePlan.commitFocusSpan!.endMs, resumePlan.pauseSpan!.startMs);
  assert.equal(resumePlan.pauseSpan!.endMs, completePlan.focusSpan!.startMs);
  assert.equal(resumePlan.commitFocusSpan!.focusMinutes + completePlan.focusSpan!.focusMinutes, 25);
  assert.equal(
    computeSpanFocusMinutes(completePlan.focusSpan!.startMs, completePlan.focusSpan!.endMs),
    completePlan.focusSpan!.focusMinutes
  );
});

test('Pomodoro brief pause < 1m does not log pause or overlap, and preserves end - start === 25m', () => {
  const t0 = 20_000_000;
  const pauseAt = t0 + 10 * 60_000;
  const pausePlan = planCountdownPause({
    isActive: true,
    isResting: false,
    durationMinutes: 25,
    endTime: t0 + 25 * 60_000,
    remainingMs: null,
    timeLeft: 15 * 60,
    runStartTime: t0,
    nowMs: pauseAt,
  });

  // Resume 30s later (< 1m)
  const resumeAt = pauseAt + 30_000;
  const resumePlan = planCountdownResume({
    isActive: false,
    isResting: false,
    durationMinutes: 25,
    remainingMs: pausePlan.remainingMs,
    timeLeft: pausePlan.timeLeftSec,
    runStartTime: pausePlan.runStartTimeMs,
    pausedAt: pausePlan.pausedAtMs,
    nowMs: resumeAt,
  });
  assert.equal(resumePlan.commitFocusSpan, null);
  assert.equal(resumePlan.pauseSpan, null);
  assert.equal(resumePlan.nextRunStartTimeMs, t0 + 30_000);

  const finishAt = resumePlan.nextEndTimeMs;
  const completePlan = planCountdownComplete({
    kind: 'natural',
    focusDurationMinutes: 25,
    durationMinutes: 25,
    isActive: true,
    endTime: finishAt,
    remainingMs: null,
    timeLeft: 0,
    runStartTime: resumePlan.nextRunStartTimeMs,
    pausedAt: null,
    nowMs: finishAt,
  });
  assert.equal(completePlan.focusSpan!.endMs - completePlan.focusSpan!.startMs, 25 * 60_000);
  assert.equal(completePlan.focusSpan!.focusMinutes, 25);
});

test('Pomodoro natural completion after app was closed clamps the end to the stored endTime', () => {
  const t0 = 50_000_000;
  const endTime = t0 + 25 * 60_000;
  const plan = planCountdownComplete({
    kind: 'natural',
    focusDurationMinutes: 25,
    durationMinutes: 25,
    isActive: true,
    endTime,
    remainingMs: null,
    timeLeft: 0,
    runStartTime: t0,
    pausedAt: null,
    nowMs: endTime + 10 * 60_000,
  });
  assert.deepEqual(plan.focusSpan, {
    startMs: t0,
    endMs: endTime,
    focusMinutes: 25,
  });
});

test('Pomodoro Rest pause and resume never sets pausedAt, logs Pause, or mutates runStartTime', () => {
  const t0 = 30_000_000;
  const pausePlan = planCountdownPause({
    isActive: true,
    isResting: true,
    durationMinutes: 5,
    endTime: t0 + 5 * 60_000,
    remainingMs: null,
    timeLeft: 300,
    runStartTime: null,
    nowMs: t0 + 60_000,
  });
  assert.equal(pausePlan.changed, true);
  assert.equal(pausePlan.pausedAtMs, null);
  assert.equal(pausePlan.remainingMs, 4 * 60_000);

  const resumePlan = planCountdownResume({
    isActive: false,
    isResting: true,
    durationMinutes: 5,
    remainingMs: pausePlan.remainingMs,
    timeLeft: pausePlan.timeLeftSec,
    runStartTime: null,
    pausedAt: pausePlan.pausedAtMs,
    nowMs: t0 + 180_000,
  });
  assert.equal(resumePlan.commitFocusSpan, null);
  assert.equal(resumePlan.pauseSpan, null);
  assert.equal(resumePlan.nextRunStartTimeMs, null);
  assert.equal(resumePlan.resumeMs, 4 * 60_000);
});

test('Pomodoro partial skip while paused caps focus at pausedAt and logs pause if >= 1m', () => {
  const t0 = 40_000_000;
  const pauseAt = t0 + 12 * 60_000;
  const skipAt = pauseAt + 3 * 60_000;

  const completePlan = planCountdownComplete({
    kind: 'partial_skip',
    focusDurationMinutes: 25,
    durationMinutes: 25,
    isActive: false,
    endTime: null,
    remainingMs: 13 * 60_000,
    timeLeft: 13 * 60,
    runStartTime: t0,
    pausedAt: pauseAt,
    nowMs: skipAt,
  });

  assert.deepEqual(completePlan.focusSpan, {
    startMs: t0,
    endMs: pauseAt,
    focusMinutes: 12,
  });
  assert.deepEqual(completePlan.pauseSpan, {
    startMs: pauseAt,
    endMs: skipAt,
  });
});

test('Switching Pomodoro -> Stopwatch after a >= 1m pause split does not double-count committed pre-pause time', () => {
  const t0 = 50_000_000;
  // Already committed 10m [t0, t0+10m] and 5m pause [t0+10m, t0+15m].
  // Resumed at t0+15m with 15m remaining, now 3m into post-resume segment (12m remaining).
  const resumeAt = t0 + 15 * 60_000;
  const switchAt = resumeAt + 3 * 60_000;

  const plan = planCountdownToStopwatch({
    isActive: true,
    isResting: false,
    durationMinutes: 25,
    endTime: resumeAt + 15 * 60_000,
    remainingMs: null,
    timeLeft: 12 * 60,
    pausedAt: null,
    runStartTime: resumeAt,
    nowMs: switchAt,
  });

  assert.equal(plan.kind, 'transfer');
  assert.equal(plan.elapsedMs, 3 * 60_000);
});

test('Stopwatch >= 1m pause splits cleanly, resets counters to 0, and prevents double-counting or overlap', () => {
  const t0 = 60_000_000;
  const swRunning = makeStopwatch({
    isRunning: true,
    isPaused: false,
    segmentStartMs: t0,
    accumulatedMs: 0,
    uncommittedMs: 0,
  });

  // Pause at +10m
  const pauseAt = t0 + 10 * 60_000;
  const pausePlan = planStopwatchPause(swRunning, pauseAt);
  assert.equal(pausePlan.changed, true);
  const swPaused: StopwatchDraft = { ...swRunning, ...pausePlan.nextPatch };
  assert.equal(swPaused.uncommittedMs, 10 * 60_000);
  assert.equal(swPaused.accumulatedMs, 10 * 60_000);

  // Double-pause is a no-op
  assert.equal(planStopwatchPause(swPaused, pauseAt + 1000).changed, false);

  // Resume at +14m (4m pause >= 1m)
  const resumeAt = pauseAt + 4 * 60_000;
  const resumePlan = planStopwatchResume(swPaused, resumeAt);
  assert.equal(resumePlan.changed, true);
  assert.deepEqual(resumePlan.commitFocusSpan, {
    startMs: t0,
    endMs: pauseAt,
    focusMinutes: 10,
  });
  assert.deepEqual(resumePlan.pauseSpan, {
    startMs: pauseAt,
    endMs: resumeAt,
  });

  const swResumed: StopwatchDraft = { ...swPaused, ...resumePlan.nextPatch };
  assert.equal(swResumed.isPaused, false);
  assert.equal(swResumed.accumulatedMs, 0);
  assert.equal(swResumed.uncommittedMs, 0);
  assert.equal(swResumed.segmentStartMs, resumeAt);

  // Double-resume is a no-op
  assert.equal(planStopwatchResume(swResumed, resumeAt + 100).changed, false);

  // Focus 7m more, then brief 20s pause (< 1m), then 1m more, then Stop
  const pause2At = resumeAt + 7 * 60_000;
  const swPaused2: StopwatchDraft = { ...swResumed, ...planStopwatchPause(swResumed, pause2At).nextPatch };
  const resume2At = pause2At + 20_000;
  const resume2Plan = planStopwatchResume(swPaused2, resume2At);
  assert.equal(resume2Plan.commitFocusSpan, null);
  assert.equal(resume2Plan.pauseSpan, null);

  const swResumed2: StopwatchDraft = { ...swPaused2, ...resume2Plan.nextPatch };
  const stopAt = resume2At + 60_000;
  const stopPlan = planStopwatchStop(swResumed2, stopAt);
  assert.equal(stopPlan.changed, true);
  assert.deepEqual(stopPlan.commitFocusSpan, {
    startMs: stopAt - 8 * 60_000,
    endMs: stopAt,
    focusMinutes: 8,
  });
  assert.equal(stopPlan.pauseSpan, null);
  // Zero overlap with earlier Pause [pauseAt, resumeAt]
  assert.ok(stopPlan.commitFocusSpan!.startMs >= resumeAt);
});

test('Stopwatch stop while paused caps focus at pauseStartMs and logs pause if >= 1m', () => {
  const t0 = 70_000_000;
  const pauseAt = t0 + 6 * 60_000;
  const stopAt = pauseAt + 2 * 60_000;

  const swPaused = makeStopwatch({
    isRunning: true,
    isPaused: true,
    segmentStartMs: null,
    pauseStartMs: pauseAt,
    accumulatedMs: 6 * 60_000,
    uncommittedMs: 6 * 60_000,
  });

  const stopPlan = planStopwatchStop(swPaused, stopAt);
  assert.equal(stopPlan.changed, true);
  assert.deepEqual(stopPlan.commitFocusSpan, {
    startMs: t0,
    endMs: pauseAt,
    focusMinutes: 6,
  });
  assert.deepEqual(stopPlan.pauseSpan, {
    startMs: pauseAt,
    endMs: stopAt,
  });
});
