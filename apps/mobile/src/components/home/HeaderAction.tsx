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
  // Lápiz sobre su renglón
  edit: { paths: ['M14.6 5.3a2.2 2.2 0 0 1 3.1 0l1 1a2.2 2.2 0 0 1 0 3.1l-8.5 8.5c-.3.3-.6.4-1 .5l-3.3.6c-.5.1-1-.4-.9-.9l.6-3.3c.1-.4.2-.7.5-1Z'], dash: 'M14.8 20.2h4.4', origin: '25% 80%', swing: [-10, 6, 0] },
  // Flecha que sale de la bandeja
  share: { paths: ['M8.2 7.6 12 3.8l3.8 3.8', 'M12 3.8v10.4', 'M7.4 11h-.5A2.4 2.4 0 0 0 4.5 13.4v4.4a2.4 2.4 0 0 0 2.4 2.4h10.2a2.4 2.4 0 0 0 2.4-2.4v-4.4a2.4 2.4 0 0 0-2.4-2.4h-.5'], dash: 'M9.8 17.2h4.4', origin: '50% 90%', swing: [-7, 5, 0] },
  // Engranaje con el centro en lima
  settings: { paths: ['M9.66 5.93Q10.25 5.69 10.39 4.92L10.45 4.54Q10.59 3.77 11.72 3.77L12.28 3.77Q13.41 3.77 13.55 4.54L13.61 4.92Q13.75 5.69 14.34 5.93L14.64 6.06Q15.23 6.30 15.87 5.85L16.18 5.63Q16.82 5.18 17.62 5.98L18.02 6.38Q18.82 7.18 18.37 7.82L18.15 8.13Q17.70 8.77 17.94 9.36L18.07 9.66Q18.31 10.25 19.08 10.39L19.46 10.45Q20.23 10.59 20.23 11.72L20.23 12.28Q20.23 13.41 19.46 13.55L19.08 13.61Q18.31 13.75 18.07 14.34L17.94 14.64Q17.70 15.23 18.15 15.87L18.37 16.18Q18.82 16.82 18.02 17.62L17.62 18.02Q16.82 18.82 16.18 18.37L15.87 18.15Q15.23 17.70 14.64 17.94L14.34 18.07Q13.75 18.31 13.61 19.08L13.55 19.46Q13.41 20.23 12.28 20.23L11.72 20.23Q10.59 20.23 10.45 19.46L10.39 19.08Q10.25 18.31 9.66 18.07L9.36 17.94Q8.77 17.70 8.13 18.15L7.82 18.37Q7.18 18.82 6.38 18.02L5.98 17.62Q5.18 16.82 5.63 16.18L5.85 15.87Q6.30 15.23 6.06 14.64L5.93 14.34Q5.69 13.75 4.92 13.61L4.54 13.55Q3.77 13.41 3.77 12.28L3.77 11.72Q3.77 10.59 4.54 10.45L4.92 10.39Q5.69 10.25 5.93 9.66L6.06 9.36Q6.30 8.77 5.85 8.13L5.63 7.82Q5.18 7.18 5.98 6.38L6.38 5.98Q7.18 5.18 7.82 5.63L8.13 5.85Q8.77 6.30 9.36 6.06Z'], dash: 'M12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z', origin: '50% 50%', swing: [22, 45] },
} as const;

interface HeaderActionProps {
  icon: keyof typeof ICONS;
  label: string;
  /** Lo que falta ver. */
  count?: number;
  onPress: () => void;
}

/** Botón de arriba en Inicio y Perfil. Al tocarlo el ícono se balancea apenas. */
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
