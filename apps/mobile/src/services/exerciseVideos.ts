import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { EXERCISE_VIDEO_BUCKET, exerciseVideo } from '@reset-fitness/shared';
import { signedUrl } from './storage';

const downloads = new Map<string, Promise<string | null>>();
const PARALLEL = 2;

/** El video del entrenador guardado en el teléfono: se baja una sola vez y después anda sin señal. */
export async function exerciseVideoUri(path: string): Promise<string | null> {
  if (Platform.OS === 'web') return signedUrl(EXERCISE_VIDEO_BUCKET, path);
  const name = `exercise-video-${path.split('/').pop()}`;
  const file = new File(Paths.cache, name);
  if (file.exists) return file.uri;
  let download = downloads.get(name);
  if (!download) {
    download = (async () => {
      const url = await signedUrl(EXERCISE_VIDEO_BUCKET, path);
      if (!url) return null;
      try {
        // Con otro nombre hasta terminar: uno cortado no cuenta.
        const part = await File.downloadFileAsync(url, new File(Paths.cache, `${name}.part`), { idempotent: true });
        await part.move(file, { overwrite: true });
        return new File(Paths.cache, name).uri;
      } catch {
        // No se pudo guardar: se ve directo de la red, y la próxima vez se intenta de nuevo.
        return url;
      }
    })().finally(() => downloads.delete(name));
    downloads.set(name, download);
  }
  return download;
}

/** Baja los videos de una rutina antes de que hagan falta, de a pocos y en orden. */
export async function preloadExerciseVideos(videoUrls: (string | null | undefined)[]): Promise<void> {
  if (Platform.OS === 'web') return;
  const queue = [...new Set(videoUrls)].flatMap((url) => {
    const video = exerciseVideo(url);
    return video?.kind === 'file' ? [video.path] : [];
  });
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    for (let path = queue.shift(); path; path = queue.shift()) await exerciseVideoUri(path);
  }));
}
