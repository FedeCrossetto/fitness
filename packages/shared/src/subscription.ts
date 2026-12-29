import type { SubscriptionRow } from './types/database';

type Period = Pick<SubscriptionRow, 'status' | 'started_at' | 'expires_at'>;
type Billing = Pick<SubscriptionRow, 'status' | 'expires_at' | 'mp_preapproval_id' | 'mp_status' | 'apple_original_id' | 'apple_renews'>;

/** Da acceso ahora: activa y sin vencer, o cancelada dentro del período ya pagado (igual que `private.is_live_subscription`). */
export function isLiveSubscription(subscription: Period | null | undefined): boolean {
  if (!subscription) return false;
  const { status, started_at, expires_at } = subscription;
  if (status === 'active') return !expires_at || new Date(expires_at) > new Date();
  return status === 'cancelled' && !!started_at && !!expires_at && new Date(expires_at) > new Date();
}

/** La vigente. El plan con entrenador va primero: ya incluye R3SET Pro. */
export function currentSubscription<T extends Period & { plan: { plan_type: string } | null }>(rows: T[]): T | undefined {
  const live = rows.filter((row) => isLiveSubscription(row));
  return live.find((row) => row.plan?.plan_type !== 'pro') ?? live[0];
}

/** Se cobra sola (con Mercado Pago o con Apple): no hace falta renovarla. */
export function isAutoRenewing(subscription: Billing): boolean {
  if (subscription.apple_original_id) return subscription.apple_renews;
  return subscription.status === 'active' && subscription.mp_preapproval_id !== null && subscription.mp_status !== 'cancelled';
}

/** Días de acceso de más que da el servidor mientras se cobra sola (GRACE_DAYS en _shared/billing.ts). */
const GRACE_DAYS = 5;

/** Cuándo termina el período pagado: ese día se vuelve a cobrar o se corta el acceso. */
export function periodEnd(subscription: Billing): string | null {
  if (!subscription.expires_at || !isAutoRenewing(subscription)) return subscription.expires_at;
  const end = new Date(subscription.expires_at);
  end.setDate(end.getDate() - GRACE_DAYS);
  return new Date(Math.max(end.getTime(), Date.now())).toISOString();
}
