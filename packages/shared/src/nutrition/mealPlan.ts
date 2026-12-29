import type { MealPlanFood, MealPlanItemRow, MealType } from '../types/database';
import type { MacroTotals } from './macroServing';
import { roundMacro } from './macroServing';
import { formatServingLabel } from './servingUnits';

/** El orden de las comidas en el día. */
export const PLAN_MEAL_ORDER: MealType[] = ['DES', 'PRE', 'ALM', 'MER', 'CEN', 'COL'];

/** 0 = lunes … 6 = domingo. */
export function planWeekday(iso: string): number {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

export function sortPlan(items: MealPlanItemRow[]): MealPlanItemRow[] {
  return [...items].sort(
    (a, b) =>
      PLAN_MEAL_ORDER.indexOf(a.meal_type) - PLAN_MEAL_ORDER.indexOf(b.meal_type)
      || a.sort_order - b.sort_order
      || a.created_at.localeCompare(b.created_at),
  );
}

/** Lo que toca ese día. Sin días elegidos, la comida es de todos los días. */
export function planForDate(items: MealPlanItemRow[], iso: string): MealPlanItemRow[] {
  const weekday = planWeekday(iso);
  return sortPlan(items.filter((item) => item.days.length === 0 || item.days.includes(weekday)));
}

/** Suma los alimentos de una comida. */
export function planFoodTotals(foods: MealPlanFood[]): MacroTotals {
  const sum = (key: 'kcal' | 'protein' | 'carbs' | 'fat') => foods.reduce((total, food) => total + (food[key] ?? 0), 0);
  return { kcal: Math.round(sum('kcal')), protein: roundMacro(sum('protein'), 1), carbs: roundMacro(sum('carbs'), 1), fat: roundMacro(sum('fat'), 1) };
}

/** Lo que suma el día entero. null = a alguna comida le faltan las calorías, así que el total no sirve de objetivo. */
export function planDayTotals(items: MealPlanItemRow[]): MacroTotals | null {
  if (items.length === 0 || items.some((item) => !item.energy_kcal)) return null;
  const sum = (key: 'energy_kcal' | 'protein_g' | 'carbs_g' | 'fat_g') => items.reduce((total, item) => total + (item[key] ?? 0), 0);
  return { kcal: Math.round(sum('energy_kcal')), protein: Math.round(sum('protein_g')), carbs: Math.round(sum('carbs_g')), fat: Math.round(sum('fat_g')) };
}

/** "Avena 60 g · Banana 1 ud." */
export function planFoodsLine(foods: MealPlanFood[]): string {
  return foods.map((food) => [food.name, food.amount ? formatServingLabel(food.amount, food.unit) : null].filter(Boolean).join(' ')).join(' · ');
}
