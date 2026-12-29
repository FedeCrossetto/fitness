import type { PlanRow } from '../types/database';
import { decimalText } from './number';

/** Meses que cubre un plan (los planes se guardan en días de 30). */
export const planMonths = (plan: PlanRow): number => Math.max(1, Math.round(plan.duration_days / 30));

/** $ 44.999. A mano porque Hermes no trae los separadores de es-AR en todos los teléfonos. */
export const formatPesos = (amount: number): string => `$${Math.round(amount).toString().replace(/\B(?=(\d{3})+$)/g, '.')}`;

/** USD 4 · USD 2,50 */
export const formatUsd = (amount: number): string => `USD ${Number.isInteger(amount) ? amount : decimalText(amount.toFixed(2))}`;

/** Cuántos meses quedan gratis pagando el plan largo en vez del corto. */
export function savedMonths(monthly: number, long: { price: number; months: number }): number {
  return monthly > 0 ? Math.round(long.months - long.price / monthly) : 0;
}
