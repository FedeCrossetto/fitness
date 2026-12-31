import React, { memo, useRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Ionicons } from '@expo/vector-icons';
import { SET_TYPE_COLORS, setBadges, type WorkoutSessionExercise, type WorkoutSessionSet } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { hapticSelect, hapticWarning } from '../../lib/haptics';
import { formatRestCountdown } from '../../lib/trainingSession';
import { useTranslation } from '../../stores/i18nStore';
import { AppText } from '../common';
import { DELETE_ACTION_WIDTH, DELETE_RED, SwipeDeleteAction } from '../nutrition/SwipeDeleteAction';
import { ExerciseIcon } from './ExerciseIcon';
import { NumberCell, setColumns } from './live/LiveSetRow';

interface RoutineExerciseBlockProps {
  exercise: WorkoutSessionExercise;
  supersetLabel: string | null;
  onChange: (exercise: WorkoutSessionExercise) => void;
  onPreview: (exercise: WorkoutSessionExercise) => void;
  onMenu: (exercise: WorkoutSessionExercise) => void;
  onRest: (exercise: WorkoutSessionExercise) => void;
  onSetType: (exercise: WorkoutSessionExercise, set: WorkoutSessionSet) => void;
}

/** Un ejercicio al armar la rutina: descanso, nota y las series que se buscan. */
export const RoutineExerciseBlock = memo(function RoutineExerciseBlock({
  exercise, supersetLabel, onChange, onPreview, onMenu, onRest, onSetType,
}: RoutineExerciseBlockProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const accent = colors.primary.text;
  const badges = setBadges(exercise.sets, language);

  const setSets = (sets: WorkoutSessionSet[]) => onChange({ ...exercise, sets: sets.map((set, i) => ({ ...set, setNumber: i + 1 })) });
  const patchSet = (id: string, patch: Partial<WorkoutSessionSet>) => setSets(exercise.sets.map((set) => (set.id === id ? { ...set, ...patch } : set)));
  const addSet = () => {
    hapticSelect();
    const last = exercise.sets[exercise.sets.length - 1];
    const base = last?.type === 'warmup' ? undefined : last;
    setSets([...exercise.sets, { id: `${exercise.workoutExerciseId}-${Date.now()}`, setNumber: 0, weightKg: base?.weightKg ?? null, reps: base?.reps ?? null, completed: false }]);
  };

  return (
    <View style={styles.block}>
      <View style={styles.header}>
        <ExerciseIcon size={48} shape="circle" imageUrl={exercise.imageUrl} bodyPart={exercise.bodyPart} targetMuscle={exercise.targetMuscles?.[0]} onPress={() => onPreview(exercise)} />
        <Pressable accessibilityRole="button" onPress={() => onPreview(exercise)} style={styles.title}>
          <AppText variant="body16SemiBold" color={accent} numberOfLines={2}>{exercise.exerciseName}</AppText>
          {supersetLabel ? <AppText variant="body12SemiBold" color={colors.text.tertiary}>{supersetLabel}</AppText> : null}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t.training.exercise_options} hitSlop={8} onPress={() => { hapticSelect(); onMenu(exercise); }} style={styles.menu}>
          <Ionicons name="ellipsis-vertical" size={20} color={colors.text.primary} />
        </Pressable>
      </View>

      <TextInput
        style={styles.notes}
        multiline
        maxLength={1000}
        placeholder={t.routines.note_ph}
        placeholderTextColor={colors.text.tertiary}
        value={exercise.notes}
        onChangeText={(notes) => onChange({ ...exercise, notes })}
      />
      <Pressable accessibilityRole="button" onPress={() => { hapticSelect(); onRest(exercise); }} style={({ pressed }) => [styles.rest, pressed && styles.pressed]}>
        <Ionicons name="timer-outline" size={18} color={exercise.restSeconds ? accent : colors.text.tertiary} />
        <AppText variant="body14Medium" color={exercise.restSeconds ? accent : colors.text.tertiary}>
          {exercise.restSeconds ? i18n(t.training.rest_countdown, { time: formatRestCountdown(exercise.restSeconds) }) : t.training.rest_off}
        </AppText>
      </Pressable>

      <View style={styles.columns}>
        <View style={setColumns.set}><AppText variant="caps11" color={colors.text.tertiary}>{t.training.set_column}</AppText></View>
        <AppText variant="caps11" color={colors.text.tertiary} align="center" style={setColumns.input}>{t.training.kg_column}</AppText>
        <AppText variant="caps11" color={colors.text.tertiary} align="center" style={setColumns.input}>{t.training.reps_column}</AppText>
      </View>
      {exercise.sets.map((set, index) => (
        <SetRow
          key={set.id}
          set={set}
          badge={badges[index]!}
          onType={() => { hapticSelect(); onSetType(exercise, set); }}
          onChange={(patch) => patchSet(set.id, patch)}
          onRemove={exercise.sets.length > 1 ? () => setSets(exercise.sets.filter((other) => other.id !== set.id)) : null}
        />
      ))}
      <Pressable accessibilityRole="button" onPress={addSet} style={({ pressed }) => [styles.addSet, pressed && styles.pressed]}>
        <Ionicons name="add" size={20} color={colors.text.primary} />
        <AppText variant="body14SemiBold" color={colors.text.primary}>{t.training.add_set}</AppText>
      </Pressable>
    </View>
  );
});

