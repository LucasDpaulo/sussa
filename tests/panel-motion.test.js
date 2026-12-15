import { test } from 'node:test';
import assert from 'node:assert/strict';
import { panelMotion } from '../src/panel-motion.js';

test('popover lifts, stretches below centre and springs back into place', () => {
  const { frames } = panelMotion(304, 248, 50, true);
  const press = frames[6];
  assert.ok(press.shift < -4 && press.state.content === 0);
  assert.equal(press.r, press.h / 2);
  assert.ok(frames.some(f => f.shift > 40 && f.w < 304));
  assert.ok(frames.some(f => f.w > 310 && f.h <= 248));
  const settled = frames.at(-1);
  assert.ok(Math.abs(settled.shift) < .25);
  assert.equal(settled.state.content, 1);
  assert.ok(Math.abs(settled.r - 50) < .01);
});

test('reversing a moving panel keeps its position, velocity and opacity', () => {
  const opening = panelMotion(350, 680, 28, true).frames[14];
  const closing = panelMotion(350, 680, 28, false, opening.state).frames;
  assert.deepEqual(closing[0], opening);
  assert.equal(closing[8].state.content, 0);
  assert.equal(closing.at(-1).state.visibility, 0);
  const reopened = panelMotion(350, 680, 28, true, closing[5].state);
  assert.deepEqual(reopened.frames[0], closing[5]);
});

test('panel content appears promptly and the spring has time to settle', () => {
  for (const [width, height] of [[344, 174], [350, 680], [580, 600]]) {
    const {frames, duration} = panelMotion(width, height, 28, true);
    const first = frames.findIndex(frame => frame.state.content > 0);
    assert.ok(first >= 0 && first * duration / (frames.length - 1) < 100);
    assert.ok(duration >= 700 && duration <= 900);
    const closing = panelMotion(width, height, 28, false).duration;
    assert.ok(closing >= 350 && closing <= 500);
  }
});
