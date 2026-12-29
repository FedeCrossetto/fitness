import { createDefaultSets, getExercise3dModel, i as fill, type Exercise3dModel, type Language, type WorkoutSessionDetail } from '@reset-fitness/shared';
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
  model3d: Exercise3dModel | null;
  /** "Ronda 2/4" para los ejercicios de un circuito; null si no aplica. */
  roundLabel: string | null;
  /** null en descansos; usado para registrar qué ejercicios se completaron. */
  exerciseId: string | null;
}

type IntervalItem = WorkoutExerciseRow & { exercise: ExerciseRow | null };

const DEFAULT_SEGMENT_SECONDS = 30;

function segmentFrom(item: IntervalItem, roundLabel: string | null, suffix: string, language: Language): IntervalSegment {
  const isRest = item.kind === 'rest';
  const t = currentTexts().training;
  const name = isRest ? t.type_descanso : (item.exercise ? (localizedExercise(item.exercise, language).name ?? item.exercise.name) : t.exercise_word);
  return {
    key: `${item.id}-${suffix}`,
    kind: isRest ? 'rest' : 'exercise',
    name,
    seconds: item.duration_seconds ?? DEFAULT_SEGMENT_SECONDS,
    imageUrl: isRest ? null : (item.exercise?.image_url ?? null),
    model3d: isRest ? null : getExercise3dModel(item.exercise?.metadata),
    roundLabel,
    exerciseId: isRest ? null : item.exercise_id,
  };
}

/** Expande la rutina de intervalos a la lista lineal de segmentos que el player
 * reproduce en orden: los circuitos se repiten `circuit_rounds` veces. */
export function buildIntervalTimeline(items: IntervalItem[], language: Language): IntervalSegment[] {
  const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
  const segments: IntervalSegment[] = [];
  let i = 0;
  while (i < sorted.length) {
    const it = sorted[i];
    const group = it.circuit_group;
    // Corrida de items contiguos del mismo circuito → repetir por rondas.
    if (group && sorted[i + 1]?.circuit_group === group) {
      const run: IntervalItem[] = [];
      while (i < sorted.length && sorted[i].circuit_group === group) { run.push(sorted[i]); i++; }
      const rounds = Math.max(1, run[0].circuit_rounds ?? 1);
      for (let r = 1; r <= rounds; r++) {
        for (const member of run) {
          segments.push(segmentFrom(member, fill(currentTexts().training.interval_round, { n: r, total: rounds }), `r${r}`, language));
        }
      }
    } else {
      segments.push(segmentFrom(it, null, 'x', language));
      i++;
    }
  }
  return segments;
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
