import { i, type BodyMeasurementValidationFailure, type Translations } from '@reset-fitness/shared';

export function formatMeasurementValidationError({ field, min, max, unit }: BodyMeasurementValidationFailure, t: Translations): string {
  return i(t.progress.measurements_out_of_range, { label: t.progress.measure_names[field], min, max, unit });
}
