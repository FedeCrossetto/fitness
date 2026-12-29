import React, { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import type { Ionicons } from '@expo/vector-icons';
import { joinSuperset, leaveSuperset, type WorkoutSessionExercise } from '@reset-fitness/shared';
import { useTranslation } from '../../stores/i18nStore';
import { BottomSheet, ListRow } from '../common';
import { ReorderSheet } from './ReorderSheet';

export interface ExerciseMenuItem {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  run: (exercise: WorkoutSessionExercise) => void;
}

interface ExerciseMenuProps {
  exercise: WorkoutSessionExercise | null;
  exercises: WorkoutSessionExercise[];
  /** Opciones propias de la pantalla: van primero. */
  items?: ExerciseMenuItem[];
  onChange: (exercises: WorkoutSessionExercise[]) => void;
  onReplace: (exercise: WorkoutSessionExercise) => void;
  onRemove: (exercise: WorkoutSessionExercise) => void;
  onClose: () => void;
}

/** Los tres puntos de un ejercicio, en el entrenamiento y al armar una rutina. */
export function ExerciseMenu({ exercise, exercises, items = [], onChange, onReplace, onRemove, onClose }: ExerciseMenuProps): React.JSX.Element {
  const { t } = useTranslation();
  const [joining, setJoining] = useState<WorkoutSessionExercise | null>(null);
  const [reordering, setReordering] = useState(false);

  const rows: (ExerciseMenuItem & { danger?: boolean })[] = [
    ...items,
    ...(exercises.length > 1 ? [{ icon: 'swap-vertical-outline' as const, label: t.routines.reorder, run: () => setReordering(true) }] : []),
    { icon: 'swap-horizontal-outline', label: t.training.replace_exercise, run: onReplace },
    ...(exercise?.supersetGroup
      ? [{ icon: 'unlink-outline' as const, label: t.routines.superset_remove, run: (item: WorkoutSessionExercise) => onChange(leaveSuperset(exercises, item.workoutExerciseId)) }]
      : exercises.length > 1 ? [{ icon: 'link-outline' as const, label: t.routines.superset_add, run: setJoining }] : []),
    { icon: 'close-outline', label: t.routines.remove_exercise, run: onRemove, danger: true },
  ];

  return (
    <>
      <BottomSheet visible={exercise !== null} onClose={onClose} title={exercise?.exerciseName}>
        {rows.map((row) => (
          <ListRow
            key={row.label}
            icon={row.icon}
            label={row.label}
            danger={row.danger}
            onPress={() => {
              const target = exercise;
              onClose();
              // iOS no presenta un modal mientras otro se está cerrando.
              if (target) setTimeout(() => row.run(target), 350);
            }}
          />
        ))}
      </BottomSheet>
      <BottomSheet visible={joining !== null} onClose={() => setJoining(null)} title={t.routines.superset_pick} subtitle={joining?.exerciseName}>
        <ScrollView style={styles.list}>
          {exercises.filter((item) => item.workoutExerciseId !== joining?.workoutExerciseId).map((item) => (
            <ListRow
              key={item.workoutExerciseId}
              label={item.exerciseName}
              onPress={() => {
                if (joining) onChange(joinSuperset(exercises, joining.workoutExerciseId, item.workoutExerciseId));
                setJoining(null);
              }}
            />
          ))}
        </ScrollView>
      </BottomSheet>
      <ReorderSheet visible={reordering} exercises={exercises} onChange={onChange} onClose={() => setReordering(false)} />
    </>
  );
}

const styles = StyleSheet.create({ list: { maxHeight: 420 } });
