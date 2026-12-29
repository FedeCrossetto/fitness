import { BODY_MEASUREMENT_LIMITS, type BodyMeasurementField } from '@reset-fitness/shared';
import { anyClient } from '../lib/supabase';
import type { BodyMeasurementRow } from '../types/database';
import { toISODate, todayISO } from '../lib/dates';

type ConsultationAnswer = { label: string; answer: string | string[] };

const FIELDS = Object.keys(BODY_MEASUREMENT_LIMITS) as BodyMeasurementField[];

type MeasurementPayload = Omit<BodyMeasurementRow, 'id' | 'created_at' | 'updated_at'>;

/** Combina lo nuevo con la fila del día: lo que no viene queda como estaba y null lo borra. */
export function mergeMeasurementFields(
  existing: BodyMeasurementRow | undefined,
  incoming: Partial<BodyMeasurementRow>,
  userId: string,
  date: string,
): MeasurementPayload {
  const values = Object.fromEntries(FIELDS.map((field) => [field, (incoming[field] === undefined ? existing?.[field] : incoming[field]) ?? null]));
  return { ...(values as Pick<BodyMeasurementRow, BodyMeasurementField>), user_id: userId, date, gender: incoming.gender ?? existing?.gender ?? null };
}

export const isEmptyMeasurement = (row: MeasurementPayload): boolean => FIELDS.every((field) => row[field] === null);

/** Si el onboarding guardó peso solo en la consulta, lo migra a body_measurements. */
export async function backfillWeightFromConsultation(
  userId: string,
  measurements: BodyMeasurementRow[],
  upsert: (payload: MeasurementPayload) => Promise<BodyMeasurementRow | null>,
): Promise<BodyMeasurementRow[]> {
  if (measurements.some((m) => m.weight_kg !== null)) return measurements;

  const { data: row } = await anyClient
    .from('consultation_responses')
    .select('responses, submitted_at')
    .eq('client_id', userId)
    .maybeSingle();

  if (!row?.responses || !Array.isArray(row.responses)) return measurements;

  const responses = row.responses as ConsultationAnswer[];
  const weightRaw = responses.find((r) => r.label === 'Peso actual (kg)')?.answer;
  const sexRaw = responses.find((r) => r.label === 'Sexo')?.answer;
  const weightStr = typeof weightRaw === 'string' ? weightRaw : '';
  const weight = Number.parseFloat(weightStr.replace(',', '.'));
  const gender =
    sexRaw === 'Masculino' ? ('male' as const)
    : sexRaw === 'Femenino' ? ('female' as const)
    : null;

  if (!Number.isFinite(weight) || weight <= 0 || !gender) return measurements;

  const date =
    typeof row.submitted_at === 'string'
      ? toISODate(new Date(row.submitted_at))
      : todayISO();

  const saved = await upsert(mergeMeasurementFields(undefined, { gender, weight_kg: weight }, userId, date));
  if (!saved) return measurements;

  const rest = measurements.filter((m) => m.id !== saved.id);
  return [saved, ...rest].sort((a, b) => (a.date < b.date ? 1 : -1));
}
