import React, { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { layout, spacing, Colors, useThemedStyles } from '../../theme';
import { formatDayMonth } from '../../lib/dates';
import { needsPro } from '../../lib/freeLimits';
import { formatMeasure, formatMeasureChange, measureHistory, MEASURES } from '../../lib/measures';
import { Button, CardSkeleton, Chip, EmptyState, ErrorState, IconButton, ListRow, ScreenHeader } from '../../components/common';
import { BodyAvatar } from '../../components/progress';
import { useBodySex } from '../../hooks/useBodySex';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useIsFree } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useProgressStore } from '../../stores/progressStore';
import { useSocialStore } from '../../stores/socialStore';
import type { ProgressStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProgressStackParamList, 'Measurements'>;

/** El último valor de cada medida. Al tocar una se ve cómo fue cambiando. */
export function MeasurementsScreen({ navigation }: Props): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const userId = useAuthStore((s) => s.session?.user.id);
  const measurements = useProgressStore((s) => s.measurements);
  const loading = useProgressStore((s) => s.measurementsLoading);
  const failed = useProgressStore((s) => s.measurementsFailed);
  const loadMeasurements = useProgressStore((s) => s.loadMeasurements);
  const saveProfile = useSocialStore((s) => s.save);
  const free = useIsFree();
  const sex = useBodySex();

  const load = useCallback(() => { if (userId) void loadMeasurements(userId); }, [userId, loadMeasurements]);
  useFocusEffect(load);

  const add = () => navigation.navigate('AddMeasurements');
  const rows = MEASURES.map((measure) => ({ measure, history: measureHistory(measurements, measure) })).filter((row) => row.history.length > 0);

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.progress.measurements} right={rows.length > 0 ? <IconButton icon="add" onPress={add} accessibilityLabel={t.progress.measures_add} /> : undefined} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom }]} showsVerticalScrollIndicator={false}>
        {rows.length === 0 && loading ? <CardSkeleton /> : rows.length === 0 && failed ? <ErrorState message={t.progress.measures_error} onRetry={load} /> : (
          <>
            <BodyAvatar measurements={measurements} gender={sex} />
            <View style={styles.sexes}>
              {(['male', 'female'] as const).map((option) => (
                <Chip key={option} label={t.social[option]} active={sex === option} onPress={() => void saveProfile({ sex: option })} />
              ))}
            </View>
            {rows.length === 0 ? (
              <>
                <EmptyState compact hideIllustration title={t.progress.measures_empty} message={t.progress.measures_empty_sub} />
                <Button label={t.progress.measures_add} icon="add" onPress={add} fullWidth />
              </>
            ) : rows.map(({ measure, history }) => {
              const [last, previous] = history;
              const change = previous ? formatMeasureChange(measure, last!.value - previous.value) : '';
              return (
                <ListRow
                  key={measure}
                  label={t.progress.measure_names[measure]}
                  sub={[formatDayMonth(last!.date), change].filter(Boolean).join(' · ')}
                  value={formatMeasure(measure, last!.value)}
                  onPress={() => navigation.navigate('MeasureDetail', { measure })}
                />
              );
            })}
            {free ? <ListRow icon="lock-closed-outline" label={t.progress.more_measures} value="Pro" onPress={() => needsPro('measurements')} /> : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenPadding },
  sexes: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs, marginTop: spacing.xs, marginBottom: spacing.md },
});
