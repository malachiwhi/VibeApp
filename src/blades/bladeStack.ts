export type BladeStack = {
  under: readonly string[];
  top: string;
  waiting: readonly string[];
};

export type OpenBlade = {
  stack: BladeStack;
  towardNext: number;
};

export function createBladeStack(names: readonly string[]): BladeStack {
  const top = names[0] ?? '';
  return { under: [], top, waiting: names.slice(1) };
}

export function restingStack(names: readonly string[]): OpenBlade {
  return { stack: createBladeStack(names), towardNext: 0 };
}

export function push(stack: BladeStack): BladeStack {
  const [next, ...waiting] = stack.waiting;
  if (next === undefined) {
    return stack;
  }
  return { under: [...stack.under, stack.top], top: next, waiting };
}

export function pop(stack: BladeStack): BladeStack {
  const previous = stack.under[stack.under.length - 1];
  if (previous === undefined) {
    return stack;
  }
  return {
    under: stack.under.slice(0, -1),
    top: previous,
    waiting: [stack.top, ...stack.waiting],
  };
}

export function bladeOrder(stack: BladeStack): readonly string[] {
  return [...stack.under, stack.top, ...stack.waiting];
}

export function progressOf(openBlade: OpenBlade): number {
  return openBlade.stack.under.length + openBlade.towardNext;
}

export function positionAt(names: readonly string[], progress: number): OpenBlade {
  const lastIndex = Math.max(0, names.length - 1);
  const clamped = Math.min(lastIndex, Math.max(0, progress));
  const wholeSteps = Math.floor(clamped);
  let stack = createBladeStack(names);
  for (let step = 0; step < wholeSteps; step += 1) {
    stack = push(stack);
  }
  return { stack, towardNext: clamped - wholeSteps };
}

export function slideBy(openBlade: OpenBlade, delta: number): OpenBlade {
  return positionAt(bladeOrder(openBlade.stack), progressOf(openBlade) + delta);
}

export function settleStack(openBlade: OpenBlade, velocityX: number, flickVelocity: number): OpenBlade {
  const progress = progressOf(openBlade);
  let targetIndex = Math.round(progress);
  if (velocityX <= -flickVelocity) {
    targetIndex = Math.floor(progress) + 1;
  } else if (velocityX >= flickVelocity) {
    targetIndex = Math.ceil(progress) - 1;
  }
  return positionAt(bladeOrder(openBlade.stack), targetIndex);
}
