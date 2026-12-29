import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Dimensions, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  RECORD_KINDS, RECORD_LABELS, SET_TYPE_COLORS, isWorkingSet, sessionRecords, setBadges, type PersonalRecord, type RecordKind,
} from '@reset-fitness/shared';
import { Colors, spacing, useTheme, useThemedStyles } from '../../theme';
import { formatShortDate } from '../../lib/dates';
import {
  deleteManualRecord, fetchExerciseHistory, fetchManualRecords, fetchPersonalRecords, type ExerciseHistoryEntry,
} from '../../services/records';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import type { PersonalRecordRow } from '../../types/database';
import { AppText, ErrorState, IconButton, Skeleton } from '../common';
import { LineChart } from '../charts';

const CHART_WIDTH = Dimensions.get('window').width - spacing.lg * 2;
const TROPHY = '#F59E0B';

export function formatKg(value: number): string {
  return `${value.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg`;
}

/** Valor, detalle y fecha de cada tipo de récord. */
export function describeRecord(record: PersonalRecord, kind: RecordKind): { value: string; detail: string | null; date: string } {
  if (kind === 'weight') return { value: `${formatKg(record.weight_kg)} × ${record.weight_reps}`, detail: null, date: record.weight_on };
  if (kind === 'oneRm') return { value: formatKg(record.one_rm), detail: `${formatKg(record.one_rm_weight_kg)} × ${record.one_rm_reps}`, date: record.one_rm_on };
  return { value: formatKg(record.volume_kg), detail: `${formatKg(record.volume_weight_kg)} × ${record.volume_reps}`, date: record.volume_on };
}

interface Data {
  record: PersonalRecord | null;
  manual: PersonalRecordRow[];
  history: ExerciseHistoryEntry[];
}

interface ExerciseProgressProps {
  exerciseId: string;
  view: 'history' | 'records';
  /** Se borró una marca cargada a mano. */
  onChanged?: () => void;
}

