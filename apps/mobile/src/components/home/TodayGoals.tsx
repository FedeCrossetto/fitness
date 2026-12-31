import React, { useState } from 'react';
import { goalMinutes } from '@reset-fitness/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { layout, radius, spacing, useTheme } from '../../theme';
import { hapticSuccess } from '../../lib/haptics';
import { useGoalsStore } from '../../stores/goalsStore';
import { useTranslation } from '../../stores/i18nStore';
import type { DailyGoalRow } from '../../types/database';
import { AppText } from '../common';
import { goalProgressText, goalTitle } from '../goals/goalMeta';
import { GoalTimerSheet } from '../goals/GoalTimerSheet';
import { DayComplete } from './DayComplete';

interface TodayGoalsProps {
  /** Rutina que toca hoy, para nombrar la meta de entrenar. */
  workoutName: string | null;
  restDay: boolean;
  onOpen: (goal: DailyGoalRow) => void;
  onSeeAll: () => void;
}

/** Lo que falta hacer hoy. Lo completado se resume en el contador, y con todo hecho se ve el trofeo. */
export function TodayGoals({ workoutName, restDay, onOpen, onSeeAll }: TodayGoalsProps): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const goals = useGoalsStore((s) => s.goals);
  const loading = useGoalsStore((s) => s.loading);
  const toggleGoal = useGoalsStore((s) => s.toggleGoal);
  const [timing, setTiming] = useState<DailyGoalRow | null>(null);
  const pending = goals.filter((goal) => !goal.completed);
  if (goals.length === 0 && loading) return null;

  return (
    <View style={styles.wrap}>
      <Pressable accessibilityRole="button" onPress={onSeeAll} hitSlop={8} style={styles.head}>
        <AppText variant="body17SemiBold" color={colors.text.primary}>{t.social.today}</AppText>
        {restDay ? <AppText variant="body13" color={colors.text.tertiary}>· {t.social.rest_day}</AppText> : null}
        <View style={styles.flex} />
        {goals.length > 0 ? <AppText variant="body14Medium" color={colors.text.tertiary}>{goals.length - pending.length}/{goals.length}</AppText> : null}
        <Ionicons name="chevron-forward" size={16} color={colors.text.tertiary} />
      </Pressable>
      {goals.length === 0 ? (
        <View style={styles.row}>
          <Ionicons name="ellipse-outline" size={26} color={colors.border.strong} />
          <AppText variant="body16" color={colors.text.secondary}>{t.social.today_none}</AppText>
        </View>
      ) : pending.length === 0 ? (
        <DayComplete goals={goals} workoutName={workoutName} />
      ) : pending.map((goal) => {
        const progress = goalProgressText(goal);
        const timed = goalMinutes(goal) !== null;
        const mark = () => { hapticSuccess(); void toggleGoal(goal.id); };
        const title = goal.goal_type === 'training' ? workoutName ?? goalTitle(goal, t.social) : goalTitle(goal, t.social);
        return (
          <Pressable
            key={goal.id}
            accessibilityRole={goal.auto_track || timed ? 'button' : 'checkbox'}
            accessibilityState={goal.auto_track || timed ? undefined : { checked: false }}
            accessibilityLabel={progress ? `${title}: ${progress}` : title}
            onPress={() => {
              if (goal.auto_track) onOpen(goal);
              else if (timed) setTiming(goal);
              else mark();
            }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            {timed ? (
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={`${t.goals.mark_done}: ${title}`} hitSlop={10} onPress={mark}>
                <Ionicons name="ellipse-outline" size={26} color={colors.border.strong} />
              </Pressable>
            ) : <Ionicons name="ellipse-outline" size={26} color={colors.border.strong} />}
            <AppText variant="body16" color={colors.text.primary} numberOfLines={1} style={styles.flex}>{title}</AppText>
            {timed ? <Ionicons name="play-circle" size={26} color={colors.primary.text} /> : progress ? <AppText variant="body14" color={colors.text.tertiary}>{progress}</AppText> : null}
          </Pressable>
        );
      })}
      <GoalTimerSheet goal={timing} onClose={() => setTiming(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: layout.minHitTarget, borderRadius: radius.sm },
  pressed: { opacity: 0.6 },
});
