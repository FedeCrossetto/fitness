import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '../../components/common';
import { hapticSelect } from '../../lib/haptics';
import { authColors } from '../auth/authScreenTheme';

/** Pantallas de planes: siempre oscuras y con el estilo de alegerezcoach.com. */
export const plan = {
  background: '#0e0e0e',
  lime: authColors.lima,
  orange: '#FF734A',
  cyan: '#00E3FD',
  text: '#FFFFFF',
  soft: 'rgba(255,255,255,0.6)',
  faint: 'rgba(255,255,255,0.4)',
  line: 'rgba(255,255,255,0.12)',
  display: 'SpaceGrotesk_700Bold',
  padding: 20,
} as const;

/** Título en dos líneas: la segunda en lima e inclinada. */
export function Headline({ first, accent, small = false }: { first: string; accent: string; small?: boolean }): React.JSX.Element {
  return (
    <View accessibilityRole="header" accessible accessibilityLabel={`${first} ${accent}`}>
      <AppText color={plan.text} style={[styles.headline, small && styles.headlineSmall]}>{first}</AppText>
      {/* La fuente no trae cursiva: se inclina el bloque. */}
      <View style={styles.slant}>
        <AppText color={plan.lime} numberOfLines={1} adjustsFontSizeToFit style={[styles.headline, small && styles.headlineSmall]}>{accent}</AppText>
      </View>
    </View>
  );
}

export function Check({ text, color, strong = false }: { text: string; color: string; strong?: boolean }): React.JSX.Element {
  return (
    <View style={styles.check}>
      <Ionicons name="checkmark" size={15} color={color} style={styles.checkIcon} />
      <AppText variant={strong ? 'body13SemiBold' : 'body13'} color={strong ? plan.text : plan.soft} style={styles.flex}>{text}</AppText>
    </View>
  );
}

interface PlanButtonProps {
  label: string;
  color: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}

export function PlanButton({ label, color, onPress, loading = false, disabled = false }: PlanButtonProps): React.JSX.Element {
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={() => { hapticSelect(); onPress(); }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: color, boxShadow: off ? undefined : `0 0 20px ${color}66` },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {loading ? <ActivityIndicator color={plan.background} /> : <AppText color={plan.background} style={styles.buttonText}>{label}</AppText>}
    </Pressable>
  );
}

export function PlanLink({ label, onPress, loading = false }: { label: string; onPress: () => void; loading?: boolean }): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" disabled={loading} onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      {loading ? <ActivityIndicator color={plan.soft} /> : <AppText variant="body14SemiBold" color={plan.soft} align="center" style={styles.linkText}>{label}</AppText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headline: { fontFamily: plan.display, fontSize: 36, lineHeight: 41, letterSpacing: -1.8, textTransform: 'uppercase' },
  headlineSmall: { fontSize: 24, lineHeight: 28, letterSpacing: -1 },
  slant: { alignSelf: 'flex-start', maxWidth: '100%', marginLeft: 3, transform: [{ skewX: '-10deg' }] },
  check: { flexDirection: 'row', gap: 8 },
  checkIcon: { marginTop: 1 },
  button: { height: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  buttonText: { fontFamily: plan.display, fontSize: 13, lineHeight: 18, letterSpacing: 1.6, textTransform: 'uppercase' },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  linkText: { textDecorationLine: 'underline' },
});
