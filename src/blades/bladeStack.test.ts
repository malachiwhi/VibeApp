import assert from 'node:assert/strict';
import test from 'node:test';
import { creviceWidth, spineWidth } from './bladeMetrics.ts';
import { bladeIndexAtX, layoutBlades, openBladeWidth } from './bladeLayout.ts';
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

test('the row fills the screen and only the top blade is wide', () => {
  const openWidth = openBladeWidth(screenWidth, names.length);
  const frames = layoutBlades(screenWidth, positionAt(names, 1));
  const plates = frames.reduce((sum, frame) => sum + frame.width, 0);

  assert.equal(plates + (names.length - 1) * creviceWidth, screenWidth);
  assert.equal(frames[1]?.width, openWidth);
  assert.equal(frames[0]?.width, spineWidth);
  assert.equal(frames[1]?.name, 'Media');
  assert.equal(frames[1]?.isOpen, true);
  assert.equal(frames[0]?.isOpen, false);
});

test('a drag between two blades keeps a constant row width', () => {
  const halfway = layoutBlades(screenWidth, positionAt(names, 0.35));
  const plates = halfway.reduce((sum, frame) => sum + frame.width, 0);
  assert.equal(plates + (names.length - 1) * creviceWidth, screenWidth);
});

test('a tap on a spine resolves to that blade', () => {
  assert.equal(bladeIndexAtX(10, screenWidth, positionAt(names, 2)), 0);
  assert.equal(bladeIndexAtX(screenWidth - 8, screenWidth, restingStack(names)), 3);
  assert.equal(bladeIndexAtX(screenWidth / 2, screenWidth, restingStack(names)), 0);
});
