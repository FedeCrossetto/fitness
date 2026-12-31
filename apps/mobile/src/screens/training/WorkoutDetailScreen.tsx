import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { DEFAULT_INTERVAL_SECONDS, cardioSportLabel, intervalBlocks, intervalSeconds, parseCardioPlan, summarizeCardioPlan } from '@reset-fitness/shared';
import { layout, radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import {
  AppText,
  BottomSheet,
  Button,
  CardSkeleton,
  EmptyState,
  ErrorState,
  IconButton,
} from '../../components/common';
import { HeaderAction } from '../../components/home/HeaderAction';
import { formatClock } from '../../lib/trainingIntervals';
import { formatExercisePrescription } from '../../lib/trainingExercise';
import { supersetLabels } from '../../lib/trainingSession';
import { localizedExercise } from '../../lib/exerciseI18n';
import { isCustomWorkout } from '../../lib/trainingProgram';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore, type WorkoutWithExercises } from '../../stores/trainingStore';
import { CardioPlanSteps, CardioProfileBars } from '../../components/training/CardioSteps';
import { ExerciseIcon } from '../../components/training/ExerciseIcon';
import { ExerciseDetail } from '../../components/training/ExerciseDetail';
import { usePreloadExercises } from '../../hooks/usePreloadExercises';
import { useStartGuard } from '../../hooks/useStartGuard';
import { useTabBarFooterBottom, useTabBarFooterScrollPadding } from '../../hooks/useTabBarScrollPadding';
import type { TrainingStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<TrainingStackParamList, 'WorkoutDetail'>;
type ExerciseItem = WorkoutWithExercises['exercises'][number];
type SessionKind = 'gym' | 'interval' | 'cardio';

function sessionKind(format: WorkoutWithExercises['format']): SessionKind {
  return format === 'interval' || format === 'cardio' ? format : 'gym';
}

export function WorkoutDetailScreen({ navigation, route }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);

  const { workoutId, dayTitle } = route.params;
  const insets = useSafeAreaInsets();
  const footerBottom = useTabBarFooterBottom(spacing.sm);
  const scrollBottom = useTabBarFooterScrollPadding();
  const userId = useAuthStore((s) => s.session?.user.id);

  const workoutDetail = useTrainingStore((s) => s.workoutDetail);
  const detailLoading = useTrainingStore((s) => s.detailLoading);
  const detailError = useTrainingStore((s) => s.detailError);
  const loadWorkoutDetail = useTrainingStore((s) => s.loadWorkoutDetail);
  const activeSession = useTrainingStore((s) => s.activeSession);
  const startSession = useTrainingStore((s) => s.startSession);
  const activeIntervalSession = useTrainingStore((s) => s.activeIntervalSession);
  const activeCardioSession = useTrainingStore((s) => s.activeCardioSession);
  const startCardioSession = useTrainingStore((s) => s.startCardioSession);
  const guard = useStartGuard();

  const [selectedExercise, setSelectedExercise] = useState<ExerciseItem | null>(null);
  const [starting, setStarting] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);

  // Al volver de editar la rutina también.
  useFocusEffect(useCallback(() => { void loadWorkoutDetail(workoutId); }, [workoutId, loadWorkoutDetail]));

  const detail = workoutDetail?.id === workoutId ? workoutDetail : null;
  usePreloadExercises(detail?.exercises.map((item) => item.exercise_id).join(','));
  const isResume = [activeSession?.workoutId, activeIntervalSession?.workoutId, activeCardioSession?.state.workoutId].includes(workoutId);
  const isCardio = detail?.format === 'cardio';
  const cardioPlan = useMemo(() => (isCardio ? parseCardioPlan(detail?.cardio_plan) : null), [isCardio, detail?.cardio_plan]);
  const supersets = useMemo(
    () => supersetLabels((detail?.exercises ?? []).map((e) => ({ id: e.id, group: e.superset_group })), t.training.superset),
    [detail?.exercises, t],
  );
  const isInterval = detail?.format === 'interval';
  const blocks = useMemo(() => (isInterval ? intervalBlocks(detail?.exercises ?? []) : []), [isInterval, detail?.exercises]);
  const circuits = blocks.filter((block) => block.rounds !== null).length;
  const cardioReady = cardioPlan != null && cardioPlan.steps.length > 0;
  const isCustom = detail != null && isCustomWorkout(detail, userId);

  const headerMetaLine = detail
    ? [
        isInterval ? t.training.type_interval : t.training[`type_${detail.workout_type}`],
        isInterval && blocks.length > 0 ? i18n(t.training.duration_min, { n: Math.max(1, Math.round(intervalSeconds(detail.exercises) / 60)) }) : null,
        !isCardio && !isInterval && detail.duration_min != null ? i18n(t.training.duration_min, { n: detail.duration_min }) : null,
        isInterval && circuits > 0 ? (circuits === 1 ? t.training.interval_circuit : i18n(t.training.interval_circuits, { n: circuits })) : null,
        isCardio || isInterval ? null : detail.blocks === 1
          ? i18n(t.training.blocks_label, { n: 1 })
          : i18n(t.training.blocks_label_plural, { n: detail.blocks }),
        detail.calories_est != null ? i18n(t.training.calories_est, { n: detail.calories_est }) : null,
      ].filter(Boolean).join(' · ')
    : '';

  const openSession = useCallback((kind: SessionKind, target: { workoutId: string; workoutTitle: string }) => {
    if (kind === 'cardio') navigation.navigate('CardioSession');
    else if (kind === 'interval') navigation.navigate('IntervalSession', target);
    else navigation.navigate('LiveSession');
  }, [navigation]);

  const begin = useCallback(async () => {
    if (!detail || !userId) return;
    if (detail.format === 'cardio') {
      if (!cardioPlan) return;
      startCardioSession(userId, detail.id, detail.title, cardioPlan);
    } else if (detail.format !== 'interval') {
      setStarting(true);
      await startSession(userId, detail.id, detail.title);
      setStarting(false);
    }
    openSession(sessionKind(detail.format), { workoutId: detail.id, workoutTitle: detail.title });
  }, [detail, userId, cardioPlan, startCardioSession, startSession, openSession]);

  const handleStart = useCallback(() => {
    if (!detail) return;
    const target = { workoutId: detail.id, workoutTitle: detail.title };
    // Retomando la MISMA rutina que ya está en curso → entra directo, sin modal.
    if (isResume) { openSession(sessionKind(detail.format), target); return; }

    guard(() => void begin());
  }, [detail, isResume, begin, openSession, guard]);

  const renderExercise = ({ item, index }: { item: ExerciseItem; index: number }) => {
    const ex = item.exercise;
    const exName = ex ? (localizedExercise(ex, language).name ?? ex.name) : t.training.exercise_word;
    const prescription = formatExercisePrescription(item);
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={exName}
        onPress={() => setSelectedExercise(item)}
        style={({ pressed }) => [styles.exerciseRow, pressed && styles.pressed]}
      >
        <View style={styles.exerciseIndex}>
          <AppText variant="body12SemiBold" color={colors.text.secondary}>
            {index + 1}
          </AppText>
        </View>
        <ExerciseIcon
          icon="barbell-outline"
          size={48}
          imageUrl={ex?.image_url}
          externalSource={ex?.external_source}
          bodyPart={ex?.body_part}
          targetMuscle={ex?.target_muscles?.[0]}
          onPress={() => setSelectedExercise(item)}
        />
        <View style={styles.exerciseInfo}>
          <AppText variant="body14SemiBold" color={colors.text.primary} numberOfLines={2}>
            {exName}
          </AppText>
          <AppText variant="body12" color={colors.text.secondary} numberOfLines={2}>
            {prescription}
          </AppText>
          {supersets.has(item.id) ? (
            <AppText variant="body12SemiBold" color={colors.text.secondary}>{supersets.get(item.id)}</AppText>
          ) : null}
          {item.notes ? <AppText variant="body12" color={colors.text.tertiary}>{item.notes}</AppText> : null}
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.text.tertiary} />
      </Pressable>
    );
  };

  const renderIntervalItem = (item: ExerciseItem) => {
    const time = `${item.duration_seconds ?? DEFAULT_INTERVAL_SECONDS} s`;
    if (item.kind === 'rest') {
      return (
        <View key={item.id} style={styles.intervalRest}>
          <Ionicons name="pause" size={14} color={colors.text.tertiary} style={styles.intervalRestIcon} />
          <AppText variant="body14" color={colors.text.tertiary} style={styles.exerciseInfo}>{t.training.type_descanso}</AppText>
          <AppText variant="body14" color={colors.text.tertiary} style={styles.time}>{time}</AppText>
        </View>
      );
    }
    const ex = item.exercise;
    const name = ex ? (localizedExercise(ex, language).name ?? ex.name) : t.training.exercise_word;
    return (
      <Pressable
        key={item.id}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${time}`}
        onPress={() => setSelectedExercise(item)}
        style={({ pressed }) => [styles.intervalRow, pressed && styles.pressed]}
      >
        <ExerciseIcon
          icon="barbell-outline"
          size={48}
          imageUrl={ex?.image_url}
          externalSource={ex?.external_source}
          bodyPart={ex?.body_part}
          targetMuscle={ex?.target_muscles?.[0]}
        />
        <View style={styles.exerciseInfo}>
          <AppText variant="body14SemiBold" color={colors.text.primary} numberOfLines={2}>{name}</AppText>
          {item.notes ? <AppText variant="body12" color={colors.text.secondary}>{item.notes}</AppText> : null}
        </View>
        <AppText variant="body14Medium" color={colors.text.primary} style={styles.time}>{time}</AppText>
      </Pressable>
    );
  };

  const renderBody = () => {
    if (detailLoading) {
      return (
        <View style={styles.padded}>
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </View>
      );
    }
    if (detailError) {
      return <ErrorState message={detailError} onRetry={() => void loadWorkoutDetail(workoutId)} />;
    }
    if (!detail) {
      return (
        <EmptyState
          pillar="training"
          hideIllustration
          title={t.training.workout_not_found}
          message={t.training.workout_not_found_message}
          actionLabel={t.training.go_back}
          onAction={() => navigation.goBack()}
        />
      );
    }

    if (isCardio) {
      if (!cardioPlan || !cardioReady) {
        return <EmptyState pillar="training" hideIllustration title={t.cardio.steps_title} message={t.cardio.no_steps} />;
      }
      return (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.listContent, styles.cardioContent, { paddingBottom: scrollBottom + 52 }]}
        >
          <AppText variant="body16SemiBold" color={colors.text.primary}>{summarizeCardioPlan(cardioPlan, language)}</AppText>
          <CardioProfileBars plan={cardioPlan} />
          <CardioPlanSteps nodes={cardioPlan.steps} sport={cardioPlan.sport} />
        </ScrollView>
      );
    }

    if (isInterval && blocks.length > 0) {
      return (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.listContent, styles.intervalContent, { paddingBottom: scrollBottom }]}>
          {blocks.map((block, blockIndex) => (
            <View key={block.items[0]?.id ?? blockIndex}>
              {block.rounds !== null ? (
                <View style={styles.circuitHead}>
                  <Ionicons name="repeat" size={16} color={colors.primary.text} />
                  <AppText variant="body14SemiBold" color={colors.text.primary} style={styles.exerciseInfo}>
                    {i18n(t.training.interval_rounds, { n: block.rounds })}
                  </AppText>
                  <AppText variant="body13" color={colors.text.tertiary} style={styles.time}>{formatClock(block.seconds)}</AppText>
                </View>
              ) : null}
              <View style={block.rounds !== null ? styles.circuit : undefined}>{block.items.map(renderIntervalItem)}</View>
            </View>
          ))}
        </ScrollView>
      );
    }

    return (
      <FlatList
        data={detail.exercises}
        keyExtractor={(item) => item.id}
        renderItem={renderExercise}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.listContent, { paddingBottom: scrollBottom }]}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <AppText variant="caps12" color={colors.text.tertiary} style={styles.listTitle}>
            {i18n(t.training.exercises_count, { n: detail.exercises.length })}
          </AppText>
        }
        ListEmptyComponent={
          <EmptyState
            pillar="training"
            hideIllustration
            title={t.training.empty_workout_exercises}
            message={isCustom ? t.routines.empty : t.training.plan_workout_no_add_exercises}
            compact
          />
        }
      />
    );
  };

  return (
    <View style={[styles.flex, { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.header}>
        <IconButton icon="chevron-back" onPress={() => navigation.goBack()} accessibilityLabel={t.training.go_back} />
        <View style={styles.headerTitles}>
          {dayTitle && dayTitle !== detail?.title ? (
            <AppText variant="caps11" color={colors.text.tertiary} numberOfLines={1}>
              {dayTitle}
            </AppText>
          ) : null}
          <AppText variant="h3" color={colors.text.primary} numberOfLines={2}>
            {detail?.title ?? t.training.program}
          </AppText>
          {detail ? (
            <View style={styles.headerMeta}>
              <AppText variant="caps11" color={colors.text.tertiary}>
                {isCustom ? t.training.custom_workout_badge : t.training.trainer_plan_badge}
              </AppText>
              {headerMetaLine ? (
                <AppText variant="body12" color={colors.text.secondary} numberOfLines={1}>
                  {headerMetaLine}
                </AppText>
              ) : null}
              {detail.notes ? (
                <Pressable accessibilityRole="button" accessibilityHint={t.training.workout_note} onPress={() => setNoteOpen(true)}>
                  <AppText variant="body13" color={colors.text.secondary} numberOfLines={3}>{detail.notes}</AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
        {isCustom ? <HeaderAction icon="edit" label={t.routines.edit} onPress={() => navigation.navigate('RoutineEditor', { workoutId })} /> : null}
      </View>

      <View style={styles.flex}>{renderBody()}</View>

      {detail && (!isCardio || cardioReady) ? (
        <View style={[styles.footer, { bottom: footerBottom }]}>
          {cardioPlan ? (
            <Button
              label={t.cardio.log_done}
              variant="outline"
              style={styles.logDone}
              onPress={() => navigation.navigate('CardioLog', {
                activity: cardioSportLabel(cardioPlan.sport),
                workout: { id: detail.id, title: detail.title },
              })}
              fullWidth
            />
          ) : null}
          <Button
            label={isCardio
              ? (isResume ? t.cardio.resume : t.cardio.start)
              : isResume ? t.training.continue_workout : t.training.start_workout}
            icon="play"
            onPress={handleStart}
            loading={starting}
            fullWidth
          />
        </View>
      ) : null}

      <BottomSheet visible={noteOpen} onClose={() => setNoteOpen(false)} title={t.training.workout_note}>
        <ScrollView showsVerticalScrollIndicator={false}>
          <AppText variant="body16" color={colors.text.primary} selectable>{detail?.notes?.trim()}</AppText>
        </ScrollView>
      </BottomSheet>

      <ExerciseDetail
        visible={selectedExercise !== null}
        onClose={() => setSelectedExercise(null)}
        exerciseId={selectedExercise?.exercise?.id ?? null}
        subtitle={!selectedExercise ? undefined
          : isInterval ? `${selectedExercise.duration_seconds ?? DEFAULT_INTERVAL_SECONDS} s` : formatExercisePrescription(selectedExercise)}
        fallback={
          selectedExercise?.exercise
            ? {
                name: selectedExercise.exercise.name,
                image_url: selectedExercise.exercise.image_url,
              }
            : undefined
        }
      />

    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  padded: { paddingHorizontal: layout.screenPadding },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: layout.screenPadding,
    marginBottom: spacing.sm,
  },
  headerTitles: { flex: 1, gap: spacing.xxs },
  headerMeta: { gap: 2, marginTop: spacing.xxs },
  listTitle: { marginBottom: spacing.xxs },
  listContent: {
    paddingHorizontal: layout.screenPadding,
  },
  separator: { height: spacing.xs },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface.base,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border.subtle,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  exerciseIndex: {
    width: 20,
    alignItems: 'center',
  },
  time: { fontVariant: ['tabular-nums'] },
  intervalContent: { gap: spacing.sm, paddingTop: spacing.xs },
  intervalRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  intervalRest: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  intervalRestIcon: { width: 48, textAlign: 'center' },
  circuitHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
  circuit: { paddingLeft: spacing.sm, borderLeftWidth: 2, borderLeftColor: colors.primary.default },
  pressed: { opacity: 0.8 },
  exerciseInfo: { flex: 1 },
  footer: {
    position: 'absolute',
    left: layout.screenPadding,
    right: layout.screenPadding,
    gap: spacing.xs,
  },
  // Opaco: flota sobre la lista de pasos.
  logDone: { backgroundColor: colors.background, borderRadius: radius.md },
  cardioContent: { gap: spacing.md, paddingTop: spacing.xs },
});
