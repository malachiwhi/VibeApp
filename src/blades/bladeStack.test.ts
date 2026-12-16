import assert from 'node:assert/strict';
import test from 'node:test';
import { crescentBelly, crescentBow } from './bladeMetrics.ts';
import { bladeIndexAt, crescentThickness, layoutBlades, rowAt } from './bladeLayout.ts';
import {
  bladeOrder,
  createBladeStack,
  pop,
  positionAt,
  push,
  restingStack,
  settleStack,
  slideBy,
} from './bladeStack.ts';

const names = ['Play', 'Media', 'Files', 'System'] as const;
const screenWidth = 390;

test('a new stack opens the first blade and waits on the rest', () => {
  const stack = createBladeStack(names);

  assert.equal(stack.top, 'Play');
  assert.deepEqual(stack.under, []);
  assert.deepEqual(stack.waiting, ['Media', 'Files', 'System']);
});

test('push covers the open blade and pop uncovers it', () => {
  const media = push(createBladeStack(names));
  assert.equal(media.top, 'Media');
  assert.deepEqual(media.under, ['Play']);
  assert.deepEqual(media.waiting, ['Files', 'System']);

  const system = push(push(media));
  assert.equal(system.top, 'System');
  assert.deepEqual(system.waiting, []);
  assert.equal(push(system), system);

  const files = pop(system);
  assert.equal(files.top, 'Files');
  assert.deepEqual(files.waiting, ['System']);

  const play = pop(pop(files));
  assert.equal(play.top, 'Play');
  assert.equal(pop(play), play);
  assert.deepEqual(bladeOrder(play), [...names]);
});

test('a slide pushes the stack as the finger passes a whole blade', () => {
  const midPush = positionAt(names, 1.5);
  assert.equal(midPush.stack.top, 'Media');
  assert.equal(midPush.towardNext, 0.5);

  const next = slideBy(midPush, 0.5);
  assert.equal(next.stack.top, 'Files');
  assert.equal(next.towardNext, 0);
});

test('a flick pushes or pops one blade and a slow release stays on top', () => {
  const play = restingStack(names);
  assert.equal(settleStack(play, -0.8, 0.5).stack.top, 'Media');
  assert.equal(settleStack(play, 0.8, 0.5).stack.top, 'Play');

  const media = positionAt(names, 1);
  assert.equal(settleStack(media, 0.8, 0.5).stack.top, 'Play');
  assert.equal(settleStack(positionAt(names, 1.2), 0.1, 0.5).stack.top, 'Media');
});

test('a crescent is a full moon sliver at the waist and a point at the tips', () => {
  const screenHeight = 800;
  const waist = crescentThickness(0, screenHeight);
  const tip = crescentThickness(screenHeight / 2, screenHeight);

  assert.ok(Math.abs(waist - crescentBelly) < 0.05);
  assert.ok(tip < 0.05);
});

test('the open sheet keeps the middle and the crescents take the seams', () => {
  const screenHeight = 800;
  const open = [1, 0, 0, 0];
  const waist = rowAt(0, screenHeight, screenWidth, open);
  const tip = rowAt(screenHeight / 2, screenHeight, screenWidth, open);
  const waistSum = waist.leading + waist.widths.reduce((sum, width) => sum + width, 0);

  assert.ok(Math.abs((waist.widths[0] ?? 0) - (screenWidth - 3 * crescentBelly - crescentBow)) < 0.05);
  assert.ok(Math.abs((waist.widths[1] ?? 0) - crescentBelly) < 0.05);
  assert.ok(Math.abs(waistSum - (screenWidth - crescentBow)) < 0.05);
  assert.ok(Math.abs((tip.widths[0] ?? 0) - screenWidth) < 0.05);
  assert.ok((tip.widths[3] ?? 1) < 0.05);
});

test('a drag between two blades still fills the width', () => {
  const halfway = [0.65, 0.35, 0, 0];
  const row = rowAt(40, 800, screenWidth, halfway);
  const sum = row.leading + row.widths.reduce((total, width) => total + width, 0);
  assert.ok(sum <= screenWidth + 0.05);
  assert.ok(sum > screenWidth - crescentBow - 0.05);
});

test('a tap on a crescent resolves to that blade', () => {
  const screenHeight = 800;
  const filesOpen = positionAt(names, 2);
  const playOpen = restingStack(names);

  assert.equal(bladeIndexAt(4, screenHeight / 2, screenWidth, screenHeight, filesOpen), 0);
  assert.equal(bladeIndexAt(screenWidth - 4, screenHeight / 2, screenWidth, screenHeight, playOpen), 3);
  assert.equal(bladeIndexAt(screenWidth / 2, screenHeight / 2, screenWidth, screenHeight, playOpen), 0);
});

test('the drawn seam is a curve, not a rectangle', () => {
  const frames = layoutBlades(screenWidth, 800, restingStack(names));
  const media = frames[1]?.path ?? '';
  const moves = media.split('L ').slice(1, 4);
  const xs = moves.map((move) => Number(move.trim().split(' ')[0]));

  assert.ok(xs.length >= 2);
  assert.notEqual(xs[0], xs[1]);
});
