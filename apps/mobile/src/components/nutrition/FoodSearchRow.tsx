import React, { useRef } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import { DELETE_ACTION_WIDTH, SwipeDeleteAction } from './SwipeDeleteAction';
import { Pressable, StyleSheet, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Ionicons } from '@expo/vector-icons';
import { Colors, spacing, useThemedStyles, useTheme } from '../../theme';
import { AppText } from '../common/AppText';
import { FoodIconThumb } from './FoodIconThumb';
import { formatServingLabel, kcalForDefaultServing } from '@reset-fitness/shared';
import { hapticWarning } from '../../lib/haptics';
import { useTranslation } from '../../stores/i18nStore';
import type { FoodRow } from '../../types/database';


interface FoodSearchRowProps {
  food: FoodRow;
  onPress: () => void;
  onToggleFavorite?: () => void;
  onDelete?: () => void;
  onEdit?: () => void;
  pendingApproval?: boolean;
}

export function FoodSearchRow({
  food,
  onPress,
  onToggleFavorite,
  onDelete,
  onEdit,
  pendingApproval = false,
}: FoodSearchRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const swipeRef = useRef<SwipeableMethods>(null);

  const amount = food.default_serving_grams ?? (food.serving_unit === 'unit' ? 1 : 100);
  const unit = food.serving_unit ?? 'g';
  const kcal = kcalForDefaultServing(food.kcal_100g, amount, unit);
  const portionLabel = formatServingLabel(amount, unit);

  const handleDelete = (): void => {
    hapticWarning();
    swipeRef.current?.close();
    onDelete?.();
  };

  const renderRightActions = (_progress: SharedValue<number>, translation: SharedValue<number>) => (
    <SwipeDeleteAction
      translation={translation}
      label={`${t.ui.delete} ${food.name}`}
      onPress={handleDelete}
      style={styles.deletePressable}
      iconStyle={styles.deleteAction}
    />
  );

  const row = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={food.name}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <FoodIconThumb iconKey={food.icon_key} size={44} />

      <View style={styles.main}>
        <View style={styles.titleRow}>
          <AppText variant="body14SemiBold" color={colors.text.primary} numberOfLines={1} style={styles.title}>
            {food.name}
          </AppText>
        </View>
        <AppText variant="body12" color={colors.text.tertiary} numberOfLines={1}>
          {food.brand?.trim() || t.nutrition.generic}
        </AppText>
        {pendingApproval ? (
          <AppText variant="body12" color={colors.states.warning}>
            {t.nutrition.pending_approval}
          </AppText>
        ) : null}
      </View>

      <View style={styles.meta}>
        <AppText variant="body13Medium" color={colors.text.primary} numberOfLines={1}>
          {portionLabel}
        </AppText>
        <AppText variant="body12" color={colors.text.tertiary} numberOfLines={1}>
          {kcal != null ? `${kcal} kcal` : '—'}
        </AppText>
      </View>

      {onEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t.ui.edit} ${food.name}`}
          onPress={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          hitSlop={8}
          style={styles.editBtn}
        >
          <Ionicons name="pencil-outline" size={16} color={colors.text.tertiary} />
        </Pressable>
      ) : null}

      {onToggleFavorite ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={food.is_favorite ? t.nutrition.favorite_remove : t.nutrition.favorite_add}
          onPress={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          hitSlop={8}
          style={styles.starBtn}
        >
          <Ionicons
            name={food.is_favorite ? 'heart' : 'heart-outline'}
            size={18}
            color={food.is_favorite ? colors.states.error : colors.text.disabled}
          />
        </Pressable>
      ) : null}
    </Pressable>
  );

  if (!onDelete) return row;

  return (
    <Swipeable ref={swipeRef} renderRightActions={renderRightActions} overshootRight={false}>
      {row}
    </Swipeable>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
    },
    pressed: { opacity: 0.75 },
    main: {
      flex: 1,
      gap: 2,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xxs,
    },
    title: { flexShrink: 1 },
    meta: {
      alignItems: 'flex-end',
      gap: 2,
      minWidth: 72,
    },
    starBtn: {
      paddingLeft: spacing.xxs,
    },
    editBtn: {
      paddingHorizontal: spacing.xxs,
    },
    deletePressable: {
      width: DELETE_ACTION_WIDTH,
      justifyContent: 'center',
      alignItems: 'stretch',
    },
    deleteAction: {
      flex: 1,
      backgroundColor: colors.states.error,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: spacing.sm,
      marginLeft: spacing.xs,
    },
  });
