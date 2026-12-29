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

/** Últimas veces que hizo el ejercicio, de la más nueva a la más vieja. null = falló. */
export async function fetchExerciseHistory(userId: string, exerciseId: string): Promise<ExerciseHistoryEntry[] | null> {
  const { data, error } = await supabase
    .from('workout_logs')
    .select('id, date, workout_name, session_detail')
    .eq('user_id', userId)
    .contains('session_detail', { exercises: [{ exerciseId }] })
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(40);
  if (error) return null;
  return data.flatMap((log) => {
    const exercise = log.session_detail?.exercises.find((item) => item.exerciseId === exerciseId && item.sets.some((set) => set.completed));
    return exercise ? [{ logId: log.id, date: log.date, workoutName: log.workout_name, exercise }] : [];
  });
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
