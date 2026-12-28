import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NavigationProp } from '@react-navigation/native';
import { CARDIO_KIND_COLOR, cardioKindLabel, cardioSessionElapsedMs, tickCardioSession } from '@reset-fitness/shared';
import { AppText } from '../common';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { hapticTap } from '../../lib/haptics';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import type { MainTabsParamList } from '../../types/navigation';
import { formatClock } from '../../lib/trainingIntervals';

/** Retoma la sesión de cardio en curso desde Inicio o Entreno. */
export function ActiveCardioSessionBanner(): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const session = useTrainingStore((s) => s.activeCardioSession);
  const navigation = useNavigation<NavigationProp<MainTabsParamList>>();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!session) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [session]);

  if (!session) return null;
  const state = tickCardioSession(session.state, session.segments, now);
  const step = session.segments[state.index];
  const status = state.pausedAt != null ? t.cardio.paused : step ? step.note ?? cardioKindLabel(step.kind, session.sport, language) : t.cardio.finished;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.cardio.resume}: ${state.workoutTitle}`}
      onPress={() => { hapticTap(); navigation.navigate('TrainingTab', { screen: 'CardioSession' }); }}
      style={({ pressed }) => [styles.wrap, pressed && { opacity: 0.85 }]}
    >
      <View style={[styles.icon, { backgroundColor: step ? CARDIO_KIND_COLOR[step.kind] : colors.primary.default }]}>
        <Ionicons name="pulse" size={18} color="#fff" />
      </View>
      <View style={styles.info}>
        <AppText variant="body14SemiBold" color={colors.text.primary} numberOfLines={1}>{state.workoutTitle}</AppText>
        <AppText variant="body12" color={colors.text.secondary} numberOfLines={1}>{status}</AppText>
      </View>
      <AppText variant="body14SemiBold" color={colors.text.primary}>
        {formatClock(Math.floor(cardioSessionElapsedMs(state, now) / 1000))}
      </AppText>
      <Ionicons name="chevron-forward" size={16} color={colors.text.tertiary} />
    </Pressable>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primary.default,
    backgroundColor: colors.surface.elevated,
  },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1 },
});
