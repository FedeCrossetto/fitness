import { describe, expect, it } from 'vitest';
import type { MealPlanItemRow } from '../types/database';
import { planDayTotals, planFoodsLine, planFoodTotals, planForDate, planWeekday } from './mealPlan';

const item = (over: Partial<MealPlanItemRow>): MealPlanItemRow => ({
  id: 'a', client_id: 'c', trainer_id: 't', meal_type: 'ALM', title: 'x', notes: null, foods: [], days: [],
  energy_kcal: 500, protein_g: 30, carbs_g: 50, fat_g: 10, sort_order: 0, created_at: '2026-01-01', updated_at: '2026-01-01', ...over,
});

describe('plan de comidas', () => {
  it('cuenta los días desde el lunes', () => {
    expect(planWeekday('2026-12-28')).toBe(0);
    expect(planWeekday('2027-01-03')).toBe(6);
  });
  it('muestra lo de ese día, en el orden del día', () => {
    const plan = [item({ id: 'cena', meal_type: 'CEN' }), item({ id: 'lunes', days: [0] }), item({ id: 'martes', days: [1] }), item({ id: 'des', meal_type: 'DES' })];
    expect(planForDate(plan, '2026-12-28').map((i) => i.id)).toEqual(['des', 'lunes', 'cena']);
    expect(planForDate(plan, '2026-12-29').map((i) => i.id)).toEqual(['des', 'martes', 'cena']);
  });
  it('suma el día solo si todas tienen calorías', () => {
    expect(planDayTotals([item({}), item({})])).toEqual({ kcal: 1000, protein: 60, carbs: 100, fat: 20 });
    expect(planDayTotals([item({}), item({ energy_kcal: null })])).toBeNull();
    expect(planDayTotals([])).toBeNull();
  });
  it('suma y describe los alimentos', () => {
    const foods = [
      { name: 'Avena', amount: 60, unit: 'g' as const, kcal: 228, protein: 7.86, carbs: 40, fat: 4 },
      { name: 'Banana', amount: 1, unit: 'unit' as const, kcal: 105, protein: 1.3, carbs: 27, fat: 0.4 },
      { name: 'Canela' },
    ];
    expect(planFoodTotals(foods)).toEqual({ kcal: 333, protein: 9.2, carbs: 67, fat: 4.4 });
    expect(planFoodsLine(foods)).toBe('Avena 60 g · Banana 1 ud. · Canela');
  });
});
