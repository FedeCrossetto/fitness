import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RECORD_LABELS, cleanSupersets, routineSignature, sessionRecords, setMarks, type WorkoutSessionExercise, type WorkoutSessionSet } from '@reset-fitness/shared';
import { layout, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { nextExerciseIndex, suggestedSetValues, supersetLabels, workingWeight } from '../../lib/trainingSession';
import { hapticSelect, hapticSuccess } from '../../lib/haptics';
import { AppText, Button, EmptyState, IconButton } from '../../components/common';
import { ExerciseMenu, type ExerciseMenuItem } from '../../components/training/ExerciseMenu';
import { ExercisePicker } from '../../components/training/ExercisePicker';
import { formatKg } from '../../components/training/ExerciseProgress';
import { ExerciseDetail } from '../../components/training/ExerciseDetail';
import { LiveExerciseBlock } from '../../components/training/live/LiveExerciseBlock';
import { LiveStatsBar } from '../../components/training/live/LiveStatsBar';
import { PlateCalculatorSheet } from '../../components/training/live/PlateCalculatorSheet';
import { RestPickerSheet } from '../../components/training/live/RestPickerSheet';
import { REST_BAR_HEIGHT, RestTimerBar } from '../../components/training/live/RestTimerBar';
import { SetOptionsSheet } from '../../components/training/live/SetOptionsSheet';
import { saveRoutine } from '../../services/routines';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import { useUiStore } from '../../stores/uiStore';
import { useWorkoutPrefs } from '../../stores/workoutPrefsStore';
import { usePreloadExercises } from '../../hooks/usePreloadExercises';
import { useTabBarFooterBottom, useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import type { TrainingStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<TrainingStackParamList, 'LiveSession'>;

export function LiveSessionScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);

  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding(spacing.xxl);
  const restBottom = useTabBarFooterBottom();

  const userId = useAuthStore((s) => s.session?.user.id);

  const activeSession = useTrainingStore((s) => s.activeSession);
  const updateSet = useTrainingStore((s) => s.updateSet);
  const setExerciseRest = useTrainingStore((s) => s.setExerciseRest);
  const startRest = useTrainingStore((s) => s.startRest);
  const addExercises = useTrainingStore((s) => s.addExercisesToSession);
  const setExercises = useTrainingStore((s) => s.setSessionExercises);
  const loadRoutines = useTrainingStore((s) => s.loadRoutines);
  const keepAwake = useWorkoutPrefs((s) => s.keepAwake);
  const replaceExercise = useTrainingStore((s) => s.replaceExerciseInSession);
  const addWarmupSets = useTrainingStore((s) => s.addWarmupSets);
  const finishSession = useTrainingStore((s) => s.finishSession);
  const discardSession = useTrainingStore((s) => s.discardSession);

  const listRef = useRef<FlatList<WorkoutSessionExercise>>(null);
  const [finishing, setFinishing] = useState(false);
  const [exerciseSheetVisible, setExerciseSheetVisible] = useState(false);
  const [timerVisible, setTimerVisible] = useState(false);
  const [restFor, setRestFor] = useState<WorkoutSessionExercise | null>(null);
  const [menuFor, setMenuFor] = useState<WorkoutSessionExercise | null>(null);
  const [replacing, setReplacing] = useState<WorkoutSessionExercise | null>(null);
  const [platesFor, setPlatesFor] = useState<WorkoutSessionExercise | null>(null);
  const [optionsFor, setOptionsFor] = useState<{ exerciseId: string; setId: string } | null>(null);
  const [previewExercise, setPreviewExercise] = useState<WorkoutSessionExercise | null>(null);

  const exercises = activeSession?.exercises;
  usePreloadExercises(exercises?.map((item) => item.exerciseId).join(','));
  const labels = useMemo(() => supersetLabels((exercises ?? []).map((e) => ({ id: e.workoutExerciseId, group: e.supersetGroup })), t.training.superset), [exercises, t]);

  useEffect(() => {
    if (!keepAwake || Platform.OS === 'web') return;
    void activateKeepAwakeAsync('workout').catch(() => undefined);
    return () => { void deactivateKeepAwake('workout').catch(() => undefined); };
  }, [keepAwake]);

  const finish = useCallback(async () => {
    if (!userId) return;
    setFinishing(true);
    const log = await finishSession(userId);
    if (log) {
      hapticSuccess();
      navigation.replace('SessionSummary', { logId: log.id });
    } else {
      setFinishing(false);
      useUiStore.getState().showToast('error', t.training.save_error);
    }
  }, [userId, finishSession, navigation, t]);

  const discard = useCallback(() => {
    void discardSession();
    navigation.goBack();
  }, [discardSession, navigation]);

  const onFinish = useCallback(() => {
    if (!activeSession) return;
    const { workoutId, workoutTitle, isCustomWorkout, baseline } = activeSession;
    if (!activeSession.exercises.some((exercise) => exercise.sets.some((set) => set.completed))) {
      Alert.alert(t.training.nothing_done, t.training.nothing_done_msg, [
        { text: t.training.continue_workout, style: 'cancel' },
        { text: t.training.discard_workout, style: 'destructive', onPress: discard },
      ]);
      return;
    }
    // Cambió los ejercicios o las series de su propia rutina: ¿queda así para la próxima?
    if (!workoutId || !isCustomWorkout || !baseline || activeSession.exercises.length === 0 || routineSignature(activeSession.exercises) === baseline) {
      void finish();
      return;
    }
    const update = async () => {
      // En la rutina quedan sus notas, no las de hoy.
      const result = await saveRoutine(workoutId, workoutTitle, activeSession.exercises.map((exercise) => ({ ...exercise, notes: exercise.coachNotes ?? '' })));
      if (result !== 'saved') useUiStore.getState().showToast('error', t.routines.save_error);
      else if (userId) void loadRoutines(userId);
      await finish();
    };
    Alert.alert(t.routines.update_q, i18n(t.routines.update_msg, { name: workoutTitle }), [
      { text: t.ui.cancel, style: 'cancel' },
      { text: t.routines.update_no, onPress: () => void finish() },
      { text: t.routines.update_yes, onPress: () => void update() },
    ]);
  }, [activeSession, finish, discard, userId, loadRoutines, t, i18n]);

  const onDiscard = useCallback(() => {
    Alert.alert(t.training.discard_session, t.training.discard_session_confirm, [
      { text: t.ui.cancel, style: 'cancel' },
      {
        text: t.training.discard,
        style: 'destructive',
        onPress: discard,
      },
    ]);
  }, [discard, t]);

  // Mientras se mira cómo se hace, el reloj y el descanso esperan.
  const watching = previewExercise !== null;
  useEffect(() => {
    if (!watching) return;
    useTrainingStore.getState().holdSession();
    return () => useTrainingStore.getState().releaseSession();
  }, [watching]);

  const onPreview = useCallback((exercise: WorkoutSessionExercise) => {
    hapticSelect();
    setPreviewExercise(exercise);
  }, []);

  const onMenu = useCallback((exercise: WorkoutSessionExercise) => {
    hapticSelect();
    setMenuFor(exercise);
  }, []);

  const onRest = useCallback((exercise: WorkoutSessionExercise) => {
    hapticSelect();
    setRestFor(exercise);
  }, []);

  const onToggleSet = useCallback(
    (exercise: WorkoutSessionExercise, set: WorkoutSessionSet) => {
      hapticSelect();
      if (set.completed) {
        updateSet(exercise.workoutExerciseId, set.id, { completed: false });
        return;
      }

      // Tildar sin escribir nada toma lo sugerido en gris (la última vez, o el objetivo).
      const suggested = suggestedSetValues(exercise, set.id);
      const weightKg = set.weightKg ?? suggested.weightKg;
      const reps = set.reps ?? suggested.reps;
      updateSet(exercise.workoutExerciseId, set.id, { completed: true, weightKg, reps });

      const session = useTrainingStore.getState().activeSession;
      const updated = session?.exercises.find((item) => item.workoutExerciseId === exercise.workoutExerciseId);
      const kind = updated ? sessionRecords(updated).get(set.id)?.[0] : undefined;
      if (kind && weightKg != null && reps != null) {
        const value = kind === 'oneRm' ? formatKg(setMarks(weightKg, reps).oneRm) : `${formatKg(weightKg)} × ${reps}`;
        hapticSuccess();
        useUiStore.getState().showToast('success', i18n(t.training.record_new, { kind: RECORD_LABELS[kind][language], value }));
      }

      const next = session ? nextExerciseIndex(session, exercise.workoutExerciseId) : null;
      if (next !== null) listRef.current?.scrollToIndex({ index: next, animated: true });
    },
    [updateSet, t, i18n, language],
  );

  const onSetOptions = useCallback((exercise: WorkoutSessionExercise, set: WorkoutSessionSet) => {
    setOptionsFor({ exerciseId: exercise.workoutExerciseId, setId: set.id });
  }, []);

  const onReplace = useCallback((exercise: WorkoutSessionExercise) => {
    if (!exercise.sets.some((set) => set.completed)) { setReplacing(exercise); return; }
    Alert.alert(t.training.replace_exercise, i18n(t.training.replace_confirm, { name: exercise.exerciseName }), [
      { text: t.ui.cancel, style: 'cancel' },
      { text: t.training.replace_action, style: 'destructive', onPress: () => setReplacing(exercise) },
    ]);
  }, [t, i18n]);

  const onRemove = useCallback((exercise: WorkoutSessionExercise) => {
    const remove = () => {
      const current = useTrainingStore.getState().activeSession?.exercises ?? [];
      setExercises(cleanSupersets(current.filter((item) => item.workoutExerciseId !== exercise.workoutExerciseId)));
    };
    if (!exercise.sets.some((set) => set.completed)) { remove(); return; }
    Alert.alert(t.routines.remove_exercise, i18n(t.routines.remove_msg, { name: exercise.exerciseName }), [
      { text: t.ui.cancel, style: 'cancel' },
      { text: t.training.remove, style: 'destructive', onPress: remove },
    ]);
  }, [setExercises, t, i18n]);

  const onAddWarmup = useCallback((exercise: WorkoutSessionExercise) => {
    const canAdd = (workingWeight(exercise) ?? 0) > 0;
    if (canAdd) addWarmupSets(exercise.workoutExerciseId);
    useUiStore.getState().showToast(canAdd ? 'success' : 'error', canAdd ? t.training.warmup_added : t.training.add_warmup_no_weight);
  }, [addWarmupSets, t]);

  const restEnabled = activeSession?.restEnabled ?? true;
  const renderExercise = useCallback(
    ({ item }: { item: WorkoutSessionExercise }) => (
      <LiveExerciseBlock
        exercise={item}
        supersetLabel={labels.get(item.workoutExerciseId) ?? null}
        restEnabled={restEnabled}
        onPreview={onPreview}
        onMenu={onMenu}
        onRest={onRest}
        onSetOptions={onSetOptions}
        onToggleSet={onToggleSet}
      />
    ),
    [labels, restEnabled, onPreview, onMenu, onRest, onSetOptions, onToggleSet],
  );

  if (!activeSession) {
    if (finishing) {
      return (
        <View style={[styles.flex, styles.center]}>
          <ActivityIndicator color={colors.text.secondary} />
        </View>
      );
    }
    return (
      <View style={[styles.flex, styles.center, { paddingTop: insets.top + spacing.md }]}>
        <EmptyState
          pillar="training"
          hideIllustration
          title={t.training.no_active_session}
          message={t.training.no_active_session_message}
          actionLabel={t.training.go_back}
          onAction={() => navigation.goBack()}
        />
      </View>
    );
  }

  const menuItems: ExerciseMenuItem[] = [
    { icon: 'eye-outline', label: t.training.view_exercise, run: setPreviewExercise },
    { icon: 'timer-outline', label: t.training.rest_pick_title, run: setRestFor },
    { icon: 'flame-outline', label: t.training.add_warmup, run: onAddWarmup },
    { icon: 'calculator-outline', label: t.training.plate_calculator, run: setPlatesFor },
  ];

  return (
    // En Android la ventana no se achica con el teclado; en iOS ya se ajusta la lista.
    <KeyboardAvoidingView style={[styles.flex, { paddingTop: insets.top }]} behavior={Platform.OS === 'android' ? 'padding' : undefined}>
      <View style={styles.topBar}>
        <IconButton icon="chevron-down" onPress={() => navigation.goBack()} accessibilityLabel={t.training.minimize} />
        <AppText variant="body16SemiBold" color={colors.text.primary} numberOfLines={1} style={styles.topTitle}>
          {activeSession.workoutTitle}
        </AppText>
        <IconButton icon="alarm-outline" onPress={() => setTimerVisible(true)} accessibilityLabel={t.training.rest_timer} />
        <Button
          label={t.training.finish_short}
          onPress={onFinish}
          variant="primary"
          size="md"
          loading={finishing}
          disabled={finishing}
        />
      </View>

      <LiveStatsBar session={activeSession} />

      <FlatList
        ref={listRef}
        data={activeSession.exercises}
        keyExtractor={(item) => item.workoutExerciseId}
        renderItem={renderExercise}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        onScrollToIndexFailed={({ index, averageItemLength }) =>
          listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: true })
        }
        contentContainerStyle={{ paddingBottom: scrollBottom + (activeSession.activeRest ? REST_BAR_HEIGHT : 0) }}
        ListEmptyComponent={
          <EmptyState
            pillar="training"
            hideIllustration
            title={activeSession.workoutId ? t.training.empty_workout_exercises : activeSession.workoutTitle}
            message={activeSession.workoutId ? t.training.live_exercises_empty : t.routines.empty_live}
            compact
          />
        }
        ListFooterComponent={
          <View style={styles.footer}>
            <Button label={t.training.add_exercise} icon="add" onPress={() => setExerciseSheetVisible(true)} fullWidth />
            <Pressable
              accessibilityRole="button"
              onPress={onDiscard}
              style={({ pressed }) => [styles.discard, pressed && styles.pressed]}
            >
              <AppText variant="body14SemiBold" color={colors.states.error}>{t.training.discard_session}</AppText>
            </Pressable>
          </View>
        }
      />

      <RestTimerBar session={activeSession} bottom={restBottom} />

      <RestPickerSheet
        visible={timerVisible}
        title={t.training.rest_start_title}
        onPick={(seconds) => { if (seconds) startRest(seconds); }}
        onClose={() => setTimerVisible(false)}
      />

      <RestPickerSheet
        visible={restFor !== null}
        title={t.training.rest_pick_title}
        subtitle={restFor?.exerciseName}
        value={restEnabled ? restFor?.restSeconds ?? null : null}
        allowOff
        onPick={(seconds) => { if (restFor) setExerciseRest(restFor.workoutExerciseId, seconds); }}
        onClose={() => setRestFor(null)}
      />

      <ExerciseMenu
        exercise={menuFor}
        exercises={activeSession.exercises}
        items={menuItems}
        onChange={setExercises}
        onReplace={onReplace}
        onRemove={onRemove}
        onClose={() => setMenuFor(null)}
      />

      <SetOptionsSheet
        exercise={activeSession.exercises.find((item) => item.workoutExerciseId === optionsFor?.exerciseId) ?? null}
        setId={optionsFor?.setId ?? null}
        onChange={(patch) => { if (optionsFor) updateSet(optionsFor.exerciseId, optionsFor.setId, patch); }}
        onClose={() => setOptionsFor(null)}
      />

      <PlateCalculatorSheet
        visible={platesFor !== null}
        initialKg={platesFor ? workingWeight(platesFor) : null}
        subtitle={platesFor?.exerciseName}
        onClose={() => setPlatesFor(null)}
      />

      <ExercisePicker
        visible={exerciseSheetVisible || replacing !== null}
        multiple={exerciseSheetVisible}
        title={replacing ? t.training.replace_exercise : undefined}
        taken={activeSession.exercises.map((item) => item.exerciseId)}
        onClose={() => { setExerciseSheetVisible(false); setReplacing(null); }}
        onPick={(picked) => {
          const target = replacing;
          setExerciseSheetVisible(false);
          setReplacing(null);
          if (!userId) return;
          if (target) void replaceExercise(userId, target.workoutExerciseId, picked[0]!);
          else void addExercises(userId, picked);
        }}
      />

      <ExerciseDetail
        visible={previewExercise !== null}
        onClose={() => setPreviewExercise(null)}
        exerciseId={previewExercise?.exerciseId ?? null}
        fallback={
          previewExercise
            ? { name: previewExercise.exerciseName, image_url: previewExercise.imageUrl }
            : undefined
        }
      />
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.background },
    center: { justifyContent: 'center' },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: layout.screenPadding,
      paddingTop: spacing.xxs,
      paddingBottom: spacing.sm,
    },
    topTitle: { flex: 1 },
    footer: { marginTop: spacing.md, gap: spacing.sm, paddingHorizontal: layout.screenPadding },
    discard: { height: layout.minHitTarget, alignItems: 'center', justifyContent: 'center' },
      pressed: { opacity: 0.7 },
  });
