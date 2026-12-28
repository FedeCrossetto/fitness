// Edge Function: strava-webhook
// Avisos de Strava: actividad nueva, editada o borrada, y acceso revocado.
// Deploy con --no-verify-jwt.
//
// Los avisos no vienen firmados, así que se tratan solo como una pista: antes de
// guardar o borrar algo se confirma contra la API de Strava.
//
// Secrets: STRAVA_VERIFY_TOKEN (alta de la suscripción), STRAVA_SUBSCRIPTION_ID

import {
  type Admin, adminClient, type Connection, forgetConnection, freshAccessToken, saveActivity, stravaGet,
} from '../_shared/strava.ts';

const VERIFY_TOKEN = Deno.env.get('STRAVA_VERIFY_TOKEN');
const SUBSCRIPTION_ID = Deno.env.get('STRAVA_SUBSCRIPTION_ID');

interface StravaEvent {
  object_type?: 'activity' | 'athlete';
  object_id?: number;
  aspect_type?: 'create' | 'update' | 'delete';
  owner_id?: number;
  subscription_id?: number;
}

async function handle(event: StravaEvent): Promise<void> {
  if (typeof event.owner_id !== 'number' || typeof event.object_id !== 'number') return;
  const admin: Admin = adminClient();
  const { data } = await admin.from('strava_connections').select('*').eq('athlete_id', event.owner_id).maybeSingle();
  if (!data) return;
  const conn = data as Connection;
  const token = await freshAccessToken(admin, conn);
  if (!token) return;

  if (event.object_type === 'athlete') {
    // Revocación: si el token ya no sirve, es cierta.
    const res = await stravaGet('/athlete', token);
    if (res.status === 401) await forgetConnection(admin, conn.user_id);
    return;
  }

  const res = await stravaGet(`/activities/${event.object_id}`, token);
  if (res.ok) await saveActivity(admin, conn.user_id, await res.json());
  else if (res.status === 404) await admin.from('strava_activities').delete().eq('id', event.object_id).eq('user_id', conn.user_id);
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const ok = !!VERIFY_TOKEN && url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === VERIFY_TOKEN;
    if (!ok) return new Response('forbidden', { status: 403 });
    return new Response(JSON.stringify({ 'hub.challenge': url.searchParams.get('hub.challenge') }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (req.method !== 'POST') return new Response('method', { status: 405 });

  const event = (await req.json().catch(() => null)) as StravaEvent | null;
  if (event && SUBSCRIPTION_ID && String(event.subscription_id) === SUBSCRIPTION_ID) {
    // Strava exige responder en 2 segundos: el trabajo sigue en segundo plano.
    // @ts-ignore EdgeRuntime existe en Supabase Edge Functions.
    EdgeRuntime.waitUntil(handle(event).catch((err) => console.error('[strava-webhook]', err.message)));
  }
  return new Response('ok');
});
