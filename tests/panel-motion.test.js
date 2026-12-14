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
