import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { formatServingLabel, planFoodsLine } from '@reset-fitness/shared';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { hapticSelect, hapticSuccess } from '../../lib/haptics';
import { mealLabelKey } from '../../lib/meals';
import { pickPhoto } from '../../services/pickPhoto';
import { useTranslation } from '../../stores/i18nStore';
import { useNutritionStore } from '../../stores/nutritionStore';
import type { MealLogRow, MealPlanItemRow } from '../../types/database';
import { AppText } from '../common/AppText';
import { BottomSheet } from '../common/BottomSheet';
import { Button } from '../common/Button';
import { CheckCircle } from './CheckCircle';

interface PlanMealRowProps {
  userId: string;
  item: MealPlanItemRow;
  /** El registro de ese día, si ya se marcó. */
  log?: MealLogRow;
  /** Dirección temporal de la foto que sacó la persona. */
  photoUrl?: string;
  readOnly: boolean;
}

/** Una comida que armó el entrenador: se marca, se le saca una foto y al tocarla se ve el detalle. */
export function PlanMealRow({ userId, item, log, photoUrl, readOnly }: PlanMealRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const completePlanMeal = useNutritionStore((s) => s.completePlanMeal);
  const deleteMeal = useNutritionStore((s) => s.deleteMeal);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<boolean>) => {
    if (busy) return;
    setBusy(true);
    try {
      if (await action()) hapticSuccess();
    } finally {
      setBusy(false);
    }
  };

  const addPhoto = async () => {
    const uri = await pickPhoto(item.title, { allowsEditing: false });
    if (uri) await run(() => completePlanMeal(userId, item, uri));
  };

  const toggle = () => {
    hapticSelect();
    if (!log) { void run(() => completePlanMeal(userId, item)); return; }
    const unmark = () => void run(() => deleteMeal(log.id));
    if (!log.photo_url) { unmark(); return; }
    Alert.alert(t.nutrition.plan_unmark, t.nutrition.plan_unmark_photo, [
      { text: t.ui.cancel, style: 'cancel' },
      { text: t.nutrition.plan_unmark, style: 'destructive', onPress: unmark },
    ]);
  };

  const kcal = item.energy_kcal != null ? `${Math.round(item.energy_kcal)} kcal` : null;
  const meta = [t.nutrition.plan_title, kcal].filter(Boolean).join(' · ');

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.title}, ${meta}`}
        onPress={() => { hapticSelect(); setOpen(true); }}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.text}>
          <AppText variant="body16" color={colors.text.primary} numberOfLines={2}>{item.title}</AppText>
          <AppText variant="body13" color={colors.text.tertiary} numberOfLines={1}>{meta}</AppText>
        </View>
        {busy ? <ActivityIndicator color={colors.text.tertiary} /> : (
          <>
            {photoUrl ? (
              <Image source={{ uri: photoUrl }} style={styles.thumb} contentFit="cover" accessibilityLabel={t.nutrition.meal_photo} />
            ) : !readOnly ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t.nutrition.plan_add_photo}: ${item.title}`}
                onPress={(e) => { e.stopPropagation(); void addPhoto(); }}
                hitSlop={10}
                style={styles.camera}
              >
                <Ionicons name="camera-outline" size={24} color={colors.text.secondary} />
              </Pressable>
            ) : null}
            <CheckCircle
              checked={!!log}
              label={`${log ? t.nutrition.plan_unmark : t.nutrition.plan_mark}: ${item.title}`}
              onPress={readOnly ? undefined : toggle}
            />
          </>
        )}
      </Pressable>

      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={item.title}
        subtitle={[t.nutrition[mealLabelKey(item.meal_type)], kcal].filter(Boolean).join(' · ')}
      >
        <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false}>
          {photoUrl ? <Image source={{ uri: photoUrl }} style={styles.photo} contentFit="cover" transition={150} accessibilityLabel={t.nutrition.meal_photo} /> : null}
          {item.foods.length > 0 ? (
            <View accessible accessibilityLabel={planFoodsLine(item.foods)}>
              {item.foods.map((food, index) => (
                <View key={index} style={styles.food}>
                  <AppText variant="body16" color={colors.text.primary} style={styles.grow}>{food.name}</AppText>
                  {food.amount ? <AppText variant="body14" color={colors.text.tertiary}>{formatServingLabel(food.amount, food.unit)}</AppText> : null}
                </View>
              ))}
            </View>
          ) : null}
          {item.protein_g != null || item.carbs_g != null || item.fat_g != null ? (
            <AppText variant="body13" color={colors.text.tertiary}>
              {[[t.nutrition.proteins_label, item.protein_g], [t.nutrition.carbs_label, item.carbs_g], [t.nutrition.fats_label, item.fat_g]]
                .map(([label, value]) => `${label} ${Math.round(Number(value ?? 0))} g`).join(' · ')}
            </AppText>
          ) : null}
          {item.notes ? <AppText variant="body14" color={colors.text.secondary}>{item.notes}</AppText> : null}
        </ScrollView>
        {!readOnly ? (
          <View style={styles.actions}>
            <Button
              label={log?.photo_url ? t.training.change_photo : t.nutrition.plan_add_photo}
              icon="camera-outline"
              variant={log ? 'secondary' : 'primary'}
              loading={busy}
              onPress={() => void addPhoto()}
              fullWidth
            />
            <Button
              label={log ? t.nutrition.plan_unmark : t.nutrition.plan_mark}
              variant="ghost"
              disabled={busy}
              onPress={toggle}
              fullWidth
            />
          </View>
        ) : null}
      </BottomSheet>
    </>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 60, paddingVertical: spacing.xs,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  pressed: { opacity: 0.6 },
  camera: { padding: spacing.xxs },
  thumb: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.surface.elevated },
  sheet: { flexShrink: 1 },
  sheetContent: { gap: spacing.md, paddingBottom: spacing.sm },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.surface.elevated },
  food: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default,
  },
  actions: { gap: spacing.xs, paddingTop: spacing.sm },
});
