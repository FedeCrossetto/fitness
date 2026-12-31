import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { hapticSelect } from '../../lib/haptics';
import { layout, radius, useTheme, useThemedStyles, type Colors } from '../../theme';
import { AppText } from '../common';

const SIZE = 23;

/** Misma familia que los de la barra de abajo: trazo redondo y un detalle en lima. */
const ICONS = {
  // Lupa
  search: { paths: ['M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6Z', 'm15.8 15.8 4.2 4.2'], dash: 'M7.9 10.8a2.9 2.9 0 0 1 2.9-2.9', origin: '45% 45%', swing: [-12, 5, 0] },
  // Globo con la cola abajo a la izquierda
  messages: { paths: ['M6.9 4.2h10.2A2.9 2.9 0 0 1 20 7.1v6.6a2.9 2.9 0 0 1-2.9 2.9h-5.4l-4 3.3c-.5.4-1.2 0-1.2-.6v-2.7A2.9 2.9 0 0 1 4 13.7V7.1a2.9 2.9 0 0 1 2.9-2.9Z'], dash: 'M9.8 10.4h4.4', origin: '28% 85%', swing: [-9, 4, 0] },
  // Campana, con el guion de badajo
  inbox: { paths: ['M12 3.8a5.7 5.7 0 0 0-5.7 5.7v2.7c0 .7-.2 1.4-.6 2l-.8 1.2a1.2 1.2 0 0 0 1 1.9h12.2a1.2 1.2 0 0 0 1-1.9l-.8-1.2c-.4-.6-.6-1.3-.6-2V9.5A5.7 5.7 0 0 0 12 3.8Z'], dash: 'M9.8 20.4h4.4', origin: '50% 10%', swing: [11, -8, 4, 0] },
} as const;

interface HeaderActionProps {
  icon: keyof typeof ICONS;
  label: string;
  /** Lo que falta ver. */
  count?: number;
  onPress: () => void;
}

/** Botón de arriba en Inicio. Al tocarlo el ícono se balancea apenas. */
export function HeaderAction({ icon, label, count = 0, onPress }: HeaderActionProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const angle = useSharedValue(0);
  const { paths, dash, origin, swing } = ICONS[icon];
  const swinging = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }] }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `${label} (${count})` : label}
      hitSlop={4}
      // Desde que apoya el dedo: al soltar ya se está abriendo la otra pantalla.
      onPressIn={() => angle.set(withSequence(...swing.map((to) => withTiming(to, { duration: 110, easing: Easing.inOut(Easing.quad) }))))}
      onPress={() => { hapticSelect(); onPress(); }}
      style={styles.button}
    >
      <Animated.View style={[{ transformOrigin: origin }, swinging]}>
        <Svg width={SIZE} height={SIZE} viewBox="0 0 24 24" fill="none" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
          {paths.map((d) => <Path key={d} d={d} stroke={colors.text.primary} />)}
          <Path d={dash} stroke={colors.primary.text} />
        </Svg>
      </Animated.View>
      {count > 0 ? <View style={styles.badge} pointerEvents="none"><AppText variant="body12SemiBold" color="#fff" style={styles.count}>{count > 9 ? '9+' : count}</AppText></View> : null}
    </Pressable>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  button: { width: layout.minHitTarget, height: layout.minHitTarget, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.elevated },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: radius.pill, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5342A' },
  count: { fontSize: 11, lineHeight: 14 },
});
