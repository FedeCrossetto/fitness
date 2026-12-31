import { getExercise3dModel, type Exercise3dSex } from '@reset-fitness/shared';
import { readCache, writeCache } from '../lib/cache';
import { supabase } from '../lib/supabase';
import type { ExerciseRow } from '../types/database';
import { preload3d } from './exercise3dFiles';
import { preloadExerciseCovers } from './exerciseCovers';
import { preloadExerciseVideos } from './exerciseVideos';

export type ExerciseInfo = Pick<
  ExerciseRow,
  'id' | 'name' | 'image_url' | 'video_url' | 'external_source' | 'target_muscles' | 'secondary_muscles' | 'equipment' | 'instructions' | 'body_part' | 'metadata'
>;

const known = new Map<string, ExerciseInfo>();
const cacheKey = (id: string): string => `exercise:${id}`;

export const knownExercise = (id: string): ExerciseInfo | null => known.get(id) ?? null;

async function download(ids: string[]): Promise<void> {
  const { data } = await supabase
    .from('exercises')
    .select('id, name, image_url, video_url, external_source, target_muscles, secondary_muscles, equipment, instructions, body_part, metadata')
    .in('id', ids);
  for (const row of (data ?? []) as ExerciseInfo[]) {
    known.set(row.id, row);
    void writeCache(cacheKey(row.id), row);
  }
}

/** Las fichas quedan guardadas en el teléfono: la segunda vez se ven al instante y se actualizan por atrás. */
export async function fetchExercises(ids: string[]): Promise<void> {
  const missing = [...new Set(ids)].filter((id) => !known.has(id));
  if (missing.length === 0) return;
  const saved = (await Promise.all(missing.map((id) => readCache<ExerciseInfo>(cacheKey(id))))).filter((row) => row !== null);
  for (const row of saved) if (!known.has(row.id)) known.set(row.id, row);
  if (saved.length > 0) void download(saved.map((row) => row.id));
  const rest = missing.filter((id) => !known.has(id));
  if (rest.length > 0) await download(rest);
}

/** Ficha, portada, video y modelo 3D de varios ejercicios, listos antes de abrirlos. */
export async function preloadExercises(ids: string[], sex: Exercise3dSex, wanted?: () => boolean): Promise<void> {
  await fetchExercises(ids);
  // Primero las portadas: si no, compiten con los videos, que pesan cuarenta veces más.
  await preloadExerciseCovers(ids.map((id) => known.get(id)?.image_url));
  void preloadExerciseVideos(ids.map((id) => known.get(id)?.video_url));
  await preload3d(ids.flatMap((id) => getExercise3dModel(known.get(id)?.metadata) ?? []), sex, wanted);
}
