import { useEffect, useState } from 'react';
import { EXERCISE_COVER_BUCKET, EXERCISE_VIDEO_BUCKET, exerciseVideo } from '@reset-fitness/shared';
import { supabase } from '@/lib/supabase';
import type { CompressedVideo } from '@/lib/videoCompressor';

/** Lo que incluye el plan gratis de Supabase, donde están guardados los archivos. */
export const STORAGE_LIMIT_BYTES = 1024 ** 3;
const YEAR = '31536000';

/** Nombre nuevo en cada subida: el celular guarda los videos y así nunca muestra el anterior. */
export async function uploadExerciseVideo(trainerId: string, { video, cover }: CompressedVideo): Promise<{ video_url: string; image_url: string | null }> {
  const id = crypto.randomUUID();
  const path = `${trainerId}/${id}.mp4`;
  const { error } = await supabase.storage.from(EXERCISE_VIDEO_BUCKET).upload(path, video, { contentType: 'video/mp4', cacheControl: YEAR });
  if (error) throw error;
  if (!cover) return { video_url: path, image_url: null };
  const coverPath = `${trainerId}/${id}.webp`;
  const uploaded = await supabase.storage.from(EXERCISE_COVER_BUCKET).upload(coverPath, cover, { contentType: 'image/webp', cacheControl: YEAR });
  // Sin portada el video igual sirve.
  if (uploaded.error) return { video_url: path, image_url: null };
  return { video_url: path, image_url: supabase.storage.from(EXERCISE_COVER_BUCKET).getPublicUrl(coverPath).data.publicUrl };
}

/** Borra los archivos propios de un ejercicio que ya no los usa. Los enlaces de afuera no se tocan. */
export async function removeExerciseFiles(files: { video_url: string | null; image_url: string | null }): Promise<void> {
  const video = exerciseVideo(files.video_url);
  if (video?.kind === 'file') await supabase.storage.from(EXERCISE_VIDEO_BUCKET).remove([video.path]);
  const cover = files.image_url?.split(`/public/${EXERCISE_COVER_BUCKET}/`)[1];
  if (cover) await supabase.storage.from(EXERCISE_COVER_BUCKET).remove([decodeURIComponent(cover.split('?')[0]!)]);
}

/** Dirección temporal para ver un video subido. `null` mientras se pide. */
export function useExerciseVideoUrl(path: string | null): { url: string | null; failed: boolean } {
  const [state, setState] = useState<{ path: string | null; url: string | null; failed: boolean }>({ path: null, url: null, failed: false });
  useEffect(() => {
    if (!path) return;
    let active = true;
    void supabase.storage.from(EXERCISE_VIDEO_BUCKET).createSignedUrl(path, 3600)
      .then(({ data }) => { if (active) setState({ path, url: data?.signedUrl ?? null, failed: !data }); });
    return () => { active = false; };
  }, [path]);
  return state.path === path ? state : { url: null, failed: false };
}
