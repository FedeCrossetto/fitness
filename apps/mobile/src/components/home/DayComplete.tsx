import React, { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { Easing, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { todayISO } from '../../lib/dates';
import { hapticSelect } from '../../lib/haptics';
import { getTrophyStats } from '../../services/trophies';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import type { DailyGoalRow } from '../../types/database';
import { GLINT_GRID, SpinningAward } from '../achievements/SpinningAward';
import { AppText } from '../common';
import { goalTitle } from '../goals/goalMeta';

/** El día con todo hecho: el trofeo, la racha y lo que se cumplió. Tocarla repite el festejo. */
export function DayComplete({ goals, workoutName }: { goals: DailyGoalRow[]; workoutName: string | null }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const [streak, setStreak] = useState(0);
  const [play, setPlay] = useState(0);
  const glint = useSharedValue(-1);
  const spun = useRef<string | null>(null);
  const userId = goals[0]?.user_id;

  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let live = true;
    void getTrophyStats(userId).then((stats) => { if (live) setStreak(stats.currentStreak); }).catch(() => undefined);
    // Gira una vez por día, no cada vez que se vuelve al inicio.
    if (spun.current !== todayISO()) { spun.current = todayISO(); setPlay((n) => n + 1); }
    // Cada vez que se vuelve, solo una luz que cruza la copa.
    glint.set(-1); glint.set(withDelay(2100, withTiming(GLINT_GRID * GLINT_GRID, { duration: 1100, easing: Easing.inOut(Easing.quad) })));
    return () => { live = false; };
  }, [userId, glint]));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.achievements.celebrate_title} ${t.achievements.celebrate_again}`}
      onPress={() => { hapticSelect(); useUiStore.getState().showTrophyCelebration(goals.length); }}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <LinearGradient colors={['rgba(255,200,61,0.20)', 'rgba(255,200,61,0.03)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.9 }} style={StyleSheet.absoluteFill} />
      <View style={styles.top}>
        <SpinningAward size={84} play={play} turns={1.5} duration={1700} delay={250} glint={glint} />
        <View style={styles.words}>
          <AppText variant="h3" color={colors.text.primary}>{t.achievements.celebrate_title}</AppText>
          <AppText variant="body14" color={colors.text.secondary}>{t.achievements.day_done_sub}</AppText>
          {streak > 1 ? (
            <View style={styles.streak}>
              <Ionicons name="flame" size={14} color="#FC5200" />
              <AppText variant="body13Medium" color={colors.text.primary}>{i18n(t.achievements.in_a_row, { n: streak })}</AppText>
            </View>
          ) : null}
        </View>
      </View>
      <View style={styles.goals}>
        {goals.map((goal) => (
          <View key={goal.id} style={styles.goal}>
            <Ionicons name="checkmark-circle" size={16} color={colors.primary.text} />
            <AppText variant="body13" color={colors.text.secondary} numberOfLines={1} style={styles.goalText}>
              {goal.goal_type === 'training' ? workoutName ?? goalTitle(goal, t.social) : goalTitle(goal, t.social)}
            </AppText>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  card: { marginTop: spacing.xs, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface.base, borderWidth: 1, borderColor: 'rgba(255,200,61,0.28)', padding: spacing.md, gap: spacing.md },
  pressed: { opacity: 0.85 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  words: { flex: 1, minWidth: 0, gap: 2 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.xxs },
  goals: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs },
  goal: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' },
  goalText: { flexShrink: 1 },
});
