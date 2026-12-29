import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText } from '../common/AppText';
import { IconButton } from '../common/IconButton';
import { MealFoodRow } from './MealFoodRow';
import { computeSectionTotals } from './mealUiUtils';
import { useTranslation } from '../../stores/i18nStore';
import type { FoodRow, MealLogRow } from '../../types/database';

interface MealSectionCardProps {
  title: string;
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

/** Un momento del día (desayuno, almuerzo…) con lo que se registró. */
export function MealSectionCard({
  title, meals, myFoods, photoUrls, readOnly = false, onAdd, onMenuPress, onEditMeal, onToggleIncluded, onDeleteMeal,
}: MealSectionCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const kcal = useMemo(() => Math.round(computeSectionTotals(meals).kcal), [meals]);
  const foodById = useMemo(() => new Map(myFoods.map((f) => [f.id, f])), [myFoods]);

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <AppText variant="body17SemiBold" color={colors.text.primary}>{title}</AppText>
        <AppText variant="body13" color={colors.text.tertiary} style={styles.grow}>{meals.length > 0 ? `${kcal} kcal` : ''}</AppText>
        {!readOnly && meals.length > 0 ? (
          <IconButton icon="ellipsis-horizontal" size={18} onPress={onMenuPress} accessibilityLabel={`${t.nutrition.meal_actions_subtitle}: ${title}`} />
        ) : null}
        {!readOnly ? <IconButton icon="add" size={22} onPress={onAdd} accessibilityLabel={`${t.nutrition.add_meal}: ${title}`} /> : null}
      </View>
      {meals.map((meal) => {
        const food = meal.food_id ? foodById.get(meal.food_id) : undefined;
        return (
          <MealFoodRow
            key={meal.id}
            meal={meal}
            photoUrl={meal.photo_url ? photoUrls[meal.photo_url] : undefined}
            brand={food?.brand}
            iconKey={meal.icon_key ?? food?.icon_key}
            readOnly={readOnly}
            onPress={() => onEditMeal(meal)}
            onToggleIncluded={() => onToggleIncluded(meal.id)}
            onDelete={() => onDeleteMeal(meal.id)}
          />
        );
      })}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  section: { paddingVertical: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44 },
  grow: { flex: 1 },
});
