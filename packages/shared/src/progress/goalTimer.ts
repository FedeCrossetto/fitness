import type { DailyGoalRow } from '../types/database';

const MINUTES = /(\d{1,3})\s*(?:min(?:uto|ute)?s?\b|['’′])/i;
const MEDITATION = /\b(?:medit|mindful|respir|breath)/i;
const DEFAULT_MINUTES = 5;

/** Minutos de una meta que se puede cronometrar ("Meditar 5 min"). null = no lleva timer. */
export function goalMinutes(goal: Pick<DailyGoalRow, 'text' | 'goal_type' | 'target_unit' | 'target_value' | 'auto_track'>): number | null {
  if (goal.auto_track || (goal.goal_type ?? 'custom') !== 'custom') return null;
  if (goal.target_unit === 'minutes' && goal.target_value && goal.target_value > 0) return goal.target_value;
  const minutes = Number(MINUTES.exec(goal.text)?.[1] ?? 0);
  if (minutes > 0) return minutes;
  return MEDITATION.test(goal.text) ? DEFAULT_MINUTES : null;
}
