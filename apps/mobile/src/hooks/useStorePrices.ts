import { useEffect, useState } from 'react';
import { fetchStorePrices, hasAppStore, type StoreProduct } from '../services/applePro';
import type { PlanRow } from '../types/database';

/** Precios del App Store por plan. undefined = se están pidiendo; null = se paga con Mercado Pago. */
export function useStorePrices(plans: PlanRow[] | undefined): Map<string, StoreProduct> | null | undefined {
  const [prices, setPrices] = useState<Map<string, StoreProduct> | null | undefined>(hasAppStore ? undefined : null);
  const ids = plans?.map((plan) => plan.id).join(',');
  useEffect(() => {
    if (!hasAppStore || ids === undefined) return;
    let live = true;
    void fetchStorePrices(ids ? ids.split(',') : []).then((value) => { if (live) setPrices(value); });
    return () => { live = false; };
  }, [ids]);
  return prices;
}
