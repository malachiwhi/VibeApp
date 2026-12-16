import { crescentBelly, crescentBow } from './bladeMetrics';
import { bladeOrder, progressOf, type OpenBlade } from './bladeStack';

const curveSteps = 48;

export function arcOffset(distanceFromCenter: number, chord: number, sagitta: number): number {
  if (sagitta <= 0 || chord <= 0) {
    return 0;
  }
  const halfChord = chord / 2;
  const radius = (sagitta * sagitta + halfChord * halfChord) / (2 * sagitta);
  const fromCenter = Math.min(Math.abs(distanceFromCenter), halfChord);
  const rise = Math.sqrt(Math.max(0, radius * radius - fromCenter * fromCenter));
  return Math.max(0, rise - (radius - sagitta));
}

export function crescentThickness(distanceFromCenter: number, screenHeight: number): number {
  return arcOffset(distanceFromCenter, screenHeight, crescentBelly);
}

export function opennessOf(index: number, progress: number): number {
  return Math.max(0, 1 - Math.abs(index - progress));
}

export function rowAt(
  distanceFromCenter: number,
  screenHeight: number,
  screenWidth: number,
  openness: readonly number[],
): { leading: number; widths: number[] } {
  const closed = crescentThickness(distanceFromCenter, screenHeight);
  const sweep = arcOffset(distanceFromCenter, screenHeight, crescentBow);
  const firstOpen = Math.max(0, openness.findIndex((amount) => amount > 0));
  const lastOpenFromEnd = [...openness].reverse().findIndex((amount) => amount > 0);
  const lastOpen = lastOpenFromEnd < 0 ? openness.length - 1 : openness.length - 1 - lastOpenFromEnd;
  const leading = firstOpen > 0 ? sweep : 0;
  const trailing = lastOpen < openness.length - 1 ? sweep : 0;
  const widths = openness.map(
    (amount) => amount * (screenWidth - (openness.length - 1) * closed - leading - trailing) + (1 - amount) * closed,
  );
  return { leading, widths };
}

export type BladeFrame = {
  name: string;
  index: number;
  path: string;
  midWidth: number;
  isOpen: boolean;
  labelX: number;
};

export function layoutBlades(screenWidth: number, screenHeight: number, openBlade: OpenBlade): BladeFrame[] {
  const names = bladeOrder(openBlade.stack);
  const progress = progressOf(openBlade);
  const openness = names.map((_, index) => opennessOf(index, progress));
  const leftEdge = names.map(() => [] as number[]);
  const rightEdge = names.map(() => [] as number[]);
  const heights: number[] = [];

  for (let step = 0; step < curveSteps; step += 1) {
    const along = step / (curveSteps - 1);
    const y = along * screenHeight;
    const row = rowAt(y - screenHeight / 2, screenHeight, screenWidth, openness);
    let cursor = row.leading;
    heights.push(y);
    row.widths.forEach((width, index) => {
      leftEdge[index]?.push(cursor);
      cursor += width;
      rightEdge[index]?.push(cursor);
    });
  }

  const midStep = Math.floor(curveSteps / 2);

  return names.map((name, index) => {
    const midLeft = leftEdge[index]?.[midStep] ?? 0;
    const midRight = rightEdge[index]?.[midStep] ?? 0;
    return {
      name,
      index,
      path: contourPath(leftEdge[index] ?? [], rightEdge[index] ?? [], heights),
      midWidth: midRight - midLeft,
      isOpen: openness[index] > 0.64,
      labelX: (midLeft + midRight) / 2,
    };
  });
}

function contourPath(leftEdge: readonly number[], rightEdge: readonly number[], heights: readonly number[]): string {
  const top = heights[0] ?? 0;
  const commands = [`M ${leftEdge[0] ?? 0} ${top}`];
  for (let step = 1; step < heights.length; step += 1) {
    commands.push(`L ${leftEdge[step] ?? 0} ${heights[step] ?? 0}`);
  }
  for (let step = heights.length - 1; step >= 0; step -= 1) {
    commands.push(`L ${rightEdge[step] ?? 0} ${heights[step] ?? 0}`);
  }
  commands.push('Z');
  return commands.join(' ');
}

export function bladeIndexAt(
  touchX: number,
  touchY: number,
  screenWidth: number,
  screenHeight: number,
  openBlade: OpenBlade,
): number {
  const names = bladeOrder(openBlade.stack);
  const progress = progressOf(openBlade);
  const openness = names.map((_, index) => opennessOf(index, progress));
  const row = rowAt(touchY - screenHeight / 2, screenHeight, screenWidth, openness);
  let cursor = row.leading;

  for (let index = 0; index < row.widths.length; index += 1) {
    const width = row.widths[index] ?? 0;
    if (touchX < cursor + width) {
      return index;
    }
    cursor += width;
  }

  return Math.max(0, names.length - 1);
}

export function travelPerBlade(screenWidth: number, bladeCount: number): number {
  return Math.max(1, screenWidth - bladeCount * crescentBelly);
}
