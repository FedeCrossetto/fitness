// Cliente de Strava compartido por las funciones `strava` y `strava-webhook`.
//
// Secrets: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET
// Opcional: STRAVA_API_BASE (Strava muda la API a https://api-v3.strava.com
// a partir del 4/1/2027; se cambia acá sin tocar código).

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { stravaActivityToRow, workoutToStrava, type StravaActivity, type WorkoutToUpload } from './stravaActivity.ts';

export type Admin = ReturnType<typeof createClient>;

const CLIENT_ID = Deno.env.get('STRAVA_CLIENT_ID') ?? '';
const CLIENT_SECRET = Deno.env.get('STRAVA_CLIENT_SECRET') ?? '';
const API_BASE = Deno.env.get('STRAVA_API_BASE') ?? 'https://www.strava.com/api/v3';
const OAUTH_BASE = 'https://www.strava.com/oauth';

/** Días que se muestran, y máximo que Strava permite guardar. */
const WINDOW_DAYS = 7;

export const stravaConfigured = CLIENT_ID !== '' && CLIENT_SECRET !== '';

export interface Connection {
  user_id: string;
  athlete_id: number;
  access_token: string;
  refresh_token: string;
  expires_at: string;
  scope?: string | null;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  scope?: string;
  athlete?: { id: number };
}

export function adminClient(): Admin {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
}

export function authorizeUrl(state: string, redirectUri: string): string {
  const q = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    approval_prompt: 'auto',
    scope: 'activity:read,activity:write',
    state,
  });
  return `${OAUTH_BASE}/mobile/authorize?${q}`;
}

