import React, { useEffect, useMemo, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { SpriteSheet } from './SpriteSheet';
import { AWARDS, TrophyBadge, type AwardKind } from './TrophyBadge';

const GRID = 8;
const FRAMES = GRID * GRID;
/** Luz que cruza el metal de la copa, vista de frente. */
const GLINT_SHEET = require('../../../assets/awards/trophy_glint.webp') as number;
export const GLINT_GRID = 5;
const HIDDEN = -1;
const SLOW_DOWN = Easing.out(Easing.cubic);

interface SpinningAwardProps {
  size: number;
  kind?: AwardKind;
  /** Al cambiar, gira y termina de frente. En 0 queda quieto. */
  play?: number;
  turns?: number;
  duration?: number;
  delay?: number;
  /** Se puede girar con el dedo. */
  draggable?: boolean;
  /** Toque sin arrastre. Hace falta dentro de un botón: si no, el botón se queda con el gesto y no gira. */
  onPress?: () => void;
  /** Cuadro del brillo (solo la copa). Se apaga mientras gira. */
  glint?: SharedValue<number>;
  onGlintLoad?: () => void;
}

/** Premio en 3D que gira de verdad: recorre los cuadros del modelo y se asienta de frente. */
export function SpinningAward({ size, kind = 'trophy', play = 0, turns = 2, duration = 1900, delay = 0, draggable = false, onPress, glint, onGlintLoad }: SpinningAwardProps): React.JSX.Element {
  const { spin, turn } = AWARDS[kind];
  const angle = useSharedValue(0);
  const from = useSharedValue(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!ready || play === 0) return;
    angle.set(-360 * turns);
    angle.set(withDelay(delay, withTiming(0, { duration, easing: SLOW_DOWN })));
  }, [play, ready, turns, duration, delay, angle]);

  const drag = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => onPress != null,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { cancelAnimation(angle); from.set(angle.get()); },
    onPanResponderMove: (_e, g) => angle.set(from.get() + g.dx * 0.9),
    // Sigue con el impulso del dedo y frena de frente.
    onPanResponderEnd: (_e, g) => {
      if (onPress && Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6) onPress();
      const end = Math.round((angle.get() + g.vx * 420) / turn) * turn;
      angle.set(withTiming(end, { duration: 500 + Math.min(1400, Math.abs(end - angle.get()) * 2.2), easing: SLOW_DOWN }));
    },
  }), [angle, from, turn, onPress]);

  const sheet = useAnimatedStyle(() => {
    const frame = Math.round((((angle.value % turn) + turn) % turn) / turn * FRAMES) % FRAMES;
    return { opacity: ready && frame !== 0 ? 1 : 0, transform: [{ translateX: -(frame % GRID) * size }, { translateY: -Math.floor(frame / GRID) * size }] };
  });
  const shine = useDerivedValue(() => (glint && Math.abs(angle.value % turn) < 1 ? glint.value : HIDDEN));
  // De frente se ve la imagen grande, más nítida que el cuadro de la planilla.
  const front = useAnimatedStyle(() => ({ opacity: ready && Math.round((((angle.value % turn) + turn) % turn) / turn * FRAMES) % FRAMES !== 0 ? 0 : 1 }));

  return (
    <View style={[styles.window, { width: size, height: size }]} {...(draggable ? drag.panHandlers : null)}>
      <Animated.View style={front}><TrophyBadge size={size} kind={kind} /></Animated.View>
      {play > 0 || draggable ? (
        <Animated.View pointerEvents="none" style={[styles.sheet, { width: size * GRID, height: size * GRID }, sheet]}>
          <Image source={spin} style={StyleSheet.absoluteFill} contentFit="fill" onLoad={() => setReady(true)} accessible={false} />
        </Animated.View>
      ) : null}
      {glint ? <View pointerEvents="none" style={styles.sheet}><SpriteSheet source={GLINT_SHEET} size={size} grid={GLINT_GRID} frame={shine} onLoad={onGlintLoad} /></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  window: { overflow: 'hidden' },
  sheet: { position: 'absolute', left: 0, top: 0 },
});
