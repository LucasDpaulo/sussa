import { test } from 'node:test';
import assert from 'node:assert/strict';
import { menuFrames, menuPosition } from '../src/timer-dropdown.js';

test('timer settings sit centered below the Pomodoro panel', () => {
  const panel = {left: 300, top: 80, width: 340, bottom: 254};
  const pos = menuPosition(panel, 320, 960, 900);
  assert.deepEqual(pos, {left: 310, top: 264, lift: 0, maxHeight: 624});
});

test('a bottom or side anchor leaves room to scroll without covering the timer', () => {
  for (const left of [0, 20]) {
    const panel = {left, top: 254, width: 340, bottom: 428};
    const pos = menuPosition(panel, 320, 360, 440);
    assert.ok(pos.left >= 12 && pos.left + 320 <= 348);
    assert.equal(pos.top, panel.bottom - pos.lift + 10);
    assert.equal(pos.maxHeight, 180);
    assert.equal(pos.top + pos.maxHeight, 428);
  }
});

test('the fallback expands from the gear to the full menu', () => {
  const frames = menuFrames({width: 36, height: 36}, 300, 450, {dx:120, dy:-260});
  assert.equal(frames[0].transform, 'translate(120px, -260px) scale(0.12, 0.08)');
  assert.equal(frames.at(-1).opacity, 1);
  assert.equal(frames.at(-1).transform, 'translate(0px, 0px) scale(1, 1)');
});
