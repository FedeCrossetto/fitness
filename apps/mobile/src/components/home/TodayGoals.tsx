import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { layout, radius, spacing, useTheme } from '../../theme';
import { hapticSuccess } from '../../lib/haptics';
import { useGoalsStore } from '../../stores/goalsStore';
import { useTranslation } from '../../stores/i18nStore';
import type { DailyGoalRow } from '../../types/database';
import { AppText } from '../common';
import { goalProgressText, goalTitle } from '../goals/goalMeta';

interface TodayGoalsProps {
  /** Rutina que toca hoy, para nombrar la meta de entrenar. */
  workoutName: string | null;
  restDay: boolean;
  onOpen: (goal: DailyGoalRow) => void;
  onSeeAll: () => void;
}

/** Lo que falta hacer hoy. Lo completado se resume en el contador. */
export function TodayGoals({ workoutName, restDay, onOpen, onSeeAll }: TodayGoalsProps): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const goals = useGoalsStore((s) => s.goals);
  const loading = useGoalsStore((s) => s.loading);
  const toggleGoal = useGoalsStore((s) => s.toggleGoal);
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
      {pending.length === 0 ? (
        <View style={styles.row}>
          <Ionicons name={goals.length > 0 ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={goals.length > 0 ? colors.primary.text : colors.border.strong} />
          <AppText variant="body16" color={colors.text.secondary}>{goals.length > 0 ? t.social.today_done : t.social.today_none}</AppText>
        </View>
      ) : pending.map((goal) => {
        const progress = goalProgressText(goal);
        const title = goal.goal_type === 'training' ? workoutName ?? goalTitle(goal, t.social) : goalTitle(goal, t.social);
        return (
          <Pressable
            key={goal.id}
            accessibilityRole={goal.auto_track ? 'button' : 'checkbox'}
            accessibilityState={goal.auto_track ? undefined : { checked: false }}
            accessibilityLabel={progress ? `${title}: ${progress}` : title}
            onPress={() => {
              if (goal.auto_track) { onOpen(goal); return; }
              hapticSuccess();
              void toggleGoal(goal.id);
            }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <Ionicons name="ellipse-outline" size={26} color={colors.border.strong} />
            <AppText variant="body16" color={colors.text.primary} numberOfLines={1} style={styles.flex}>{title}</AppText>
            {progress ? <AppText variant="body14" color={colors.text.tertiary}>{progress}</AppText> : null}
          </Pressable>
        );
      })}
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
