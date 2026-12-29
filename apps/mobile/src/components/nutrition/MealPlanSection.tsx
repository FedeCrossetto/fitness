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
import { FoodIconThumb } from './FoodIconThumb';

interface MealPlanSectionProps {
  userId: string;
  items: MealPlanItemRow[];
  /** Lo que ya se marcó ese día, por comida del plan. */
  done: Map<string, MealLogRow>;
  photoUrls: Record<string, string>;
  readOnly: boolean;
}

/** Las comidas que armó el entrenador para ese día: se marcan y se les saca una foto. */
export function MealPlanSection({ userId, items, done, photoUrls, readOnly }: MealPlanSectionProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const completePlanMeal = useNutritionStore((s) => s.completePlanMeal);
  const deleteMeal = useNutritionStore((s) => s.deleteMeal);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const open = items.find((item) => item.id === openId) ?? null;
  const openLog = open ? done.get(open.id) : undefined;
  const openPhoto = openLog?.photo_url ? photoUrls[openLog.photo_url] : undefined;

  const run = async (item: MealPlanItemRow, action: () => Promise<boolean>) => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      if (await action()) hapticSuccess();
    } finally {
      setBusyId(null);
    }
  };

  const addPhoto = async (item: MealPlanItemRow) => {
    const uri = await pickPhoto(item.title, { allowsEditing: false });
    if (uri) await run(item, () => completePlanMeal(userId, item, uri));
  };

  const toggle = (item: MealPlanItemRow) => {
    const log = done.get(item.id);
    hapticSelect();
    if (!log) { void run(item, () => completePlanMeal(userId, item)); return; }
    const unmark = () => void run(item, () => deleteMeal(log.id));
    if (!log.photo_url) { unmark(); return; }
    Alert.alert(t.nutrition.plan_unmark, t.nutrition.plan_unmark_photo, [
      { text: t.ui.cancel, style: 'cancel' },
      { text: t.nutrition.plan_unmark, style: 'destructive', onPress: unmark },
    ]);
  };

  const meta = (item: MealPlanItemRow) => [
    t.nutrition[mealLabelKey(item.meal_type)],
    item.energy_kcal != null ? `${Math.round(item.energy_kcal)} kcal` : null,
  ].filter(Boolean).join(' · ');

  return (
    <View>
      <View style={styles.header}>
        <AppText variant="body17SemiBold" color={colors.text.primary} style={styles.grow}>{t.nutrition.plan_title}</AppText>
        <AppText variant="body13" color={colors.text.tertiary}>
          {i18n(t.nutrition.plan_progress, { done: items.filter((item) => done.has(item.id)).length, total: items.length })}
        </AppText>
      </View>

      {items.map((item) => {
        const log = done.get(item.id);
        const photo = log?.photo_url ? photoUrls[log.photo_url] : undefined;
        const icon = item.foods.find((food) => food.icon_key)?.icon_key;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}, ${meta(item)}`}
            onPress={() => { hapticSelect(); setOpenId(item.id); }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <FoodIconThumb iconKey={icon} remoteUrl={photo} size={48} />
            <View style={styles.text}>
              <AppText variant="body16" color={colors.text.primary} numberOfLines={1}>{item.title}</AppText>
              <AppText variant="body13" color={colors.text.tertiary} numberOfLines={1}>{meta(item)}</AppText>
            </View>
            {busyId === item.id ? <ActivityIndicator color={colors.text.tertiary} /> : (
              <>
                {!readOnly && !log?.photo_url ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t.nutrition.plan_add_photo}: ${item.title}`}
                    onPress={(e) => { e.stopPropagation(); void addPhoto(item); }}
                    hitSlop={10}
                    style={styles.camera}
                  >
                    <Ionicons name="camera-outline" size={24} color={colors.text.secondary} />
                  </Pressable>
                ) : null}
                <CheckCircle
                  checked={!!log}
                  label={`${log ? t.nutrition.plan_unmark : t.nutrition.plan_mark}: ${item.title}`}
                  onPress={readOnly ? undefined : () => toggle(item)}
                />
              </>
            )}
          </Pressable>
        );
      })}

      <BottomSheet visible={open !== null} onClose={() => setOpenId(null)} title={open?.title} subtitle={open ? meta(open) : undefined}>
        {open ? (
          <>
            <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false}>
              {openPhoto ? <Image source={{ uri: openPhoto }} style={styles.photo} contentFit="cover" transition={150} accessibilityLabel={t.nutrition.meal_photo} /> : null}
              {open.foods.length > 0 ? (
                <View accessible accessibilityLabel={planFoodsLine(open.foods)}>
                  {open.foods.map((food, index) => (
                    <View key={index} style={styles.food}>
                      <FoodIconThumb iconKey={food.icon_key} size={32} />
                      <AppText variant="body16" color={colors.text.primary} style={styles.grow}>{food.name}</AppText>
                      {food.amount ? <AppText variant="body14" color={colors.text.tertiary}>{formatServingLabel(food.amount, food.unit)}</AppText> : null}
                    </View>
                  ))}
                </View>
              ) : null}
              {open.protein_g != null || open.carbs_g != null || open.fat_g != null ? (
                <AppText variant="body13" color={colors.text.tertiary}>
                  {[[t.nutrition.proteins_label, open.protein_g], [t.nutrition.carbs_label, open.carbs_g], [t.nutrition.fats_label, open.fat_g]]
                    .map(([label, value]) => `${label} ${Math.round(Number(value ?? 0))} g`).join(' · ')}
                </AppText>
              ) : null}
              {open.notes ? <AppText variant="body14" color={colors.text.secondary}>{open.notes}</AppText> : null}
            </ScrollView>
            {!readOnly ? (
              <View style={styles.actions}>
                <Button
                  label={openLog?.photo_url ? t.training.change_photo : t.nutrition.plan_add_photo}
                  icon="camera-outline"
                  variant={openLog ? 'secondary' : 'primary'}
                  loading={busyId === open.id}
                  onPress={() => void addPhoto(open)}
                  fullWidth
                />
                <Button
                  label={openLog ? t.nutrition.plan_unmark : t.nutrition.plan_mark}
                  variant="ghost"
                  disabled={busyId === open.id}
                  onPress={() => toggle(open)}
                  fullWidth
                />
              </View>
            ) : null}
          </>
        ) : null}
      </BottomSheet>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginBottom: spacing.xxs },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 64, paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  pressed: { opacity: 0.6 },
  camera: { padding: spacing.xxs },
  sheet: { flexShrink: 1 },
  sheetContent: { gap: spacing.md, paddingBottom: spacing.sm },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.surface.elevated },
  food: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default,
  },
  actions: { gap: spacing.xs, paddingTop: spacing.sm },
});
