// Edge Function: apple-pro
// Reset Pro pagado en el iPhone con la compra dentro de la app.
// No se confía en lo que manda el teléfono ni en el aviso que llega: con el id de la
// transacción se le pregunta a Apple y se guarda lo que Apple responde.
//
// La app (con la sesión de la persona) manda:
//   { check: true }      → { ready }: están los secrets, así no se cobra algo que no se puede confirmar
//   { transaction_id }   → { status: 'active' | 'inactive' | 'other_account' }
//   {}                   → vuelve a consultar la suscripción que ya tiene guardada
// Apple (App Store Server Notifications V2, sin Authorization) manda:
//   { signedPayload }
//
// Publicar con --no-verify-jwt. Pasos en supabase/APPLE_PRO.md.
// Secrets: APPLE_ISSUER_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { GRACE_DAYS, stopOtherSubscriptions, trainerToken, type Admin } from '../_shared/billing.ts';

const BUNDLE_ID = 'com.fedecrossetto.resetfitness';
const PLANS = ['pro_monthly', 'pro_yearly'];
/** Producción y, si la compra no está ahí, el entorno de prueba que usan TestFlight y la revisión de Apple. */
const HOSTS = ['https://api.storekit.apple.com', 'https://api.storekit-sandbox.apple.com'];
/** Estados de Apple que dan acceso: activa, o con un cobro fallado dentro del período de gracia. */
const ACTIVE = 1;
const GRACE_PERIOD = 4;
/** Estados en los que Apple sigue intentando cobrar: los dos de arriba y el reintento de cobro. */
const BILLING_RETRY = 3;

interface Transaction {
  bundleId: string;
  /** `<bundle>.<id del plan>` */
  productId: string;
  originalTransactionId: string;
  originalPurchaseDate: number;
  expiresDate: number;
  /** La cuenta de Reset desde la que se compró. */
  appAccountToken?: string;
}
interface Renewal { autoRenewStatus: number; gracePeriodExpiresDate?: number }
interface AppleSubscription { status: number; planId: string; transaction: Transaction; renewal: Renewal }

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const base64Url = (data: Uint8Array) => btoa(String.fromCharCode(...data)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** El contenido de un JWS de Apple, sin revisar la firma: solo se usa lo que Apple respondió por HTTPS. */
const decode = <T>(jws: string): T => JSON.parse(new TextDecoder().decode(bytes(jws.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))));

/** Token para la API de Apple, firmado con la clave de App Store Connect. null = falta configurarla. */
async function appleToken(): Promise<string | null> {
  const [iss, kid, pem] = ['APPLE_ISSUER_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY'].map((name) => Deno.env.get(name));
  if (!iss || !kid || !pem) return null;
  const text = new TextEncoder();
  const iat = Math.floor(Date.now() / 1000);
  const unsigned = [{ alg: 'ES256', kid, typ: 'JWT' }, { iss, iat, exp: iat + 600, aud: 'appstoreconnect-v1', bid: BUNDLE_ID }]
    .map((part) => base64Url(text.encode(JSON.stringify(part)))).join('.');
  const der = bytes(pem.replace(/\\n/g, '').replace(/-----[^-]+-----|\s/g, ''));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(unsigned));
  return `${unsigned}.${base64Url(new Uint8Array(signature))}`;
}

