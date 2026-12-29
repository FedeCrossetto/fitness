import { create } from 'zustand';
import { Linking } from 'react-native';
import * as AuthSession from 'expo-auth-session';
import { en, es } from '@reset-fitness/shared';
import { buyWithApple } from '../services/applePro';
import { startOrder, type CheckoutItem } from '../services/payments';
import { useAuthStore } from './authStore';
import { useI18nStore } from './i18nStore';
import { useUiStore } from './uiStore';

/**
 * Pago en curso. Está en un store para que el RootNavigator muestre el resultado
 * por encima de todo: aunque el servidor ya haya activado el plan, la pantalla
 * "aprobado" queda hasta que la persona la confirma.
 *
 * En memoria a propósito: si la app se reinicia a mitad de camino, vuelve a
 * `idle` y la app muestra lo que diga el servidor.
 */
export type CheckoutPhase =
  | 'idle'
  /** Está abierta la compra de Apple, encima de la pantalla de planes. */
  | 'apple'
  | 'processing' | 'approved' | 'rejected';

interface CheckoutState {
  phase: CheckoutPhase;
  item: CheckoutItem | null;
  /** Suscripción o compra creada en el servidor. */
  orderId: string | null;
  /** Página de Mercado Pago de este pago, para volver a abrirla. */
  url: string | null;
  /** Inicia (o reintenta) un pago: la suscripción de Apple para Pro, Mercado Pago en el navegador para el resto. */
  start: (item: CheckoutItem) => Promise<void>;
  setPhase: (phase: CheckoutPhase) => void;
  reset: () => void;
}

export const useCheckoutStore = create<CheckoutState>((set) => ({
  phase: 'idle',
  item: null,
  orderId: null,
  url: null,

  start: async (item) => {
    if (item.kind === 'plan' && item.pro) {
      set({ phase: 'apple', item, orderId: null, url: null });
      set(await payWithApple(item.id) ? { phase: 'approved' } : { phase: 'idle', item: null });
      return;
    }
    // 'processing' va antes del await: la pantalla de resultado aparece enseguida.
    set({ phase: 'processing', item, orderId: null, url: null });
    try {
      // `makeRedirectUri` → `exp://…/--/pago` (Expo Go) o `reset-fitness://pago`
      // (standalone). Es el deep link al que la web /pago ofrece "Volver a la app".
      const { url, orderId } = await startOrder(item, AuthSession.makeRedirectUri({ path: 'pago' }));
      set({ orderId, url });
      if (url) await Linking.openURL(url);
      else set({ phase: 'approved' });
    } catch (err) {
      if (__DEV__) console.warn('[checkout] start error:', err);
      useUiStore.getState().showToast('error', err instanceof Error ? err.message : 'No pudimos iniciar el pago. Intentá de nuevo.');
      set({ phase: 'idle', item: null });
    }
  },

  setPhase: (phase) => set({ phase }),
  reset: () => set({ phase: 'idle', item: null, orderId: null, url: null }),
}));

/** Cancelar la compra no muestra nada; lo demás que no la complete, se explica. */
async function payWithApple(planId: string): Promise<boolean> {
  const userId = useAuthStore.getState().session?.user.id;
  if (!userId) return false;
  const result = await buyWithApple(planId, userId).catch((err: unknown) => {
    if (__DEV__) console.warn('[checkout] apple error:', err);
    return 'failed' as const;
  });
  if (result === 'active') return true;
  const texts = (useI18nStore.getState().language === 'en' ? en : es).plans.apple;
  if (result !== 'cancelled') useUiStore.getState().showToast(result === 'pending' ? 'info' : 'error', texts[result === 'inactive' ? 'failed' : result]);
  return false;
}
