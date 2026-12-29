import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Defs, Line, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import Animated, {
  Easing, cancelAnimation, interpolateColor, useAnimatedProps, useAnimatedStyle, useSharedValue,
  withRepeat, withSequence, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { hapticSelect, hapticSuccess } from '../../lib/haptics';
import { useTranslation } from '../../stores/i18nStore';
import { spacing, typography, useTheme } from '../../theme';
import { AppText } from '../common';

const AnimatedLine = Animated.createAnimatedComponent(Line);

const SIZE = 288;
const CENTER = SIZE / 2;
const INNER = 82;
const LABELS = 130;
const HAND = 66;
const MAX = 10;
/** El arco va de las 7 a las 5 del reloj, con el hueco abajo. */
const FROM = -135;
const SWEEP = 270;
/** Cuatro rayas entre número y número. */
const TICKS = Array.from({ length: (MAX - 1) * 4 + 1 }, (_, i) => i / ((MAX - 1) * 4));

/** De tranquilo a prendido fuego. */
const STOPS = [0, 0.45, 0.68, 0.86, 1];
const DARK = ['#34D399', '#B9F227', '#FFC531', '#FF7A2F', '#FF2E55'];
const LIGHT = ['#059669', '#65A30D', '#D97706', '#EA580C', '#E11D48'];

const fraction = (value: number): number => (value - 1) / (MAX - 1);
const valueOf = (part: number): number => Math.round(part * (MAX - 1)) + 1;
function at(part: number, distance: number): { x: number; y: number } {
  const rad = ((FROM + part * SWEEP) * Math.PI) / 180;
  return { x: CENTER + distance * Math.sin(rad), y: CENTER - distance * Math.cos(rad) };
}
/** Lugar del arco (0 a 1) bajo el dedo. En el hueco de abajo gana la punta más cercana. */
function partAt(x: number, y: number): number {
  const angle = (Math.atan2(x - CENTER, CENTER - y) * 180) / Math.PI;
  return Math.min(1, Math.max(0, (angle - FROM) / SWEEP));
}

interface TickProps { part: number; color: string; lit: SharedValue<number>; wave: SharedValue<number> }

/** Una raya: se prende al pasar el dedo y las de al lado se estiran como una ola. */
function Tick({ part, color, lit, wave }: TickProps): React.JSX.Element {
  const from = at(part, INNER);
  const unit = at(part, 1);
  const dx = unit.x - CENTER;
  const dy = unit.y - CENTER;
  const animatedProps = useAnimatedProps(() => {
    const away = (part - wave.value) * 11;
    const end = INNER + 16 + 16 * Math.exp(-away * away);
    return { x2: CENTER + dx * end, y2: CENTER + dy * end, strokeOpacity: part <= lit.value + 0.004 ? 1 : 0.2 };
  });
  return <AnimatedLine x1={from.x} y1={from.y} stroke={color} strokeWidth={5} strokeLinecap="round" animatedProps={animatedProps} />;
}

interface EffortDialProps {
  value: number | null;
  onChange: (value: number) => void;
  /** Cuántas repeticiones quedaban: solo tiene sentido con series. */
  showReps?: boolean;
}

/** Esfuerzo del 1 al 10: se mantiene apretado y se gira como la aguja de un reloj. */
export function EffortDial({ value, onChange, showReps = true }: EffortDialProps): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();
  const ramp = isDark ? DARK : LIGHT;
  /** Esquina del dial en la pantalla: el dedo puede salirse sin perder el giro. */
  const origin = useRef({ x: 0, y: 0 });
  const lit = useSharedValue(-1);
  const wave = useSharedValue(0);
  const pop = useSharedValue(1);
  const shake = useSharedValue(0);

  const first = useRef(value);
  useEffect(() => {
    if (first.current === null) {
      // Sin elegir, una ola va y viene para invitar a tocarlo.
      wave.set(withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.quad) }), -1, true));
      return;
    }
    lit.set(0);
    lit.set(withTiming(fraction(first.current), { duration: 550, easing: Easing.out(Easing.cubic) }));
    wave.set(withTiming(fraction(first.current), { duration: 550, easing: Easing.out(Easing.cubic) }));
  }, [lit, wave]);

  const change = (next: number): void => {
    if (next === value) return;
    pop.set(withSequence(withTiming(1.22, { duration: 70 }), withSpring(1, { damping: 9, stiffness: 260, mass: 0.5 })));
    if (next === MAX) {
      hapticSuccess();
      shake.set(withSequence(...[7, -7, 5, -5, 3, 0].map((x) => withTiming(x, { duration: 45 }))));
    } else hapticSelect();
    onChange(next);
  };
  const settle = (next: number): void => {
    lit.set(withSpring(fraction(next), { damping: 14, stiffness: 180 }));
    wave.set(withSpring(fraction(next), { damping: 14, stiffness: 180 }));
  };
  const grab = ({ nativeEvent: { pageX, pageY, locationX, locationY } }: GestureResponderEvent): void => {
    origin.current = { x: pageX - locationX, y: pageY - locationY };
    const part = partAt(locationX, locationY);
    cancelAnimation(wave);
    lit.set(withTiming(part, { duration: 160 }));
    wave.set(withTiming(part, { duration: 160 }));
    change(valueOf(part));
  };
  const turn = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent): void => {
    const part = partAt(pageX - origin.current.x, pageY - origin.current.y);
    // Pasar por el hueco no salta de una punta a la otra.
    if (value !== null && Math.abs(part - fraction(value)) > 0.5) return;
    lit.set(part);
    wave.set(part);
    change(valueOf(part));
  };
  const release = (): void => { if (value !== null) settle(value); };
  const step = (by: number): void => {
    const next = Math.min(MAX, Math.max(1, (value ?? 5) + by));
    change(next);
    settle(next);
  };

  const hand = useAnimatedStyle(() => ({
    opacity: lit.value < 0 ? 0 : 1,
    backgroundColor: interpolateColor(Math.max(0, lit.value), STOPS, ramp),
    transform: [{ rotate: `${FROM + Math.max(0, lit.value) * SWEEP}deg` }, { translateY: -HAND }],
  }));
  const number = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }, { scale: pop.value }] }));

  // De 6 para abajo la escala no distingue.
  const level = value === null ? null : t.training.effort_levels[MAX - Math.max(6, value)];
  const colorAt = (part: number): string => interpolateColor(part, STOPS, ramp);
  const tint = value === null ? colors.text.tertiary : colorAt(fraction(value));

  return (
    <View style={styles.wrap}>
      <View
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={grab}
        onResponderMove={turn}
        onResponderRelease={release}
        onResponderTerminate={release}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t.training.effort}
        accessibilityValue={{ min: 1, max: MAX, now: value ?? undefined, text: value ? `${value}. ${level?.name ?? ''}` : t.training.effort_none }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === 'increment' ? 1 : -1)}
        style={styles.dial}
      >
        <View pointerEvents="none" style={styles.dial}>
          <Svg width={SIZE} height={SIZE}>
            <Defs>
              <RadialGradient id="effort-glow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={tint} stopOpacity={value === null ? 0 : 0.12 + 0.36 * fraction(value)} />
                <Stop offset="1" stopColor={tint} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={CENTER} cy={CENTER} r={CENTER} fill="url(#effort-glow)" />
            {TICKS.map((part) => <Tick key={part} part={part} color={colorAt(part)} lit={lit} wave={wave} />)}
            {Array.from({ length: MAX }, (_, i) => i + 1).map((n) => {
              const spot = at(fraction(n), LABELS);
              return (
                <SvgText key={n} x={spot.x} y={spot.y + 5} fontSize={14} fontFamily={(n === value ? typography.body14SemiBold : typography.body14).fontFamily} textAnchor="middle" fill={n === value ? tint : colors.text.tertiary}>{n}</SvgText>
              );
            })}
          </Svg>
          <Animated.View style={[styles.hand, hand]} />
          <Animated.View style={[styles.middle, number]}>
            <AppText variant="h1" color={tint} style={styles.number}>{value ?? '?'}</AppText>
          </Animated.View>
        </View>
      </View>
      <View style={styles.text}>
        <AppText variant="h3" color={value === null ? colors.text.primary : tint} align="center">{level?.name ?? t.training.effort_hint}</AppText>
        {level && showReps ? <AppText variant="body14" color={colors.text.secondary} align="center">{level.reps}</AppText> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  dial: { width: SIZE, height: SIZE },
  hand: { position: 'absolute', left: CENTER - 5, top: CENTER - 5, width: 10, height: 10, borderRadius: 5 },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 68, lineHeight: 78 },
  text: { minHeight: 56, gap: 2, marginTop: -spacing.xl },
});
