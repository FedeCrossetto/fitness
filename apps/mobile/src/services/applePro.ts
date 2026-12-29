import { appStore, type StoreProduct } from '../../modules/reset-store';
import { supabase } from '../lib/supabase';

/**
 * R3SET Pro con la compra dentro de la app de Apple: cobra Apple, a la tarjeta de la cuenta de la
 * persona. La Edge Function `apple-pro` confirma cada compra con Apple antes de dar acceso.
 */

export type { StoreProduct };
export type AppleStatus = 'active' | 'inactive' | 'other_account';

/** Los productos se llaman así en App Store Connect (ver supabase/APPLE_PRO.md). */
const productId = (planId: string): string => `com.fedecrossetto.resetfitness.${planId}`;

/** Donde la persona cancela o cambia lo que paga por el App Store. */
export const APPLE_SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions';

export const hasAppStore = appStore !== null;

async function callServer<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>('apple-pro', { body });
  if (error || !data) throw error ?? new Error('Sin respuesta');
  return data;
}

/**
 * Precios del App Store por plan. null = acá no se puede cobrar con Apple: es Android, los productos
 * todavía no están cargados o el servidor no puede confirmar la compra. En ese caso se usa Mercado Pago.
 */
export async function fetchStorePrices(planIds: string[]): Promise<Map<string, StoreProduct> | null> {
  if (!appStore || planIds.length === 0) return null;
  try {
    const [{ ready }, products] = await Promise.all([callServer<{ ready: boolean }>({ check: true }), appStore.getProducts(planIds.map(productId))]);
    const byPlan = new Map(planIds.flatMap((id) => products.filter((p) => p.id === productId(id)).map((p) => [id, p] as const)));
    return ready && byPlan.size === planIds.length ? byPlan : null;
  } catch (error) {
    if (__DEV__) console.warn('[applePro] precios', error);
    return null;
  }
}

/** Confirma una transacción con el servidor. Solo entonces se da por terminada: si falla, se reintenta al abrir la app. */
async function confirm(transactionId: string): Promise<AppleStatus> {
  const { status } = await callServer<{ status: AppleStatus }>({ transaction_id: transactionId });
  await appStore?.finish(transactionId);
  return status;
}

/** Abre la compra de Apple. 'unconfirmed' = Apple cobró, pero todavía no se pudo confirmar. */
export async function buyWithApple(planId: string, userId: string): Promise<AppleStatus | 'pending' | 'cancelled' | 'unconfirmed'> {
  if (!appStore) throw new Error('No hay App Store en este dispositivo.');
  const result = await appStore.purchase(productId(planId), userId);
  if (result.status !== 'purchased') return result.status;
  for (const wait of [0, 2000, 5000]) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      return await confirm(result.id);
    } catch (error) {
      if (__DEV__) console.warn('[applePro] confirmar', error);
    }
  }
  return 'unconfirmed';
}

/** Confirma lo que haya quedado pendiente y escucha renovaciones mientras la app está abierta. */
export function watchApplePurchases(): () => void {
  if (!appStore) return () => undefined;
  const settle = (id: string): void => {
    confirm(id).catch((error: unknown) => { if (__DEV__) console.warn('[applePro] pendiente', error); });
  };
  const subscription = appStore.addListener('onTransaction', ({ id }) => settle(id));
  void appStore.getUnfinished().then((ids) => ids.forEach(settle), () => undefined);
  return () => subscription.remove();
}

/** "Restaurar compras": busca en el App Store lo que la persona ya paga y lo activa en esta cuenta. */
export async function restoreApplePurchases(): Promise<AppleStatus> {
  if (!appStore) return 'inactive';
  const statuses = await Promise.all((await appStore.restore()).map(confirm));
  return (['active', 'other_account'] as const).find((status) => statuses.includes(status)) ?? 'inactive';
}

/** Vuelve a preguntarle a Apple por la suscripción guardada, por si la persona la canceló desde el iPhone. */
export async function refreshAppleSubscription(): Promise<void> {
  await callServer({}).catch(() => undefined);
}