/** La suscripción a Pro de quien hizo esa transacción, según Apple. */
async function askApple(token: string, transactionId: string): Promise<AppleSubscription | null> {
  let failure = '';
  for (const host of HOSTS) {
    const response = await fetch(`${host}/inApps/v1/subscriptions/${encodeURIComponent(transactionId)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (response.ok) {
      const { data } = (await response.json()) as { data: { lastTransactions: { status: number; signedTransactionInfo: string; signedRenewalInfo: string }[] }[] };
      const found = data.flatMap((group) => group.lastTransactions).map((last) => {
        const transaction = decode<Transaction>(last.signedTransactionInfo);
        return { status: last.status, planId: transaction.productId.split('.').at(-1)!, transaction, renewal: decode<Renewal>(last.signedRenewalInfo) };
      }).filter((s) => s.transaction.bundleId === BUNDLE_ID && PLANS.includes(s.planId));
      return found.sort((a, b) => b.transaction.expiresDate - a.transaction.expiresDate)[0] ?? null;
    }
    // Producción no encuentra las compras de prueba (404) y rechaza todo hasta que la app esté publicada (401).
    if (response.status !== 404) failure = `Apple respondió ${response.status}: ${await response.text()}`;
  }
  if (failure) throw new Error(failure);
  return null;
}

/** De quién es: la cuenta desde la que se compró o, si ya no existe, la que la tiene guardada o la que la está usando. */
async function findOwner(admin: Admin, transaction: Transaction, caller: string | null): Promise<{ id: string; trainer_id: string | null } | null> {
  const { data: saved } = await admin.from('subscriptions').select('user_id').eq('apple_original_id', transaction.originalTransactionId).maybeSingle();
  const candidates = [transaction.appAccountToken?.toLowerCase(), (saved as { user_id: string } | null)?.user_id, caller].filter((id): id is string => !!id);
  if (!candidates.length) return null;
  const { data } = await admin.from('profiles').select('id, trainer_id').in('id', candidates);
  const existing = (data ?? []) as { id: string; trainer_id: string | null }[];
  return candidates.map((id) => existing.find((profile) => profile.id === id)).find((profile) => !!profile) ?? null;
}

async function save(admin: Admin, { status, planId, transaction, renewal }: AppleSubscription, caller: string | null): Promise<'active' | 'inactive' | 'other_account'> {
  const owner = await findOwner(admin, transaction, caller);
  if (!owner) return 'inactive';
  const live = status === ACTIVE || status === GRACE_PERIOD;
  const renews = renewal.autoRenewStatus === 1 && (live || status === BILLING_RETRY);
  const paidUntil = status === GRACE_PERIOD ? renewal.gracePeriodExpiresDate ?? transaction.expiresDate : transaction.expiresDate;
  const until = live ? paidUntil + (renews ? GRACE_DAYS * 24 * 60 * 60 * 1000 : 0) : Math.min(paidUntil, Date.now());
  const { data: activeId, error } = await admin.rpc('save_apple_subscription', {
    p_user: owner.id,
    p_plan: planId,
    p_original: transaction.originalTransactionId,
    p_started: new Date(transaction.originalPurchaseDate).toISOString(),
    p_until: new Date(until).toISOString(),
    p_renews: renews,
  });
  if (error) throw error;
  // Si venía pagando Pro con Mercado Pago, que no se le cobre dos veces.
  if (activeId && owner.trainer_id) {
    const mpToken = await trainerToken(admin, owner.trainer_id);
    if (mpToken) await stopOtherSubscriptions(admin, mpToken, owner.id, activeId as string);
  }
  if (caller && caller !== owner.id) return 'other_account';
  return live ? 'active' : 'inactive';
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const body = (await req.json().catch(() => ({}))) as { check?: boolean; transaction_id?: string; signedPayload?: string };
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  let caller: string | null = null;
  let transactionId = body.transaction_id;
  try {
    if (body.signedPayload) {
      const { data } = decode<{ data?: { signedTransactionInfo?: string } }>(body.signedPayload);
      // Los avisos de prueba y los que no son de una compra vienen sin transacción.
      if (!data?.signedTransactionInfo) return json({ ok: true });
      transactionId = decode<Transaction>(data.signedTransactionInfo).originalTransactionId;
    } else {
      const auth = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
      const { data } = await auth.auth.getUser();
      if (!data.user) return json({ error: 'No autenticado' }, 401);
      caller = data.user.id;
    }

    const token = await appleToken();
    if (body.check) return json({ ready: !!token });
    if (!token) return json({ error: 'not_configured' }, 503);
    if (!transactionId) {
      const { data } = await admin.from('subscriptions').select('apple_original_id').eq('user_id', caller!)
        .not('apple_original_id', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
      transactionId = (data as { apple_original_id: string } | null)?.apple_original_id;
    }
    const subscription = transactionId ? await askApple(token, transactionId) : null;
    return json({ status: subscription ? await save(admin, subscription, caller) : 'inactive' });
  } catch (error) {
    // Con un error, Apple vuelve a mandar el aviso más tarde y la app lo reintenta al abrirse.
    console.error('[apple-pro]', error);
    return json({ error: 'apple_failed' }, 502);
  }
});
