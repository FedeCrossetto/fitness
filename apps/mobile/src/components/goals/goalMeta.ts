import type { Ionicons } from '@expo/vector-icons';
import type { Translations } from '@reset-fitness/shared';
import { decimal } from '../../lib/number';
import type { DailyGoalRow, GoalType } from '../../types/database';

export const GOAL_ICONS: Record<GoalType, keyof typeof Ionicons.glyphMap> = {
  hydration: 'water-outline',
  steps: 'walk-outline',
  training: 'barbell-outline',
  meals: 'restaurant-outline',
  custom: 'star-outline',
};

/** Las metas automáticas se llaman por su tipo: el texto viejo podía traer el número adentro. */
export function goalTitle(goal: DailyGoalRow, t: Translations['social']): string {
  switch (goal.goal_type) {
    case 'hydration': return t.water_goal;
    case 'steps': return t.steps_goal;
    case 'meals': return t.meals_goal;
    default: return goal.text;
  }
}

/** Lo hecho sobre lo que falta: "1,2 / 2,5 L". Vacío en las metas de sí o no. */
export function goalProgressText(goal: DailyGoalRow): string {
  const current = goal.current_value ?? 0;
  const target = goal.target_value ?? 0;
  const liters = (ml: number) => decimal(ml / 1000, 2);
  switch (goal.target_unit) {
    case 'ml': return `${liters(current)} / ${liters(target)} L`;
    case 'steps': return `${decimal(current, 0)} / ${decimal(target, 0)}`;
    case 'meals': return `${current} / ${target}`;
    case 'minutes': return `${current} / ${target} min`;
    default: return '';
  }
}
