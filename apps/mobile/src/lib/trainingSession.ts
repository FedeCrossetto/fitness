import {
  computeSessionVolumeKg,
  countCompletedSets,
  createDefaultSets,
  findPreviousExerciseLabel,
  findPreviousSetsForExercise,
  parseRepsNumber,
  type WorkoutSessionDetail,
  type WorkoutSessionExercise,
  type WorkoutSessionSet,
} from '@reset-fitness/shared';
import { buildSessionComments } from './trainingExercise';
import { toISODate } from './dates';
import { localizedExercise } from './exerciseI18n';
import { useI18nStore } from '../stores/i18nStore';
import type { ExerciseRow, WorkoutExerciseRow } from '../types/database';

/** Nombre localizado del ejercicio para guardar en session_detail — se
 * guarda "horneado" en el idioma actual del usuario al armar la sesión
 * (antes quedaba el nombre crudo del catálogo, casi siempre en inglés). */
function sessionExerciseName(exercise: ExerciseRow): string {
  const language = useI18nStore.getState().language;
  return localizedExercise(exercise, language).name ?? exercise.name;
}

type WorkoutDetailForSession = {
  id: string;
  client_id?: string | null;
  // `exercise` null en filas de descanso (intervalos); se filtran al armar la sesión.
  exercises: (WorkoutExerciseRow & { exercise: ExerciseRow | null })[];
};

export type SessionRestState = {
  workoutExerciseId: string;
  endsAt: number;
  totalSeconds: number;
};

export type ActiveSession = {
  workoutId: string;
  workoutTitle: string;
  /** true = rutina personalizada del alumno; puede agregar ejercicios. */
  isCustomWorkout: boolean;
  startedAt: number;
  exercises: WorkoutSessionExercise[];
  notes: string;
  rpe: number | null;
  heartRate: number | null;
  calories: number | null;
  restEnabled: boolean;
  activeRest: SessionRestState | null;
};

export function sessionDetailFromActive(session: ActiveSession): WorkoutSessionDetail {
  return {
    workoutId: session.workoutId,
    exercises: session.exercises,
  };
}

export function completedExerciseIdsFromSession(session: ActiveSession): string[] {
  return session.exercises
    .filter((exercise) => exercise.sets.some((set) => set.completed))
    .map((exercise) => exercise.workoutExerciseId);
}

export function liveCompletedCount(session: ActiveSession): number {
  return countCompletedSets(sessionDetailFromActive(session));
}

export function liveTotalSets(session: ActiveSession): number {
  return session.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
}

/** Ejercicio y serie activos para la Live Activity (estilo Hevy). */
export function resolveLiveActivityFocus(session: ActiveSession): {
  exerciseName: string;
  currentSet: number;
  exerciseSetCount: number;
  weightKg: number | null;
  reps: number | null;
} {
  const fallback = {
    exerciseName: session.workoutTitle,
    currentSet: 0,
    exerciseSetCount: 0,
    weightKg: null as number | null,
    reps: null as number | null,
  };
  if (session.exercises.length === 0) return fallback;

  const exercise =
    session.exercises.find((item) => item.sets.some((set) => !set.completed))
    ?? session.exercises[session.exercises.length - 1];
  const set =
    exercise.sets.find((item) => !item.completed)
    ?? exercise.sets[exercise.sets.length - 1];

  if (!set) return { ...fallback, exerciseName: exercise.exerciseName, exerciseSetCount: exercise.sets.length };

  return {
    exerciseName: exercise.exerciseName,
    currentSet: set.setNumber,
    exerciseSetCount: exercise.sets.length,
    weightKg: set.weightKg ?? exercise.targetWeightKg,
    reps: set.reps,
  };
}

