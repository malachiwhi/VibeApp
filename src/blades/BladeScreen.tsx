import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  bladeIndexAtX,
  clampProgress,
  layoutBlades,
  settleIndex,
  travelPerBlade,
  type BladeFrame,
} from './bladeLayout';
import { bladeColors, creviceWidth, outlineWidth, sideFaceWidth, snapDurationMs } from './bladeMetrics';
import { bladeNames } from './blades';

const flickVelocity = 0.5;

export function BladeScreen() {
  const { width: screenWidth } = useWindowDimensions();
  const bladeCount = bladeNames.length;
  const screenWidthRef = useRef(screenWidth);
  const progressRef = useRef(0);
  const dragStartRef = useRef(0);
  const frameRef = useRef(0);
  const [progress, setProgress] = useState(0);

  screenWidthRef.current = screenWidth;

  useEffect(() => {
    return () => cancelAnimationFrame(frameRef.current);
  }, []);

  function showProgress(nextProgress: number) {
    const settled = clampProgress(nextProgress, bladeCount);
    progressRef.current = settled;
    setProgress(settled);
  }

  function animateTo(targetIndex: number) {
    cancelAnimationFrame(frameRef.current);
    const startProgress = progressRef.current;
    const targetProgress = clampProgress(targetIndex, bladeCount);
    const startedAt = Date.now();

    function step() {
      const amount = Math.min(1, (Date.now() - startedAt) / snapDurationMs);
      const eased = 1 - (1 - amount) * (1 - amount);
      showProgress(startProgress + (targetProgress - startProgress) * eased);
      if (amount < 1) {
        frameRef.current = requestAnimationFrame(step);
      }
    }

    frameRef.current = requestAnimationFrame(step);
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        cancelAnimationFrame(frameRef.current);
        dragStartRef.current = progressRef.current;
      },
      onPanResponderMove: (_, gesture) => {
        if (Math.abs(gesture.dx) < 8) {
          return;
        }
        const distance = Math.max(1, travelPerBlade(screenWidthRef.current, bladeCount));
        showProgress(dragStartRef.current - gesture.dx / distance);
      },
      onPanResponderRelease: (event, gesture) => {
        if (Math.abs(gesture.dx) < 8) {
          const touchedIndex = bladeIndexAtX(
            event.nativeEvent.locationX,
            screenWidthRef.current,
            progressRef.current,
            bladeCount,
          );
          animateTo(touchedIndex);
          return;
        }

        animateTo(settleIndex(progressRef.current, gesture.vx, flickVelocity));
      },
      onPanResponderTerminate: () => {
        animateTo(settleIndex(progressRef.current, 0, flickVelocity));
      },
    }),
  ).current;

  const frames = layoutBlades(screenWidth, progress, bladeCount);

  return (
    <View style={styles.screen} {...panResponder.panHandlers}>
      <StatusBar style="dark" />
      {frames.map((frame, index) => (
        <View key={bladeNames[index]} style={styles.slot}>
          <BladePlate frame={frame} name={bladeNames[index] ?? ''} />
          {index < frames.length - 1 ? <View style={styles.crevice} /> : null}
        </View>
      ))}
    </View>
  );
}

function BladePlate({ frame, name }: { frame: BladeFrame; name: string }) {
  const faceColor = frame.isOpen ? bladeColors.openFace : bladeColors.spineFace;
  const edgeColor = frame.isOpen ? bladeColors.openEdge : bladeColors.spineEdge;

  return (
    <View style={[styles.plate, { width: frame.width, backgroundColor: faceColor }]}>
      {frame.isOpen ? <OpenLabel name={name} index={frame.index} /> : <SpineLabel name={name} />}
      <View style={[styles.sideFace, { backgroundColor: edgeColor }]} />
    </View>
  );
}

function OpenLabel({ name, index }: { name: string; index: number }) {
  const indexLabel = String(index + 1).padStart(2, '0');

  return (
    <View style={styles.openLabel}>
      <Text selectable={false} style={styles.openName}>{name}</Text>
      <Text selectable={false} style={styles.openIndex}>{indexLabel}</Text>
    </View>
  );
}

function SpineLabel({ name }: { name: string }) {
  return (
    <View style={styles.spineLabel}>
      {Array.from(name).map((letter, index) => (
        <Text key={`${name}-${index}`} selectable={false} style={styles.spineLetter}>
          {letter}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: bladeColors.screen,
    userSelect: 'none',
  },
  slot: {
    flexDirection: 'row',
    height: '100%',
  },
  crevice: {
    width: creviceWidth,
    backgroundColor: bladeColors.screen,
  },
  plate: {
    height: '100%',
    borderWidth: outlineWidth,
    borderColor: bladeColors.outline,
    overflow: 'hidden',
  },
  sideFace: {
    position: 'absolute',
    top: outlineWidth,
    right: outlineWidth,
    bottom: outlineWidth,
    width: sideFaceWidth,
  },
  openLabel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingRight: sideFaceWidth,
  },
  openName: {
    color: bladeColors.label,
    fontSize: 42,
    fontWeight: '600',
    userSelect: 'none',
  },
  openIndex: {
    marginTop: 8,
    color: bladeColors.index,
    fontSize: 13,
    letterSpacing: 2,
    userSelect: 'none',
  },
  spineLabel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingRight: sideFaceWidth,
  },
  spineLetter: {
    color: bladeColors.label,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 15,
    userSelect: 'none',
  },
});
