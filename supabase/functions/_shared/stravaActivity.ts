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
