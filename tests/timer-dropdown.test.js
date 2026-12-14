import { test } from 'node:test';
import assert from 'node:assert/strict';
import { menuFrames } from '../src/timer-dropdown.js';

test('timer dropdown leads downward and reveals the form as the glass widens', () => {
  const frames = menuFrames(true);
  assert.equal(frames[0].x, 0);
  assert.equal(frames[0].motion.content, 0);
  assert.ok(frames.some(({x, y}) => x > 0 && y > x * 2));
  assert.ok(frames.some(({x}) => x > 1));
  const end = frames.at(-1);
  assert.ok(Math.abs(end.x - 1) < .002);
  assert.equal(end.motion.content, 1);
});

test('closing and reopening the timer dropdown preserves momentum', () => {
  const start = menuFrames(true)[24];
  const close = menuFrames(false, start.motion);
  assert.deepEqual(close[0], start);
  assert.ok(close[8].motion.content === 0 && close[8].y > 0);
  assert.deepEqual(menuFrames(true, close[8].motion)[0], close[8]);
  assert.ok(close.at(-1).x < .002);
});
