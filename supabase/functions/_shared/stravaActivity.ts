// Conversión de una actividad de Strava a la fila local. Sin dependencias.

export interface StravaActivity {
  id: number;
  name?: string;
  sport_type?: string;
  type?: string;
  start_date?: string;
  start_date_local?: string;
  distance?: number;
  moving_time?: number;
  elapsed_time?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  total_elevation_gain?: number;
  device_name?: string;
}

export interface StravaActivityRow {
  id: number;
  user_id: string;
  name: string;
  sport_type: string;
  start_at: string;
  local_date: string;
  distance_m: number | null;
  moving_seconds: number | null;
  elapsed_seconds: number | null;
  average_hr: number | null;
  max_hr: number | null;
  elevation_m: number | null;
  /** Reloj o equipo de origen: hay que darle crédito (ej. Garmin). */
  device_name: string | null;
  fetched_at: string;
}

/** Lo que hace falta de un entrenamiento para subirlo. */
export interface WorkoutToUpload {
  id: string;
  workout_name: string;
  workout_type: string | null;
  cardio_activity: string | null;
  duration_seconds: number | null;
  elapsed_seconds: number | null;
  duration_min: number | null;
  distance: number | null;
  distance_unit: string | null;
}

/** La app guarda el deporte con su nombre en español o inglés. */
function stravaSportType({ workout_type, cardio_activity }: WorkoutToUpload): string {
  if (workout_type !== 'cardio') return 'WeightTraining';
  const name = cardio_activity ?? '';
  if (/corr|run|cinta|treadmill/i.test(name)) return 'Run';
  if (/bici|cicl|bike|cycl/i.test(name)) return 'Ride';
  if (/nada|nata|swim/i.test(name)) return 'Swim';
  if (/rem|row/i.test(name)) return 'Rowing';
  if (/camin|walk/i.test(name)) return 'Walk';
  return 'Workout';
}

/** `startLocal` es la hora del teléfono, sin zona: "2026-12-29T18:30:00". */
export function workoutToStrava(log: WorkoutToUpload, startLocal: string): Record<string, string> {
  const seconds = log.duration_seconds ?? log.elapsed_seconds ?? (log.duration_min ?? 0) * 60;
  const meters = log.distance ? log.distance * (log.distance_unit === 'mi' ? 1609.344 : 1000) : 0;
  return {
    name: log.workout_name,
    sport_type: stravaSportType(log),
    start_date_local: startLocal,
    elapsed_time: String(Math.max(60, Math.round(seconds))),
    ...(meters > 0 ? { distance: String(Math.round(meters)) } : {}),
  };
}

const pos = (n: number | undefined): number | null => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null);
const int = (n: number | undefined): number | null => (pos(n) == null ? null : Math.round(n!));

export function stravaActivityToRow(a: StravaActivity, userId: string, now: Date): StravaActivityRow | null {
  if (!a || typeof a.id !== 'number' || !a.start_date) return null;
  return {
    id: a.id,
    user_id: userId,
    name: a.name?.trim() || 'Actividad',
    sport_type: a.sport_type ?? a.type ?? 'Workout',
    start_at: a.start_date,
    // `start_date_local` viene con "Z" pero ya es hora local: se toma la fecha literal.
    local_date: (a.start_date_local ?? a.start_date).slice(0, 10),
    distance_m: pos(a.distance),
    moving_seconds: int(a.moving_time),
    elapsed_seconds: int(a.elapsed_time),
    average_hr: pos(a.average_heartrate),
    max_hr: pos(a.max_heartrate),
    elevation_m: pos(a.total_elevation_gain),
    device_name: a.device_name?.trim() || null,
    fetched_at: now.toISOString(),
  };
}
