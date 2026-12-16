import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { bladeIndexAtX, layoutBlades, travelPerBlade, type BladeFrame } from './bladeLayout';
import { bladeColors, creviceWidth, outlineWidth, sideFaceWidth, snapDurationMs } from './bladeMetrics';
import { bladeNames } from './blades';
import {
  bladeOrder,
  positionAt,
  progressOf,
  restingStack,
  settleStack,
  slideBy,
  type OpenBlade,
} from './bladeStack';

const flickVelocity = 0.5;

export function BladeScreen() {
  const { width: screenWidth } = useWindowDimensions();
  const screenWidthRef = useRef(screenWidth);
  const openBladeRef = useRef(restingStack(bladeNames));
  const dragStartRef = useRef(openBladeRef.current);
  const frameRef = useRef(0);
  const [openBlade, setOpenBlade] = useState(openBladeRef.current);

  screenWidthRef.current = screenWidth;

  useEffect(() => {
    return () => cancelAnimationFrame(frameRef.current);
  }, []);

  function showOpenBlade(next: OpenBlade) {
    openBladeRef.current = next;
    setOpenBlade(next);
  }

  function animateTo(target: OpenBlade) {
    cancelAnimationFrame(frameRef.current);
    const names = bladeOrder(openBladeRef.current.stack);
    const start = progressOf(openBladeRef.current);
    const end = progressOf(target);
    const startedAt = Date.now();

    function step() {
      const amount = Math.min(1, (Date.now() - startedAt) / snapDurationMs);
      const eased = 1 - (1 - amount) * (1 - amount);
      if (amount < 1) {
        showOpenBlade(positionAt(names, start + (end - start) * eased));
        frameRef.current = requestAnimationFrame(step);
        return;
      }
      showOpenBlade(target);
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
        dragStartRef.current = openBladeRef.current;
      },
      onPanResponderMove: (_, gesture) => {
        if (Math.abs(gesture.dx) < 8) {
          return;
        }
        const distance = Math.max(1, travelPerBlade(screenWidthRef.current, bladeNames.length));
        showOpenBlade(slideBy(dragStartRef.current, -gesture.dx / distance));
      },
      onPanResponderRelease: (event, gesture) => {
        if (Math.abs(gesture.dx) < 8) {
          const touchedIndex = bladeIndexAtX(event.nativeEvent.locationX, screenWidthRef.current, openBladeRef.current);
          animateTo(positionAt(bladeNames, touchedIndex));
          return;
        }

        animateTo(settleStack(openBladeRef.current, gesture.vx, flickVelocity));
      },
      onPanResponderTerminate: () => {
        animateTo(settleStack(openBladeRef.current, 0, flickVelocity));
      },
    }),
  ).current;

  const frames = layoutBlades(screenWidth, openBlade);

  return (
    <View style={styles.screen} {...panResponder.panHandlers}>
      <StatusBar style="dark" />
      {frames.map((frame, index) => (
        <View key={frame.name} style={styles.slot}>
          <BladePlate frame={frame} />
          {index < frames.length - 1 ? <View style={styles.crevice} /> : null}
        </View>
      ))}
    </View>
  );
}

function BladePlate({ frame }: { frame: BladeFrame }) {
  const faceColor = frame.isOpen ? bladeColors.openFace : bladeColors.spineFace;
  const edgeColor = frame.isOpen ? bladeColors.openEdge : bladeColors.spineEdge;

  return (
    <View style={[styles.plate, { width: frame.width, backgroundColor: faceColor }]}>
      {frame.isOpen ? <OpenLabel name={frame.name} index={frame.index} /> : <SpineLabel name={frame.name} />}
      <View style={[styles.sideFace, { backgroundColor: edgeColor }]} />
    </View>
  );
}

function OpenLabel({ name, index }: { name: string; index: number }) {
  const indexLabel = String(index + 1).padStart(2, '0');

  return (
    <View style={styles.openLabel}>
      <Text selectable={false} style={styles.openName}>
        {name}
      </Text>
      <Text selectable={false} style={styles.openIndex}>
        {indexLabel}
      </Text>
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
