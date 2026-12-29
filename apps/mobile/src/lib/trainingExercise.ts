import { describeSetTargets } from '@reset-fitness/shared';
import type { WorkoutExerciseRow, ExerciseRow } from '../types/database';
import { currentTexts, useI18nStore } from '../stores/i18nStore';

export type WorkoutExerciseItem = WorkoutExerciseRow & { exercise: ExerciseRow };

export function formatExercisePrescription(
  item: Pick<WorkoutExerciseItem, 'sets' | 'reps' | 'weight_kg' | 'tempo' | 'rest_seconds'> & Partial<Pick<WorkoutExerciseItem, 'sets_detail'>>,
): string {
  const targets = item.sets_detail?.length
    ? item.sets_detail
    : Array.from({ length: Math.max(1, item.sets) }, () => ({ reps: item.reps, kg: item.weight_kg }));
  const parts = [describeSetTargets(targets, useI18nStore.getState().language)];
  if (item.tempo) parts.push(`Tempo ${item.tempo}`);
  if (item.rest_seconds) parts.push(`${currentTexts().training.type_descanso.toLowerCase()} ${item.rest_seconds} s`);
  return parts.join(' · ');
}