/** Historial y récords del alumno en un ejercicio. */
export function ExerciseProgress({ exerciseId, view, onChanged }: ExerciseProgressProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const userId = useAuthStore((s) => s.session?.user.id);
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (isActive: () => boolean = () => true) => {
    if (!userId) return;
    setFailed(false);
    const [records, manual, history] = await Promise.all([
      fetchPersonalRecords(userId, [exerciseId]), fetchManualRecords(userId, exerciseId), fetchExerciseHistory(userId, exerciseId),
    ]);
    if (!isActive()) return;
    if (records && manual && history) setData({ record: records[0] ?? null, manual, history });
    else setFailed(true);
  }, [userId, exerciseId]);

  useEffect(() => {
    let active = true;
    setData(null);
    void load(() => active);
    return () => { active = false; };
  }, [load]);

  const onDelete = (id: string) => {
    Alert.alert(t.progress.records_delete, t.progress.records_delete_msg, [
      { text: t.ui.cancel, style: 'cancel' },
      {
        text: t.progress.records_delete,
        style: 'destructive',
        onPress: () => {
          void (async () => {
            if (await deleteManualRecord(id)) { onChanged?.(); await load(); }
            else useUiStore.getState().showToast('error', t.progress.records_delete_error);
          })();
        },
      },
    ]);
  };

  if (failed) return <ErrorState message={t.training.load_error} onRetry={() => void load()} />;
  if (!data) {
    return (
      <View style={styles.loading}>
        {[0, 1, 2].map((i) => <Skeleton key={i} height={64} />)}
      </View>
    );
  }

  if (view === 'history') {
    if (data.history.length === 0) return <Empty text={t.training.no_history} />;
    return (
      <View>
        {data.history.map(({ logId, date, workoutName, exercise }) => {
          const badges = setBadges(exercise.sets);
          const records = sessionRecords(exercise);
          return (
            <View key={logId} style={styles.session}>
              <View style={styles.sessionHead}>
                <AppText variant="body14SemiBold" color={colors.text.primary} style={styles.flex} numberOfLines={1}>{workoutName}</AppText>
                <AppText variant="body12" color={colors.text.tertiary}>{formatShortDate(date)}</AppText>
              </View>
              {exercise.sets.map((set, i) => set.completed ? (
                <View key={set.id} style={styles.set}>
                  <View style={styles.badge}>
                    <AppText variant="body12SemiBold" color={set.type && set.type !== 'normal' ? SET_TYPE_COLORS[set.type] : colors.text.secondary}>{badges[i]}</AppText>
                  </View>
                  <AppText variant="body14" color={colors.text.primary}>
                    {[set.weightKg != null ? formatKg(set.weightKg) : null, set.reps != null ? `${set.reps} reps` : null].filter(Boolean).join(' × ') || '—'}
                  </AppText>
                  {set.rpe ? <AppText variant="body12" color={colors.text.tertiary}>RPE {String(set.rpe).replace('.', ',')}</AppText> : null}
                  {records.has(set.id) ? <Ionicons name="trophy" size={14} color={TROPHY} /> : null}
                </View>
              ) : null)}
              {exercise.notes ? <AppText variant="body13" color={colors.text.tertiary}>{exercise.notes}</AppText> : null}
            </View>
          );
        })}
      </View>
    );
  }

  const { record } = data;
  if (!record) return <Empty text={t.training.no_history_records} />;
  const points = [...data.history].reverse().flatMap(({ date, exercise }) => {
    const weights = exercise.sets.filter(isWorkingSet).map((set) => set.weightKg);
    return weights.length > 0 ? [{ label: formatShortDate(date), value: Math.max(...weights) }] : [];
  });
  return (
    <View>
      {RECORD_KINDS.map((kind) => {
        const { value, detail, date } = describeRecord(record, kind);
        return (
          <View key={kind} style={styles.record}>
            <Ionicons name="trophy" size={18} color={TROPHY} />
            <View style={styles.flex}>
              <AppText variant="body13" color={colors.text.secondary}>{RECORD_LABELS[kind][language]}</AppText>
              <AppText variant="body12" color={colors.text.tertiary}>{[detail, formatShortDate(date)].filter(Boolean).join(' · ')}</AppText>
            </View>
            <AppText variant="body16SemiBold" color={colors.text.primary}>{value}</AppText>
          </View>
        );
      })}
      {points.length > 1 ? (
        <View style={styles.chart}>
          <AppText variant="caps12" color={colors.text.tertiary}>{RECORD_LABELS.weight[language]}</AppText>
          <LineChart data={points} width={CHART_WIDTH} height={130} soft showDots showRange={false} formatValue={formatKg} />
        </View>
      ) : null}
      {data.manual.length > 0 ? (
        <View style={styles.chart}>
          <AppText variant="caps12" color={colors.text.tertiary}>{t.training.manual_records}</AppText>
          {data.manual.map((row) => (
            <View key={row.id} style={styles.manual}>
              <AppText variant="body14" color={colors.text.primary} style={styles.flex}>{formatKg(row.weight_kg)} × {row.reps}</AppText>
              <AppText variant="body12" color={colors.text.tertiary}>{formatShortDate(row.achieved_on)}</AppText>
              <IconButton icon="trash-outline" size={18} onPress={() => onDelete(row.id)} accessibilityLabel={t.progress.records_delete} />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Empty({ text }: { text: string }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.empty}>
      <Ionicons name="trophy-outline" size={28} color={colors.text.tertiary} />
      <AppText variant="body14" color={colors.text.secondary} align="center">{text}</AppText>
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    flex: { flex: 1 },
    loading: { gap: spacing.sm },
    empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg },
    session: { paddingVertical: spacing.sm, gap: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.subtle },
    sessionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    set: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    badge: { width: 26, height: 26, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.elevated },
    record: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.subtle },
    chart: { marginTop: spacing.lg, gap: spacing.xs },
    manual: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  });
