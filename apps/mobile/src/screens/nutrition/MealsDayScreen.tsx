import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { planDayTotals, planForDate, sortPlan } from '@reset-fitness/shared';
import { layout, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { AppText, CardSkeleton, ErrorState, HeaderAvatar, IconButton, WeekStrip } from '../../components/common';
import { FoodSearchBar } from '../../components/nutrition/FoodSearchBar';
import { FoodSearchSheet } from '../../components/nutrition/FoodSearchSheet';
import { MacroDaySummary } from '../../components/nutrition/MacroDaySummary';
import { MealSectionActionsSheet } from '../../components/nutrition/MealSectionActionsSheet';
import { MealSectionCard } from '../../components/nutrition/MealSectionCard';
import { useTabReselect } from '../../lib/tabReselect';
import { hapticSuccess, hapticTap } from '../../lib/haptics';
import { isTodayDate, todayISO, toISODate } from '../../lib/dates';
import { useSignedUrls } from '../../hooks/useSignedUrls';
import { defaultMealTypeForNow, mealLabelKey, mealLetterKey, MEAL_TYPES } from '../../lib/meals';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { computeMacroTotals, useNutritionStore } from '../../stores/nutritionStore';
import { useUiStore } from '../../stores/uiStore';
import type { MealLogRow, MealType } from '../../types/database';
import type { NutritionStackParamList } from '../../types/navigation';
import { useAppActive } from '../../hooks/useAppActive';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';

type Props = NativeStackScreenProps<NutritionStackParamList, 'MealsDay'>;

export function MealsDayScreen({ navigation, route }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const styles = useThemedStyles(createStyles);

  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding();
  const session = useAuthStore((s) => s.session);
  const userId = session?.user.id;

  const meals = useNutritionStore((s) => s.meals);
  const plan = useNutritionStore((s) => s.plan);
  const loadPlan = useNutritionStore((s) => s.loadPlan);
  const myFoods = useNutritionStore((s) => s.myFoods);
  const loading = useNutritionStore((s) => s.loading);
  const error = useNutritionStore((s) => s.error);
  const kcalGoal = useNutritionStore((s) => s.kcalGoal);
  const macroGoals = useNutritionStore((s) => s.macroGoals);
  const loadDay = useNutritionStore((s) => s.loadDay);
  const loadMyFoods = useNutritionStore((s) => s.loadMyFoods);
  const toggleIncluded = useNutritionStore((s) => s.toggleIncluded);
  const deleteMeal = useNutritionStore((s) => s.deleteMeal);
  const duplicateMeals = useNutritionStore((s) => s.duplicateMeals);

  const activeDate = useUiStore((s) => s.activeDate);
  const resetActiveDate = useUiStore((s) => s.resetActiveDate);
  // Siempre se abre en hoy, también si la app quedó abierta desde ayer.
  const today = useRef(todayISO());
  useEffect(resetActiveDate, [resetActiveDate]);
  useAppActive(() => {
    if (today.current === todayISO()) return;
    today.current = todayISO();
    resetActiveDate();
  });
  const canEditDay = isTodayDate(activeDate);
  const dayMeals = useMemo(
    () => meals.filter((m) => m.date === activeDate),
    [meals, activeDate],
  );
  const totals = useMemo(() => computeMacroTotals(dayMeals), [dayMeals]);
  // Lo que el coach dejó para ese día, más lo que ya se marcó (aunque después lo haya pasado a otro día).
  const { planned, done } = useMemo(() => {
    const logs = new Map(dayMeals.flatMap((m) => (m.plan_meal_id ? [[m.plan_meal_id, m] as const] : [])));
    const ids = new Set(planForDate(plan, activeDate).filter((item) => toISODate(new Date(item.created_at)) <= activeDate).map((item) => item.id));
    return { planned: sortPlan(plan.filter((item) => ids.has(item.id) || logs.has(item.id))), done: logs };
  }, [plan, dayMeals, activeDate]);
  const goals = useMemo(() => planDayTotals(planned) ?? { kcal: kcalGoal, ...macroGoals }, [planned, kcalGoal, macroGoals]);
  const ownMeals = useMemo(
    () => dayMeals.filter((m) => !planned.some((item) => item.id === m.plan_meal_id)),
    [dayMeals, planned],
  );
  const photoUrls = useSignedUrls('meal-photos', dayMeals.flatMap((meal) => meal.photo_url ?? []));

  const [refreshing, setRefreshing] = useState(false);
  const [searchSheetVisible, setSearchSheetVisible] = useState(false);
  const [searchMealType, setSearchMealType] = useState<MealType>(defaultMealTypeForNow());
  const [actionsMealType, setActionsMealType] = useState<MealType | null>(null);

  const load = useCallback(() => {
    if (!userId) return;
    void loadDay(userId, activeDate);
    void loadMyFoods(userId);
    void loadPlan(userId);
  }, [userId, activeDate, loadDay, loadMyFoods, loadPlan]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    if (canEditDay) return;
    setSearchSheetVisible(false);
    setActionsMealType(null);
  }, [canEditDay]);

  const reload = useCallback(async () => {
    if (userId) await Promise.all([loadDay(userId, activeDate), loadMyFoods(userId), loadPlan(userId)]);
  }, [userId, activeDate, loadDay, loadMyFoods, loadPlan]);
  const onRefresh = () => { setRefreshing(true); void reload().finally(() => setRefreshing(false)); };

  const scroller = useRef<ScrollView>(null);
  useTabReselect('NutritionTab', scroller, reload);

  const hasOffData = dayMeals.some((m) => m.openfoodfacts_code !== null);
  const showSkeletons = loading && dayMeals.length === 0;
  const showError = !loading && error !== null && dayMeals.length === 0;

  const openSearch = useCallback((mealType: MealType) => {
    hapticTap();
    setSearchMealType(mealType);
    setSearchSheetVisible(true);
  }, []);

  // Desde el botón + se viene a cargar. Espera a que termine de cerrarse ese menú: iOS no abre dos hojas a la vez.
  const add = route.params?.add;
  useEffect(() => {
    if (!add) return;
    const timer = setTimeout(() => {
      navigation.setParams({ add: undefined });
      openSearch(defaultMealTypeForNow());
    }, 450);
    return () => clearTimeout(timer);
  }, [add, openSearch, navigation]);

  const editMeal = (meal: MealLogRow) => {
    navigation.navigate('FoodDetail', { mealType: meal.meal_type, mealLogId: meal.id });
  };

  const removeMeal = (mealId: string) => {
    void (async () => {
      const ok = await deleteMeal(mealId);
      if (ok) {
        useUiStore.getState().showToast('success', t.nutrition.meal_deleted);
      } else {
        useUiStore.getState().showToast('error', t.nutrition.meal_delete_error);
      }
    })();
  };

  const actionsMeals = actionsMealType ? ownMeals.filter((m) => m.meal_type === actionsMealType) : [];

  const duplicateSectionMeals = (targetMealType: MealType) => {
    if (!userId || !actionsMealType) return;
    void (async () => {
      const copied = await duplicateMeals(userId, actionsMealType, targetMealType);
      setActionsMealType(null);
      if (copied > 0) {
        hapticSuccess();
        useUiStore.getState().showToast(
          'success',
          i18n(t.nutrition.duplicate_meal_success, { meal: t.nutrition[mealLabelKey(targetMealType)] }),
        );
      } else {
        useUiStore.getState().showToast('error', t.nutrition.duplicate_meal_empty);
      }
    })();
  };

  return (
    <View style={styles.flex}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingBottom: scrollBottom,
          paddingHorizontal: layout.screenPadding,
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary.default} />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <HeaderAvatar />
          <AppText variant="h1" color={colors.text.primary} style={styles.headerTitle}>
            {t.nutrition.title}
          </AppText>
        </View>

        <WeekStrip />

        {!canEditDay ? (
          <AppText variant="body13" color={colors.text.tertiary} style={styles.readonlyHint}>
            {activeDate > todayISO() ? t.nutrition.future_day_hint : t.nutrition.readonly_day_hint}
          </AppText>
        ) : null}

        {showSkeletons ? (
          <>
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </>
        ) : showError ? (
          <ErrorState message={error ?? t.nutrition.load_meals_error} onRetry={load} />
        ) : (
          <>
            <View style={styles.block}>
              <MacroDaySummary totals={totals} goals={goals} />
            </View>

            {canEditDay ? (
              <View style={[styles.block, styles.search]}>
                <View style={styles.headerTitle}>
                  <FoodSearchBar
                    placeholder={t.nutrition.search_foods}
                    onPress={() => openSearch(defaultMealTypeForNow())}
                  />
                </View>
                <IconButton icon="camera-outline" size={22} onPress={() => navigation.navigate('LogMeal')} accessibilityLabel={t.nutrition.log_title} />
              </View>
            ) : null}

            {planned.length > 0 || dayMeals.length > 0 || canEditDay ? (
              <View style={styles.mealsHeader}>
                <AppText variant="body17SemiBold" color={colors.text.primary} style={styles.headerTitle}>{t.nutrition.meals_title}</AppText>
                {planned.length > 0 ? (
                  <AppText variant="body13" color={colors.text.tertiary}>
                    {`${t.nutrition.plan_title}: ${i18n(t.nutrition.plan_progress, { done: planned.filter((item) => done.has(item.id)).length, total: planned.length })}`}
                  </AppText>
                ) : null}
              </View>
            ) : null}

            <View style={styles.meals}>
              {MEAL_TYPES.map((type) => {
                const sectionMeals = ownMeals.filter((m) => m.meal_type === type);
                const sectionPlan = planned.filter((item) => item.meal_type === type);
                // El pre entreno no es de todos los días: aparece cuando hay algo cargado. En otro día, solo lo registrado.
                if ((type === 'PRE' || !canEditDay) && sectionMeals.length === 0 && sectionPlan.length === 0) return null;
                return (
                  <MealSectionCard
                    key={type}
                    userId={userId ?? ''}
                    title={t.nutrition[mealLabelKey(type)]}
                    letter={t.nutrition[mealLetterKey(type)]}
                    planned={sectionPlan}
                    done={done}
                    meals={sectionMeals}
                    myFoods={myFoods}
                    photoUrls={photoUrls}
                    readOnly={!canEditDay}
                    onAdd={() => openSearch(type)}
                    onMenuPress={() => setActionsMealType(type)}
                    onEditMeal={editMeal}
                    onToggleIncluded={(id) => void toggleIncluded(id)}
                    onDeleteMeal={removeMeal}
                  />
                );
              })}
            </View>

            {hasOffData ? (
              <AppText variant="body12" color={colors.text.tertiary} align="center" style={styles.attribution}>
                {t.nutrition.scan_attribution}
              </AppText>
            ) : null}
          </>
        )}
      </ScrollView>

      {canEditDay ? (
        <FoodSearchSheet
          visible={searchSheetVisible}
          mealType={searchMealType}
          onClose={() => setSearchSheetVisible(false)}
          navigation={navigation}
        />
      ) : null}

      {canEditDay && actionsMealType ? (
        <MealSectionActionsSheet
          visible
          sourceMealType={actionsMealType}
          sourceTitle={t.nutrition[mealLabelKey(actionsMealType)]}
          itemCount={actionsMeals.length}
          onClose={() => setActionsMealType(null)}
          onDuplicate={duplicateSectionMeals}
        />
      ) : null}
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.lg,
    },
    headerTitle: { flex: 1 },
    readonlyHint: {
      marginBottom: spacing.md,
    },
    block: { marginBottom: spacing.lg },
    search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    mealsHeader: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginBottom: spacing.sm },
    meals: { gap: spacing.sm },
    attribution: { marginTop: spacing.xl },
  });
