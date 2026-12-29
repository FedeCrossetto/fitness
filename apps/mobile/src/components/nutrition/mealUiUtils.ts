import { formatServingLabel } from '@reset-fitness/shared';
import type { MacroTotals } from '../../stores/nutritionStore';
import type { MealLogRow, ServingUnit } from '../../types/database';
import { decimal } from '../../lib/number';
import { currentTexts } from '../../stores/i18nStore';

export function computeSectionTotals(meals: MealLogRow[]): MacroTotals {
  return meals.reduce<MacroTotals>(
    (acc, meal) => {
      if (!meal.is_included) return acc;
      return {
        kcal: acc.kcal + (meal.energy_kcal ?? 0),
        protein: acc.protein + (meal.protein_g ?? 0),
        carbs: acc.carbs + (meal.carbs_g ?? 0),
        fat: acc.fat + (meal.fat_g ?? 0),
      };
    },
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

export function formatPortionLabel(
  amount: number | null,
  unit?: ServingUnit | null,
): string {
  return formatServingLabel(amount, unit ?? 'g');
}

export function formatMacroSummaryLine(totals: MacroTotals): string {
  const { proteins_label: protein, carbs_label: carbs, fats_label: fat } = currentTexts().nutrition;
  return `${Math.round(totals.kcal)} kcal • ${decimal(totals.protein, 2)} ${protein[0]} | ${decimal(totals.carbs, 2)} ${carbs[0]} | ${decimal(totals.fat, 2)} ${fat[0]}`;
}
