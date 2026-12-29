import { createDefaultSets, parseRepsNumber, routineRows, type WorkoutSessionExercise } from '@reset-fitness/shared';
import { supabase } from '../lib/supabase';
import { localizedExercise } from '../lib/exerciseI18n';
import { useI18nStore } from '../stores/i18nStore';
import type { ExerciseRow, WorkoutExerciseRow } from '../types/database';

export interface RoutineSummary {
  id: string;
  title: string;
  exercises: { id: string; es: string; en: string }[];
}

type NameRow = { sort_order: number; exercise: { id: string; name: string; es: string | null; en: string | null } | null };

/** Rutinas que armó el alumno, la última tocada primero. */
export async function fetchMyRoutines(userId: string): Promise<RoutineSummary[]> {
  const { data, error } = await supabase
    .from('workouts')
    .select('id, title, exercises:workout_exercises(sort_order, exercise:exercises(id, name, es:metadata->i18n->es->>name, en:metadata->i18n->en->>name))')
    .eq('client_id', userId)
    .eq('format', 'gym')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data as unknown as { id: string; title: string; exercises: NameRow[] }[]).map((row) => ({
    id: row.id,
    title: row.title,
    exercises: [...row.exercises]
      .sort((a, b) => a.sort_order - b.sort_order)
      .flatMap(({ exercise }) => (exercise ? [{ id: exercise.id, es: exercise.es || exercise.name, en: exercise.en || exercise.name }] : [])),
  }));
}

export interface RoutineDraft {
  title: string;
  exercises: WorkoutSessionExercise[];
}

/** Una rutina lista para editar: en cada serie, el peso y las reps que se buscan. */
export async function fetchRoutine(id: string): Promise<RoutineDraft | null> {
  const [workout, list] = await Promise.all([
    supabase.from('workouts').select('title').eq('id', id).single(),
    supabase.from('workout_exercises').select('*, exercise:exercises(*)').eq('workout_id', id).order('sort_order')
      .overrideTypes<(WorkoutExerciseRow & { exercise: ExerciseRow | null })[], { merge: false }>(),
  ]);
  if (workout.error || list.error) return null;
  const { language } = useI18nStore.getState();
  return {
    title: workout.data.title,
    exercises: list.data.flatMap((row) => {
      const exercise = row.exercise;
      if (!exercise) return [];
      return [{
        workoutExerciseId: row.id,
        exerciseId: exercise.id,
        exerciseName: localizedExercise(exercise, language).name ?? exercise.name,
        imageUrl: exercise.image_url,
        bodyPart: exercise.body_part,
        targetMuscles: exercise.target_muscles,
        secondaryMuscles: exercise.secondary_muscles,
        targetSets: row.sets,
        targetReps: row.reps,
        targetWeightKg: row.weight_kg,
        restSeconds: row.rest_seconds,
        supersetGroup: row.superset_group,
        previousLabel: null,
        previousSets: [],
        notes: row.notes ?? '',
        sets: createDefaultSets(row.id, row.sets, row.weight_kg, row.reps, row.sets_detail).map((set, i) => ({
          ...set,
          weightKg: row.sets_detail?.[i] ? row.sets_detail[i].kg : row.weight_kg,
          reps: parseRepsNumber(row.sets_detail?.[i] ? row.sets_detail[i].reps : row.reps),
        })),
      }];
    }),
  };
}

/** Crea (id null) o reemplaza la rutina entera. `limit` = la versión gratis no admite otra. */
export async function saveRoutine(id: string | null, title: string, exercises: WorkoutSessionExercise[]): Promise<'saved' | 'limit' | 'failed'> {
  const { error } = await supabase.rpc('save_my_routine', { p_id: id, p_title: title.trim(), p_exercises: routineRows(exercises) });
  return !error ? 'saved' : error.message.includes('routine_limit') ? 'limit' : 'failed';
}

export async function deleteRoutine(id: string): Promise<boolean> {
  const { error } = await supabase.from('workouts').delete().eq('id', id);
  return !error;
}
