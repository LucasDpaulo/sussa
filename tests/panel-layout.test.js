import { test } from 'node:test';
import assert from 'node:assert/strict';
import { panelAnchor, panelPosition } from '../src/panel-layout.js';

test('each corner preserves its gaps as screen and panel sizes change', () => {
  for (const left of [true, false]) for (const top of [true, false]) {
    const anchor = panelAnchor(left ? 105 : 975, top ? 75 : 595, 300, 200, 1380, 870);
    assert.deepEqual(panelPosition(anchor, 340, 310, 1060, 700),
      { x: left ? 105 : 615, y: top ? 75 : 315 });
  }
});

test('clamping a panel on a small screen leaves the saved position intact', () => {
  const anchor = panelAnchor(905, 465, 350, 300, 1300, 800);
  assert.deepEqual(anchor, {right:45,bottom:35});
  assert.deepEqual(panelPosition(anchor,350,300,370,380), {x:8,y:64});
  assert.deepEqual(panelPosition(anchor,350,300,1300,800), {x:905,y:465});
});