export async function buildSessionExercises(
  detail: WorkoutDetailForSession,
  previousLogs: { session_detail: WorkoutSessionDetail | null }[],
): Promise<WorkoutSessionExercise[]> {
  return detail.exercises
    .filter((item): item is WorkoutExerciseRow & { exercise: ExerciseRow } => item.exercise != null)
    .map((item) => ({
    workoutExerciseId: item.id,
    exerciseId: item.exercise_id ?? '',
    exerciseName: sessionExerciseName(item.exercise),
    imageUrl: item.exercise.image_url,
    bodyPart: item.exercise.body_part,
    targetMuscles: item.exercise.target_muscles,
    secondaryMuscles: item.exercise.secondary_muscles,
    targetSets: item.sets,
    targetReps: item.reps,
    targetWeightKg: item.weight_kg,
    restSeconds: item.rest_seconds,
    supersetGroup: item.superset_group,
    coachNotes: item.notes,
    setTargets: item.sets_detail?.length ? item.sets_detail : null,
    previousLabel: findPreviousExerciseLabel(previousLogs, item.exercise_id ?? ''),
    previousSets: findPreviousSetsForExercise(previousLogs, item.exercise_id ?? ''),
    notes: '',
    sets: createDefaultSets(item.id, item.sets, item.weight_kg, item.reps),
  }));
}

export function updateSetInSession(
  session: ActiveSession,
  workoutExerciseId: string,
  setId: string,
  patch: Partial<Pick<WorkoutSessionSet, 'weightKg' | 'reps' | 'completed'>>,
): ActiveSession {
  return {
    ...session,
    exercises: session.exercises.map((exercise) => {
      if (exercise.workoutExerciseId !== workoutExerciseId) return exercise;
      return {
        ...exercise,
        sets: exercise.sets.map((set) => (set.id === setId ? { ...set, ...patch } : set)),
      };
    }),
  };
}

export function addSetToExercise(session: ActiveSession, workoutExerciseId: string): ActiveSession {
  return {
    ...session,
    exercises: session.exercises.map((exercise) => {
      if (exercise.workoutExerciseId !== workoutExerciseId) return exercise;
      const nextNumber = exercise.sets.length + 1;
      const last = exercise.sets[exercise.sets.length - 1];
      return {
        ...exercise,
        sets: [
          ...exercise.sets,
          {
            id: `${workoutExerciseId}-set-${nextNumber}-${Date.now()}`,
            setNumber: nextNumber,
            weightKg: last?.weightKg ?? exercise.targetWeightKg,
            reps: last?.reps ?? null,
            completed: false,
          },
        ],
      };
    }),
  };
}

export function addExerciseToSession(
  session: ActiveSession,
  exercise: Pick<ExerciseRow, 'id' | 'name' | 'image_url' | 'body_part' | 'target_muscles'> & Pick<Partial<ExerciseRow>, 'secondary_muscles'>,
  previousLogs: { session_detail: WorkoutSessionDetail | null }[],
  persistedWorkoutExerciseId?: string,
): ActiveSession {
  const workoutExerciseId = persistedWorkoutExerciseId ?? `adhoc-${exercise.id}-${Date.now()}`;
  const entry: WorkoutSessionExercise = {
    workoutExerciseId,
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    imageUrl: exercise.image_url,
    bodyPart: exercise.body_part,
    targetMuscles: exercise.target_muscles,
    secondaryMuscles: exercise.secondary_muscles,
    targetSets: 3,
    targetReps: '10',
    targetWeightKg: null,
    restSeconds: 90,
    previousLabel: findPreviousExerciseLabel(previousLogs, exercise.id),
    previousSets: findPreviousSetsForExercise(previousLogs, exercise.id),
    notes: '',
    sets: createDefaultSets(workoutExerciseId, 3, null, '10'),
  };
  return { ...session, exercises: [...session.exercises, entry] };
}

export function removeSetFromExercise(session: ActiveSession, workoutExerciseId: string, setId: string): ActiveSession {
  return {
    ...session,
    exercises: session.exercises.map((exercise) => {
      if (exercise.workoutExerciseId !== workoutExerciseId || exercise.sets.length <= 1) return exercise;
      return {
        ...exercise,
        sets: exercise.sets
          .filter((set) => set.id !== setId)
          .map((set, index) => ({ ...set, setNumber: index + 1 })),
      };
    }),
  };
}

/**
 * Peso y reps sugeridos para una serie vacía. Manda lo que pidió el entrenador
 * para esa serie; lo que no fijó (casi siempre el peso) sale de la última vez.
 */
export function suggestedSetValues(
  exercise: WorkoutSessionExercise,
  setNumber: number,
): { weightKg: number | null; reps: number | null } {
  const previous =
    exercise.previousSets.find((set) => set.setNumber === setNumber) ??
    exercise.previousSets[exercise.previousSets.length - 1];
  const target = exercise.setTargets?.[setNumber - 1];
  return {
    weightKg: target?.kg ?? previous?.weightKg ?? exercise.targetWeightKg,
    reps: parseRepsNumber(target?.reps) ?? previous?.reps ?? parseRepsNumber(exercise.targetReps),
  };
}

