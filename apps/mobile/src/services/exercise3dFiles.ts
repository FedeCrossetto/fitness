import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
import { clip3dAssets, exercise3dDataUrl, type Exercise3dConfig, type Exercise3dModel, type Exercise3dSex } from '@reset-fitness/shared';
import { BUNDLED_3D_VERSION, FILES, HEADERS, NEEDS } from '../generated/exercise3dAssets';

type Clip = Pick<Exercise3dConfig, 'data' | 'id' | 'sex'>;

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const downloads = new Map<string, Promise<File>>();

/** El archivo en el teléfono: el que trae la app, el ya guardado o, si no está, lo baja. */
async function local(data: string, path: string): Promise<File> {
  const version = data.split('/').pop();
  const bundled = version === BUNDLED_3D_VERSION ? FILES[path] : undefined;
  if (bundled) {
    const asset = await Asset.fromModule(bundled()).downloadAsync();
    if (asset.localUri) return new File(asset.localUri);
  }
  const name = `exercise3d-${version}-${path.replace('/', '-')}`;
  const file = new File(Paths.cache, name);
  if (file.exists) return file;
  let download = downloads.get(name);
  if (!download) {
    // Con otro nombre hasta terminar: uno cortado no cuenta.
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

/** El contenido en base64 de cada archivo que necesita un ejercicio. */
type Files = Map<string, () => Promise<string>>;

async function gather({ data, id, sex }: Clip): Promise<Files> {
  const files: Files = new Map();
  const get = async (path: string): Promise<File | null> => {
    const header = data.endsWith(`/${BUNDLED_3D_VERSION}`) ? HEADERS[path] : undefined;
    if (header) {
      files.set(path, () => Promise.resolve(btoa(header)));
      return null;
    }
    const file = await local(data, path);
    files.set(path, () => file.base64());
    return file;
  };
  const both = (name: string): Promise<unknown> => Promise.all([get(`${name}.json`), get(`${name}.bin`)]);
  // Si ya se sabe qué cuerpo y qué equipamiento usa, se piden a la par del movimiento.
  const [rig, ...equipment] = data.endsWith(`/${BUNDLED_3D_VERSION}`) ? NEEDS[id]?.split(' ') ?? [] : [];
  const [clip] = await Promise.all([
    get(`clips/${id}-${sex}.bin`),
    get(`skins/${sex}.jpg`),
    rig ? both(`rigs/${rig}-${sex}`) : null,
    ...equipment.map((name) => both(`equipment/${name}`)),
  ]);
  if (clip) await Promise.all(clip3dAssets(await clip.bytes()).filter((path) => !files.has(path)).map(get));
  return files;
}

/** Los archivos en base64 para dárselos al visor. Vacío si algo falla: los pide él por la red. */
export async function exercise3dFiles(clip: Clip): Promise<Record<string, string>> {
  if (Platform.OS === 'web') return {};
  try {
    return Object.fromEntries(await Promise.all([...await gather(clip)].map(async ([path, read]) => [path, await read()] as const)));
  } catch (error) {
    if (__DEV__) console.warn('[exercise3d]', error);
    return {};
  }
}

const AT_ONCE = 3;

/** Deja listos varios ejercicios. `wanted` corta cuando ya no hacen falta (se siguió de largo en la lista). */
export async function preload3d(models: Exercise3dModel[], sex: Exercise3dSex, wanted: () => boolean = () => true): Promise<void> {
  if (Platform.OS === 'web') return;
  const queue = [...models];
  const next = async (): Promise<void> => {
    for (let model = queue.shift(); model && wanted(); model = queue.shift()) {
      await gather({ data: exercise3dDataUrl(SUPABASE_URL, model.version), id: model.id, sex });
    }
  };
  // Sin señal: se bajan al abrir cada uno.
  await Promise.all(Array.from({ length: AT_ONCE }, next)).catch(() => undefined);
}
