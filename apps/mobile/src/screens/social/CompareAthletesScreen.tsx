import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { formatWorkoutDuration, type SocialComparison } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, CardSkeleton, EmptyState, ErrorState, ScreenHeader } from '../../components/common';
import { ExerciseIcon } from '../../components/training/ExerciseIcon';
import { formatKg } from '../../components/training/ExerciseProgress';
import { fetchComparison } from '../../services/social';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useTranslation } from '../../stores/i18nStore';
import type { SocialStackParamList } from '../../types/navigation';
import { kilos } from '../../lib/number';

type Props = NativeStackScreenProps<SocialStackParamList, 'CompareAthletes'>;

/** Mis números contra los de otra persona. */
export function CompareAthletesScreen({ route }: Props): React.JSX.Element {
  const { userId, name } = route.params;
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, language } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const [data, setData] = useState<SocialComparison | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    void fetchComparison(userId).then((value) => { setData(value); setFailed(false); }).catch(() => setFailed(true));
  }, [userId]);
  useFocusEffect(load);

  const row = (key: string, label: React.ReactNode, mine: number, theirs: number, format: (value: number, side: number) => string) => {
    const max = Math.max(mine, theirs, 1);
    return (
      <View key={key} style={styles.row}>
        {label}
        {([[mine, colors.primary.default], [theirs, colors.text.tertiary]] as const).map(([value, color], i) => (
          <View key={i} style={styles.barRow}>
            <View style={styles.track}><View style={[styles.bar, { width: `${(value / max) * 100}%`, backgroundColor: color }]} /></View>
            <AppText variant="body13SemiBold" color={value === max && mine !== theirs ? colors.text.primary : colors.text.secondary} style={styles.value}>{format(value, i)}</AppText>
          </View>
        ))}
      </View>
    );
  };
  const label = (text: string) => <AppText variant="body14" color={colors.text.secondary}>{text}</AppText>;
  const zero = { workouts: 0, seconds: 0, volume_kg: 0, sets: 0 };
  const me = data?.me ?? zero;
  const them = data?.them ?? zero;

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.social.comparison} />
      {failed && !data ? <ErrorState message={t.social.load_error} onRetry={load} /> : data === undefined ? <View style={styles.content}><CardSkeleton /><CardSkeleton /></View> : data === null ? (
        <EmptyState hideIllustration title={t.social.private_title} message={t.social.private_msg} />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom }]}>
          <View style={styles.legend}>
            <View style={[styles.dot, { backgroundColor: colors.primary.default }]} /><AppText variant="body14Medium" color={colors.text.primary}>{t.social.you}</AppText>
            <View style={[styles.dot, { backgroundColor: colors.text.tertiary }]} /><AppText variant="body14Medium" color={colors.text.primary} numberOfLines={1} style={styles.flexText}>{name}</AppText>
          </View>
          <AppText variant="body17SemiBold" color={colors.text.primary}>{t.social.compare_period}</AppText>
          {row('workouts', label(t.social.workouts), me.workouts, them.workouts, (v) => String(v))}
          {row('time', label(t.social.time), me.seconds, them.seconds, (v) => (v > 0 ? formatWorkoutDuration(v) : '0 min'))}
          {row('volume', label(t.social.volume), me.volume_kg, them.volume_kg, (v) => kilos(v))}
          {row('sets', label(t.social.sets), me.sets, them.sets, (v) => String(v))}
          <AppText variant="body17SemiBold" color={colors.text.primary} style={styles.gap}>{t.social.compare_best}</AppText>
          {data.exercises.length === 0 ? <AppText variant="body14" color={colors.text.tertiary}>{t.social.compare_none}</AppText> : null}
          {data.exercises.map((exercise) => row(exercise.exercise_id, (
            <View style={styles.exercise}>
              <ExerciseIcon size={36} shape="circle" imageUrl={exercise.image_url} />
              <AppText variant="body14Medium" color={colors.text.primary} style={styles.flexText}>{(language === 'en' ? exercise.name_en : exercise.name_es) || exercise.name}</AppText>
            </View>
          ), exercise.my_kg, exercise.their_kg, (v, side) => `${formatKg(v)} × ${side === 0 ? exercise.my_reps : exercise.their_reps}`))}
        </ScrollView>
      )}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  flexText: { flex: 1, minWidth: 0 },
  content: { paddingHorizontal: layout.screenPadding, gap: spacing.md },
  gap: { marginTop: spacing.md },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 10, height: 10, borderRadius: radius.pill, marginLeft: spacing.xxs },
  row: { gap: spacing.xs },
  exercise: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: colors.surface.elevated, overflow: 'hidden' },
  bar: { height: 8, borderRadius: radius.pill },
  value: { width: 96, textAlign: 'right' },
});
