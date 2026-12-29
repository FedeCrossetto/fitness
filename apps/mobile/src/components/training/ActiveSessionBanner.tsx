import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { cardioKindLabel, cardioSessionElapsedMs, tickCardioSession } from '@reset-fitness/shared';
import { radius, spacing, useTheme } from '../../theme';
import { formatDuration } from '../../lib/dates';
import { hapticTap } from '../../lib/haptics';
import { AppText } from '../common';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import type { MainTabsParamList, TrainingStackParamList } from '../../types/navigation';

/** Vuelve al entrenamiento que quedó en curso: de fuerza, por intervalos o cardio. */
export function ActiveSessionBanner(): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const navigation = useNavigation<NavigationProp<MainTabsParamList & TrainingStackParamList>>();
  const strength = useTrainingStore((s) => s.activeSession);
  const interval = useTrainingStore((s) => s.activeIntervalSession);
  const cardio = useTrainingStore((s) => s.activeCardioSession);
  const running = Boolean(strength || interval || cardio);
  const [now, setNow] = useState(() => Date.now());

  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    pulse.value = withRepeat(withSequence(withTiming(1, { duration: 600 }), withTiming(0, { duration: 600 })), -1);
    return () => clearInterval(id);
  }, [running, pulse]);
  const ring = useAnimatedStyle(() => ({ opacity: 1 - pulse.value * 0.7, transform: [{ scale: 1 + pulse.value * 0.3 }] }));

  let title: string;
  let status = t.training.active_session;
  let elapsedMs: number;
  let open: () => void;
  if (strength) {
    title = strength.workoutTitle;
    elapsedMs = now - strength.startedAt;
    open = () => navigation.navigate('TrainingTab', { screen: 'LiveSession' });
  } else if (interval) {
    const { workoutId, workoutTitle } = interval;
    title = workoutTitle;
    if (interval.paused) status = t.cardio.paused;
    elapsedMs = interval.paused ? interval.pausedElapsedMs : now - interval.startedAt;
    open = () => navigation.navigate('TrainingTab', { screen: 'IntervalSession', params: { workoutId, workoutTitle } });
  } else if (cardio) {
    const state = tickCardioSession(cardio.state, cardio.segments, now);
    const step = cardio.segments[state.index];
    title = state.workoutTitle;
    status = state.pausedAt != null ? t.cardio.paused : step ? step.note ?? cardioKindLabel(step.kind, cardio.sport, language) : t.cardio.finished;
    elapsedMs = cardioSessionElapsedMs(state, now);
    open = () => navigation.navigate('TrainingTab', { screen: 'CardioSession' });
  } else return null;

  const { onText, default: primary, dark } = colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.training.active_session}: ${title}`}
      onPress={() => { hapticTap(); open(); }}
      style={({ pressed }) => [styles.wrapper, pressed && styles.pressed]}
    >
      <LinearGradient colors={[`${primary}CC`, `${dark}EE`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.row}>
        <View style={styles.dotWrap}>
          <Animated.View style={[styles.ring, ring]} />
          <View style={[styles.dot, { backgroundColor: onText }]} />
        </View>
        <View style={styles.info}>
          <AppText variant="caps11" color={onText} style={styles.soft} numberOfLines={1}>{status}</AppText>
          <AppText variant="body14SemiBold" color={onText} numberOfLines={1}>{title}</AppText>
        </View>
        <AppText variant="body13Medium" color={onText}>{formatDuration(Math.max(0, Math.floor(elapsedMs / 1000)))}</AppText>
        <Ionicons name="chevron-forward" size={14} color={onText} style={styles.soft} />
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: spacing.md, borderRadius: radius.lg, overflow: 'hidden' },
  pressed: { opacity: 0.9 },
  soft: { opacity: 0.75 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  dotWrap: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', width: 10, height: 10, borderRadius: 5 },
  ring: { position: 'absolute', width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: 'rgba(255,255,255,0.5)' },
  info: { flex: 1, minWidth: 0 },
});
