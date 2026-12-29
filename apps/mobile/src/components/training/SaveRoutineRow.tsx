import React, { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { hasSameExercises, routineFromWorkout, type WorkoutSessionExercise } from '@reset-fitness/shared';
import { canAddRoutine, needsPro } from '../../lib/freeLimits';
import type { RoutineDraft } from '../../services/routines';
import { useAccessStore } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import { ListRow } from '../common';

interface SaveRoutineRowProps {
  title: string;
  exercises: WorkoutSessionExercise[];
  /** false: el entrenamiento es de otra persona, y guardarlo es solo para Pro. */
  mine: boolean;
  onSave: (draft: RoutineDraft) => void;
}

/** Guardar un entrenamiento hecho como rutina. No aparece si ya hay una rutina con los mismos ejercicios. */
export function SaveRoutineRow({ title, exercises, mine, onSave }: SaveRoutineRowProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.session?.user.id);
  const locked = useAccessStore((s) => s.tier === 'free') && !mine;
  const routines = useTrainingStore((s) => s.routines);
  const loadRoutines = useTrainingStore((s) => s.loadRoutines);
  useFocusEffect(useCallback(() => { if (userId) void loadRoutines(userId); }, [userId, loadRoutines]));

  const copy = routineFromWorkout(exercises);
  if (copy.length === 0 || !routines || routines.some((routine) => hasSameExercises(routine.exercises, copy))) return null;
  const save = () => {
    if (mine ? canAddRoutine() : !needsPro('copy')) onSave({ title, exercises: copy });
  };
  return <ListRow icon={locked ? 'lock-closed-outline' : 'add-circle-outline'} label={t.routines.save_as} value={locked ? t.routines.pro_only : null} onPress={save} />;
}
