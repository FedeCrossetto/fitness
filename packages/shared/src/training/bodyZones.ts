import type { WorkoutSessionDetail, WorkoutSessionExercise } from './workoutSession';

/**
 * Zonas musculares canónicas de la app. Los nombres coinciden con los archivos PNG
 * en apps/mobile/assets/body/zones/{male|female}/{id}.png
 */
export type BodyZoneId =
  | 'trapecios'
  | 'deltoides'
  | 'pecho'
  | 'dorsales'
  | 'biceps'
  | 'triceps'
  | 'antebrazos'
  | 'abdominales'
  | 'oblicuos'
  | 'lumbar'
  | 'cuadriceps'
  | 'isquiotibiales'
  | 'gluteos'
  | 'gemelos';

export const BODY_ZONE_IDS: BodyZoneId[] = [
  'trapecios',
  'deltoides',
  'pecho',
  'dorsales',
  'biceps',
  'triceps',
  'antebrazos',
  'abdominales',
  'oblicuos',
  'lumbar',
  'cuadriceps',
  'isquiotibiales',
  'gluteos',
  'gemelos',
];

export type WorkedZoneEntry = {
  id: BodyZoneId;
  /** Series completadas que contribuyeron a esta zona. */
  completedSets: number;
};

type MuscleInput = Pick<WorkoutSessionExercise, 'bodyPart' | 'targetMuscles'>;

/** Mapea nombres de catálogo (wger / ExerciseDB, EN o ES) → zona visual. */
export function muscleLabelToBodyZone(label: string): BodyZoneId | null {
  const h = label.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

  if (/trapez|trapecio/.test(h)) return 'trapecios';
  if (/deltoid|deltoide|shoulder|hombro|\bdelt/.test(h)) return 'deltoides';
  if (/pectoral|pecho|chest/.test(h)) return 'pecho';
  if (/lat|dorsal|espalda|back|romboide/.test(h)) return 'dorsales';
  if (/bicep|bícep/.test(h)) return 'biceps';
  if (/tricep|trícep/.test(h)) return 'triceps';
  if (/forearm|antebrazo/.test(h)) return 'antebrazos';
  if (/oblicu|oblique/.test(h)) return 'oblicuos';
  if (/abs|abdominal|rectus|core|waist/.test(h)) return 'abdominales';
  if (/spine|lumbar|erector|lower back/.test(h)) return 'lumbar';
  if (/quad|cuadricep|cuádricep|thigh|upper leg/.test(h)) return 'cuadriceps';
  if (/hamstring|isquio/.test(h)) return 'isquiotibiales';
  if (/glute|glúteo|abduct/.test(h)) return 'gluteos';
  if (/calf|gemelo|soleus|lower leg/.test(h)) return 'gemelos';

  return null;
}

export function bodyPartToBodyZone(bodyPart: string | null | undefined): BodyZoneId | null {
  if (!bodyPart) return null;
  const h = bodyPart.toLowerCase();

  if (/pecho|chest/.test(h)) return 'pecho';
  if (/espalda|back/.test(h)) return 'dorsales';
  if (/hombro|shoulder/.test(h)) return 'deltoides';
  if (/brazo|arm|upper arm/.test(h)) return 'biceps';
  if (/pierna|leg|upper leg/.test(h)) return 'cuadriceps';
  if (/core|abdominal|abs|waist/.test(h)) return 'abdominales';
  if (/lower leg|gemelo|calf/.test(h)) return 'gemelos';

  return muscleLabelToBodyZone(bodyPart);
}

/** Los grupos grandes, para los ejercicios de cuerpo completo (burpee, cargada, thruster…). */
const FULL_BODY: BodyZoneId[] = ['cuadriceps', 'gluteos', 'pecho', 'dorsales', 'deltoides', 'abdominales'];

export function zonesFromExercise(exercise: MuscleInput): BodyZoneId[] {
  const zones = new Set<BodyZoneId>();

  for (const muscle of exercise.targetMuscles ?? []) {
    const zone = muscleLabelToBodyZone(muscle);
    if (zone) zones.add(zone);
    else if (/cuerpo completo|full ?body/i.test(muscle)) FULL_BODY.forEach((id) => zones.add(id));
  }

  if (zones.size === 0) {
    const fallback = bodyPartToBodyZone(exercise.bodyPart);
    if (fallback) zones.add(fallback);
  }

  return [...zones];
}

/** Series por zona según cuántas se hicieron de cada ejercicio, de la más trabajada a la menos. */
export function zonesFromSetCounts(exercises: (MuscleInput & { sets: number })[]): WorkedZoneEntry[] {
  const totals = new Map<BodyZoneId, number>();
  for (const exercise of exercises) {
    if (exercise.sets <= 0) continue;
    for (const zone of zonesFromExercise(exercise)) totals.set(zone, (totals.get(zone) ?? 0) + exercise.sets);
  }
  return [...totals]
    .map(([id, completedSets]) => ({ id, completedSets }))
    .sort((a, b) => b.completedSets - a.completedSets || a.id.localeCompare(b.id));
}

export function collectWorkedZones(detail: WorkoutSessionDetail | null | undefined): WorkedZoneEntry[] {
  return zonesFromSetCounts((detail?.exercises ?? []).map((exercise) => ({
    bodyPart: exercise.bodyPart,
    targetMuscles: exercise.targetMuscles,
    sets: exercise.sets.filter((set) => set.completed).length,
  })));
}

/** Lo entrenado en un período, como lo devuelve my_training_stats. */
export interface TrainingStats {
  workouts: number;
  seconds: number;
  volume_kg: number;
  /** De la más a la menos entrenada. */
  exercises: (MuscleInput & { id: string; name: string; image_url: string | null; sets: number; workouts: number })[];
}
