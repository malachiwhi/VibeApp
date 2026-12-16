import assert from 'node:assert/strict';
import test from 'node:test';
import { creviceWidth, spineWidth } from './bladeMetrics.ts';
import {
  bladeIndexAtX,
  bladeWidth,
  clampProgress,
  layoutBlades,
  openBladeWidth,
  settleIndex,
} from './bladeLayout.ts';

const screenWidth = 390;
const bladeCount = 4;

function totalWidth(progress: number): number {
  const frames = layoutBlades(screenWidth, progress, bladeCount);
  const plates = frames.reduce((sum, frame) => sum + frame.width, 0);
  return plates + (bladeCount - 1) * creviceWidth;
}

test('open blade plus spines and crevices fill the screen', () => {
  const openWidth = openBladeWidth(screenWidth, bladeCount);
  assert.equal(openWidth + 3 * spineWidth + 3 * creviceWidth, screenWidth);
  assert.equal(totalWidth(0), screenWidth);
  assert.equal(totalWidth(1.4), screenWidth);
  assert.equal(totalWidth(3), screenWidth);
});

test('only the active blade is wide', () => {
  const openWidth = openBladeWidth(screenWidth, bladeCount);
  const frames = layoutBlades(screenWidth, 1, bladeCount);

  assert.equal(frames[1]?.width, openWidth);
  assert.equal(frames[0]?.width, spineWidth);
  assert.equal(frames[2]?.width, spineWidth);
  assert.equal(frames[3]?.width, spineWidth);
});

test('a drag between two blades keeps a constant row width', () => {
  const openWidth = openBladeWidth(screenWidth, bladeCount);
  const left = bladeWidth(0, 0.35, openWidth);
  const right = bladeWidth(1, 0.35, openWidth);

  assert.equal(left + right, openWidth + spineWidth);
  assert.equal(totalWidth(0.35), screenWidth);
});

test('progress stays inside the row', () => {
  assert.equal(clampProgress(-2, bladeCount), 0);
  assert.equal(clampProgress(8, bladeCount), 3);
});

test('a flick moves one blade and a slow release snaps to the nearest', () => {
  assert.equal(settleIndex(1, -0.8, 0.5), 2);
  assert.equal(settleIndex(1.2, 0.8, 0.5), 1);
  assert.equal(settleIndex(1.2, 0.1, 0.5), 1);
  assert.equal(settleIndex(0, 1, 0.5), -1);
});

test('a tap on a spine resolves to that blade', () => {
  assert.equal(bladeIndexAtX(10, screenWidth, 2, bladeCount), 0);
  assert.equal(bladeIndexAtX(screenWidth - 8, screenWidth, 0, bladeCount), 3);
  assert.equal(bladeIndexAtX(screenWidth / 2, screenWidth, 0, bladeCount), 0);
});
