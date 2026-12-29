import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { describeSetTargets, sessionRecords, setBadges, type WorkoutSessionExercise, type WorkoutSessionSet } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../../theme';
import { hapticSelect } from '../../../lib/haptics';
import { formatRestCountdown } from '../../../lib/trainingSession';
import { useTranslation } from '../../../stores/i18nStore';
import { useTrainingStore } from '../../../stores/trainingStore';
import { AppText } from '../../common';
import { ExerciseIcon } from '../ExerciseIcon';
import { LiveSetRow, setColumns } from './LiveSetRow';

interface LiveExerciseBlockProps {
  exercise: WorkoutSessionExercise;
  /** "Superserie", o "Superserie A" si hay más de una; null = ejercicio suelto. */
  supersetLabel: string | null;
  restEnabled: boolean;
  onPreview: (exercise: WorkoutSessionExercise) => void;
  onMenu: (exercise: WorkoutSessionExercise) => void;
  onRest: (exercise: WorkoutSessionExercise) => void;
  onSetOptions: (exercise: WorkoutSessionExercise, set: WorkoutSessionSet) => void;
  onToggleSet: (exercise: WorkoutSessionExercise, set: WorkoutSessionSet) => void;
}

export const LiveExerciseBlock = memo(function LiveExerciseBlock({
  exercise,
  supersetLabel,
  restEnabled,
  onPreview,
  onMenu,
  onRest,
  onSetOptions,
  onToggleSet,
}: LiveExerciseBlockProps): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const { t, i18n } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const updateSet = useTrainingStore((s) => s.updateSet);
  const addSet = useTrainingStore((s) => s.addSet);
  const removeSet = useTrainingStore((s) => s.removeSet);
  const setExerciseNotes = useTrainingStore((s) => s.setExerciseNotes);
  const [notesOpen, setNotesOpen] = useState(false);

  // El lima sobre blanco no se lee: en modo claro usamos el tono profundo.
  const accent = isDark ? colors.primary.default : colors.primary.deep;
  const restOn = restEnabled && Boolean(exercise.restSeconds);
  const badges = setBadges(exercise.sets);
  const records = sessionRecords(exercise);
  const showNotes = notesOpen || exercise.notes.length > 0;

  return (
    <View style={styles.block}>
      <View style={styles.header}>
        <ExerciseIcon
          size={48}
          shape="circle"
          imageUrl={exercise.imageUrl}
          bodyPart={exercise.bodyPart}
          targetMuscle={exercise.targetMuscles?.[0]}
          onPress={() => onPreview(exercise)}
        />
        <Pressable accessibilityRole="button" onPress={() => onPreview(exercise)} style={styles.title}>
          <AppText variant="body16SemiBold" color={accent} numberOfLines={2}>{exercise.exerciseName}</AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.training.exercise_options}
          hitSlop={8}
          onPress={() => onMenu(exercise)}
          style={({ pressed }) => [styles.menu, pressed && styles.pressed]}
        >
          <Ionicons name="ellipsis-vertical" size={20} color={colors.text.primary} />
        </Pressable>
      </View>

      {supersetLabel ? (
        <View style={styles.superset}>
          <AppText variant="body12SemiBold" color={accent}>{supersetLabel}</AppText>
        </View>
      ) : null}

      {exercise.setTargets || exercise.coachNotes ? (
        <View style={styles.coach}>
          {exercise.setTargets ? (
            <AppText variant="body14Medium" color={colors.text.primary}>{describeSetTargets(exercise.setTargets)}</AppText>
          ) : null}
          {exercise.coachNotes ? <AppText variant="body14" color={colors.text.secondary}>{exercise.coachNotes}</AppText> : null}
        </View>
      ) : null}

      <View style={styles.pills}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onRest(exercise)}
          style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
        >
          <Ionicons name="timer-outline" size={18} color={restOn ? accent : colors.text.primary} />
          <AppText variant="body14Medium" color={restOn ? accent : colors.text.primary}>
            {restOn
              ? i18n(t.training.rest_countdown, { time: formatRestCountdown(exercise.restSeconds ?? 0) })
              : t.training.rest_off}
          </AppText>
        </Pressable>
        {showNotes ? null : (
          <Pressable
            accessibilityRole="button"
            onPress={() => { hapticSelect(); setNotesOpen(true); }}
            style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
          >
            <Ionicons name="document-text-outline" size={18} color={colors.text.primary} />
            <AppText variant="body14Medium" color={colors.text.primary}>{t.training.note}</AppText>
          </Pressable>
        )}
      </View>

      {showNotes ? (
        <TextInput
          style={styles.notes}
          multiline
          autoFocus={notesOpen && exercise.notes.length === 0}
          placeholder={t.training.exercise_notes_placeholder}
          placeholderTextColor={colors.text.tertiary}
          value={exercise.notes}
          // Queda abierto mientras se escribe aunque se borre todo; se cierra al salir vacío.
          onFocus={() => setNotesOpen(true)}
          onBlur={() => setNotesOpen(false)}
          onChangeText={(text) => setExerciseNotes(exercise.workoutExerciseId, text)}
        />
      ) : null}

      <View style={styles.tableHeader}>
        <View style={setColumns.set}>
          <AppText variant="caps11" color={colors.text.tertiary}>{t.training.set_column}</AppText>
        </View>
        <View style={setColumns.previous}>
          <AppText variant="caps11" color={colors.text.tertiary}>{t.training.previous_column}</AppText>
        </View>
        <View style={[setColumns.input, styles.kgHeader]}>
          <Ionicons name="barbell" size={14} color={colors.text.tertiary} />
          <AppText variant="caps11" color={colors.text.tertiary}>{t.training.kg_column}</AppText>
        </View>
        <AppText variant="caps11" color={colors.text.tertiary} align="center" style={setColumns.input}>
          {t.training.reps_column}
        </AppText>
        <View style={setColumns.check}>
          <Ionicons name="checkmark" size={18} color={colors.text.tertiary} />
        </View>
      </View>

      {exercise.sets.map((set, index) => (
        <LiveSetRow
          key={set.id}
          exercise={exercise}
          set={set}
          badge={badges[index]!}
          isRecord={records.has(set.id)}
          onOptions={() => onSetOptions(exercise, set)}
          onChange={(patch) => updateSet(exercise.workoutExerciseId, set.id, patch)}
          onToggle={() => onToggleSet(exercise, set)}
          onRemove={exercise.sets.length > 1 ? () => removeSet(exercise.workoutExerciseId, set.id) : null}
        />
      ))}

      <Pressable
        accessibilityRole="button"
        onPress={() => { hapticSelect(); addSet(exercise.workoutExerciseId); }}
        style={({ pressed }) => [styles.addSet, pressed && styles.pressed]}
      >
        <Ionicons name="add" size={20} color={colors.text.primary} />
        <AppText variant="body14SemiBold" color={colors.text.primary}>{t.training.add_set}</AppText>
      </Pressable>
    </View>
  );
});

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    block: { paddingVertical: spacing.sm },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.screenPadding },
    title: { flex: 1, minHeight: layout.minHitTarget, justifyContent: 'center' },
    menu: { width: 32, height: layout.minHitTarget, alignItems: 'flex-end', justifyContent: 'center' },
    superset: {
      alignSelf: 'flex-start',
      marginLeft: layout.screenPadding,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xxs,
      borderRadius: radius.sm,
      backgroundColor: colors.primary.muted,
    },
    coach: { paddingHorizontal: layout.screenPadding, marginTop: spacing.xs, gap: 2 },
    pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingHorizontal: layout.screenPadding, marginTop: spacing.xs },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      height: 40,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.surface.elevated,
    },
    notes: {
      marginHorizontal: layout.screenPadding,
      marginTop: spacing.xs,
      paddingVertical: spacing.xs,
      color: colors.text.primary,
      fontSize: 14,
    },
    tableHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: layout.screenPadding,
      marginTop: spacing.sm,
      marginBottom: spacing.xxs,
    },
    kgHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xxs },
    addSet: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      height: layout.minHitTarget,
      marginHorizontal: layout.screenPadding,
      marginTop: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.surface.elevated,
    },
    pressed: { opacity: 0.7 },
  });
