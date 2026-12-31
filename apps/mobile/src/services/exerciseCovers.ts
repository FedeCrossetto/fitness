import { Image } from 'expo-image';
import { exerciseImage } from '../lib/exerciseImage';

/** Las que ya están en el teléfono o bajando. */
const known = new Set<string>();

/** Portadas livianas: las de los videos y las miniaturas 3D que no vienen con la app. */
const isCover = (url: string): boolean => url.endsWith('.webp') && typeof exerciseImage(url) !== 'number';

/**
 * Guarda las portadas en el teléfono antes de que hagan falta: son chicas (unos 20 KB) y así la
 * lista de ejercicios aparece completa. Las que fallan se vuelven a pedir la próxima vez.
 */
export async function preloadExerciseCovers(urls: (string | null | undefined)[]): Promise<void> {
  const queue = [...new Set(urls)].filter((url): url is string => !!url && isCover(url) && !known.has(url));
  queue.forEach((url) => known.add(url));
  const next = async (): Promise<void> => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      if (!(await Image.prefetch(url, 'disk').catch(() => false))) known.delete(url);
    }
  };
  await Promise.all(Array.from({ length: 6 }, next));
}
