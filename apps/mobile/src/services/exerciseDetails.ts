import { getExercise3dModel, type Exercise3dSex } from '@reset-fitness/shared';
import { supabase } from '../lib/supabase';
import type { ExerciseRow } from '../types/database';
import { preload3d } from './exercise3dFiles';

export type ExerciseInfo = Pick<
  ExerciseRow,
  'id' | 'name' | 'image_url' | 'video_url' | 'external_source' | 'target_muscles' | 'secondary_muscles' | 'equipment' | 'instructions' | 'body_part' | 'metadata'
>;

const known = new Map<string, ExerciseInfo>();

export const knownExercise = (id: string): ExerciseInfo | null => known.get(id) ?? null;

export async function fetchExercises(ids: string[]): Promise<void> {
  const missing = [...new Set(ids)].filter((id) => !known.has(id));
  if (missing.length === 0) return;
  const { data } = await supabase
    .from('exercises')
    .select('id, name, image_url, video_url, external_source, target_muscles, secondary_muscles, equipment, instructions, body_part, metadata')
    .in('id', missing);
  for (const row of (data ?? []) as ExerciseInfo[]) known.set(row.id, row);
}

/** Ficha y modelo 3D de los ejercicios de un entrenamiento, listos antes de abrirlos. */
export async function preloadExercises(ids: string[], sex: Exercise3dSex): Promise<void> {
  await fetchExercises(ids);
  await preload3d(ids.flatMap((id) => getExercise3dModel(known.get(id)?.metadata) ?? []), sex);
}
