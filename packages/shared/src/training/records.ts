import type { WorkoutSessionExercise, WorkoutSessionPreviousSet, WorkoutSessionSet } from './workoutSession';

/** Más peso, mejor 1RM estimado o mejor serie (kg × reps). En orden de importancia. */
export const RECORD_KINDS = ['weight', 'oneRm', 'volume'] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

export type RecordMarks = Record<RecordKind, number>;

/** Fila de `get_personal_records`: la mejor marca de un ejercicio. */
export interface PersonalRecord {
  exercise_id: string;
  name: string;
  name_es: string | null;
  name_en: string | null;
  image_url: string | null;
  weight_kg: number;
  weight_reps: number;
  weight_on: string;
  one_rm: number;
  one_rm_weight_kg: number;
  one_rm_reps: number;
  one_rm_on: string;
  volume_kg: number;
  volume_weight_kg: number;
  volume_reps: number;
  volume_on: string;
}

export const RECORD_LABELS: Record<RecordKind, { es: string; en: string }> = {
  weight: { es: 'Peso máximo', en: 'Heaviest weight' },
  oneRm: { es: 'Mejor 1RM estimado', en: 'Best estimated 1RM' },
  volume: { es: 'Mejor serie', en: 'Best set' },
};

/** 1RM estimado (fórmula de Epley). Igual que en la función SQL. */
export function estimateOneRm(weightKg: number, reps: number): number {
  return reps <= 1 ? weightKg : Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export function setMarks(weightKg: number, reps: number): RecordMarks {
  return { weight: weightKg, oneRm: estimateOneRm(weightKg, reps), volume: weightKg * reps };
}

export function recordToMarks(record: Pick<PersonalRecord, 'weight_kg' | 'one_rm' | 'volume_kg'>): RecordMarks {
  return { weight: record.weight_kg, oneRm: record.one_rm, volume: record.volume_kg };
}

/** Marca base cuando no se pudieron traer los récords (sin conexión). */
function marksFromPrevious(sets: WorkoutSessionPreviousSet[]): RecordMarks | null {
  const marks = sets.filter((s) => s.type !== 'warmup' && s.weightKg > 0 && s.reps > 0).map((s) => setMarks(s.weightKg, s.reps));
  if (marks.length === 0) return null;
  return { weight: Math.max(...marks.map((m) => m.weight)), oneRm: Math.max(...marks.map((m) => m.oneRm)), volume: Math.max(...marks.map((m) => m.volume)) };
}

/** Serie que cuenta para récords y volumen: hecha, con peso y reps, y que no es calentamiento. */
export function isWorkingSet(set: WorkoutSessionSet): set is WorkoutSessionSet & { weightKg: number; reps: number } {
  return set.completed && set.type !== 'warmup' && set.weightKg != null && set.weightKg > 0 && set.reps != null && set.reps > 0;
}

/**
 * Récords que se batieron en esta sesión: id de la serie → cuáles. De cada tipo
 * gana una sola serie, la mejor. La primera vez que se hace un ejercicio no hay
 * contra qué comparar, así que no cuenta como récord.
 */
export function sessionRecords(exercise: Pick<WorkoutSessionExercise, 'sets' | 'previousSets' | 'bestMarks'>): Map<string, RecordKind[]> {
  const result = new Map<string, RecordKind[]>();
  const base = exercise.bestMarks ?? marksFromPrevious(exercise.previousSets ?? []);
  if (!base) return result;
  const sets = exercise.sets.filter(isWorkingSet);
  for (const kind of RECORD_KINDS) {
    let best: string | null = null;
    let value = base[kind];
    for (const set of sets) {
      const mark = setMarks(set.weightKg, set.reps)[kind];
      if (mark > value) { value = mark; best = set.id; }
    }
    if (best) result.set(best, [...(result.get(best) ?? []), kind]);
  }
  return result;
}

export function countSessionRecords(exercises: Pick<WorkoutSessionExercise, 'sets' | 'previousSets' | 'bestMarks'>[]): number {
  return exercises.reduce((sum, exercise) => sum + [...sessionRecords(exercise).values()].reduce((n, kinds) => n + kinds.length, 0), 0);
}

/** Discos de cada lado de la barra, del más grande al más chico. `missing` = kg totales que no se pueden armar. */
export const PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

export function platesPerSide(totalKg: number, barKg: number): { plates: number[]; missing: number } {
  let side = Math.max(0, (totalKg - barKg) / 2);
  const plates: number[] = [];
  for (const plate of PLATES_KG) {
    while (side >= plate - 1e-9) { plates.push(plate); side -= plate; }
  }
  return { plates, missing: Math.round(side * 2 * 100) / 100 };
}

/** Series de aproximación para un peso de trabajo: 40 %, 60 % y 80 %, redondeadas a 2,5 kg. */
export function warmupPlan(workingKg: number): { weightKg: number; reps: number }[] {
  const steps = [[0.4, 10], [0.6, 6], [0.8, 3]] as const;
  const plan = steps.map(([share, reps]) => ({ weightKg: Math.round((workingKg * share) / 2.5) * 2.5, reps }));
  return plan.filter((step, i) => step.weightKg > 0 && step.weightKg < workingKg && step.weightKg !== plan[i - 1]?.weightKg);
}
