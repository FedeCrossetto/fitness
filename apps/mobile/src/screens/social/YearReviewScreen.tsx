import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { buildYearReview, monthName, weekdayName, workoutSeconds, type YearReview } from '@reset-fitness/shared';
import { layout, radius, spacing } from '../../theme';
import { AppText, Button, EmptyState, ErrorState, IconButton, ScreenHeader, Skeleton } from '../../components/common';
import { formatKg } from '../../components/training/ExerciseProgress';
import { setCount } from '../../lib/number';
import { shareText } from '../../lib/share';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import type { ProfileStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProfileStackParamList, 'YearReview'>;

const PAGE = 200;
const SLIDES: readonly [string, string][] = [['#0E3B2E', '#071512'], ['#3B1F0E', '#150B07'], ['#1B1B4B', '#0A0A1C'], ['#3B0E2C', '#150711'], ['#0E333B', '#071215']];

async function fetchYear(userId: string, year: number): Promise<YearReview | null> {
  const logs = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('workout_logs')
      .select('date, elapsed_seconds, duration_seconds, duration_min, total_volume_kg, distance, distance_unit, session_detail')
      .eq('user_id', userId).gte('date', `${year}-01-01`).lte('date', `${year}-12-31`).order('date').order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    logs.push(...data);
    if (data.length < PAGE) break;
  }
  return buildYearReview(year, logs.map((log) => ({
    date: log.date,
    seconds: workoutSeconds(log),
    volumeKg: log.total_volume_kg ?? 0,
    distanceKm: (log.distance ?? 0) * (log.distance_unit === 'mi' ? 1.609344 : log.distance_unit === 'm' ? 0.001 : 1),
    exercises: log.session_detail?.exercises ?? [],
  })));
}

/** Resumen del año, para pasar de a una lámina. */
export function YearReviewScreen({ navigation, route }: Props): React.JSX.Element {
  const { year } = route.params;
  const { t, i18n, language } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const userId = useAuthStore((s) => s.session?.user.id);
  const [review, setReview] = useState<YearReview | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);

  const load = useCallback(() => {
    if (!userId) return;
    setFailed(false);
    void fetchYear(userId, year).then(setReview).catch(() => setFailed(true));
  }, [userId, year]);
  useEffect(load, [load]);

  const s = t.social;
  if (!review) {
    return (
      <View style={styles.flex}>
        <ScreenHeader title={i18n(s.year_review, { y: year })} />
        {failed ? <ErrorState message={s.load_error} onRetry={load} /> : review === null ? <EmptyState hideIllustration title={String(year)} message={s.yr_empty} /> : <View style={styles.loading}><Skeleton width="100%" height={420} /></View>}
      </View>
    );
  }

  const number = (value: number) => value.toLocaleString(language === 'en' ? 'en-US' : 'es-AR');
  const hours = Math.round(review.seconds / 3600);
  const big = (value: string, label: string) => (
    <View><AppText variant="metricLarge" color="#fff" style={styles.big}>{value}</AppText><AppText variant="h3" color="#ffffffcc">{label}</AppText></View>
  );
  const line = (text: string) => <AppText variant="body17Medium" color="#ffffffcc">{text}</AppText>;
  const max = Math.max(...review.months);
  const slides: React.ReactNode[] = [
    <>{big(number(review.workouts), s.yr_workouts)}{line(i18n(s.yr_days, { n: review.days.length }))}{line(review.bestStreakWeeks === 1 ? s.yr_streak_one : i18n(s.yr_streak, { n: review.bestStreakWeeks }))}</>,
    <>{big(number(hours), s.yr_time)}{review.distanceKm > 0 ? big(number(review.distanceKm), s.yr_distance) : null}</>,
    ...(review.volumeKg > 0 ? [<>{big(number(review.volumeKg), s.yr_volume)}{line(i18n(s.yr_sets, { s: number(review.sets), r: number(review.reps) }))}{review.records > 0 ? line(`🏆 ${number(review.records)} ${s.yr_records}`) : null}</>] : []),
    ...(review.topExercises.length > 0 ? [<>
      <AppText variant="h2" color="#fff">{s.yr_top}</AppText>
      {review.topExercises.map((exercise, i) => <AppText key={exercise.id} variant="body17Medium" color="#fff">{i + 1}. {exercise.name} <AppText variant="body14" color="#ffffff99">{setCount(exercise.sets)}</AppText></AppText>)}
      {review.heaviest ? line(`${s.yr_heaviest}: ${review.heaviest.name}, ${formatKg(review.heaviest.weightKg)} × ${review.heaviest.reps}`) : null}
    </>] : []),
    <>
      <View style={styles.months}>
        {review.months.map((value, i) => (
          <View key={i} style={styles.month}>
            <View style={[styles.bar, { height: Math.max(4, (value / max) * 140), opacity: i === review.bestMonth ? 1 : 0.45 }]} />
            <AppText variant="body12" color="#ffffff99">{monthName(i + 1, language)[0]}</AppText>
          </View>
        ))}
      </View>
      {line(i18n(s.yr_months, { m: monthName(review.bestMonth + 1, language) }))}
      {line(i18n(s.yr_weekday, { d: weekdayName(review.bestWeekday, language) }))}
      <AppText variant="h2" color="#fff" style={styles.thanks}>{s.yr_thanks}</AppText>
      <Button label={s.share} icon="share-outline" onPress={() => shareText(i18n(s.yr_share, { y: year, w: review.workouts, h: hours, v: number(review.volumeKg) }))} />
    </>,
  ];

  return (
    <View style={styles.flex}>
      <FlatList
        horizontal
        pagingEnabled
        data={slides}
        keyExtractor={(_, i) => String(i)}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => setPage(Math.round(event.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index }) => (
          <LinearGradient colors={SLIDES[index % SLIDES.length]!} style={[styles.slide, { width, paddingTop: insets.top + 88, paddingBottom: insets.bottom + spacing.xxl }]}>
            <AppText variant="body16SemiBold" color="#ffffff99">{i18n(s.year_review, { y: year })}</AppText>
            {item}
          </LinearGradient>
        )}
      />
      <View style={[styles.top, { top: insets.top + spacing.xs }]} pointerEvents="box-none">
        <View style={styles.dots}>{slides.map((_, i) => <View key={i} style={[styles.dot, i <= page && styles.dotOn]} />)}</View>
        <IconButton icon="close" color="#fff" backgroundColor="#ffffff22" onPress={() => navigation.goBack()} accessibilityLabel={t.ui.back} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { padding: layout.screenPadding },
  slide: { flex: 1, paddingHorizontal: spacing.xl, gap: spacing.lg },
  big: { fontSize: 72, lineHeight: 80 },
  months: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  month: { flex: 1, alignItems: 'center', gap: 6 },
  bar: { alignSelf: 'stretch', borderRadius: 4, backgroundColor: '#fff' },
  thanks: { marginTop: spacing.lg },
  top: { position: 'absolute', left: layout.screenPadding, right: layout.screenPadding, alignItems: 'flex-end', gap: spacing.sm },
  dots: { flexDirection: 'row', gap: 4, alignSelf: 'stretch' },
  dot: { flex: 1, height: 3, borderRadius: radius.pill, backgroundColor: '#ffffff44' },
  dotOn: { backgroundColor: '#fff' },
});
