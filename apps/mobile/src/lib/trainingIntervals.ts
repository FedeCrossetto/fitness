import { DEFAULT_INTERVAL_SECONDS, createDefaultSets, getExercise3dModel, i as fill, intervalBlocks, type Exercise3dModel, type Language, type WorkoutSessionDetail } from '@reset-fitness/shared';
import { currentTexts } from '../stores/i18nStore';
import { localizedExercise } from './exerciseI18n';
import type { ExerciseRow, WorkoutExerciseRow } from '../types/database';

/** Un segmento reproducible del player de intervalos: un ejercicio o un
 * descanso, con su duración y (si viene de un circuito) la ronda. */
export interface IntervalSegment {
  key: string;
  kind: 'exercise' | 'rest';
  name: string;
  seconds: number;
  imageUrl: string | null;
  videoUrl: string | null;
  model3d: Exercise3dModel | null;
  /** "Vuelta 2 de 4" para los ejercicios de un circuito; null si no aplica. */
  roundLabel: string | null;
  /** Lo que aclaró el entrenador: "brazo derecho", "sin salto". */
  note: string | null;
  /** null en descansos; usado para registrar qué ejercicios se completaron. */
  exerciseId: string | null;
}

export type IntervalItem = WorkoutExerciseRow & { exercise: ExerciseRow | null };

function segmentFrom(item: IntervalItem, roundLabel: string | null, suffix: string, language: Language): IntervalSegment {
  const isRest = item.kind === 'rest';
  const t = currentTexts().training;
  const name = isRest ? t.type_descanso : (item.exercise ? (localizedExercise(item.exercise, language).name ?? item.exercise.name) : t.exercise_word);
  return {
    key: `${item.id}-${suffix}`,
    kind: isRest ? 'rest' : 'exercise',
    name,
    seconds: item.duration_seconds ?? DEFAULT_INTERVAL_SECONDS,
    imageUrl: isRest ? null : (item.exercise?.image_url ?? null),
    videoUrl: isRest ? null : (item.exercise?.video_url ?? null),
    model3d: isRest ? null : getExercise3dModel(item.exercise?.metadata),
    roundLabel,
    note: item.notes?.trim() || null,
    exerciseId: isRest ? null : item.exercise_id,
  };
}

/** Expande la rutina de intervalos a la lista lineal de segmentos que el player
 * reproduce en orden: los circuitos se repiten `circuit_rounds` veces. */
export function buildIntervalTimeline(items: IntervalItem[], language: Language): IntervalSegment[] {
  return intervalBlocks(items).flatMap(({ rounds, items: run }) => {
    if (rounds === null) return run.map((item) => segmentFrom(item, null, 'x', language));
    return Array.from({ length: rounds }, (_, r) => {
      const label = fill(currentTexts().training.interval_round, { n: r + 1, total: rounds });
      return run.map((item) => segmentFrom(item, label, `r${r + 1}`, language));
    }).flat();
  });
}

/** Lo que se hizo, con la forma de un entrenamiento de gimnasio: cada vuelta de un ejercicio cuenta como una serie. */
export function intervalSessionDetail(workoutId: string, items: IntervalItem[], done: IntervalSegment[]): WorkoutSessionDetail {
  const rounds = new Map<string, IntervalSegment[]>();
  for (const segment of done) {
    if (segment.exerciseId) rounds.set(segment.exerciseId, [...(rounds.get(segment.exerciseId) ?? []), segment]);
  }
  return {
    workoutId,
    exercises: [...rounds].map(([exerciseId, segments]) => {
      const item = items.find((i) => i.exercise_id === exerciseId);
      const id = item?.id ?? exerciseId;
      return {
        workoutExerciseId: id,
        exerciseId,
        exerciseName: segments[0]!.name,
        imageUrl: segments[0]!.imageUrl,
        bodyPart: item?.exercise?.body_part,
        targetMuscles: item?.exercise?.target_muscles,
        secondaryMuscles: item?.exercise?.secondary_muscles,
        targetSets: segments.length,
        targetReps: '',
        targetWeightKg: null,
        restSeconds: null,
        previousLabel: null,
        previousSets: [],
        notes: '',
        sets: createDefaultSets(id, segments.length, null, '').map((set) => ({ ...set, completed: true })),
      };
    }),
  };
}

/** mm:ss (o h:mm:ss) a partir de segundos. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}
