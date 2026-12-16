import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { bladeIndexAt, layoutBlades, travelPerBlade, type BladeFrame } from './bladeLayout';
import { bladeColors, snapDurationMs } from './bladeMetrics';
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
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const screenWidthRef = useRef(screenWidth);
  const screenHeightRef = useRef(screenHeight);
  const openBladeRef = useRef(restingStack(bladeNames));
  const dragStartRef = useRef(openBladeRef.current);
  const frameRef = useRef(0);
  const [openBlade, setOpenBlade] = useState(openBladeRef.current);

  screenWidthRef.current = screenWidth;
  screenHeightRef.current = screenHeight;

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
          const touchedIndex = bladeIndexAt(
            event.nativeEvent.locationX,
            event.nativeEvent.locationY,
            screenWidthRef.current,
            screenHeightRef.current,
            openBladeRef.current,
          );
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

  const frames = layoutBlades(screenWidth, screenHeight, openBlade);
  const openFrame = frames.find((frame) => frame.isOpen);

  return (
    <View style={styles.screen} {...panResponder.panHandlers}>
      <StatusBar style="dark" />
      <Svg width={screenWidth} height={screenHeight}>
        <Defs>
          <LinearGradient id="silverCrescent" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={bladeColors.silverDeep} />
            <Stop offset="0.42" stopColor={bladeColors.silverLight} />
            <Stop offset="1" stopColor={bladeColors.silver} />
          </LinearGradient>
        </Defs>
        {frames.map((frame) => (
          <Path
            key={frame.name}
            d={frame.path}
            fill={frame.isOpen ? bladeColors.sheet : 'url(#silverCrescent)'}
            stroke={frame.isOpen ? 'none' : bladeColors.screen}
            strokeWidth={frame.isOpen ? 0 : 3}
          />
        ))}
      </Svg>
      {openFrame ? <OpenLabel frame={openFrame} /> : null}
    </View>
  );
}

function OpenLabel({ frame }: { frame: BladeFrame }) {
  const indexLabel = String(frame.index + 1).padStart(2, '0');

  return (
    <View pointerEvents="none" style={[styles.openLabel, { left: frame.labelX - 80 }]}>
      <Text selectable={false} style={styles.openName}>
        {frame.name}
      </Text>
      <Text selectable={false} style={styles.openIndex}>
        {indexLabel}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: bladeColors.screen,
    userSelect: 'none',
  },
  openLabel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 160,
    alignItems: 'center',
    justifyContent: 'center',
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
});
