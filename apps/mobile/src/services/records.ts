import type { PersonalRecord, WorkoutSessionExercise } from '@reset-fitness/shared';
import { supabase } from '../lib/supabase';
import type { PersonalRecordRow } from '../types/database';

/** Mejor marca de cada ejercicio (entrenamientos + cargados a mano). null = falló. */
export async function fetchPersonalRecords(userId: string, exerciseIds?: string[]): Promise<PersonalRecord[] | null> {
  if (exerciseIds && exerciseIds.length === 0) return [];
  let request = supabase.rpc('get_personal_records', { p_user_id: userId });
  if (exerciseIds) request = request.in('exercise_id', exerciseIds);
  const { data, error } = await request;
  return error ? null : data;
}

export interface ExerciseHistoryEntry {
  logId: string;
  date: string;
  workoutName: string;
  exercise: WorkoutSessionExercise;
}

/** Las veces que hizo el ejercicio, de la más nueva a la más vieja. null = falló. */
export async function fetchExerciseHistory(exerciseId: string): Promise<ExerciseHistoryEntry[] | null> {
  const { data, error } = await supabase.rpc('my_exercise_history', { p_exercise: exerciseId });
  return error ? null : data.map((row) => ({ logId: row.log_id, date: row.date, workoutName: row.workout_name, exercise: row.exercise }));
}

export async function fetchManualRecords(userId: string, exerciseId: string): Promise<PersonalRecordRow[] | null> {
  const { data, error } = await supabase
    .from('personal_records')
    .select('*')
    .eq('user_id', userId)
    .eq('exercise_id', exerciseId)
    .order('achieved_on', { ascending: false });
  return error ? null : data;
}

export async function addManualRecord(
  record: Pick<PersonalRecordRow, 'user_id' | 'exercise_id' | 'weight_kg' | 'reps' | 'achieved_on'>,
): Promise<boolean> {
  const { error } = await supabase.from('personal_records').insert(record);
  return !error;
}

export async function deleteManualRecord(id: string): Promise<boolean> {
  const { error } = await supabase.from('personal_records').delete().eq('id', id);
  return !error;
}
