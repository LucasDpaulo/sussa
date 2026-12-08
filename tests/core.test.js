import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, advance, total, bounds, buckets, embedUrl, cycleCount } from '../src/core.js';
test('background elapsed time is capped, counted once, and stops timer', () => {
  const s = initialState(); s.running = true; s.cursor = 1000; s.remaining = 5000;
  assert.equal(advance(s, 20000), true); assert.equal(s.sessions[0].end, 6000);
  advance(s, 30000); assert.equal(s.completed, 1); assert.equal(s.sessions.length, 1);
});
test('pauses excluded and room switch attributes each interval correctly', () => {
  const s = initialState(); s.running = true; s.cursor = 1000;
  advance(s, 2000); s.room = 'work'; advance(s, 4000); s.mode = 'short'; advance(s, 5000);
  assert.equal(total(s.sessions, 0, 99999, 'study'), 1000); assert.equal(total(s.sessions, 0, 99999, 'work'), 2000);
});
test('session crossing midnight is split by the requested reporting window', () => {
  const start = +new Date(2026, 10, 11, 23, 50), end = +new Date(2026, 10, 12, 0, 10);
  const [a, b] = bounds('day', new Date(2026, 10, 12));
  assert.equal(total([{start, end, room:'study'}], a, b), 600000);
  assert.equal(buckets([], 'year').length, 12); assert.equal(buckets([], 'week').length, 7);
});
test('only supported media hosts and valid IDs can create embeds', () => {
  assert.equal(embedUrl('javascript:alert(1)'), null); assert.equal(embedUrl('https://youtube.com.evil.com/watch?v=jfKfPfyJRdk'), null);
  assert.equal(embedUrl('https://youtu.be/jfKfPfyJRdk'), 'https://www.youtube-nocookie.com/embed/jfKfPfyJRdk');
});

test('current streak sums consecutive local focus days, including midnight splits', async () => {
  const { focusStreak } = await import('../src/core.js');
  const now = new Date(2026, 10, 12, 12);
  const session = (day, hour, minutes) => ({room:'study',start:+new Date(2026,10,day,hour),end:+new Date(2026,10,day,hour,minutes)});
  assert.deepEqual(focusStreak([], now), {days:0,time:0});
  assert.deepEqual(focusStreak([session(10,10,30)], now), {days:0,time:0});
  assert.deepEqual(focusStreak([session(10,10,30),session(11,10,20)], now), {days:2,time:50*60000});
  assert.deepEqual(focusStreak([session(10,10,30),session(12,10,20)], now), {days:1,time:20*60000});
  const crossing = {room:'work',start:+new Date(2026,10,11,23,50),end:+new Date(2026,10,12,0,10)};
  assert.deepEqual(focusStreak([crossing,session(12,9,10)], now), {days:2,time:30*60000});
  assert.deepEqual(focusStreak([session(13,9,30)], now), {days:0,time:0});
});

test('rolling periods include today and the preceding local calendar days', () => {
  const date = new Date(2026, 10, 12, 15);
  const [start, end] = bounds('last7', date);
  assert.equal(+start, +new Date(2026, 10, 6));
  assert.equal(+end, +new Date(2026, 10, 13));
  assert.equal(buckets([], 'last7', date).length, 7);
  assert.equal(buckets([], 'last14', date).length, 14);
});
test('cycle counts only finished focus sessions, resets after long break or a new day', () => {
  const day = new Date(2026, 10, 15, 9).getTime();
  const s = initialState();
  const run = (mode, at) => { s.mode = mode; s.remaining = 1000; s.running = true; s.cursor = at; advance(s, at + 5000); };
  run('focus', day); run('short', day + 1e5); run('focus', day + 2e5);
  assert.equal(cycleCount(s, day + 3e5), 2);
  s.mode = 'focus'; s.remaining = 60000; s.running = true; s.cursor = day + 4e5; advance(s, day + 4e5 + 30000);
  assert.equal(cycleCount(s, day + 5e5), 2, 'interrupted focus does not count');
  run('focus', day + 6e5); run('focus', day + 7e5);
  assert.equal(cycleCount(s, day + 8e5), 4);
  run('focus', day + 9e5);
  assert.equal(cycleCount(s, day + 1e6), 1, 'a fifth focus starts a new cycle');
  run('long', day + 1.1e6);
  assert.equal(cycleCount(s, day + 1.2e6), 0);
  run('focus', day + 1.3e6);
  assert.equal(cycleCount(s, day + 1.4e6), 1);
  assert.equal(cycleCount(s, day + 86400000), 0, 'next day starts empty');
});

test('auto cycle tracks four focuses, waits before each break and finishes after the second long break', async () => {
  const { advancePomodoro, breakDelay } = await import('../src/core.js');
  const s = initialState();
  Object.assign(s, {running:true, cursor:1000, remaining:60000, durations:{focus:1, short:2, long:3}});
  const restored = structuredClone(s);
  let now = 1000;
  for (const [index, mode] of ['short','long','short','long'].entries()) {
    now += 60000;
    assert.equal(advancePomodoro(s, now), 'focus');
    assert.equal(s.mode, mode);
    assert.equal(s.cycle, index + 1);
    assert.equal(s.remaining, breakDelay);
    advancePomodoro(s, now + 9000);
    assert.equal(s.remaining, 1000);
    now += breakDelay;
    assert.equal(advancePomodoro(s, now), 'break-start');
    now += s.durations[mode] * 60000;
    advancePomodoro(s, now);
    assert.equal(s.mode, 'focus');
  }
  assert.equal(s.running, false);
  assert.equal(s.completed, 4);
  advancePomodoro(restored, now + 86400000);
  assert.deepEqual(restored, s);
  assert.equal(total(s.sessions, 0, now), 240000);
});

test('manual cycle selects each next stage at its full duration and waits for play', async () => {
  const { advancePomodoro } = await import('../src/core.js');
  const s = initialState();
  s.cycleMode = 'manual';
  let now = 1000;
  for (const [index, pause] of ['short', 'long', 'short', 'long'].entries()) {
    for (const next of [pause, 'focus']) {
      s.running = true;
      s.cursor = now;
      now += s.remaining;
      advancePomodoro(s, now);
      assert.equal(s.mode, next);
      assert.equal(s.remaining, s.durations[next] * 60000);
      assert.equal(s.running, false);
      assert.ok(!s.waitingForBreak);
      assert.equal(s.cycle, index + 1);
      now += 15000;
      assert.equal(advancePomodoro(s, now), null);
    }
  }
  assert.equal(s.completed, 4);
});
