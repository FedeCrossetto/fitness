import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { clip3dAssets, exercise3dDataUrl, type Exercise3dConfig, type Exercise3dModel, type Exercise3dSex } from '@reset-fitness/shared';

type Clip = Pick<Exercise3dConfig, 'data' | 'id' | 'sex'>;

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
/** Los cuerpos que usan casi todos los ejercicios. */
const COMMON_RIGS = ['body-grip', 'body-palm'];
const downloads = new Map<string, Promise<File>>();

/** El archivo en el teléfono; si no está, lo baja. Con otro nombre hasta terminar: uno cortado no cuenta. */
function local(data: string, path: string): Promise<File> {
  const name = `exercise3d-${data.split('/').pop()}-${path.replace('/', '-')}`;
  const file = new File(Paths.cache, name);
  if (file.exists) return Promise.resolve(file);
  let download = downloads.get(name);
  if (!download) {
    download = File.downloadFileAsync(`${data}/${path}`, new File(Paths.cache, `${name}.part`), { idempotent: true })
      .then(async (part) => {
        await part.move(file, { overwrite: true });
        return new File(Paths.cache, name);
      })
      .finally(() => downloads.delete(name));
    downloads.set(name, download);
  }
  return download;
}

/** Todo lo que necesita un ejercicio: el movimiento dice qué cuerpo y qué equipamiento usa. */
async function gather({ data, id, sex }: Clip): Promise<[path: string, file: File][]> {
  const get = async (path: string): Promise<[string, File]> => [path, await local(data, path)];
  const [clip, skin] = await Promise.all([get(`clips/${id}-${sex}.bin`), get(`skins/${sex}.jpg`)]);
  const assets = clip3dAssets(await clip[1].bytes());
  return [clip, skin, ...(await Promise.all(assets.map(get)))];
}

/** Los archivos en base64 para dárselos al visor. Vacío si algo falla: los pide él por la red. */
export async function exercise3dFiles(clip: Clip): Promise<Record<string, string>> {
  if (Platform.OS === 'web') return {};
  try {
    const files = await gather(clip);
    return Object.fromEntries(await Promise.all(files.map(async ([path, file]) => [path, await file.base64()] as const)));
  } catch {
    return {};
  }
}

/** Deja listos los ejercicios de un entrenamiento, de a uno para no competir con el que se está mirando. */
export async function preload3d(models: Exercise3dModel[], sex: Exercise3dSex): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    for (const model of models) await gather({ data: exercise3dDataUrl(SUPABASE_URL, model.version), id: model.id, sex });
  } catch {
    // Sin señal: se bajan al abrir cada uno.
  }
}

/** Lo que comparten los ejercicios de la biblioteca. */
export async function preload3dBody(sex: Exercise3dSex): Promise<void> {
  if (Platform.OS === 'web') return;
  const paths = [`skins/${sex}.jpg`, ...COMMON_RIGS.flatMap((rig) => [`rigs/${rig}-${sex}.json`, `rigs/${rig}-${sex}.bin`])];
  await Promise.all(paths.map((path) => local(exercise3dDataUrl(SUPABASE_URL), path))).catch(() => undefined);
}