/** id de la fila → "Superserie", o "Superserie A" si hay más de una. */
export function supersetLabels(rows: { id: string; group: string | null | undefined }[], name: string): Map<string, string> {
  const groups = new Map<string, string[]>();
  for (const { id, group } of rows) if (group) groups.set(group, [...(groups.get(group) ?? []), id]);
  const real = [...groups.values()].filter((ids) => ids.length > 1);
  return new Map(
    real.flatMap((ids, index) =>
      ids.map((id): [string, string] => [id, real.length > 1 ? `${name} ${String.fromCharCode(65 + index)}` : name]),
    ),
  );
}

/** Compañero de superserie al que le toca ahora: el que lleva menos series hechas. */
export function nextInSuperset(session: ActiveSession, workoutExerciseId: string): WorkoutSessionExercise | null {
  const current = session.exercises.find((item) => item.workoutExerciseId === workoutExerciseId);
  if (!current?.supersetGroup) return null;
  const doneSets = (item: WorkoutSessionExercise) => item.sets.filter((set) => set.completed).length;
  const done = doneSets(current);
  return (
    session.exercises.find(
      (item) =>
        item !== current &&
        item.supersetGroup === current.supersetGroup &&
        doneSets(item) < done &&
        item.sets.some((set) => !set.completed),
    ) ?? null
  );
}

/** Descanso de un ejercicio para esta sesión; null = apagado. */
export function setExerciseRestSeconds(
  session: ActiveSession,
  workoutExerciseId: string,
  seconds: number | null,
): ActiveSession {
  return {
    ...session,
    restEnabled: true,
    exercises: session.exercises.map((exercise) => {
      if (exercise.workoutExerciseId === workoutExerciseId) return { ...exercise, restSeconds: seconds };
      // Sesión guardada con el descanso apagado para todos: prender uno no prende el resto.
      return session.restEnabled ? exercise : { ...exercise, restSeconds: null };
    }),
    activeRest:
      seconds == null && session.activeRest?.workoutExerciseId === workoutExerciseId ? null : session.activeRest,
  };
}

export function startManualRest(session: ActiveSession, seconds: number, now = Date.now()): ActiveSession {
  const exercise = session.exercises.find((item) => item.sets.some((set) => !set.completed)) ?? session.exercises[0];
  if (!exercise) return session;
  return {
    ...session,
    activeRest: { workoutExerciseId: exercise.workoutExerciseId, endsAt: now + seconds * 1000, totalSeconds: seconds },
  };
}

export function adjustActiveRest(session: ActiveSession, deltaSeconds: number, now = Date.now()): ActiveSession {
  if (!session.activeRest) return session;
  const endsAt = session.activeRest.endsAt + deltaSeconds * 1000;
  if (endsAt <= now) return { ...session, activeRest: null };
  const remaining = Math.ceil((endsAt - now) / 1000);
  return {
    ...session,
    activeRest: { ...session.activeRest, endsAt, totalSeconds: Math.max(session.activeRest.totalSeconds, remaining) },
  };
}

export function startRestAfterSet(session: ActiveSession, workoutExerciseId: string): ActiveSession {
  if (!session.restEnabled) return { ...session, activeRest: null };
  // En superserie se descansa al cerrar la vuelta, no entre un ejercicio y el otro.
  if (nextInSuperset(session, workoutExerciseId)) return { ...session, activeRest: null };
  const exercise = session.exercises.find((item) => item.workoutExerciseId === workoutExerciseId);
  const seconds = exercise?.restSeconds;
  if (!seconds || seconds <= 0) return { ...session, activeRest: null };
  return {
    ...session,
    activeRest: {
      workoutExerciseId,
      endsAt: Date.now() + seconds * 1000,
      totalSeconds: seconds,
    },
  };
}

export function clearActiveRest(session: ActiveSession): ActiveSession {
  return { ...session, activeRest: null };
}

export function getRestRemainingSeconds(session: ActiveSession, now = Date.now()): number {
  if (!session.activeRest) return 0;
  return Math.max(0, Math.ceil((session.activeRest.endsAt - now) / 1000));
}

