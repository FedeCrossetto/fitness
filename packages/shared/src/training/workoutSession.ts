import type { CardioSessionResult } from './cardioSession';
import type { RecordMarks } from './records';

export const SET_TYPES = ['normal', 'warmup', 'drop', 'failure'] as const;
/** Sin tipo = normal. El calentamiento no suma volumen ni récords. */
export type SetType = (typeof SET_TYPES)[number];

export const SET_TYPE_LABELS: Record<SetType, { es: string; en: string }> = {
  normal: { es: 'Normal', en: 'Normal' },
  warmup: { es: 'Calentamiento', en: 'Warm-up' },
  drop: { es: 'Drop set', en: 'Drop set' },
  failure: { es: 'Al fallo', en: 'Failure' },
};

export const SET_TYPE_COLORS: Record<Exclude<SetType, 'normal'>, string> = { warmup: '#F59E0B', drop: '#3B82F6', failure: '#EF4444' };

export interface WorkoutSessionSet {
  id: string;
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  completed: boolean;
  type?: SetType;
  /** Esfuerzo que marcó el alumno en esta serie (6–10). */
  rpe?: number | null;
}

export interface WorkoutSessionPreviousSet {
  setNumber: number;
  weightKg: number;
  reps: number;
  type?: SetType;
}

export interface SetTarget {
  reps: string | null;
  kg: number | null;
  rpe?: number | null;
  type?: SetType;
}

export interface WorkoutSessionExercise {
  workoutExerciseId: string;
  exerciseId: string;
  exerciseName: string;
  imageUrl: string | null;
  /** Zona corporal para fallback visual cuando no hay GIF. */
  bodyPart?: string | null;
  /** Músculos principales del catálogo — usados en el mapa corporal post-entreno. */
  targetMuscles?: string[] | null;
  secondaryMuscles?: string[] | null;
  targetSets: number;
  targetReps: string;
  targetWeightKg: number | null;
  restSeconds: number | null;
  /** @deprecated Usar previousSets — resumen de la última serie completada */
  previousLabel: string | null;
  previousSets: WorkoutSessionPreviousSet[];
  /** Récords del alumno en este ejercicio al empezar la sesión. */
  bestMarks?: RecordMarks | null;
  /** Ejercicios con el mismo valor se alternan en superserie. */
  supersetGroup?: string | null;
  /** Indicación del entrenador para este ejercicio (no la edita el alumno). */
  coachNotes?: string | null;
  /** Objetivo de cada serie cuando el entrenador las cargó una por una. */
  setTargets?: SetTarget[] | null;
  notes: string;
  sets: WorkoutSessionSet[];
}

export interface WorkoutSessionDetail {
  workoutId: string;
  exercises: WorkoutSessionExercise[];
  /** Resultado paso a paso de una sesión de cardio (`exercises` queda vacío). */
  cardio?: CardioSessionResult;
}

export function parseRepsNumber(reps: string | null | undefined): number | null {
  if (!reps) return null;
  const match = reps.match(/\d+/);
  return match ? Number.parseInt(match[0], 10) : null;
}

/**
 * "3 × 10 · 20 kg · RPE 8", o cada valor separado con "/" si cambia entre series.
 * Las repeticiones y los kilos que faltan en una serie son los de la anterior.
 */
export function describeSetTargets(all: SetTarget[], lang: 'es' | 'en' = 'es'): string {
  const working = all.filter((s) => s.type !== 'warmup');
  const targets = working.length > 0 ? working : all;
  const warmups = all.length - targets.length;
  const list = (values: string[]): string => (new Set(values).size === 1 ? values[0]! : values.join(' / '));
  const present = (values: (string | number | null | undefined)[]): string[] | null =>
    values.some((v) => v != null && v !== '') ? values.map((v) => (v == null || v === '' ? '–' : lang === 'es' ? String(v).replace('.', ',') : String(v))) : null;
  const carry = <T>(values: T[]): T[] => values.reduce<T[]>((done, v) => [...done, v == null || v === '' ? (done.at(-1) ?? v) : v], []);
  const reps = present(carry(targets.map((s) => s.reps?.trim())));
  const kg = present(carry(targets.map((s) => s.kg)));
  const rpe = present(targets.map((s) => s.rpe));
  const parts = [reps ? (new Set(reps).size === 1 ? `${targets.length} × ${reps[0]}` : `${reps.join(' / ')} reps`) : `${targets.length} ${lang === 'es' ? 'series' : 'sets'}`];
  if (kg) parts.push(`${list(kg)} kg`);
  if (rpe) parts.push(`RPE ${list(rpe)}`);
  return `${warmups > 0 ? `${warmups} ${lang === 'es' ? 'de calentamiento' : 'warm-up'} + ` : ''}${parts.join(' · ')}`;
}

