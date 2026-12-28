import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { WorkoutSessionExercise, WorkoutSessionSet } from '@reset-fitness/shared';
import { layout, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { nextInSuperset, suggestedSetValues, supersetLabels } from '../../lib/trainingSession';
import { hapticSelect, hapticSuccess } from '../../lib/haptics';
import { AppText, BottomSheet, Button, EmptyState, IconButton } from '../../components/common';
import { ExerciseSearchSheet } from '../../components/training/ExerciseSearchSheet';
import { ExercisePreviewSheet } from '../../components/training/ExercisePreviewSheet';
import { LiveExerciseBlock } from '../../components/training/live/LiveExerciseBlock';
import { LiveStatsBar } from '../../components/training/live/LiveStatsBar';
import { RestPickerSheet } from '../../components/training/live/RestPickerSheet';
import { REST_BAR_HEIGHT, RestTimerBar } from '../../components/training/live/RestTimerBar';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import { useUiStore } from '../../stores/uiStore';
import { useTabBarFooterBottom, useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import type { TrainingStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<TrainingStackParamList, 'LiveSession'>;

export function LiveSessionScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);

  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding(spacing.xxl);
  const restBottom = useTabBarFooterBottom();

  const userId = useAuthStore((s) => s.session?.user.id);

  const activeSession = useTrainingStore((s) => s.activeSession);
  const updateSet = useTrainingStore((s) => s.updateSet);
  const setExerciseRest = useTrainingStore((s) => s.setExerciseRest);
  const startRest = useTrainingStore((s) => s.startRest);
  const addExerciseToSession = useTrainingStore((s) => s.addExerciseToSession);
  const finishSession = useTrainingStore((s) => s.finishSession);
  const discardSession = useTrainingStore((s) => s.discardSession);

  const listRef = useRef<FlatList<WorkoutSessionExercise>>(null);
  const [finishing, setFinishing] = useState(false);
  const [exerciseSheetVisible, setExerciseSheetVisible] = useState(false);
  const [timerVisible, setTimerVisible] = useState(false);
  const [restFor, setRestFor] = useState<WorkoutSessionExercise | null>(null);
  const [menuFor, setMenuFor] = useState<WorkoutSessionExercise | null>(null);
  const [previewExercise, setPreviewExercise] = useState<WorkoutSessionExercise | null>(null);

  const exercises = activeSession?.exercises;
  const labels = useMemo(() => supersetLabels((exercises ?? []).map((e) => ({ id: e.workoutExerciseId, group: e.supersetGroup })), t.training.superset), [exercises, t]);

  const onFinish = useCallback(async () => {
    if (!userId) return;
    setFinishing(true);
    const log = await finishSession(userId);
    if (log) {
      hapticSuccess();
      navigation.replace('SessionSummary', { logId: log.id });
    } else {
      setFinishing(false);
      useUiStore.getState().showToast('error', t.training.save_session_error);
    }
  }, [userId, finishSession, navigation, t]);

  const onDiscard = useCallback(() => {
    Alert.alert(t.training.discard_session, t.training.discard_session_confirm, [
      { text: t.ui.cancel, style: 'cancel' },
      {
        text: t.training.discard,
        style: 'destructive',
        onPress: () => {
          void discardSession();
          navigation.goBack();
        },
      },
    ]);
  }, [discardSession, navigation, t]);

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
      const suggested = suggestedSetValues(exercise, set.setNumber);
      const weightKg = set.weightKg ?? suggested.weightKg;
      const reps = set.reps ?? suggested.reps;
      updateSet(exercise.workoutExerciseId, set.id, { completed: true, weightKg, reps });

      const bestPrevious = exercise.previousSets.reduce((max, item) => Math.max(max, item.weightKg), 0);
      if (weightKg != null && reps != null && bestPrevious > 0 && weightKg > bestPrevious) {
        hapticSuccess();
        useUiStore.getState().showToast('success', `¡Nuevo récord! ${weightKg} kg × ${reps}`);
      }

      const session = useTrainingStore.getState().activeSession;
      const next = session ? nextInSuperset(session, exercise.workoutExerciseId) : null;
      if (session && next) {
        listRef.current?.scrollToIndex({ index: session.exercises.indexOf(next), animated: true });
      }
    },
    [updateSet],
  );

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
        onToggleSet={onToggleSet}
      />
    ),
    [labels, restEnabled, onPreview, onMenu, onRest, onToggleSet],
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

  const menuItems: { icon: keyof typeof Ionicons.glyphMap; label: string; run: (exercise: WorkoutSessionExercise) => void }[] = [
    { icon: 'eye-outline', label: t.training.view_exercise, run: setPreviewExercise },
    { icon: 'timer-outline', label: t.training.rest_pick_title, run: setRestFor },
  ];

  return (
    <View style={[styles.flex, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <IconButton icon="chevron-down" onPress={() => navigation.goBack()} accessibilityLabel={t.training.minimize} />
        <AppText variant="body16SemiBold" color={colors.text.primary} numberOfLines={1} style={styles.topTitle}>
          {activeSession.workoutTitle}
        </AppText>
        <IconButton icon="alarm-outline" onPress={() => setTimerVisible(true)} accessibilityLabel={t.training.rest_timer} />
        <Button
          label={t.training.finish_short}
          onPress={() => void onFinish()}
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
            title={t.training.empty_workout_exercises}
            message={t.training.live_exercises_empty}
            compact
          />
        }
        ListFooterComponent={
          <View style={styles.footer}>
            {activeSession.isCustomWorkout ? (
              <Button
                label={t.training.add_exercise}
                icon="add"
                variant="primary"
                onPress={() => setExerciseSheetVisible(true)}
                fullWidth
              />
            ) : null}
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

      <BottomSheet visible={menuFor !== null} onClose={() => setMenuFor(null)} title={menuFor?.exerciseName}>
        {menuItems.map((item) => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            onPress={() => {
              const exercise = menuFor;
              setMenuFor(null);
              // iOS no presenta un modal mientras otro se está cerrando.
              if (exercise) setTimeout(() => item.run(exercise), 350);
            }}
            style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
          >
            <Ionicons name={item.icon} size={20} color={colors.text.primary} />
            <AppText variant="body16" color={colors.text.primary}>{item.label}</AppText>
          </Pressable>
        ))}
      </BottomSheet>

      <ExerciseSearchSheet
        visible={exerciseSheetVisible}
        onClose={() => setExerciseSheetVisible(false)}
        onPick={(exercise) => {
          if (!userId) return;
          void addExerciseToSession(userId, exercise);
          setExerciseSheetVisible(false);
        }}
      />

      <ExercisePreviewSheet
        visible={previewExercise !== null}
        onClose={() => setPreviewExercise(null)}
        exerciseId={previewExercise?.exerciseId ?? null}
        fallback={
          previewExercise
            ? { name: previewExercise.exerciseName, image_url: previewExercise.imageUrl }
            : undefined
        }
      />
    </View>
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
    menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 },
    pressed: { opacity: 0.7 },
  });