export function formatRestCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins > 0) return `${mins}:${String(secs).padStart(2, '0')}`;
  return `${secs}s`;
}

function defaultSessionMeta(): Pick<ActiveSession, 'notes' | 'rpe' | 'heartRate' | 'calories' | 'restEnabled' | 'activeRest'> {
  return {
    notes: '',
    rpe: null,
    heartRate: null,
    calories: null,
    restEnabled: true,
    activeRest: null,
  };
}

export function updateExerciseNotes(
  session: ActiveSession,
  workoutExerciseId: string,
  notes: string,
): ActiveSession {
  return {
    ...session,
    exercises: session.exercises.map((exercise) =>
      exercise.workoutExerciseId === workoutExerciseId ? { ...exercise, notes } : exercise,
    ),
  };
}

export function buildFinishPayload(session: ActiveSession, userId: string, elapsedSeconds: number) {
  const detail = sessionDetailFromActive(session);
  return {
    user_id: userId,
    date: toISODate(new Date()), // fecha LOCAL del usuario (no UTC), evita corrimiento de día
    workout_name: session.workoutTitle,
    workout_type: 'fuerza' as const,
    workout_id: session.workoutId,
    duration_min: Math.max(1, Math.round(elapsedSeconds / 60)),
    elapsed_seconds: elapsedSeconds,
    completed_exercises: completedExerciseIdsFromSession(session),
    session_detail: detail,
    total_volume_kg: computeSessionVolumeKg(detail),
    completed_sets: countCompletedSets(detail),
    rpe: session.rpe,
    comments: buildSessionComments(session),
    completed: true,
  };
}

export function normalizeStoredSession(raw: unknown, detail: WorkoutDetailForSession | null): ActiveSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<ActiveSession> & { completedExerciseIds?: string[] };
  if (!value.workoutId || !value.workoutTitle || !value.startedAt) return null;

  const migrateExercise = (exercise: WorkoutSessionExercise): WorkoutSessionExercise => ({
    ...exercise,
    previousSets: exercise.previousSets ?? [],
    previousLabel: exercise.previousLabel ?? null,
  });

  if (Array.isArray(value.exercises) && value.exercises.length > 0) {
    return {
      workoutId: value.workoutId,
      workoutTitle: value.workoutTitle,
      isCustomWorkout: value.isCustomWorkout ?? false,
      startedAt: value.startedAt,
      exercises: value.exercises.map((exercise) => migrateExercise(exercise as WorkoutSessionExercise)),
      notes: value.notes ?? '',
      rpe: value.rpe ?? null,
      heartRate: value.heartRate ?? null,
      calories: value.calories ?? null,
      restEnabled: value.restEnabled ?? true,
      activeRest: value.activeRest ?? null,
    };
  }

  if (!detail || detail.id !== value.workoutId) return null;

  const exercises = detail.exercises
    .filter((item): item is WorkoutExerciseRow & { exercise: ExerciseRow } => item.exercise != null)
    .map((item) => ({
    workoutExerciseId: item.id,
    exerciseId: item.exercise_id ?? '',
    exerciseName: sessionExerciseName(item.exercise),
    imageUrl: item.exercise.image_url,
    bodyPart: item.exercise.body_part,
    targetMuscles: item.exercise.target_muscles,
    secondaryMuscles: item.exercise.secondary_muscles,
    targetSets: item.sets,
    targetReps: item.reps,
    targetWeightKg: item.weight_kg,
    restSeconds: item.rest_seconds,
    supersetGroup: item.superset_group,
    coachNotes: item.notes,
    setTargets: item.sets_detail?.length ? item.sets_detail : null,
    previousLabel: null,
    previousSets: [],
    notes: '',
    sets: createDefaultSets(item.id, item.sets, item.weight_kg, item.reps).map((set) => ({
      ...set,
      completed: (value.completedExerciseIds ?? []).includes(item.id),
    })),
  }));

  return {
    workoutId: value.workoutId,
    workoutTitle: value.workoutTitle,
    isCustomWorkout: value.isCustomWorkout ?? detail.client_id != null,
    startedAt: value.startedAt,
    exercises,
    ...defaultSessionMeta(),
    notes: value.notes ?? '',
    rpe: value.rpe ?? null,
    heartRate: value.heartRate ?? null,
    calories: value.calories ?? null,
  };
}
