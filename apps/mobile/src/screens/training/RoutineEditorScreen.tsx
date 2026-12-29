import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { cleanSupersets, createDefaultSets, type WorkoutSessionExercise } from '@reset-fitness/shared';
import { Colors, fontFamily, layout, spacing, useTheme, useThemedStyles } from '../../theme';
import { needsPro } from '../../lib/freeLimits';
import { hapticSuccess } from '../../lib/haptics';
import { supersetLabels } from '../../lib/trainingSession';
import { fetchRoutine, saveRoutine, type RoutineDraft } from '../../services/routines';
import type { CatalogExercise } from '../../services/exerciseCatalog';
import { AppText, Button, CardSkeleton, ErrorState, ScreenHeader } from '../../components/common';
import { ExerciseDetail } from '../../components/training/ExerciseDetail';
import { ExerciseMenu } from '../../components/training/ExerciseMenu';
import { ExercisePicker } from '../../components/training/ExercisePicker';
import { RoutineExerciseBlock } from '../../components/training/RoutineExerciseBlock';
import { RestPickerSheet } from '../../components/training/live/RestPickerSheet';
import { SetOptionsSheet } from '../../components/training/live/SetOptionsSheet';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import { useUiStore } from '../../stores/uiStore';
import { usePreloadExercises } from '../../hooks/usePreloadExercises';
import { useWorkoutPrefs } from '../../stores/workoutPrefsStore';
import type { TrainingStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<TrainingStackParamList, 'RoutineEditor'>;

const EMPTY: RoutineDraft = { title: '', exercises: [] };
let nextId = 0;

function newExercise(exercise: CatalogExercise): WorkoutSessionExercise {
  const id = `new-${Date.now()}-${nextId++}`;
  return {
    workoutExerciseId: id,
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    imageUrl: exercise.image_url,
    bodyPart: exercise.body_part,
    targetMuscles: exercise.target_muscles,
    secondaryMuscles: exercise.secondary_muscles,
    targetSets: 3,
    targetReps: '10',
    targetWeightKg: null,
    restSeconds: useWorkoutPrefs.getState().defaultRest,
    previousLabel: null,
    previousSets: [],
    notes: '',
    sets: createDefaultSets(id, 3, null, '10'),
  };
}

/** Crear o editar una rutina propia. Con `draft` arranca de un entrenamiento ya hecho. */
export function RoutineEditorScreen({ navigation, route }: Props): React.JSX.Element {
  const { workoutId, draft } = route.params ?? {};
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const loadRoutines = useTrainingStore((s) => s.loadRoutines);

  const [routine, setRoutine] = useState<RoutineDraft | null>(workoutId ? null : draft ?? EMPTY);
  const [failed, setFailed] = useState(false);
  const [dirty, setDirty] = useState(Boolean(draft));
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [restFor, setRestFor] = useState<string | null>(null);
  const [typeFor, setTypeFor] = useState<{ id: string; setId: string } | null>(null);
  const [preview, setPreview] = useState<WorkoutSessionExercise | null>(null);
  const saved = useRef(false);

  const load = useCallback(async () => {
    if (!workoutId) return;
    setFailed(false);
    const data = await fetchRoutine(workoutId);
    if (data) setRoutine(data);
    else setFailed(true);
  }, [workoutId]);
  useEffect(() => { void load(); }, [load]);

  usePreventRemove(dirty && !saving, ({ data }) => {
    if (saved.current) { navigation.dispatch(data.action); return; }
    Alert.alert(t.routines.leave_q, t.routines.leave_msg, [
      { text: t.routines.stay, style: 'cancel' },
      { text: t.routines.leave, style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const update = useCallback((change: (exercises: WorkoutSessionExercise[]) => WorkoutSessionExercise[]) => {
    setDirty(true);
    setRoutine((current) => current && { ...current, exercises: change(current.exercises) });
  }, []);
  const updateOne = useCallback((exercise: WorkoutSessionExercise) => {
    update((list) => list.map((item) => (item.workoutExerciseId === exercise.workoutExerciseId ? exercise : item)));
  }, [update]);

  const exercises = useMemo(() => routine?.exercises ?? [], [routine]);
  usePreloadExercises(routine?.exercises.map((item) => item.exerciseId).join(','));
  const find = (id: string | null | undefined) => exercises.find((item) => item.workoutExerciseId === id) ?? null;
  const labels = useMemo(() => supersetLabels(exercises.map((item) => ({ id: item.workoutExerciseId, group: item.supersetGroup })), t.training.superset), [exercises, t]);

  const save = async () => {
    if (!routine || saving) return;
    const toast = useUiStore.getState().showToast;
    if (!routine.title.trim()) { toast('error', t.routines.title_needed); return; }
    if (exercises.length === 0) { toast('error', t.routines.exercise_needed); return; }
    setSaving(true);
    const result = await saveRoutine(workoutId ?? null, routine.title, exercises);
    if (result !== 'saved') {
      setSaving(false);
      if (result === 'failed' || !needsPro('routines')) toast('error', t.routines.save_error);
      return;
    }
    saved.current = true;
    hapticSuccess();
    toast('success', t.routines.saved);
    if (userId) void loadRoutines(userId);
    navigation.goBack();
  };

  const onMenu = useCallback((exercise: WorkoutSessionExercise) => setMenuFor(exercise.workoutExerciseId), []);
  const onRest = useCallback((exercise: WorkoutSessionExercise) => setRestFor(exercise.workoutExerciseId), []);

  return (
    // En Android la ventana no se achica con el teclado; en iOS ya se ajusta la lista.
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'android' ? 'padding' : undefined}>
      <ScreenHeader
        title={workoutId ? t.routines.edit : t.routines.create}
        right={<Button label={t.ui.save} size="md" onPress={() => void save()} loading={saving} disabled={!routine} />}
      />
      {failed ? <ErrorState message={t.training.load_error} onRetry={() => void load()} />
        : !routine ? <View style={styles.padded}><CardSkeleton /><CardSkeleton /></View>
          : (
            <FlatList
              data={exercises}
              keyExtractor={(item) => item.workoutExerciseId}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
              ListHeaderComponent={
                <TextInput
                  value={routine.title}
                  onChangeText={(title) => { setDirty(true); setRoutine({ ...routine, title }); }}
                  placeholder={t.routines.title_ph}
                  placeholderTextColor={colors.text.disabled}
                  maxLength={80}
                  returnKeyType="done"
                  autoFocus={!workoutId && !draft}
                  accessibilityLabel={t.routines.title_ph}
                  style={styles.title}
                />
              }
              renderItem={({ item }) => (
                <RoutineExerciseBlock
                  exercise={item}
                  supersetLabel={labels.get(item.workoutExerciseId) ?? null}
                  onChange={updateOne}
                  onPreview={setPreview}
                  onMenu={onMenu}
                  onRest={onRest}
                  onSetType={(exercise, set) => setTypeFor({ id: exercise.workoutExerciseId, setId: set.id })}
                />
              )}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <Ionicons name="barbell-outline" size={44} color={colors.text.tertiary} />
                  <AppText variant="body16" color={colors.text.tertiary} align="center">{t.routines.empty}</AppText>
                </View>
              }
              ListFooterComponent={
                <View style={styles.padded}>
                  <Button label={t.training.add_exercise} icon="add" onPress={() => setAdding(true)} fullWidth />
                </View>
              }
            />
          )}

      <ExerciseMenu
        exercise={find(menuFor)}
        exercises={exercises}
        onChange={(list) => update(() => list)}
        onReplace={(exercise) => setReplacing(exercise.workoutExerciseId)}
        onRemove={(exercise) => update((list) => cleanSupersets(list.filter((item) => item.workoutExerciseId !== exercise.workoutExerciseId)))}
        onClose={() => setMenuFor(null)}
      />
      <RestPickerSheet
        visible={restFor !== null}
        title={t.training.rest_pick_title}
        subtitle={find(restFor)?.exerciseName}
        value={find(restFor)?.restSeconds ?? null}
        allowOff
        onPick={(restSeconds) => { const exercise = find(restFor); if (exercise) updateOne({ ...exercise, restSeconds }); }}
        onClose={() => setRestFor(null)}
      />
      <SetOptionsSheet
        exercise={find(typeFor?.id)}
        setId={typeFor?.setId ?? null}
        withRpe={false}
        onChange={(patch) => {
          const exercise = find(typeFor?.id);
          if (exercise) updateOne({ ...exercise, sets: exercise.sets.map((set) => (set.id === typeFor?.setId ? { ...set, ...patch } : set)) });
        }}
        onClose={() => setTypeFor(null)}
      />
      <ExercisePicker
        visible={adding || replacing !== null}
        multiple={adding}
        title={replacing ? t.training.replace_exercise : undefined}
        taken={exercises.map((item) => item.exerciseId)}
        onClose={() => { setAdding(false); setReplacing(null); }}
        onPick={(picked) => {
          const target = replacing;
          setAdding(false);
          setReplacing(null);
          if (!target) { update((list) => [...list, ...picked.map(newExercise)]); return; }
          // El peso era del otro ejercicio; las series, las reps y el descanso siguen valiendo.
          update((list) => list.map((item) => (item.workoutExerciseId === target
            ? {
                ...newExercise(picked[0]!),
                workoutExerciseId: target,
                restSeconds: item.restSeconds,
                supersetGroup: item.supersetGroup,
                sets: item.sets.map((set) => ({ ...set, weightKg: null })),
              }
            : item)));
        }}
      />
      <ExerciseDetail
        visible={preview !== null}
        onClose={() => setPreview(null)}
        exerciseId={preview?.exerciseId ?? null}
        fallback={preview ? { name: preview.exerciseName, image_url: preview.imageUrl } : undefined}
      />
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  padded: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.md, gap: spacing.sm },
  title: {
    marginHorizontal: layout.screenPadding, minHeight: 52, color: colors.text.primary, fontFamily: fontFamily.semiBold, fontSize: 20,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default,
  },
  empty: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxl, paddingHorizontal: spacing.xl },
});
