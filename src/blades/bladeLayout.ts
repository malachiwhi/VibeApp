import { creviceWidth, openLabelMinWidth, spineWidth } from './bladeMetrics';

export function openBladeWidth(screenWidth: number, bladeCount: number): number {
  const closedBladeCount = bladeCount - 1;
  return screenWidth - closedBladeCount * spineWidth - closedBladeCount * creviceWidth;
}

export function bladeWidth(bladeIndex: number, progress: number, openWidth: number): number {
  const openness = Math.max(0, 1 - Math.abs(bladeIndex - progress));
  return spineWidth + (openWidth - spineWidth) * openness;
}

export function clampProgress(progress: number, bladeCount: number): number {
  return Math.min(bladeCount - 1, Math.max(0, progress));
}

export type BladeFrame = {
  index: number;
  width: number;
  isOpen: boolean;
};

export function layoutBlades(screenWidth: number, progress: number, bladeCount: number): BladeFrame[] {
  const settledProgress = clampProgress(progress, bladeCount);
  const openWidth = openBladeWidth(screenWidth, bladeCount);
  const frames = Array.from({ length: bladeCount }, (_, index) => {
    const width = bladeWidth(index, settledProgress, openWidth);
    return {
      index,
      width,
      isOpen: width > openLabelMinWidth,
    };
  });

  const usedWidth = frames.reduce((sum, frame) => sum + frame.width, 0) + (bladeCount - 1) * creviceWidth;
  const remainder = screenWidth - usedWidth;
  const widestFrame = frames.reduce((widest, frame) => (frame.width > widest.width ? frame : widest));
  widestFrame.width += remainder;

  return frames;
}

export function bladeIndexAtX(
  touchX: number,
  screenWidth: number,
  progress: number,
  bladeCount: number,
): number {
  const frames = layoutBlades(screenWidth, progress, bladeCount);
  let cursor = 0;

  for (const frame of frames) {
    if (touchX < cursor + frame.width) {
      return frame.index;
    }
    cursor += frame.width + creviceWidth;
  }

  return bladeCount - 1;
}

export function travelPerBlade(screenWidth: number, bladeCount: number): number {
  return openBladeWidth(screenWidth, bladeCount) - spineWidth;
}

export function settleIndex(progress: number, velocityX: number, flickVelocity: number): number {
  if (velocityX <= -flickVelocity) {
    return Math.floor(progress) + 1;
  }
  if (velocityX >= flickVelocity) {
    return Math.ceil(progress) - 1;
  }
  return Math.round(progress);
}
