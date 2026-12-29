import { currentSubscription } from '@reset-fitness/shared';
import { supabase } from '../lib/supabase';
import type { PlanRow, SubscriptionRow } from '../types/database';

/**
 * Pagos con Mercado Pago. Todo cobro lo crea y lo confirma el servidor (Edge
 * Functions `mp-*`); la app abre el link de pago y pregunta cómo salió.
 */

/** Misma lógica que private.my_trainer_id(): el entrenador dueño de los precios. */
async function resolvePlanTrainerId(userId: string): Promise<string | null> {
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('trainer_id, role')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!profile) return null;
  if (profile.role === 'trainer' || profile.role === 'admin') return userId;
  return profile.trainer_id;
}

export interface PlanCatalog {
  base: PlanRow[];
  pro: PlanRow[];
}

/** Planes a la venta, del más corto al más largo. La Mentoría no se compra: la activa el entrenador después de la evaluación. */
export async function fetchPlans(userId: string): Promise<PlanCatalog> {
  const trainerId = await resolvePlanTrainerId(userId);

  // Sin filtro `active` acá: la RLS de `plans` ya devuelve solo los planes
  // built-in (trainer_id null) + los custom del propio entrenador — la
  // visibilidad real (mostrar/ocultar) se resuelve abajo por entrenador,
  // no es un flag global.
  const [{ data: plans, error: plansError }, overridesResult] = await Promise.all([
    supabase.from('plans').select('*').in('plan_type', ['base', 'pro']).order('duration_days'),
    trainerId
      ? supabase
          .from('trainer_plan_prices')
          .select('plan_id, price_ars, active, deleted_at')
          .eq('trainer_id', trainerId)
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (plansError) throw plansError;
  if (overridesResult.error) throw overridesResult.error;

  const overrides = new Map(
    ((overridesResult.data as { plan_id: string; price_ars: number; active: boolean; deleted_at: string | null }[] | null) ?? []).map((o) => [
      o.plan_id,
      o,
    ]),
  );

  const onSale = ((plans as PlanRow[] | null) ?? [])
    .map((plan) => {
      // Pro lo vende la app, no el entrenador.
      const override = plan.plan_type === 'pro' ? undefined : overrides.get(plan.id);
      return {
        ...plan,
        price_ars: override ? Number(override.price_ars) : Number(plan.price_ars),
        // Una frecuencia que el entrenador borró para sí (override.deleted_at)
        // queda inactiva aunque el flag active no lo estuviera.
        active: override ? override.active && !override.deleted_at : !!plan.active,
      };
    })
    .filter((plan) => plan.active);
  return { base: onSale.filter((plan) => plan.plan_type === 'base'), pro: onSale.filter((plan) => plan.plan_type === 'pro') };
}

export type SubscriptionWithPlan = SubscriptionRow & { plan: { name: string; plan_type: string } | null };

export { isAutoRenewing, isLiveSubscription as isLive, periodEnd } from '@reset-fitness/shared';

export function isManualSubscription(subscription: SubscriptionRow): boolean {
  return subscription.mp_status === 'manual';
}

/** La suscripción que cuenta: la vigente (primero una con entrenador) o, si no hay, la última que tuvo. */
export async function fetchSubscription(userId: string): Promise<SubscriptionWithPlan | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*, plan:plans(name, plan_type)')
    .eq('user_id', userId)
    .neq('status', 'pending')
    .order('created_at', { ascending: false })
    .overrideTypes<SubscriptionWithPlan[], { merge: false }>();
  if (error) throw error;
  return currentSubscription(data) ?? data[0] ?? null;
}

/** Tiene un plan con entrenador, que ya incluye Pro, pero Apple le sigue cobrando Pro: solo la persona puede cancelarlo. */
export async function paysProTwice(userId: string): Promise<boolean> {
  const { count } = await supabase
    .from('subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('apple_renews', true)
    .eq('status', 'cancelled');
  return !!count;
}

/** Lo que se está pagando. */
export type CheckoutItem =
  | { kind: 'plan'; id: string; /** Lo cobra Apple; los demás, Mercado Pago. */ pro: boolean }
  | { kind: 'program'; id: string; title: string };

const START_ERROR = 'No pudimos iniciar el pago. Intentá de nuevo.';
const START_ERRORS: Record<string, string> = {
  trainer_payments_not_configured: 'Tu entrenador todavía no habilitó los cobros. Probá más tarde.',
  not_available: 'Este programa ya no está disponible.',
};

/** Crea el pago y devuelve el link de Mercado Pago. `url: null` = ya lo tiene, no hay nada que pagar. */
export async function startOrder(item: CheckoutItem, returnUrl: string): Promise<{ url: string | null; orderId: string | null }> {
  const { data, error } = await supabase.functions.invoke<{
    init_point?: string;
    subscription_id?: string;
    purchase_id?: string;
    already_active?: boolean;
    already_owned?: boolean;
  }>(
    item.kind === 'plan' ? 'mp-create-preapproval' : 'mp-buy-program',
    { body: item.kind === 'plan' ? { plan_id: item.id, return_url: returnUrl } : { program_id: item.id, return_url: returnUrl } },
  );
  if (error || !data) {
    // FunctionsHttpError trae la respuesta real en `context`.
    const body = (await (error as { context?: Response } | null)?.context?.clone().json().catch(() => null)) as { error?: string; detail?: string } | null;
    if (__DEV__) console.warn('[startOrder]', error, body);
    throw new Error(START_ERRORS[body?.error ?? ''] ?? (__DEV__ && body ? `[DEV] ${body.detail ?? body.error}` : START_ERROR));
  }
  const orderId = data.subscription_id ?? data.purchase_id ?? null;
  if (data.already_active || data.already_owned) return { url: null, orderId };
  if (!data.init_point) throw new Error(START_ERROR);
  return { url: data.init_point, orderId };
}

/** Pregunta cómo salió un pago, sin depender del aviso de Mercado Pago. Ante un error de red devuelve false: se reintenta. */
export async function isOrderPaid(item: CheckoutItem, orderId: string): Promise<boolean> {
  if (item.kind === 'plan') {
    const result = await syncSubscription(orderId);
    return result?.status === 'active' || result?.mp_status === 'authorized';
  }
  const { data } = await supabase.functions.invoke<{ status: string }>('mp-buy-program', { body: { purchase_id: orderId } });
  return data?.status === 'approved';
}

/** Activación PULL: consulta el estado real del preapproval contra MP y activa
 * la suscripción si está autorizada, sin depender del webhook. Devuelve el
 * estado resultante. Silenciosa ante errores (el polling reintenta). */
export async function syncSubscription(
  subscriptionId?: string,
): Promise<{ status: string | null; mp_status: string | null } | null> {
  const { data, error } = await supabase.functions.invoke<{ status: string | null; mp_status: string | null }>(
    'mp-sync-subscription',
    { body: subscriptionId ? { subscription_id: subscriptionId } : {} },
  );
  if (error || !data) {
    if (__DEV__) console.warn('[syncSubscription] error:', error);
    return null;
  }
  return data;
}

/** Cancela la suscripción recurrente en Mercado Pago (el alumno cancela la propia). */
export async function cancelSubscription(subscriptionId: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
    'mp-cancel-subscription',
    { body: { subscription_id: subscriptionId } },
  );
  if (error || !data?.ok) {
    throw new Error('No pudimos cancelar la suscripción. Intentá de nuevo.');
  }
}
