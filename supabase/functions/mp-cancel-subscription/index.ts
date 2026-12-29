// Edge Function: mp-cancel-subscription
// Cancela una suscripción recurrente de Mercado Pago (Preapproval). Usada por
// dos puntos de entrada: el alumno cancelando la propia (mobile) y el
// entrenador cancelando la de un alumno suyo (panel web).
//
// Secrets requeridos: MP_ACCESS_TOKEN (fallback), MP_CLIENT_ID/SECRET (no
// necesarios acá, solo lectura de token existente — no se refresca).

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { paidUntil } from '../_shared/billing.ts';
import { cors, json } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') {
    return json({ error: 'Método no permitido' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const mpToken = Deno.env.get('MP_ACCESS_TOKEN') ?? '';

  const authHeader = req.headers.get('Authorization') ?? '';
  const supabaseAuth = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await supabaseAuth.auth.getUser();
  if (userError || !userData.user) {
    return json({ error: 'No autenticado' }, 401);
  }
  const callerId = userData.user.id;

  const { subscription_id } = (await req.json()) as { subscription_id?: string };
  if (!subscription_id) {
    return json({ error: 'subscription_id requerido' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: subscription, error: subError } = await admin
    .from('subscriptions')
    .select('id, user_id, status, mp_preapproval_id, expires_at')
    .eq('id', subscription_id)
    .maybeSingle();
  if (subError || !subscription) {
    return json({ error: 'Suscripción no encontrada' }, 404);
  }

  const { data: callerProfile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', callerId)
    .maybeSingle();

  const { data: studentProfile } = await admin
    .from('profiles')
    .select('trainer_id')
    .eq('id', subscription.user_id)
    .maybeSingle();

  const isSelf = subscription.user_id === callerId;
  const isAdmin = callerProfile?.role === 'admin';
  const isOwnTrainer = callerProfile?.role === 'trainer' && studentProfile?.trainer_id === callerId;

  if (!isSelf && !isAdmin && !isOwnTrainer) {
    return json({ error: 'No autorizado' }, 403);
  }

  if (!subscription.mp_preapproval_id) {
    return json({ error: 'not_a_recurring_subscription' }, 409);
  }

  if (subscription.status === 'cancelled') {
    return json({ ok: true });
  }

  // El token para cancelar es el del entrenador del alumno (la suscripción
  // vive en SU cuenta de MercadoPago).
  let sellerToken = mpToken;
  if (studentProfile?.trainer_id) {
    const { data: mpAccount } = await admin
      .from('trainer_mp_accounts')
      .select('access_token')
      .eq('trainer_id', studentProfile.trainer_id)
      .eq('active', true)
      .maybeSingle();
    if (mpAccount?.access_token) sellerToken = mpAccount.access_token;
  }

  if (!sellerToken) {
    return json({ error: 'trainer_payments_not_configured' }, 409);
  }

  const mpResponse = await fetch(`https://api.mercadopago.com/preapproval/${subscription.mp_preapproval_id}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${sellerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ status: 'cancelled' }),
  });

  if (!mpResponse.ok) {
    const detail = await mpResponse.text();
    console.error('Error cancelando preapproval en Mercado Pago:', detail);
    return json({ error: 'No pudimos cancelar la suscripción en Mercado Pago' }, 502);
  }

  await admin
    .from('subscriptions')
    .update({ status: 'cancelled', mp_status: 'cancelled', expires_at: paidUntil(subscription.expires_at) })
    .eq('id', subscription.id);

  return json({ ok: true });
});
