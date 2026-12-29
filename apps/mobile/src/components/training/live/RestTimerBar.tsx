import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Colors, layout, radius, shadows, spacing, useTheme, useThemedStyles } from '../../../theme';
import { hapticSelect, hapticSuccess } from '../../../lib/haptics';
import { formatRestCountdown, getRestRemainingSeconds, type ActiveSession } from '../../../lib/trainingSession';
import { playStepSound } from '../../../lib/sounds';
import { currentTexts, useTranslation } from '../../../stores/i18nStore';
import { useTrainingStore } from '../../../stores/trainingStore';
import { useUiStore } from '../../../stores/uiStore';
import { useWorkoutPrefs } from '../../../stores/workoutPrefsStore';
import { AppText } from '../../common';
import { useNow } from './useNow';

export const REST_BAR_HEIGHT = 64;

/** Barra fija mientras corre el descanso: −15 / cuenta regresiva / +15 / saltar. */
export function RestTimerBar({ session, bottom }: { session: ActiveSession; bottom: number }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const adjustRest = useTrainingStore((s) => s.adjustRest);
  const skipRest = useTrainingStore((s) => s.skipRest);
  const rest = session.activeRest;
  const now = useNow();
  // `now` puede venir atrasado hasta 1 s respecto del inicio del descanso.
  const remaining = Math.min(getRestRemainingSeconds(session, now), rest?.totalSeconds ?? 0);
  const running = useRef(false);

  // Avisar solo si lo vimos correr: al reabrir la app con un descanso ya vencido no suena.
  useEffect(() => {
    if (!rest) {
      running.current = false;
    } else if (rest.endsAt > Date.now()) {
      running.current = true;
    } else if (running.current) {
      running.current = false;
      hapticSuccess();
      if (useWorkoutPrefs.getState().restSound) void playStepSound('change');
      useUiStore.getState().showToast('success', currentTexts().training.rest_over);
      skipRest();
    } else {
      skipRest();
    }
  }, [rest, now, skipRest]);

  if (!rest || remaining <= 0) return null;

  const adjust = (seconds: number) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => { hapticSelect(); adjustRest(seconds); }}
      style={({ pressed }) => [styles.adjust, pressed && styles.pressed]}
    >
      <AppText variant="body14SemiBold" color={colors.text.primary}>{seconds > 0 ? `+${seconds}` : `−${-seconds}`}</AppText>
    </Pressable>
  );

  return (
    <View style={[styles.bar, { bottom }]}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.min(100, (remaining / Math.max(1, rest.totalSeconds)) * 100)}%` }]} />
      </View>
      <View style={styles.row}>
        {adjust(-15)}
        <View style={styles.time} accessibilityRole="timer">
          <AppText variant="h3" color={colors.text.primary} style={styles.digits}>{formatRestCountdown(remaining)}</AppText>
        </View>
        {adjust(15)}
        <Pressable
          accessibilityRole="button"
          onPress={() => { hapticSelect(); skipRest(); }}
          style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
        >
          <AppText variant="body14SemiBold" color={colors.primary.onText}>{t.training.rest_skip}</AppText>
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    bar: {
      position: 'absolute',
      left: layout.screenPadding,
      right: layout.screenPadding,
      height: REST_BAR_HEIGHT,
      borderRadius: radius.lg,
      backgroundColor: colors.surface.elevated,
      borderWidth: 1,
      borderColor: colors.border.default,
      ...shadows.soft,
    },
    track: { height: 3, marginHorizontal: radius.lg, borderRadius: radius.pill, backgroundColor: colors.border.subtle, overflow: 'hidden' },
    fill: { height: '100%', backgroundColor: colors.primary.default },
    row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs },
    adjust: { width: 52, height: layout.minHitTarget, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.border.subtle },
    time: { flex: 1, alignItems: 'center' },
    digits: { fontVariant: ['tabular-nums'] },
    skip: { height: layout.minHitTarget, paddingHorizontal: spacing.md, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary.default },
    pressed: { opacity: 0.7 },
  });
