import { createClient } from 'jsr:@supabase/supabase-js@2';

export type Admin = ReturnType<typeof createClient>;
type Plan = { duration_days: number; plan_type: string } | null;

const DAY = 24 * 60 * 60 * 1000;
/** Días de más sobre cada período cobrado, para tolerar un cobro que llega tarde. */
export const GRACE_DAYS = 5;

/** Los planes con entrenador se cobran todos los meses; Pro, una vez por período (mes o año). */
export function billedMonths(plan: Plan): number {
  return plan?.plan_type === 'pro' ? Math.max(1, Math.round(Number(plan.duration_days) / 30)) : 1;
}

/** Hasta cuándo da acceso un cobro hecho ahora. */
export function accessUntil(plan: Plan): string {
  const months = billedMonths(plan);
  return new Date(Date.now() + ((months === 1 ? 30 : Math.ceil(months * 30.5)) + GRACE_DAYS) * DAY).toISOString();
}

/** Al cancelar, el acceso sigue hasta el final del período pagado (sin los días de tolerancia). */
export function paidUntil(expiresAt: string | null): string {
  return new Date(Math.max(Date.now(), new Date(expiresAt ?? 0).getTime() - GRACE_DAYS * DAY)).toISOString();
}

interface MpSubscription { id: string; mp_preapproval_id: string }

/** Lo que Mercado Pago le sigue cobrando solo a la persona. */
export async function chargingSubscriptions(admin: Admin, userId: string): Promise<MpSubscription[]> {
  const { data, error } = await admin
    .from('subscriptions')
    .select('id, mp_preapproval_id')
    .eq('user_id', userId)
    .in('mp_status', ['authorized', 'processed', 'approved', 'paused'])
    .not('mp_preapproval_id', 'is', null);
  if (error) throw error;
  return (data ?? []) as MpSubscription[];
}

/** Corta una suscripción en Mercado Pago. false = no se pudo y se sigue cobrando. */
export async function stopSubscription(admin: Admin, token: string, subscription: MpSubscription): Promise<boolean> {
  const url = `https://api.mercadopago.com/preapproval/${subscription.mp_preapproval_id}`;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const response = await fetch(url, { method: 'PUT', headers, body: JSON.stringify({ status: 'cancelled' }) });
  if (!response.ok) {
    // También rechaza el pedido si la persona ya la había cancelado desde su cuenta de Mercado Pago.
    // 404: es de otra cuenta de Mercado Pago, de antes de que el entrenador la cambiara; desde acá no hay qué cortar.
    const check = await fetch(url, { headers });
    const current = (await check.json().catch(() => null)) as { status?: string } | null;
    if (check.status !== 404 && current?.status !== 'cancelled') {
      console.error('No se pudo cortar la suscripción', subscription.mp_preapproval_id, await response.text());
      return false;
    }
  }
  await admin.from('subscriptions').update({ mp_status: 'cancelled' }).eq('id', subscription.id);
  return true;
}

/** Corta las otras suscripciones de la persona, para que un cambio de plan no se cobre dos veces. */
export async function stopOtherSubscriptions(admin: Admin, token: string, userId: string, keepId: string): Promise<void> {
  for (const old of await chargingSubscriptions(admin, userId)) {
    if (old.id !== keepId) await stopSubscription(admin, token, old);
  }
}

/** Token de Mercado Pago del entrenador, renovado si está por vencer. */
export async function trainerToken(admin: Admin, trainerId: string): Promise<string | null> {
  const { data } = await admin
    .from('trainer_mp_accounts')
    .select('access_token, refresh_token, token_expires_at')
    .eq('trainer_id', trainerId)
    .eq('active', true)
    .maybeSingle();
  const account = data as { access_token: string; refresh_token: string | null; token_expires_at: string | null } | null;
  if (!account?.access_token) return null;
  const clientId = Deno.env.get('MP_CLIENT_ID');
  const clientSecret = Deno.env.get('MP_CLIENT_SECRET');
  const expires = account.token_expires_at ? new Date(account.token_expires_at).getTime() : 0;
  if (!expires || expires - Date.now() > DAY || !account.refresh_token || !clientId || !clientSecret) return account.access_token;
  const response = await fetch('https://api.mercadopago.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, grant_type: 'refresh_token', refresh_token: account.refresh_token }),
  });
  if (!response.ok) return account.access_token;
  const fresh = (await response.json()) as { access_token: string; refresh_token?: string; expires_in?: number };
  await admin.from('trainer_mp_accounts').update({
    access_token: fresh.access_token,
    refresh_token: fresh.refresh_token ?? account.refresh_token,
    token_expires_at: fresh.expires_in ? new Date(Date.now() + fresh.expires_in * 1000).toISOString() : null,
    updated_at: new Date().toISOString(),
  }).eq('trainer_id', trainerId);
  return fresh.access_token;
}

export interface ProgramPayment { id: number; status: string; external_reference?: string; transaction_amount?: number }
/** Referencia con la que viaja a Mercado Pago la compra de un programa. */
export const PROGRAM_REF = 'program:';

/** Entrega (o da de baja, si se devolvió el dinero) el programa de un pago. */
export async function settleProgramPayment(admin: Admin, payment: ProgramPayment): Promise<'approved' | 'refunded' | 'pending'> {
  const id = payment.external_reference!.slice(PROGRAM_REF.length);
  const refunded = payment.status === 'refunded' || payment.status === 'charged_back';
  if (payment.status !== 'approved' && !refunded) return 'pending';
  const { data } = await admin.from('program_purchases').select('price_ars').eq('id', id).maybeSingle();
  const purchase = data as { price_ars: number } | null;
  if (!purchase || (!refunded && Number(payment.transaction_amount ?? 0) < Number(purchase.price_ars))) {
    console.error('Pago de programa que no coincide con la compra', payment.id);
    return 'pending';
  }
  const { error } = await admin.rpc('settle_program_purchase', { p_purchase: id, p_payment: String(payment.id), p_refunded: refunded });
  if (error) throw error;
  return refunded ? 'refunded' : 'approved';
}
