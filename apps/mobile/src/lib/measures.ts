import { BODY_MEASUREMENT_LIMITS, type BodyMeasurementField } from '@reset-fitness/shared';
import type { BodyMeasurementRow } from '../types/database';
import { decimal } from './number';

/** Lo que se puede medir, en el orden en que se muestra. */
export const MEASURES = [
  'weight_kg', 'body_fat_pct', 'lean_body_mass_kg', 'waist_cm', 'abdomen_cm', 'hips_cm', 'chest_cm', 'shoulder_cm', 'neck_cm',
  'left_bicep_cm', 'right_bicep_cm', 'left_forearm_cm', 'right_forearm_cm', 'left_thigh_cm', 'right_thigh_cm', 'left_calf_cm', 'right_calf_cm',
] as const satisfies readonly BodyMeasurementField[];
export type Measure = (typeof MEASURES)[number];

export const measureUnit = (measure: Measure): string => BODY_MEASUREMENT_LIMITS[measure].unit;

export function formatMeasure(measure: Measure, value: number): string {
  const unit = measureUnit(measure);
  return `${decimal(value)}${unit === '%' ? '' : ' '}${unit}`;
}

/** Diferencia con signo: "+1,5 kg", "−2 cm". Vacío si no cambió. */
export function formatMeasureChange(measure: Measure, change: number): string {
  const rounded = Math.round(change * 10) / 10;
  return rounded === 0 ? '' : `${rounded > 0 ? '+' : '−'}${formatMeasure(measure, Math.abs(rounded))}`;
}

export interface MeasureEntry { date: string; value: number }

/** Las cargas de una medida, de la más nueva a la más vieja. */
export function measureHistory(rows: BodyMeasurementRow[], measure: Measure): MeasureEntry[] {
  return rows.flatMap((row) => { const value = row[measure]; return value == null ? [] : [{ date: row.date, value }]; });
}

export function parseMeasure(text: string): number | null {
  const value = Number.parseFloat(text.trim().replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : null;
}