function SetRow({ set, badge, onType, onChange, onRemove }: {
  set: WorkoutSessionSet;
  badge: string;
  onType: () => void;
  onChange: (patch: Partial<WorkoutSessionSet>) => void;
  onRemove: (() => void) | null;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const swipe = useRef<SwipeableMethods>(null);
  return (
    <Swipeable
      ref={swipe}
      enabled={onRemove !== null}
      renderRightActions={(_progress, translation) => (
        <SwipeDeleteAction
          translation={translation}
          label={i18n(t.training.remove_set, { n: set.setNumber })}
          onPress={() => { hapticWarning(); swipe.current?.close(); onRemove?.(); }}
          style={styles.delete}
          iconStyle={styles.deleteIcon}
        />
      )}
      overshootRight={false}
      rightThreshold={DELETE_ACTION_WIDTH / 2}
      dragOffsetFromLeft={20}
      dragOffsetFromRight={-20}
    >
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={i18n(t.training.set_options, { n: badge })} onPress={onType} style={({ pressed }) => [styles.badge, pressed && styles.pressed]}>
          <AppText variant="body14SemiBold" color={set.type && set.type !== 'normal' ? SET_TYPE_COLORS[set.type] : colors.text.primary}>{badge}</AppText>
        </Pressable>
        <NumberCell decimals label={t.training.kg_column} value={set.weightKg} placeholder={null} onChange={(weightKg) => onChange({ weightKg })} />
        <NumberCell label={t.training.reps_column} value={set.reps} placeholder={null} onChange={(reps) => onChange({ reps })} />
      </View>
    </Swipeable>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  block: { paddingVertical: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.screenPadding },
  title: { flex: 1, minHeight: layout.minHitTarget, justifyContent: 'center' },
  menu: { width: 32, height: layout.minHitTarget, alignItems: 'flex-end', justifyContent: 'center' },
  notes: { marginHorizontal: layout.screenPadding, paddingVertical: spacing.xs, color: colors.text.primary, fontSize: 14 },
  rest: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.xs, minHeight: 40, marginHorizontal: layout.screenPadding },
  columns: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: layout.screenPadding, marginTop: spacing.xs, marginBottom: spacing.xxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: layout.screenPadding, paddingVertical: 6, backgroundColor: colors.background },
  badge: { width: 40, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.elevated },
  delete: { width: DELETE_ACTION_WIDTH, marginVertical: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: DELETE_RED },
  deleteIcon: { alignItems: 'center', justifyContent: 'center' },
  addSet: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, height: layout.minHitTarget,
    marginHorizontal: layout.screenPadding, marginTop: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.surface.elevated,
  },
  pressed: { opacity: 0.7 },
});