async function tokenRequest(params: Record<string, string>): Promise<{ ok: true; token: TokenResponse } | { ok: false; status: number; body: string }> {
  const res = await fetch(`${OAUTH_BASE}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params }),
  });
  if (!res.ok) return { ok: false, status: res.status, body: await res.text() };
  return { ok: true, token: (await res.json()) as TokenResponse };
}

export function exchangeCode(code: string) {
  return tokenRequest({ grant_type: 'authorization_code', code });
}

/** Borra credenciales y actividades del alumno (política 7.4). */
export async function forgetConnection(admin: Admin, userId: string): Promise<void> {
  await admin.from('strava_activities').delete().eq('user_id', userId);
  await admin.from('strava_uploads').delete().eq('user_id', userId);
  await admin.from('strava_connections').delete().eq('user_id', userId);
}

/** Token vigente, renovándolo si vence en minutos. `null` = el alumno revocó el acceso. */
export async function freshAccessToken(admin: Admin, conn: Connection): Promise<string | null> {
  if (new Date(conn.expires_at).getTime() - Date.now() > 5 * 60 * 1000) return conn.access_token;

  const res = await tokenRequest({ grant_type: 'refresh_token', refresh_token: conn.refresh_token });
  if (res.ok) {
    // Strava rota el refresh token: el anterior deja de servir.
    const { error } = await admin.from('strava_connections').update({
      access_token: res.token.access_token,
      refresh_token: res.token.refresh_token,
      expires_at: new Date(res.token.expires_at * 1000).toISOString(),
    }).eq('user_id', conn.user_id);
    if (error) throw new Error(`strava_save_token: ${error.message}`);
    return res.token.access_token;
  }

  // Otra ejecución pudo haberlo renovado recién.
  const { data } = await admin.from('strava_connections').select('*').eq('user_id', conn.user_id).maybeSingle();
  const latest = data as Connection | null;
  if (!latest) return null;
  if (latest.refresh_token !== conn.refresh_token) return latest.access_token;

  // Solo se olvida la cuenta si Strava rechaza ESTE token; un secreto mal
  // configurado (resource "Application") no debe desconectar a nadie.
  if (res.status === 400 && res.body.includes('RefreshToken')) {
    await forgetConnection(admin, conn.user_id);
    return null;
  }
  throw new Error(`strava_refresh_${res.status}`);
}

export async function stravaGet(path: string, token: string): Promise<Response> {
  return await fetch(`${API_BASE}${path}`, { headers: { Authorization: `Bearer ${token}` } });
}

/** Actividades que subió la propia app: ya están registradas, no hay que ofrecerlas de nuevo. */
async function uploadedIds(admin: Admin, userId: string): Promise<Set<number>> {
  const { data } = await admin.from('strava_uploads').select('activity_id').eq('user_id', userId).not('activity_id', 'is', null);
  return new Set(((data ?? []) as { activity_id: number }[]).map((row) => Number(row.activity_id)));
}

/** Crea la actividad en la cuenta del alumno. */
export async function uploadWorkout(
  admin: Admin,
  conn: Connection,
  log: WorkoutToUpload,
  startLocal: string,
): Promise<'ok' | 'revoked' | 'no_permission'> {
  if (!(conn.scope ?? '').includes('activity:write')) return 'no_permission';
  const token = await freshAccessToken(admin, conn);
  if (!token) return 'revoked';

  // La fila se reserva antes: dos toques seguidos no crean dos actividades.
  const { error: taken } = await admin.from('strava_uploads').insert({ workout_log_id: log.id, user_id: conn.user_id });
  if (taken?.code === '23505') return 'ok';
  if (taken) throw new Error(`strava_upload_row: ${taken.message}`);

  let created = false;
  try {
    const res = await fetch(`${API_BASE}/activities`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(workoutToStrava(log, startLocal)),
    });
    if (res.status === 401) return 'no_permission';
    // 409: Strava ya tiene una actividad en ese horario (por ejemplo, la del reloj).
    if (res.status === 409) { created = true; return 'ok'; }
    if (!res.ok) throw new Error(`strava_upload_${res.status}`);
    created = true;
    const { id } = (await res.json()) as { id: number };
    await admin.from('strava_uploads').update({ activity_id: id }).eq('workout_log_id', log.id);
    // El aviso de Strava pudo llegar antes que esta respuesta.
    await admin.from('strava_activities').delete().eq('id', id).eq('user_id', conn.user_id);
    return 'ok';
  } finally {
    if (!created) await admin.from('strava_uploads').delete().eq('workout_log_id', log.id);
  }
}

export async function saveActivity(admin: Admin, userId: string, activity: StravaActivity): Promise<void> {
  const row = stravaActivityToRow(activity, userId, new Date());
  if (!row || (await uploadedIds(admin, userId)).has(row.id)) return;
  const { error } = await admin.from('strava_activities').upsert(row, { onConflict: 'id' });
  if (error) throw new Error(`strava_save_activity: ${error.message}`);
}

/** Trae los últimos 7 días y reemplaza la copia local. */
export async function syncRecent(admin: Admin, conn: Connection): Promise<'ok' | 'revoked'> {
  const token = await freshAccessToken(admin, conn);
  if (!token) return 'revoked';
  const after = Math.floor(Date.now() / 1000) - WINDOW_DAYS * 86_400;
  const res = await stravaGet(`/athlete/activities?after=${after}&per_page=100`, token);
  if (res.status === 401) {
    await forgetConnection(admin, conn.user_id);
    return 'revoked';
  }
  if (!res.ok) throw new Error(`strava_activities_${res.status}`);

  const now = new Date();
  const uploaded = await uploadedIds(admin, conn.user_id);
  const rows = ((await res.json()) as StravaActivity[])
    .map((a) => stravaActivityToRow(a, conn.user_id, now))
    .filter((r) => r !== null && !uploaded.has(r.id));
  if (rows.length > 0) {
    const { error } = await admin.from('strava_activities').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`strava_save_activities: ${error.message}`);
  }
  // Lo que ya no vino fue borrado en Strava o quedó fuera de la ventana.
  let stale = admin.from('strava_activities').delete().eq('user_id', conn.user_id);
  if (rows.length > 0) stale = stale.not('id', 'in', `(${rows.map((r) => r.id).join(',')})`);
  await stale;
  await admin.from('strava_connections').update({ last_sync_at: now.toISOString() }).eq('user_id', conn.user_id);
  return 'ok';
}

/** Revoca el permiso en Strava. El borrado local no depende de que responda. */
export async function revokeAtStrava(refreshToken: string): Promise<void> {
  try {
    await fetch(`${OAUTH_BASE}/revoke`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${CLIENT_ID}:${CLIENT_SECRET}`)}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ token: refreshToken, token_type_hint: 'refresh_token' }),
    });
  } catch (err) {
    console.error('[strava] revoke:', err instanceof Error ? err.message : err);
  }
}
