import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { cardioSportLabel, parseCardioPlan, summarizeCardioPlan } from '@reset-fitness/shared';
import { layout, radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import {
  AppText,
  Button,
  CardSkeleton,
  EmptyState,
  ErrorState,
  IconButton,
} from '../../components/common';
import { formatExercisePrescription } from '../../lib/trainingExercise';
import { supersetLabels } from '../../lib/trainingSession';
import { localizedExercise } from '../../lib/exerciseI18n';
import { isCustomWorkout } from '../../lib/trainingProgram';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore, type WorkoutWithExercises } from '../../stores/trainingStore';
import { DAY_TYPE_META } from './trainingMeta';
import { CardioPlanSteps, CardioProfileBars } from '../../components/training/CardioSteps';
import { ExerciseIcon } from '../../components/training/ExerciseIcon';
import { ExercisePreviewSheet } from '../../components/training/ExercisePreviewSheet';
import { ExerciseSearchSheet } from '../../components/training/ExerciseSearchSheet';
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
  const addExerciseToCustomWorkout = useTrainingStore((s) => s.addExerciseToCustomWorkout);
  const activeSession = useTrainingStore((s) => s.activeSession);
  const startSession = useTrainingStore((s) => s.startSession);
  const discardSession = useTrainingStore((s) => s.discardSession);
  const activeIntervalSession = useTrainingStore((s) => s.activeIntervalSession);
  const discardIntervalSession = useTrainingStore((s) => s.discardIntervalSession);
  const activeCardioSession = useTrainingStore((s) => s.activeCardioSession);
  const startCardioSession = useTrainingStore((s) => s.startCardioSession);
  const discardCardioSession = useTrainingStore((s) => s.discardCardioSession);

  const [selectedExercise, setSelectedExercise] = useState<ExerciseItem | null>(null);
  const [starting, setStarting] = useState(false);
  const [exerciseSheetVisible, setExerciseSheetVisible] = useState(false);
  const [addingExercise, setAddingExercise] = useState(false);

  useEffect(() => {
    void loadWorkoutDetail(workoutId);
  }, [workoutId, loadWorkoutDetail]);

  const detail = workoutDetail?.id === workoutId ? workoutDetail : null;
  const isResume = [activeSession?.workoutId, activeIntervalSession?.workoutId, activeCardioSession?.state.workoutId].includes(workoutId);
  const isCardio = detail?.format === 'cardio';
  const cardioPlan = useMemo(() => (isCardio ? parseCardioPlan(detail?.cardio_plan) : null), [isCardio, detail?.cardio_plan]);
  const supersets = useMemo(
    () => supersetLabels((detail?.exercises ?? []).map((e) => ({ id: e.id, group: e.superset_group })), t.training.superset),
    [detail?.exercises, t],
  );
  const cardioReady = cardioPlan != null && cardioPlan.steps.length > 0;
  const isCustom = detail != null && isCustomWorkout(detail, userId);

  const headerMetaLine = detail
    ? [
        DAY_TYPE_META[detail.workout_type].label,
        !isCardio && detail.duration_min != null ? i18n(t.training.duration_min, { n: detail.duration_min }) : null,
        isCardio ? null : detail.blocks === 1
          ? i18n(t.training.blocks_label, { n: 1 })
          : i18n(t.training.blocks_label_plural, { n: detail.blocks }),
        detail.calories_est != null ? i18n(t.training.calories_est, { n: detail.calories_est }) : null,
      ].filter(Boolean).join(' · ')
    : '';

  const openSession = useCallback((kind: SessionKind, target: { workoutId: string; workoutTitle: string }) => {
    if (kind === 'cardio') navigation.navigate('CardioSession');
    else navigation.navigate(kind === 'interval' ? 'IntervalSession' : 'LiveSession', target);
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

    // Hay OTRO entreno (de cualquier formato) en curso → preguntar, como Hevy:
    // Continuar en curso / Empezar nuevo / Cancelar.
    const other: { kind: SessionKind; workoutId: string; workoutTitle: string } | null = activeSession
      ? { kind: 'gym', workoutId: activeSession.workoutId, workoutTitle: activeSession.workoutTitle }
      : activeIntervalSession
        ? { kind: 'interval', workoutId: activeIntervalSession.workoutId, workoutTitle: activeIntervalSession.workoutTitle }
        : activeCardioSession
          ? { kind: 'cardio', workoutId: activeCardioSession.state.workoutId, workoutTitle: activeCardioSession.state.workoutTitle }
          : null;
    if (!other) { void begin(); return; }
    Alert.alert(
      t.training.session_in_progress,
      i18n(t.training.session_in_progress_message, { title: other.workoutTitle }),
      [
        { text: t.ui.cancel, style: 'cancel' },
        { text: t.training.continue_current, onPress: () => openSession(other.kind, { workoutId: other.workoutId, workoutTitle: other.workoutTitle }) },
        {
          text: t.training.discard_and_start,
          style: 'destructive',
          onPress: () => {
            void (async () => {
              await Promise.all([
                activeSession ? discardSession() : null,
                activeIntervalSession ? discardIntervalSession() : null,
                activeCardioSession ? discardCardioSession() : null,
              ]);
              await begin();
            })();
          },
        },
      ],
    );
  }, [detail, isResume, activeSession, activeIntervalSession, activeCardioSession, begin, openSession, t, i18n, discardSession, discardIntervalSession, discardCardioSession]);

  const handleAddExercise = useCallback(async (exercise: Pick<NonNullable<ExerciseItem['exercise']>, 'id' | 'name' | 'image_url'>) => {
    if (!detail || !userId || !isCustom || addingExercise) return;
    if (detail.exercises.some((item) => item.exercise_id === exercise.id)) return;
    setAddingExercise(true);
    const workoutExerciseId = await addExerciseToCustomWorkout(
      userId,
      detail.id,
      exercise,
      detail.exercises.length,
    );
    setAddingExercise(false);
    if (workoutExerciseId) {
      setExerciseSheetVisible(false);
      void loadWorkoutDetail(workoutId);
    }
  }, [detail, userId, isCustom, addingExercise, addExerciseToCustomWorkout, loadWorkoutDetail, workoutId]);

  const renderExercise = ({ item, index }: { item: ExerciseItem; index: number }) => {
    // Fila de descanso (rutinas de intervalos): no tiene ejercicio asociado.
    if (item.kind === 'rest') {
      return (
        <View style={[styles.exerciseRow, styles.restRow]}>
          <View style={styles.exerciseIndex}>
            <Ionicons name="cafe-outline" size={18} color={colors.text.secondary} />
          </View>
          <View style={styles.exerciseInfo}>
            <AppText variant="body14SemiBold" color={colors.text.primary}>Descanso</AppText>
            <AppText variant="body12" color={colors.text.secondary}>{item.duration_seconds ?? 0} s</AppText>
          </View>
        </View>
      );
    }
    const ex = item.exercise;
    const exName = ex ? (localizedExercise(ex, language).name ?? ex.name) : 'Ejercicio';
    // En intervalos el ejercicio se carga por tiempo, no por series/reps.
    const prescription = detail?.format === 'interval'
      ? `${item.duration_seconds ?? 0} s${item.circuit_group ? ` · circuito ${item.circuit_rounds ?? 1} rondas` : ''}`
      : formatExercisePrescription(item);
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
            {i18n(t.training.exercises_count, { n: detail.exercises.filter((e) => e.kind !== 'rest').length })}
          </AppText>
        }
        ListEmptyComponent={
          <EmptyState
            pillar="training"
            hideIllustration
            title={t.training.empty_workout_exercises}
            message={isCustom ? t.training.custom_workout_empty_message : t.training.plan_workout_no_add_exercises}
            compact
          />
        }
        ListFooterComponent={
          isCustom ? (
            <Button
              label={t.training.add_exercise}
              icon="add"
              variant="outline"
              onPress={() => setExerciseSheetVisible(true)}
              loading={addingExercise}
              fullWidth
              style={styles.addExerciseBtn}
            />
          ) : null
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
                <AppText variant="body12" color={colors.text.tertiary} numberOfLines={5}>
                  {detail.notes}
                </AppText>
              ) : null}
            </View>
          ) : null}
        </View>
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

      <ExercisePreviewSheet
        visible={selectedExercise !== null}
        onClose={() => setSelectedExercise(null)}
        exerciseId={selectedExercise?.exercise?.id ?? null}
        subtitle={selectedExercise ? formatExercisePrescription(selectedExercise) : undefined}
        fallback={
          selectedExercise?.exercise
            ? {
                name: selectedExercise.exercise.name,
                image_url: selectedExercise.exercise.image_url,
              }
            : undefined
        }
      />

      <ExerciseSearchSheet
        visible={exerciseSheetVisible}
        onClose={() => setExerciseSheetVisible(false)}
        onPick={(exercise) => void handleAddExercise(exercise)}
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
  addExerciseBtn: { marginTop: spacing.md },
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
  restRow: { backgroundColor: colors.surface.elevated, borderStyle: 'dashed' },
  pressed: { opacity: 0.8 },
  exerciseImage: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.surface.elevated,
  },
  exercisePlaceholder: { alignItems: 'center', justifyContent: 'center' },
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
  sheetScroll: { maxHeight: 460 },
  sheetImage: {
    width: '100%',
    height: 180,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.elevated,
    marginBottom: spacing.md,
  },
  prescriptionCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  sheetSection: { marginBottom: spacing.md },
  sheetLabel: { marginBottom: spacing.xs },
  instructionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  instructionNumber: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
      backgroundColor: colors.surface.elevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  instructionText: { flex: 1 },
});
