import React, { useRef } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import { DELETE_ACTION_WIDTH, DELETE_RED, SwipeDeleteAction } from './SwipeDeleteAction';
import { Pressable, StyleSheet, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { CheckCircle } from './CheckCircle';
import { Colors, radius, spacing, useThemedStyles, useTheme } from '../../theme';
import { AppText } from '../common/AppText';
import { formatPortionLabel } from './mealUiUtils';
import { Image } from 'expo-image';
import { hapticSelect, hapticWarning } from '../../lib/haptics';
import type { MealLogRow } from '../../types/database';
import { useTranslation } from '../../stores/i18nStore';

interface MealFoodRowProps {
  meal: MealLogRow;
  /** Dirección temporal de la foto de la comida, si tiene. */
  photoUrl?: string;
  brand?: string | null;
  readOnly?: boolean;
  onPress: () => void;
  onToggleIncluded: () => void;
  onDelete: () => void;
}

export const MealFoodRow = React.memo(function MealFoodRow({
  meal,
  photoUrl,
  brand,
  readOnly = false,
  onPress,
  onToggleIncluded,
  onDelete,
}: MealFoodRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const swipeRef = useRef<SwipeableMethods>(null);

  const title = meal.title ?? meal.product_display_name ?? t.nutrition.meal_label;
  const subtitle = brand?.trim() || (meal.trainer_food_id ? t.nutrition.catalog_foods : meal.macro_source === 'openfoodfacts' ? 'Open Food Facts' : null);
  const kcal = Math.round(meal.energy_kcal ?? 0);
  const portion = formatPortionLabel(meal.portion_grams, meal.portion_unit);

  const handleDelete = (): void => {
    hapticWarning();
    swipeRef.current?.close();
    onDelete();
  };

  const renderRightActions = (_progress: SharedValue<number>, translation: SharedValue<number>) => (
    <SwipeDeleteAction
      translation={translation}
      label={`${t.ui.delete} ${title}`}
      onPress={handleDelete}
      style={styles.deletePressable}
      iconStyle={styles.deleteAction}
    />
  );

  const rowContent = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={readOnly ? title : `${t.ui.edit} ${title}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        !meal.is_included && styles.excluded,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.main}>
        <AppText variant="body16" color={colors.text.primary} numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="body13" color={colors.text.tertiary} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      {photoUrl ? <Image source={{ uri: photoUrl }} style={styles.thumb} contentFit="cover" accessibilityLabel={t.nutrition.meal_photo} /> : null}

      <View style={styles.meta}>
        <AppText variant="body14" color={colors.text.primary} numberOfLines={1}>
          {portion}
        </AppText>
        <AppText variant="body13" color={colors.text.tertiary} numberOfLines={1}>
          {kcal} kcal
        </AppText>
      </View>

      {!readOnly ? (
        <CheckCircle
          size={22}
          checked={meal.is_included}
          label={`${meal.is_included ? t.nutrition.exclude : t.nutrition.include}: ${title}`}
          onPress={() => { hapticSelect(); onToggleIncluded(); }}
        />
      ) : null}
    </Pressable>
  );

  if (readOnly) {
    return rowContent;
  }

  return (
    <Swipeable
      ref={swipeRef}
      renderRightActions={renderRightActions}
      overshootRight={false}
      friction={2}
      rightThreshold={40}
      dragOffsetFromLeft={20}
      dragOffsetFromRight={-20}
    >
      {rowContent}
    </Swipeable>
  );
});

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 60,
      paddingVertical: spacing.xs,
      backgroundColor: colors.surface.base,
    },
    thumb: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.surface.elevated },
    excluded: { opacity: 0.5 },
    pressed: { opacity: 0.75 },
    main: {
      flex: 1,
      gap: 0,
      minWidth: 0,
    },
    meta: {
      alignItems: 'flex-end',
      gap: 0,
      minWidth: 64,
    },
    deletePressable: {
      width: DELETE_ACTION_WIDTH,
      marginLeft: spacing.xxs,
    },
    deleteAction: {
      flex: 1,
      backgroundColor: DELETE_RED,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