/** Lo que se ve en la columna "Serie": C (W en inglés), D, F o el número (el calentamiento no se numera). */
export function setBadges(sets: { type?: SetType }[], lang: 'es' | 'en' = 'es'): string[] {
  let n = 0;
  return sets.map(({ type }) => {
    if (type === 'warmup') return lang === 'es' ? 'C' : 'W';
    n += 1;
    return type === 'drop' ? 'D' : type === 'failure' ? 'F' : String(n);
  });
}

/**
 * La serie equivalente de otra lista (la vez anterior, o lo que pidió el
 * entrenador): la 2.ª de trabajo con la 2.ª de trabajo, aunque se hayan
 * agregado calentamientos antes.
 */
export function matchingSet<T extends { type?: SetType }>(list: T[], sets: { type?: SetType }[], index: number): T | undefined {
  const warmup = sets[index]?.type === 'warmup';
  const same = (s: { type?: SetType }): boolean => (s.type === 'warmup') === warmup;
  return list.filter(same)[sets.slice(0, index).filter(same).length];
}

export function createDefaultSets(
  workoutExerciseId: string,
  count: number,
  _defaultWeightKg: number | null,
  _defaultReps: string,
  targets?: SetTarget[] | null,
): WorkoutSessionSet[] {
  return Array.from({ length: Math.max(1, count) }, (_, index) => {
    const type = targets?.[index]?.type;
    return {
      id: `${workoutExerciseId}-set-${index + 1}`,
      setNumber: index + 1,
      weightKg: null,
      reps: null,
      completed: false,
      ...(type && type !== 'normal' ? { type } : {}),
    };
  });
}

export function computeSessionVolumeKg(detail: Pick<WorkoutSessionDetail, 'exercises'>): number {
  let total = 0;
  for (const exercise of detail.exercises) {
    for (const set of exercise.sets) {
      if (!set.completed || set.type === 'warmup' || set.weightKg == null || set.reps == null) continue;
      total += set.weightKg * set.reps;
    }
  }
  return Math.round(total);
}

export function countCompletedSets(detail: Pick<WorkoutSessionDetail, 'exercises'>): number {
  return detail.exercises.reduce(
    (sum, exercise) => sum + exercise.sets.filter((set) => set.completed).length,
    0,
  );
}

export function formatSetPreviousLabel(set: WorkoutSessionSet): string | null {
  if (set.weightKg == null || set.reps == null) return null;
  return `${set.weightKg}kg x ${set.reps}`;
}

export function findPreviousSetsForExercise(
  logs: { session_detail: WorkoutSessionDetail | null }[],
  exerciseId: string,
): WorkoutSessionPreviousSet[] {
  for (const log of logs) {
    const detail = log.session_detail;
    if (!detail) continue;
    const exercise = detail.exercises.find((item) => item.exerciseId === exerciseId);
    if (!exercise) continue;
    const sets = exercise.sets
      .filter((set) => set.completed && set.weightKg != null && set.reps != null)
      .map((set) => ({
        setNumber: set.setNumber,
        weightKg: set.weightKg!,
        reps: set.reps!,
        ...(set.type ? { type: set.type } : {}),
      }));
    if (sets.length > 0) return sets;
  }
  return [];
}

export function findPreviousExerciseLabel(
  logs: { session_detail: WorkoutSessionDetail | null }[],
  exerciseId: string,
): string | null {
  for (const log of logs) {
    const detail = log.session_detail;
    if (!detail) continue;
    const exercise = detail.exercises.find((item) => item.exerciseId === exerciseId);
    if (!exercise) continue;
    const completed = exercise.sets.filter((set) => set.completed);
    const last = completed[completed.length - 1];
    const label = last ? formatSetPreviousLabel(last) : null;
    if (label) return label;
  }
  return null;
}

export interface WorkoutFeedExerciseLine {
  name: string;
  completedSets: number;
}

export function summarizeWorkoutForFeed(detail: WorkoutSessionDetail | null | undefined): WorkoutFeedExerciseLine[] {
  if (!detail) return [];
  return detail.exercises
    .map((exercise) => ({
      name: exercise.exerciseName,
      completedSets: exercise.sets.filter((set) => set.completed).length,
    }))
    .filter((line) => line.completedSets > 0);
}

export function formatWorkoutVolume(volumeKg: number | null | undefined): string {
  if (volumeKg == null || volumeKg <= 0) return '0 kg';
  return `${volumeKg.toLocaleString('es-AR')} kg`;
}

/** Cuánto duró un entrenamiento guardado. El cardio cargado a mano no usa `elapsed_seconds`. */
export function workoutSeconds(log: { elapsed_seconds?: number | null; duration_seconds?: number | null; duration_min?: number | null }): number {
  return log.elapsed_seconds || log.duration_seconds || (log.duration_min ?? 0) * 60;
}

export function formatWorkoutDuration(seconds: number): string {
  const total = Math.floor(seconds / 60);
  const hours = Math.floor(total / 60);
  return hours > 0 ? `${hours}h ${total % 60}min` : `${total} min`;
}
