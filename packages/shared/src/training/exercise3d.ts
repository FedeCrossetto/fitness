import type { Language } from '../i18n';
import type { BodyZoneId, WorkedZoneEntry } from './bodyZones';

/** Versión de TalktoFit subida a Storage (ver apps/mobile/scripts/seed-talktofit.mjs). */
export const EXERCISE_3D_VERSION = 'v2.2.4';

export type Exercise3dSex = 'male' | 'female';

interface Exercise3dMistake {
  id: string;
  region: string;
  es: string;
  en: string;
}

/** `exercises.metadata.model3d` — presente solo si el ejercicio tiene modelo 3D. */
export interface Exercise3dModel {
  source: 'talktofit';
  version: string;
  id: string;
  /** Intensidad de cada músculo (0–1), en el orden de los grupos del clip. */
  shares: number[];
  mistakes: Exercise3dMistake[];
}

/** Lo que recibe el visor (scripts/exercise-3d-embed/main.ts). */
export interface Exercise3dConfig {
  /** false: solo el modelo, sin botones ni errores comunes. */
  controls?: boolean;
  data: string;
  id: string;
  sex: Exercise3dSex;
  shares: number[];
  /** Mapa de zonas trabajadas: intensidad (0–1) por zona, sobre el cuerpo quieto. */
  zones?: Partial<Record<BodyZoneId, number>>;
  mistakes: { id: string; region: string; label: string }[];
  theme: { text: string; muted: string; surface: string; accent: string; onAccent: string };
  labels: { play: string; pause: string; speed: string; whole: string; mistakes: string; technique: string; good: string; wrong: string };
}

export function getExercise3dModel(metadata: unknown): Exercise3dModel | null {
  const model = (metadata as { model3d?: Partial<Exercise3dModel> } | null | undefined)?.model3d;
  if (!model || typeof model.id !== 'string' || !/^[a-z0-9-]+$/.test(model.id)) return null;
  return {
    source: 'talktofit',
    version: model.version ?? EXERCISE_3D_VERSION,
    id: model.id,
    shares: Array.isArray(model.shares) ? model.shares : [],
    mistakes: Array.isArray(model.mistakes) ? model.mistakes : [],
  };
}

const LABELS: Record<Language, Exercise3dConfig['labels']> = {
  es: { play: 'Reproducir', pause: 'Pausar', speed: 'Velocidad', whole: 'Ver cuerpo entero', mistakes: 'Errores comunes', technique: 'Técnica correcta', good: 'Correcto', wrong: 'Error' },
  en: { play: 'Play', pause: 'Pause', speed: 'Speed', whole: 'Show whole body', mistakes: 'Common mistakes', technique: 'Correct technique', good: 'Correct', wrong: 'Mistake' },
};

/** Carpeta pública de una versión de los modelos. */
export function exercise3dDataUrl(supabaseUrl: string, version: string = EXERCISE_3D_VERSION): string {
  return `${supabaseUrl}/storage/v1/object/public/exercise-media/talktofit/${version}`;
}

/** Archivos que usa un clip además de la piel: el cuerpo y el equipamiento, según su encabezado (JSON desde el byte 8). */
export function clip3dAssets(clip: Uint8Array): string[] {
  const start = new DataView(clip.buffer, clip.byteOffset, clip.byteLength).getUint32(4, true);
  let json = '';
  for (let i = 8; i < start; i += 1) json += String.fromCharCode(clip[i]!);
  const header = JSON.parse(json) as { rig: string; prop?: string; stationary?: string; pieces?: [string, ...number[]][]; rigid?: string[] };
  const equipment = [header.prop, header.stationary, ...(header.pieces ?? []).map(([name]) => name), ...(header.rigid ?? [])];
  return [`rigs/${header.rig}`, ...new Set(equipment.flatMap((name) => (name ? [`equipment/${name}`] : [])))]
    .flatMap((path) => [`${path}.json`, `${path}.bin`]);
}

export function buildExercise3dConfig(
  model: Exercise3dModel,
  options: { controls?: boolean; supabaseUrl: string; sex: Exercise3dSex; language: Language; theme: Exercise3dConfig['theme'] },
): Exercise3dConfig {
  return {
    data: exercise3dDataUrl(options.supabaseUrl, model.version),
    id: model.id,
    sex: options.sex,
    shares: model.shares,
    mistakes: model.mistakes.map((mistake) => ({ id: mistake.id, region: mistake.region, label: mistake[options.language] })),
    controls: options.controls ?? true,
    theme: options.theme,
    labels: LABELS[options.language],
  };
}

/** Intensidad (0–1) de cada zona: la más trabajada va a pleno. */
export function zoneIntensities(zones: WorkedZoneEntry[]): Partial<Record<BodyZoneId, number>> {
  const most = Math.max(1, ...zones.map((zone) => zone.completedSets));
  return Object.fromEntries(zones.map((zone) => [zone.id, 0.5 + 0.5 * (zone.completedSets / most)]));
}

/** El cuerpo de los ejercicios, de pie y sin equipamiento, con las zonas trabajadas pintadas. */
export function buildZones3dConfig(
  zones: WorkedZoneEntry[],
  options: { supabaseUrl: string; sex: Exercise3dSex; language: Language; theme: Exercise3dConfig['theme'] },
): Exercise3dConfig {
  const model: Exercise3dModel = { source: 'talktofit', version: EXERCISE_3D_VERSION, id: 'bodyweight-squat', shares: [], mistakes: [] };
  return { ...buildExercise3dConfig(model, { ...options, controls: false }), zones: zoneIntensities(zones) };
}
