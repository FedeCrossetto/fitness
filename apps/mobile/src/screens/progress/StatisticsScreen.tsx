import React, { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { formatWorkoutDuration, zonesFromSetCounts, type TrainingStats } from '@reset-fitness/shared';
import { layout, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { addDays, todayISO } from '../../lib/dates';
import { FREE_CHART_DAYS, needsPro } from '../../lib/freeLimits';
import { formatMeasure, measureHistory } from '../../lib/measures';
import { decimal, kilos, setCount } from '../../lib/number';
import { supabase } from '../../lib/supabase';
import { AppText, CardSkeleton, Chip, ErrorState, ListRow, ScreenHeader } from '../../components/common';
import { MeasureChart, WeeklyNutritionCard } from '../../components/progress';
import { ExerciseDetail } from '../../components/training/ExerciseDetail';
import { ExerciseIcon } from '../../components/training/ExerciseIcon';
import { WorkedBodyMap } from '../../components/training/WorkedBodyMap';
import { useBodySex } from '../../hooks/useBodySex';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { readHealthSnapshot, type HealthSnapshot } from '../../services/health';
import { useIsFree } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useProgressStore } from '../../stores/progressStore';
import type { ProfileStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProfileStackParamList, 'Dashboard'>;
type TopExercise = TrainingStats['exercises'][number];

const RANGES = [7, FREE_CHART_DAYS, 92, 365];
const TOP = 5;

/** Qué se entrenó en un período y, abajo, peso, salud y alimentación. */
export function StatisticsScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const userId = useAuthStore((s) => s.session?.user.id);
  const measurements = useProgressStore((s) => s.measurements);
  const loadMeasurements = useProgressStore((s) => s.loadMeasurements);
  const healthConnected = useProgressStore((s) => s.healthConnected);
  const sex = useBodySex();
  const [range, setRange] = useState(1);
  const [stats, setStats] = useState<TrainingStats | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [health, setHealth] = useState<HealthSnapshot | null>(null);
  const [touching, setTouching] = useState(false);
  const [open, setOpen] = useState<TopExercise | null>(null);

  useFocusEffect(useCallback(() => {
    let live = true;
    void supabase.rpc('my_training_stats', { p_since: addDays(todayISO(), 1 - RANGES[range]!) }).then(({ data, error }) => {
      if (!live) return;
      setFailed(Boolean(error));
      if (data) setStats(data);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- attempt: reintentar
  }, [range, attempt]));
  useFocusEffect(useCallback(() => {
    if (userId) void loadMeasurements(userId);
    if (healthConnected) void readHealthSnapshot().then(setHealth);
  }, [userId, loadMeasurements, healthConnected]));

  const p = t.progress;
  const free = useIsFree();
  const weight = measureHistory(measurements, 'weight_kg');
  const recent = weight.filter((entry) => entry.date >= addDays(todayISO(), -(free ? FREE_CHART_DAYS : 92)));
  const zones = zonesFromSetCounts(stats?.exercises ?? []);
  const total = (value: string, label: string) => (
    <View style={styles.total}>
      <AppText variant="body17SemiBold" color={colors.text.primary} numberOfLines={1} adjustsFontSizeToFit>{value}</AppText>
      <AppText variant="body12" color={colors.text.tertiary}>{label}</AppText>
    </View>
  );
  const heading = (text: string) => <AppText variant="body17SemiBold" color={colors.text.primary} style={styles.heading}>{text}</AppText>;

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.social.statistics} />
      <ScrollView scrollEnabled={!touching} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom }]}>
        <View style={styles.ranges}>
          {p.stats_ranges.map((label, index) => (
            <Chip key={label} label={label} active={range === index} onPress={() => { if (RANGES[index]! <= FREE_CHART_DAYS || !needsPro('charts')) setRange(index); }} />
          ))}
        </View>

        {!stats ? (failed ? <ErrorState message={p.stats_error} onRetry={() => setAttempt((n) => n + 1)} /> : <CardSkeleton />) : (
          <>
            <View style={styles.totals}>
              {total(String(stats.workouts), t.social.workouts)}
              {total(formatWorkoutDuration(stats.seconds), t.social.duration)}
              {total(kilos(stats.volume_kg), t.social.volume)}
              {total(String(stats.exercises.reduce((sum, exercise) => sum + exercise.sets, 0)), t.social.sets)}
            </View>
            {stats.workouts === 0 ? <AppText variant="body14" color={colors.text.tertiary} align="center" style={styles.empty}>{p.stats_empty}</AppText> : null}
            {zones.length > 0 ? (
              <>
                {heading(p.stats_muscles)}
                <WorkedBodyMap zones={zones} gender={sex} variant="plain" onTouch={setTouching} />
              </>
            ) : null}
            {stats.exercises.length > 0 ? (
              <>
                {heading(p.stats_top)}
                {stats.exercises.slice(0, TOP).map((exercise) => (
                  <Pressable key={exercise.id} accessibilityRole="button" onPress={() => setOpen(exercise)} style={({ pressed }) => [styles.exercise, pressed && styles.pressed]}>
                    <ExerciseIcon size={44} shape="circle" imageUrl={exercise.image_url} bodyPart={exercise.bodyPart} targetMuscle={exercise.targetMuscles?.[0]} />
                    <AppText variant="body16" color={colors.text.primary} numberOfLines={2} style={styles.name}>{exercise.name}</AppText>
                    <AppText variant="body14" color={colors.text.tertiary}>{setCount(exercise.sets)}</AppText>
                  </Pressable>
                ))}
              </>
            ) : null}
          </>
        )}

        {heading(p.measure_names.weight_kg)}
        {weight[0] ? (
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('MeasureDetail')} style={({ pressed }) => pressed && styles.pressed}>
            <AppText variant="metricLarge" color={colors.text.primary}>{formatMeasure('weight_kg', weight[0].value)}</AppText>
            {recent.length > 0 ? <MeasureChart measure="weight_kg" history={recent} height={120} /> : null}
          </Pressable>
        ) : <ListRow icon="scale-outline" label={p.add_weight} onPress={() => navigation.navigate('AddMeasurements')} />}

        {heading(p.stats_health)}
        {health ? (
          <>
            {health.steps !== null ? <ListRow icon="walk-outline" label={p.steps} value={decimal(health.steps, 0)} /> : null}
            {health.sleepHours !== null ? <ListRow icon="moon-outline" label={p.sleep} value={`${decimal(health.sleepHours)} h`} /> : null}
            {health.heartRate !== null ? <ListRow icon="heart-outline" label={p.heart_rate} value={`${Math.round(health.heartRate)} bpm`} /> : null}
          </>
        ) : (
          <ListRow
            icon="heart-outline"
            label={Platform.OS === 'ios' ? t.profile.apple_health : t.profile.health_connect}
            sub={p.stats_health_sub}
            onPress={() => navigation.navigate('IntegrationSettings')}
          />
        )}

        {userId && !free ? <WeeklyNutritionCard userId={userId} /> : null}
      </ScrollView>
      <ExerciseDetail
        visible={open !== null}
        onClose={() => setOpen(null)}
        exerciseId={open?.id ?? null}
        fallback={open ? { name: open.name, image_url: open.image_url } : undefined}
      />
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenPadding },
  ranges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md },
  totals: { flexDirection: 'row', gap: spacing.sm },
  total: { flexGrow: 1, flexShrink: 1, gap: 2 },
  empty: { marginTop: spacing.xl },
  heading: { marginTop: spacing.xl, marginBottom: spacing.xs },
  exercise: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  name: { flex: 1 },
  pressed: { opacity: 0.7 },
});
