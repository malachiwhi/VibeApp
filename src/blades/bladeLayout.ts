import { creviceWidth, openLabelMinWidth, spineWidth } from './bladeMetrics';
import { bladeOrder, progressOf, type OpenBlade } from './bladeStack';

export function openBladeWidth(screenWidth: number, bladeCount: number): number {
  const closedBladeCount = bladeCount - 1;
  return screenWidth - closedBladeCount * spineWidth - closedBladeCount * creviceWidth;
}

export type BladeFrame = {
  name: string;
  index: number;
  width: number;
  isOpen: boolean;
};

export function layoutBlades(screenWidth: number, openBlade: OpenBlade): BladeFrame[] {
  const names = bladeOrder(openBlade.stack);
  const progress = progressOf(openBlade);
  const openWidth = openBladeWidth(screenWidth, names.length);
  const frames = names.map((name, index) => {
    const openness = Math.max(0, 1 - Math.abs(index - progress));
    const width = spineWidth + (openWidth - spineWidth) * openness;
    return {
      name,
      index,
      width,
      isOpen: width > openLabelMinWidth,
    };
  });

  const usedWidth = frames.reduce((sum, frame) => sum + frame.width, 0) + (names.length - 1) * creviceWidth;
  const remainder = screenWidth - usedWidth;
  const widestFrame = frames.reduce((widest, frame) => (frame.width > widest.width ? frame : widest));
  widestFrame.width += remainder;

  return frames;
}

export function bladeIndexAtX(touchX: number, screenWidth: number, openBlade: OpenBlade): number {
  const frames = layoutBlades(screenWidth, openBlade);
  let cursor = 0;

  for (const frame of frames) {
    if (touchX < cursor + frame.width) {
      return frame.index;
    }
    cursor += frame.width + creviceWidth;
  }

  return Math.max(0, frames.length - 1);
}

export function travelPerBlade(screenWidth: number, bladeCount: number): number {
  return openBladeWidth(screenWidth, bladeCount) - spineWidth;
}
