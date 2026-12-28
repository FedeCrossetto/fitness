import { describeSetTargets } from '@reset-fitness/shared';
import type { WorkoutExerciseRow, ExerciseRow } from '../types/database';

export type WorkoutExerciseItem = WorkoutExerciseRow & { exercise: ExerciseRow };

export function formatExercisePrescription(
  item: Pick<WorkoutExerciseItem, 'sets' | 'reps' | 'weight_kg' | 'tempo' | 'rest_seconds'> & Partial<Pick<WorkoutExerciseItem, 'sets_detail'>>,
): string {
  const targets = item.sets_detail?.length
    ? item.sets_detail
    : Array.from({ length: Math.max(1, item.sets) }, () => ({ reps: item.reps, kg: item.weight_kg }));
  const parts = [describeSetTargets(targets)];
  if (item.tempo) parts.push(`Tempo ${item.tempo}`);
  if (item.rest_seconds) parts.push(`descanso ${item.rest_seconds} s`);
  return parts.join(' · ');
}

export function buildSessionComments(session: {
  notes: string;
  heartRate: number | null;
  calories: number | null;
}): string | null {
  const parts: string[] = [];
  const notes = session.notes.trim();
  if (notes) parts.push(notes);
  if (session.heartRate != null) parts.push(`FC media: ${session.heartRate} bpm`);
  if (session.calories != null) parts.push(`Calorías: ${session.calories}`);
  return parts.length > 0 ? parts.join('\n') : null;
}
