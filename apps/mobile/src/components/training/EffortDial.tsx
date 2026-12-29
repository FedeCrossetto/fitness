import React, { useRef } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { hapticSelect } from '../../lib/haptics';
import { useTranslation } from '../../stores/i18nStore';
import { spacing, typography, useTheme } from '../../theme';
import { AppText } from '../common';

const SIZE = 264;
const CENTER = SIZE / 2;
const RING = 92;
const LABELS = 120;
const MAX = 10;
/** El arco va de las 7 a las 5 del reloj, con el hueco abajo. */
const FROM = -135;
const SWEEP = 270;

const angleOf = (value: number): number => FROM + ((value - 1) / (MAX - 1)) * SWEEP;
function at(angle: number, distance: number): { x: number; y: number } {
  const rad = (angle * Math.PI) / 180;
  return { x: CENTER + distance * Math.sin(rad), y: CENTER - distance * Math.cos(rad) };
}
function arc(to: number): string {
  const start = at(FROM, RING);
  const end = at(to, RING);
  return `M ${start.x} ${start.y} A ${RING} ${RING} 0 ${to - FROM > 180 ? 1 : 0} 1 ${end.x} ${end.y}`;
}
/** Valor bajo el dedo. En el hueco de abajo gana la punta más cercana. */
function valueAt(x: number, y: number): number {
  const angle = (Math.atan2(x - CENTER, CENTER - y) * 180) / Math.PI;
  const part = Math.min(1, Math.max(0, (angle - FROM) / SWEEP));
  return Math.round(part * (MAX - 1)) + 1;
}

interface EffortDialProps {
  value: number | null;
  onChange: (value: number) => void;
  /** Cuántas repeticiones quedaban: solo tiene sentido con series. */
  showReps?: boolean;
}

/** Esfuerzo del 1 al 10: se mantiene apretado y se gira como la aguja de un reloj. */
export function EffortDial({ value, onChange, showReps = true }: EffortDialProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  /** Esquina del dial en la pantalla: el dedo puede salirse sin perder el giro. */
  const origin = useRef({ x: 0, y: 0 });

  const change = (next: number): void => {
    if (next === value) return;
    hapticSelect();
    onChange(next);
  };
  const grab = ({ nativeEvent: { pageX, pageY, locationX, locationY } }: GestureResponderEvent): void => {
    origin.current = { x: pageX - locationX, y: pageY - locationY };
    change(valueAt(locationX, locationY));
  };
  const turn = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent): void => {
    const next = valueAt(pageX - origin.current.x, pageY - origin.current.y);
    // Pasar por el hueco no salta de una punta a la otra.
    if (value === null || Math.abs(next - value) <= MAX / 2) change(next);
  };

  const step = (by: number): void => change(Math.min(MAX, Math.max(1, (value ?? 5) + by)));
  const texts = t.training.effort_levels;
  // De 6 para abajo la escala no distingue.
  const level = value === null ? null : texts[MAX - Math.max(6, value)];
  const angle = angleOf(value ?? 1);
  const knob = at(angle, RING);

  return (
    <View style={styles.wrap}>
      <View
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={grab}
        onResponderMove={turn}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t.training.effort}
        accessibilityValue={{ min: 1, max: MAX, now: value ?? undefined, text: value ? `${value}. ${level?.name ?? ''}` : t.training.effort_none }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === 'increment' ? 1 : -1)}
        style={styles.dial}
      >
        <View pointerEvents="none">
          <Svg width={SIZE} height={SIZE}>
            <Path d={arc(FROM + SWEEP)} stroke={colors.surface.elevated} strokeWidth={26} strokeLinecap="round" fill="none" />
            {value !== null && value > 1 ? <Path d={arc(angle)} stroke={colors.primary.default} strokeWidth={26} strokeLinecap="round" fill="none" /> : null}
            {Array.from({ length: MAX }, (_, i) => i + 1).map((n) => {
              const spot = at(angleOf(n), LABELS);
              return (
                <SvgText key={n} x={spot.x} y={spot.y + 5} fontSize={14} fontFamily={(n === value ? typography.body14SemiBold : typography.body14).fontFamily} textAnchor="middle" fill={n === value ? colors.text.primary : colors.text.tertiary}>{n}</SvgText>
              );
            })}
            {value === null ? null : <Circle cx={knob.x} cy={knob.y} r={18} fill="#fff" stroke={colors.primary.default} strokeWidth={5} />}
          </Svg>
          <View style={styles.middle}>
            <AppText variant="h1" color={value === null ? colors.text.tertiary : colors.text.primary}>{value ?? '–'}</AppText>
          </View>
        </View>
      </View>
      <View style={styles.text}>
        <AppText variant="body17SemiBold" color={colors.text.primary} align="center">{level?.name ?? t.training.effort_hint}</AppText>
        {level && showReps ? <AppText variant="body14" color={colors.text.secondary} align="center">{level.reps}</AppText> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  dial: { width: SIZE, height: SIZE },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  text: { minHeight: 52, gap: 2, marginTop: -spacing.lg },
});
