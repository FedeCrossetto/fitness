import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { useTranslation } from '../../stores/i18nStore';
import { AppText } from '../common/AppText';
import type { MacroTotals } from '../../stores/nutritionStore';

interface MacroDaySummaryProps {
  totals: MacroTotals;
  goals: MacroTotals;
}

/** Calorías y macros del día contra el objetivo. */
export function MacroDaySummary({ totals, goals }: MacroDaySummaryProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();

  const bar = (value: number, goal: number, tall = false) => (
    <View style={[styles.track, tall && styles.tall]}>
      <View style={[styles.fill, { width: `${goal > 0 ? Math.min(100, (value / goal) * 100) : 0}%` }]} />
    </View>
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.kcal}>
        <AppText variant="metricMedium" color={colors.text.primary}>{Math.round(totals.kcal)}</AppText>
        <AppText variant="body14" color={colors.text.tertiary}>/ {goals.kcal} kcal</AppText>
      </View>
      {bar(totals.kcal, goals.kcal, true)}
      <View style={styles.macros}>
        {([
          ['protein', t.nutrition.proteins_label],
          ['carbs', t.nutrition.carbs_label],
          ['fat', t.nutrition.fats_label],
        ] as const).map(([key, label]) => (
          <View key={key} style={styles.macro} accessible accessibilityLabel={`${label}: ${Math.round(totals[key])} / ${goals[key]} g`}>
            <AppText variant="body13" color={colors.text.tertiary}>{label}</AppText>
            <AppText variant="body14SemiBold" color={colors.text.primary}>
              {Math.round(totals[key])}<AppText variant="body13" color={colors.text.tertiary}> / {goals[key]} g</AppText>
            </AppText>
            {bar(totals[key], goals[key])}
          </View>
        ))}
      </View>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  wrap: { gap: spacing.sm },
  kcal: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  track: { height: 4, borderRadius: radius.pill, backgroundColor: colors.surface.elevated, overflow: 'hidden' },
  tall: { height: 8 },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.primary.default },
  macros: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xxs },
  macro: { flex: 1, gap: spacing.xxs },
});
