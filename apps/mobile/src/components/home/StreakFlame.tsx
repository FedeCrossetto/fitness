import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Path } from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { shakeMeter, watchMotion } from '../../lib/motion';
import { fontFamily, useTheme } from '../../theme';
import { AppText } from '../common';

const FLAME = '#FC5200';
const WIDTH = 52;
const HEIGHT = 65;
/** Resorte suelto, para que siga balanceándose un instante después de la sacudida. */
const PULL = 130;
const DRAG = 8.5;
const SAMPLE_MS = 50;
/** Lecturas quietas seguidas (2 s) hasta dejar de calcular: para entonces ya volvió al centro. */
const SETTLED = 40;
const SHAPE = 'M20.5 1.2C21 .2 22.4 .2 23 1.2 27 7.5 32.5 13.5 32.3 21c-.1 2.5-.6 4-.7 6 2.9-3 4-7.5 5.4-12.4.4-1.2 1.9-1.4 2.7-.4C44 20 47 28 47 36.5 47 49.5 37 59 24 59S1 49.8 1 37.5C1 28 7 22.5 12.5 16.5 16.5 12 19.2 7 20.5 1.2Z';

/** Llama con las semanas adentro. Al entrar a la pantalla se enciende: crece, flamea un momento y queda quieta.
 * Después se agita apenas cuando se mueve el teléfono. */
export function StreakFlame({ weeks, label }: { weeks: number; label: string }): React.JSX.Element {
  const { colors } = useTheme();
  const lit = weeks > 0;
  const size = useSharedValue(1);
  const sway = useSharedValue(0);
  const count = useSharedValue(1);
  const glow = useSharedValue(1);
  const lean = useSharedValue(0);
  const stretch = useSharedValue(0);
  const push = useSharedValue({ x: 0, y: 0 });
  const speed = useSharedValue({ x: 0, y: 0 });
  const calm = useReducedMotion();
  // No es withSpring: el sensor cambia el destino 20 veces por segundo y cada cambio le cortaría el envión.
  const spring = useFrameCallback(({ timeSincePreviousFrame }) => {
    let left = Math.min(timeSincePreviousFrame ?? 0, 100) / 1000;
    let { x: vx, y: vy } = speed.value;
    let x = lean.value;
    let y = stretch.value;
    while (left > 0) {
      const dt = Math.min(left, 0.008);
      vx += ((push.value.x - x) * PULL - vx * DRAG) * dt;
      vy += ((push.value.y - y) * PULL - vy * DRAG) * dt;
      x += vx * dt;
      y += vy * dt;
      left -= dt;
    }
    speed.value = { x: vx, y: vy };
    lean.value = x;
    stretch.value = y;
  }, false);

  useFocusEffect(useCallback(() => {
    if (weeks === 0) return;
    size.set(withSequence(withTiming(0.8, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 180, mass: 0.7 })));
    sway.set(withSequence(
      withTiming(-1, { duration: 140 }),
      withRepeat(withTiming(1, { duration: 260, easing: Easing.inOut(Easing.quad) }), 4, true),
      withSpring(0, { damping: 9, stiffness: 120 }),
    ));
    count.set(withSequence(withTiming(0.6, { duration: 90 }), withDelay(120, withSpring(1, { damping: 8, stiffness: 240, mass: 0.6 }))));
    glow.set(0);
    glow.set(withDelay(90, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) })));
  // También al sumar una semana.
  }, [weeks, size, sway, count, glow]));

  useFocusEffect(useCallback(() => {
    if (!lit || calm) return;
    const read = shakeMeter();
    let quiet = SETTLED;
    const stop = watchMotion(SAMPLE_MS, (motion) => {
      const shake = read(motion);
      if (shake.x !== 0 || shake.y !== 0) {
        if (quiet >= SETTLED) spring.setActive(true);
        quiet = 0;
      } else if (quiet < SETTLED && ++quiet === SETTLED) spring.setActive(false);
      if (quiet > 1) return;
      // Va para el lado contrario, como si el aire la frenara.
      push.set({ x: -shake.x, y: -shake.y });
    });
    return () => {
      stop();
      spring.setActive(false);
      push.set({ x: 0, y: 0 });
      lean.set(0);
      stretch.set(0);
      speed.set({ x: 0, y: 0 });
    };
  }, [lit, calm, spring, push, lean, stretch, speed]));

  const flame = useAnimatedStyle(() => ({
    transform: [{ rotate: `${sway.value * 3 + lean.value * 9}deg` }, { scaleX: size.value * (1 - Math.abs(sway.value) * 0.03) }, { scaleY: size.value * (1 + Math.abs(sway.value) * 0.05 + stretch.value * 0.06) }],
  }));
  const number = useAnimatedStyle(() => ({ transform: [{ scale: count.value }] }));
  const halo = useAnimatedStyle(() => ({ opacity: glow.value === 0 ? 0 : 0.35 * (1 - glow.value), transform: [{ scale: 0.6 + glow.value * 0.9 }] }));

  return (
    <View style={styles.wrap}>
      <View style={styles.flame}>
        <Animated.View pointerEvents="none" style={[styles.halo, halo]} />
        <Animated.View style={[styles.shape, flame]}>
          <Svg width={WIDTH} height={HEIGHT} viewBox="-1 -1 50 62">
            <Path d={SHAPE} fill={lit ? FLAME : 'none'} stroke={lit ? FLAME : colors.text.tertiary} strokeWidth={lit ? 1 : 2.5} strokeLinejoin="round" />
          </Svg>
        </Animated.View>
        {lit ? (
          <Animated.View style={[styles.number, number]}>
            <AppText variant="h3" color="#1A0A00" maxFontSizeMultiplier={1} style={[styles.count, weeks > 99 && styles.long]}>{weeks}</AppText>
          </Animated.View>
        ) : null}
      </View>
      <AppText variant={lit ? 'body14SemiBold' : 'body12'} color={lit ? FLAME : colors.text.tertiary}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 72, alignItems: 'center', gap: 2 },
  flame: { width: WIDTH, height: HEIGHT },
  // Flamea desde la base.
  shape: { transformOrigin: 'center bottom' },
  halo: { position: 'absolute', left: 0, bottom: 2, width: WIDTH, height: WIDTH, borderRadius: WIDTH / 2, backgroundColor: FLAME },
  // El centro de la parte ancha de la llama.
  number: { position: 'absolute', left: 0, right: 0, bottom: 7, height: 30, alignItems: 'center', justifyContent: 'center' },
  count: { fontFamily: fontFamily.bold, fontSize: 23, lineHeight: 28, fontVariant: ['tabular-nums'] },
  long: { fontSize: 18 },
});
