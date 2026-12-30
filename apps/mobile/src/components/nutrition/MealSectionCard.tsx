import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText } from '../common/AppText';
import { IconButton } from '../common/IconButton';
import { MealFoodRow } from './MealFoodRow';
import { PlanMealRow } from './PlanMealRow';
import { computeSectionTotals } from './mealUiUtils';
import { useTranslation } from '../../stores/i18nStore';
import type { FoodRow, MealLogRow, MealPlanItemRow } from '../../types/database';

interface MealSectionCardProps {
  userId: string;
  title: string;
  /** La inicial de la comida: D, A, M, C. */
  letter: string;
  /** Lo que dejó el entrenador para esta comida. */
  planned: MealPlanItemRow[];
  /** Lo que ya se marcó del plan ese día. */
  done: Map<string, MealLogRow>;
  /** Lo que la persona agregó por su cuenta. */
  meals: MealLogRow[];
  myFoods: FoodRow[];
  /** Direcciones temporales de las fotos, por ruta. */
  photoUrls: Record<string, string>;
  readOnly?: boolean;
  onAdd: () => void;
  onMenuPress: () => void;
  onEditMeal: (meal: MealLogRow) => void;
  onToggleIncluded: (mealId: string) => void;
  onDeleteMeal: (mealId: string) => void;
}

/** Un momento del día (desayuno, almuerzo…): lo que dejó el entrenador y lo que se agregó aparte. */
export function MealSectionCard({
  userId, title, letter, planned, done, meals, myFoods, photoUrls, readOnly = false, onAdd, onMenuPress, onEditMeal, onToggleIncluded, onDeleteMeal,
}: MealSectionCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const logged = useMemo(() => [...planned.flatMap((item) => done.get(item.id) ?? []), ...meals], [planned, done, meals]);
  const kcal = useMemo(() => Math.round(computeSectionTotals(logged).kcal), [logged]);
  const complete = logged.length > 0 && planned.every((item) => done.has(item.id));
  const foodById = useMemo(() => new Map(myFoods.map((f) => [f.id, f])), [myFoods]);

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={[styles.letter, complete && styles.letterOn]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <AppText variant="body17SemiBold" color={complete ? colors.primary.onText : colors.text.primary} maxFontSizeMultiplier={1.2}>{letter}</AppText>
        </View>
        <View style={styles.grow}>
          <AppText variant="body17SemiBold" color={colors.text.primary}>{title}</AppText>
          {logged.length > 0 ? <AppText variant="body13" color={colors.text.tertiary}>{kcal} kcal</AppText> : null}
        </View>
        {!readOnly && meals.length > 0 ? (
          <IconButton icon="ellipsis-horizontal" size={18} onPress={onMenuPress} accessibilityLabel={`${t.nutrition.meal_actions_subtitle}: ${title}`} />
        ) : null}
        {!readOnly ? <IconButton icon="add" size={22} onPress={onAdd} accessibilityLabel={`${t.nutrition.add_meal}: ${title}`} /> : null}
      </View>
      {planned.map((item) => {
        const log = done.get(item.id);
        return (
          <View key={item.id} style={styles.item}>
            <PlanMealRow userId={userId} item={item} log={log} photoUrl={log?.photo_url ? photoUrls[log.photo_url] : undefined} readOnly={readOnly} />
          </View>
        );
      })}
      {meals.map((meal) => {
        const food = meal.food_id ? foodById.get(meal.food_id) : undefined;
        return (
          <View key={meal.id} style={styles.item}>
            <MealFoodRow
              meal={meal}
              photoUrl={meal.photo_url ? photoUrls[meal.photo_url] : undefined}
              brand={food?.brand}
              readOnly={readOnly}
              onPress={() => onEditMeal(meal)}
              onToggleIncluded={() => onToggleIncluded(meal.id)}
              onDelete={() => onDeleteMeal(meal.id)}
            />
          </View>
        );
      })}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  section: {
    backgroundColor: colors.surface.base, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border.subtle,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  letter: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary.muted },
  letterOn: { backgroundColor: colors.primary.default },
  grow: { flex: 1, minWidth: 0 },
  item: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.default, marginTop: spacing.xs, paddingTop: spacing.xxs },
});
