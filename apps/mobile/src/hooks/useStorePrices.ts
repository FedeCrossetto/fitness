import { useCallback, useEffect, useState } from 'react';
import { fetchStorePrices, hasAppStore, type StoreProduct } from '../services/applePro';
import type { PlanRow } from '../types/database';
import { useAppActive } from './useAppActive';

/** Precios del App Store por plan. undefined = se están pidiendo; null = acá no se puede comprar Pro. */
export function useStorePrices(plans: PlanRow[] | undefined): Map<string, StoreProduct> | null | undefined {
  const [prices, setPrices] = useState<Map<string, StoreProduct> | null | undefined>(hasAppStore ? undefined : null);
  const ids = plans?.map((plan) => plan.id).join(',');
  const load = useCallback(() => {
    if (hasAppStore && ids !== undefined) void fetchStorePrices(ids ? ids.split(',') : []).then(setPrices);
  }, [ids]);
  useEffect(load, [load]);
  // Pudo no haber conexión: al volver a la app se pregunta de nuevo.
  useAppActive(() => { if (prices === null) load(); });
  return prices;
}
