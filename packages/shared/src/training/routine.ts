import { estimateOneRm, isWorkingSet } from './records';
import type { SetTarget, WorkoutSessionExercise, WorkoutSessionSet } from './workoutSession';

/** Fila que recibe `save_my_routine`. */
export interface RoutineExerciseInput {
  exercise_id: string;
  reps: string;
  weight_kg: number | null;
  rest_seconds: number | null;
  notes: string;
  superset: string | null;
  sets_detail: SetTarget[];
}

/** Superseries de a uno (el compañero se borró) dejan de serlo. */
export function cleanSupersets<T extends { supersetGroup?: string | null }>(exercises: T[]): T[] {
  return exercises.map((exercise) =>
    exercise.supersetGroup && exercises.filter((other) => other.supersetGroup === exercise.supersetGroup).length < 2 ? { ...exercise, supersetGroup: null } : exercise);
}

export function routineRows(exercises: WorkoutSessionExercise[]): RoutineExerciseInput[] {
  return cleanSupersets(exercises).map((exercise) => {
    const main = exercise.sets.find((set) => set.type !== 'warmup') ?? exercise.sets[0];
    return {
      exercise_id: exercise.exerciseId,
      reps: main?.reps != null ? String(main.reps) : exercise.targetReps || '10',
      weight_kg: main?.weightKg ?? null,
      rest_seconds: exercise.restSeconds,
      notes: exercise.notes.trim() || exercise.coachNotes?.trim() || '',
      superset: exercise.supersetGroup ?? null,
      sets_detail: exercise.sets.map((set) => ({
        reps: set.reps != null ? String(set.reps) : null,
        kg: set.weightKg,
        ...(set.type && set.type !== 'normal' ? { type: set.type } : {}),
      })),
    };
  });
}

/** Pasa un ejercicio de un lugar a otro de la lista. */
export function moveExercise<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}

/** Une dos ejercicios en una superserie; si el otro ya está en una, se suma a esa. */
export function joinSuperset(exercises: WorkoutSessionExercise[], id: string, otherId: string): WorkoutSessionExercise[] {
  const find = (key: string) => exercises.find((exercise) => exercise.workoutExerciseId === key);
  const group = find(otherId)?.supersetGroup ?? find(id)?.supersetGroup ?? `ss-${id}`;
  return cleanSupersets(exercises.map((exercise) => ([id, otherId].includes(exercise.workoutExerciseId) ? { ...exercise, supersetGroup: group } : exercise)));
}

export function leaveSuperset(exercises: WorkoutSessionExercise[], id: string): WorkoutSessionExercise[] {
  return cleanSupersets(exercises.map((exercise) => (exercise.workoutExerciseId === id ? { ...exercise, supersetGroup: null } : exercise)));
}

/** Un entrenamiento hecho, listo para guardarlo como rutina: solo lo que se completó, sin marcar. */
export function routineFromWorkout(exercises: WorkoutSessionExercise[]): WorkoutSessionExercise[] {
  return cleanSupersets(exercises.flatMap((exercise, i) => {
    const done = exercise.sets.filter((set) => set.completed);
    if (done.length === 0 || !exercise.exerciseId) return [];
    const id = `copy-${i}-${exercise.exerciseId}`;
    return [{
      ...exercise,
      workoutExerciseId: id,
      coachNotes: null,
      notes: '',
      restSeconds: exercise.restSeconds ?? null,
      sets: done.map(({ type, weightKg, reps }, n): WorkoutSessionSet => ({ id: `${id}-${n}`, setNumber: n + 1, weightKg, reps, completed: false, ...(type ? { type } : {}) })),
    }];
  }));
}

/** Los mismos ejercicios, sin importar el orden ni las series. */
export function hasSameExercises(routine: { id: string }[], exercises: Pick<WorkoutSessionExercise, 'exerciseId'>[]): boolean {
  const key = (ids: string[]) => ids.sort().join('|');
  return key(routine.map((exercise) => exercise.id)) === key(exercises.map((exercise) => exercise.exerciseId));
}

/** Cambia si se agregaron, quitaron, reemplazaron o reordenaron ejercicios, o cambió la cantidad de series. */
export function routineSignature(exercises: Pick<WorkoutSessionExercise, 'exerciseId' | 'sets'>[]): string {
  return exercises.map((exercise) => `${exercise.exerciseId}:${exercise.sets.length}`).join('|');
}

/** Lo que se grafica de un ejercicio. Sin peso (dominadas, planchas) se miden las repeticiones. */
export const EXERCISE_METRICS = ['weight', 'oneRm', 'setVolume', 'sessionVolume', 'setReps', 'sessionReps'] as const;
export type ExerciseMetric = (typeof EXERCISE_METRICS)[number];

export interface ExerciseDay {
  date: string;
  values: Record<ExerciseMetric, number>;
}

type HistoryItem = { date: string; exercise: Pick<WorkoutSessionExercise, 'sets'> };

const doneSets = (item: HistoryItem) => item.exercise.sets.filter((set) => set.completed && set.type !== 'warmup' && (set.reps ?? 0) > 0);

/** De la sesión más vieja a la más nueva. */
export function exerciseTimeline(history: HistoryItem[]): ExerciseDay[] {
  return [...history].reverse().flatMap((item) => {
    const sets = doneSets(item);
    if (sets.length === 0) return [];
    const loaded = sets.filter(isWorkingSet);
    const max = (values: number[]) => Math.max(0, ...values);
    const volumes = loaded.map((set) => set.weightKg * set.reps);
    const reps = sets.map((set) => set.reps ?? 0);
    return [{
      date: item.date,
      values: {
        weight: max(loaded.map((set) => set.weightKg)),
        oneRm: max(loaded.map((set) => estimateOneRm(set.weightKg, set.reps))),
        setVolume: max(volumes),
        sessionVolume: Math.round(volumes.reduce((sum, value) => sum + value, 0)),
        setReps: max(reps),
        sessionReps: reps.reduce((sum, value) => sum + value, 0),
      },
    }];
  });
}

/** Las métricas que tienen sentido para este ejercicio. */
export function metricsFor(timeline: ExerciseDay[]): ExerciseMetric[] {
  return timeline.some((day) => day.values.weight > 0) ? ['weight', 'oneRm', 'setVolume', 'sessionVolume'] : ['setReps', 'sessionReps'];
}

/** Mejor peso para cada cantidad de repeticiones, de menos a más. */
export function bestByReps(history: HistoryItem[]): { reps: number; weightKg: number; date: string }[] {
  const best = new Map<number, { reps: number; weightKg: number; date: string }>();
  for (const item of [...history].reverse()) {
    for (const set of item.exercise.sets.filter(isWorkingSet)) {
      const current = best.get(set.reps);
      if (!current || set.weightKg > current.weightKg) best.set(set.reps, { reps: set.reps, weightKg: set.weightKg, date: item.date });
    }
  }
  return [...best.values()].sort((a, b) => a.reps - b.reps);
}
