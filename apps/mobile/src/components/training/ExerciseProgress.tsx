import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  RECORD_KINDS, RECORD_LABELS, SET_TYPE_COLORS, bestByReps, exerciseTimeline, metricsFor, sessionRecords, setBadges,
  type ExerciseDay, type ExerciseMetric, type PersonalRecord, type RecordKind,
} from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { formatShortDate, toISODate } from '../../lib/dates';
import { FREE_CHART_DAYS, needsPro } from '../../lib/freeLimits';
import { hapticSelect } from '../../lib/haptics';
import { decimal, decimalText } from '../../lib/number';
import {
  deleteManualRecord, fetchExerciseHistory, fetchManualRecords, fetchPersonalRecords, type ExerciseHistoryEntry,
} from '../../services/records';
import { useIsFree } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import type { PersonalRecordRow } from '../../types/database';
import { AppText, ErrorState, IconButton, Skeleton } from '../common';
import { LineChart } from '../charts';

const TROPHY = '#F59E0B';

export function formatKg(value: number): string {
  return `${decimal(value, 2)} kg`;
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
  view: 'summary' | 'history';
  /** Se borró una marca cargada a mano. */
  onChanged?: () => void;
}

/** Progreso, récords e historial del alumno en un ejercicio. */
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
      fetchPersonalRecords(userId, [exerciseId]), fetchManualRecords(userId, exerciseId), fetchExerciseHistory(exerciseId),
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
        {data.history.map(({ logId, date, workoutName, exercise }, index) => {
          const badges = setBadges(exercise.sets, language);
          const records = sessionRecords(exercise);
          return (
            <View key={`${logId}-${index}`} style={styles.session}>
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
                  {set.rpe ? <AppText variant="body12" color={colors.text.tertiary}>RPE {decimalText(set.rpe)}</AppText> : null}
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

  if (data.history.length === 0 && !data.record) return <Empty text={t.training.no_history_records} />;
  return (
    <View style={styles.summary}>
      <Progress history={data.history} />
      <Records data={data} />
      {data.manual.length > 0 ? (
        <View style={styles.card}>
          <AppText variant="body16SemiBold" color={colors.text.primary}>{t.training.manual_records}</AppText>
          {data.manual.map((row) => (
            <View key={row.id} style={styles.line}>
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

/** El primero es el de la versión gratis. */
const RANGES = [{ key: 'range_month', days: FREE_CHART_DAYS }, { key: 'range_quarter', days: 92 }, { key: 'range_year', days: 366 }, { key: 'range_all', days: null }] as const;

function formatMetric(metric: ExerciseMetric, value: number): string {
  return metric === 'setReps' || metric === 'sessionReps' ? `${value} reps` : formatKg(value);
}

/** Cómo viene el ejercicio: un valor por sesión, con el último arriba. */
function Progress({ history }: { history: ExerciseHistoryEntry[] }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const { width } = useWindowDimensions();
  const timeline = useMemo(() => exerciseTimeline(history), [history]);
  const metrics = metricsFor(timeline);
  const [metric, setMetric] = useState<ExerciseMetric | null>(null);
  const free = useIsFree();
  const [picked, setRange] = useState<(typeof RANGES)[number]>(RANGES[2]);
  const range = free ? RANGES[0] : picked;
  if (timeline.length === 0) return null;

  const active = metric ?? metrics[0]!;
  const since = range.days === null ? '' : toISODate(new Date(Date.now() - range.days * 86_400_000));
  const days = timeline.filter((day) => day.date >= since && day.values[active] > 0);
  const last = days[days.length - 1];
  return (
    <View style={styles.progress}>
      <View style={styles.sessionHead}>
        {last ? (
          <AppText variant="h3" color={colors.text.primary} style={styles.flex}>
            {formatMetric(active, last.values[active])}  <AppText variant="body13" color={colors.text.tertiary}>{formatShortDate(last.date)}</AppText>
          </AppText>
        ) : <AppText variant="body14" color={colors.text.tertiary} style={styles.flex}>{t.routines.no_range}</AppText>}
      </View>
      {last ? (
        <LineChart
          data={days.map((day) => ({ label: formatShortDate(day.date), value: day.values[active] }))}
          width={width - layout.screenPadding * 2}
          height={150}
          showDots
          formatValue={(value) => formatMetric(active, value)}
        />
      ) : null}
      <View style={styles.ranges}>
        {RANGES.map((option) => (
          <Pressable key={option.key} accessibilityRole="button" accessibilityState={{ selected: option.key === range.key }} hitSlop={8} onPress={() => { hapticSelect(); if (option === RANGES[0] || !needsPro('charts')) setRange(option); }} style={styles.range}>
            {free && option !== RANGES[0] ? <Ionicons name="lock-closed" size={11} color={colors.text.tertiary} /> : null}
            <AppText variant="body13SemiBold" color={option.key === range.key ? colors.text.primary : colors.text.tertiary}>{t.routines[option.key]}</AppText>
          </Pressable>
        ))}
      </View>
      <View style={styles.chips}>
        {metrics.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: option === active }}
            onPress={() => { hapticSelect(); setMetric(option); }}
            style={[styles.chip, option === active && styles.chipOn]}
          >
            <AppText variant="body13SemiBold" color={option === active ? colors.primary.onText : colors.text.primary}>{t.routines[`metric_${option}`]}</AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Records({ data }: { data: Data }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const timeline = useMemo(() => exerciseTimeline(data.history), [data.history]);
  const byReps = useMemo(() => bestByReps(data.history), [data.history]);
  const top = (metric: ExerciseMetric): ExerciseDay | null =>
    timeline.reduce<ExerciseDay | null>((best, day) => (day.values[metric] > (best?.values[metric] ?? 0) ? day : best), null);
  // Los de peso salen de la base (cuentan los cargados a mano); el resto, del historial.
  const fromHistory: ExerciseMetric[] = data.record ? ['sessionVolume'] : ['setReps', 'sessionReps'];
  const rows = [
    ...(data.record ? RECORD_KINDS.map((kind) => ({ key: kind as string, label: RECORD_LABELS[kind][language], ...describeRecord(data.record!, kind) })) : []),
    ...fromHistory.flatMap((metric) => {
      const day = top(metric);
      return day ? [{ key: metric, label: t.routines[`metric_${metric}`], value: formatMetric(metric, day.values[metric]), detail: null, date: day.date }] : [];
    }),
  ];
  return (
    <>
      <View style={styles.card}>
        <View style={styles.sessionHead}>
          <Ionicons name="trophy" size={18} color={TROPHY} />
          <AppText variant="body16SemiBold" color={colors.text.primary}>{t.routines.personal_records}</AppText>
        </View>
        {rows.map((row) => (
          <View key={row.key} style={styles.line}>
            <View style={styles.flex}>
              <AppText variant="body14" color={colors.text.secondary}>{row.label}</AppText>
              <AppText variant="body12" color={colors.text.tertiary}>{[row.detail, formatShortDate(row.date)].filter(Boolean).join(' · ')}</AppText>
            </View>
            <AppText variant="body14SemiBold" color={colors.text.primary}>{row.value}</AppText>
          </View>
        ))}
      </View>
      {byReps.length > 0 ? (
        <View style={styles.card}>
          <AppText variant="body16SemiBold" color={colors.text.primary}>{t.routines.reps_records}</AppText>
          <View style={styles.line}>
            <AppText variant="caps11" color={colors.text.tertiary} style={styles.reps}>{t.training.reps_column}</AppText>
            <AppText variant="caps11" color={colors.text.tertiary} style={styles.flex}>{t.routines.best_weight}</AppText>
          </View>
          {byReps.map((row) => (
            <View key={row.reps} style={styles.line}>
              <AppText variant="body14SemiBold" color={colors.text.primary} style={styles.reps}>{row.reps}</AppText>
              <AppText variant="body14" color={colors.text.primary} style={styles.flex}>{formatKg(row.weightKg)}</AppText>
              <AppText variant="body12" color={colors.text.tertiary}>{formatShortDate(row.date)}</AppText>
            </View>
          ))}
        </View>
      ) : null}
    </>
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
    summary: { gap: spacing.md },
    progress: { gap: spacing.sm },
    ranges: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl },
    range: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    chip: { minHeight: 36, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: colors.surface.elevated },
    chipOn: { backgroundColor: colors.primary.default },
    card: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface.elevated },
    line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default },
    reps: { width: 72 },
  });
