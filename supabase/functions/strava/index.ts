// Edge Function: strava
// Acciones del alumno autenticado (POST { action }):
//   status     → { configured }: si la app puede ofrecer la conexión
//   start      → URL de autorización de Strava
//   finish     → canjea { code, state, scope } por los tokens y sincroniza
//   sync       → trae los últimos 7 días
//   upload     → sube el entrenamiento { log_id, start_local } a la cuenta del alumno
//   disconnect → revoca en Strava y borra todo lo guardado
//
// El canje lo hace la app con sesión iniciada (no el callback) para que un link
// de autorización ajeno no pueda vincular la cuenta de Strava de otra persona.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import {
  adminClient, authorizeUrl, type Connection, exchangeCode, forgetConnection, revokeAtStrava, stravaConfigured, syncRecent, uploadWorkout,
} from '../_shared/strava.ts';
import type { WorkoutToUpload } from '../_shared/stravaActivity.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const authed = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: userData, error: userError } = await authed.auth.getUser();
  if (userError || !userData.user) return json({ error: 'no_auth' }, 401);
  const userId = userData.user.id;

  const body = (await req.json().catch(() => ({}))) as {
    action?: string; code?: string; state?: string; scope?: string; log_id?: string; start_local?: string;
  };
  const admin = adminClient();

  // Desconectar funciona aunque falten los secretos: el borrado no puede fallar.
  if (body.action === 'disconnect') {
    const { data } = await admin.from('strava_connections').select('*').eq('user_id', userId).maybeSingle();
    if (data && stravaConfigured) await revokeAtStrava((data as Connection).refresh_token);
    await forgetConnection(admin, userId);
    return json({ ok: true });
  }

  if (body.action === 'status') return json({ configured: stravaConfigured });
  if (!stravaConfigured) return json({ error: 'not_configured' });

  try {
    if (body.action === 'start') {
      const state = crypto.randomUUID();
      const { error } = await admin.from('strava_oauth_states').insert({ state, user_id: userId });
      if (error) return json({ error: 'state' }, 500);
      return json({ url: authorizeUrl(state, `${SUPABASE_URL}/functions/v1/strava-callback`) });
    }

    if (body.action === 'finish') {
      if (!body.code || !body.state) return json({ error: 'invalid' }, 400);
      const { data: stateRow } = await admin
        .from('strava_oauth_states').delete().eq('state', body.state).eq('user_id', userId).select('created_at').maybeSingle();
      const createdAt = (stateRow as { created_at: string } | null)?.created_at;
      if (!createdAt || Date.now() - new Date(createdAt).getTime() > 15 * 60 * 1000) return json({ error: 'expired' });
      // El alumno puede destildar permisos en la pantalla de Strava.
      if (!(body.scope ?? '').split(/[ ,]+/).some((s) => s.startsWith('activity:read'))) return json({ error: 'missing_scope' });

      const res = await exchangeCode(body.code);
      if (!res.ok || !res.token.athlete?.id) {
        console.error('[strava] token:', res.ok ? 'sin atleta' : res.status);
        return json({ error: 'exchange' });
      }
      const { token } = res;
      const { data: owner } = await admin
        .from('strava_connections').select('user_id').eq('athlete_id', token.athlete!.id).maybeSingle();
      if (owner && (owner as { user_id: string }).user_id !== userId) return json({ error: 'in_use' });

      await forgetConnection(admin, userId);
      const conn: Connection = {
        user_id: userId,
        athlete_id: token.athlete!.id,
        access_token: token.access_token,
        refresh_token: token.refresh_token,
        expires_at: new Date(token.expires_at * 1000).toISOString(),
      };
      const { error } = await admin.from('strava_connections').insert({ ...conn, scope: body.scope });
      if (error) return json({ error: 'save' }, 500);
      // Si la primera sincronización falla, la cuenta igual queda conectada.
      await syncRecent(admin, conn).catch((err) => console.error('[strava] sync inicial:', err.message));
      return json({ ok: true });
    }

    if (body.action === 'upload') {
      if (!body.log_id || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(body.start_local ?? '')) return json({ error: 'invalid' }, 400);
      const [{ data: log }, { data: conn }] = await Promise.all([
        admin.from('workout_logs')
          .select('id, workout_name, workout_type, cardio_activity, duration_seconds, elapsed_seconds, duration_min, distance, distance_unit')
          .eq('id', body.log_id).eq('user_id', userId).maybeSingle(),
        admin.from('strava_connections').select('*').eq('user_id', userId).maybeSingle(),
      ]);
      if (!log) return json({ error: 'invalid' }, 400);
      if (!conn) return json({ error: 'not_connected' });
      const result = await uploadWorkout(admin, conn as Connection, log as WorkoutToUpload, body.start_local!);
      return json(result === 'ok' ? { ok: true } : { error: result });
    }

    if (body.action === 'sync') {
      const { data } = await admin.from('strava_connections').select('*').eq('user_id', userId).maybeSingle();
      if (!data) return json({ error: 'not_connected' });
      const result = await syncRecent(admin, data as Connection);
      return json(result === 'ok' ? { ok: true } : { error: 'revoked' });
    }
  } catch (err) {
    console.error('[strava]', body.action, err instanceof Error ? err.message : err);
    return json({ error: 'strava_unavailable' }, 502);
  }
  return json({ error: 'action' }, 400);
});
