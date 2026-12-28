import type { WorkoutExerciseRow, WorkoutRow } from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';

type SourceDay = {
  day_type: WorkoutRow['workout_type'];
  workout: (WorkoutRow & { exercises: WorkoutExerciseRow[] }) | null;
};

/** Copia una rutina completa (series, notas, superseries, circuitos, pasos de
 * cardio) a un workout nuevo del coach. Devuelve su id, o null si falló. */
export async function copyWorkout(day: SourceDay, trainerId: string, title: string): Promise<string | null> {
  const src = day.workout;
  const { data, error } = await supabase
    .from('workouts')
    .insert({
      trainer_id: trainerId,
      title,
      workout_type: src?.workout_type ?? day.day_type,
      blocks: src?.blocks ?? 1,
      format: src?.format ?? 'gym',
      duration_min: src?.duration_min ?? null,
      calories_est: src?.calories_est ?? null,
      notes: src?.notes ?? null,
      // Solo si hay plan: así copiar una rutina de gimnasio no depende de la columna nueva.
      ...(src?.cardio_plan ? { cardio_plan: src.cardio_plan } : {}),
    })
    .select('id')
    .single();
  if (error || !data) return null;
  const workoutId = (data as { id: string }).id;

  if (src && src.exercises.length > 0) {
    const { error: exError } = await supabase.from('workout_exercises').insert(
      src.exercises.map((we) => ({
        workout_id: workoutId,
        exercise_id: we.exercise_id,
        sort_order: we.sort_order,
        sets: we.sets,
        reps: we.reps,
        weight_kg: we.weight_kg,
        tempo: we.tempo,
        rest_seconds: we.rest_seconds,
        sets_detail: we.sets_detail,
        notes: we.notes,
        superset_group: we.superset_group,
        kind: we.kind,
        duration_seconds: we.duration_seconds,
        circuit_group: we.circuit_group,
        circuit_rounds: we.circuit_rounds,
      })),
    );
    if (exError) {
      await supabase.from('workouts').delete().eq('id', workoutId);
      return null;
    }
  }
  return workoutId;
}
