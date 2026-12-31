/** Dónde está el video de un ejercicio: un archivo que subió el entrenador (bucket privado), YouTube u otro enlace. */
export type ExerciseVideo =
  | { kind: 'file'; path: string }
  | { kind: 'youtube'; id: string; url: string }
  | { kind: 'link'; url: string };

export const EXERCISE_VIDEO_BUCKET = 'exercise-videos';
export const EXERCISE_COVER_BUCKET = 'exercise-covers';

const YOUTUBE = /^https?:\/\/(?:www\.|m\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/i;

export function exerciseVideo(value: string | null | undefined): ExerciseVideo | null {
  const text = value?.trim();
  if (!text) return null;
  const id = YOUTUBE.exec(text)?.[1];
  if (id) return { kind: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}` };
  if (/^https?:\/\//i.test(text)) return { kind: 'link', url: text };
  // Rutas propias: <entrenador>/<archivo>.mp4. Cualquier otra cosa no es un video.
  return /^[\w-]+\/[\w-]+\.mp4$/i.test(text) ? { kind: 'file', path: text } : null;
}

export const youtubeThumbnail = (id: string): string => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
