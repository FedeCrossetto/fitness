import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { fetchPlans, type PlanCatalog } from '../services/payments';
import { useTranslation } from '../stores/i18nStore';
import { useUiStore } from '../stores/uiStore';
import { useAppActive } from './useAppActive';

/** Planes a la venta. Se actualizan solos si el entrenador cambia un precio o los oculta. null = cargando. */
export function usePlans(userId: string | undefined): PlanCatalog | null {
  const { t } = useTranslation();
  const [plans, setPlans] = useState<PlanCatalog | null>(null);
  const failed = t.plans.load_error;

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      setPlans(await fetchPlans(userId));
    } catch (err) {
      if (__DEV__) console.warn('[plans]', err);
      useUiStore.getState().showToast('error', failed);
      setPlans((prev) => prev ?? { base: [], pro: [] });
    }
  }, [userId, failed]);

  useEffect(() => { void load(); }, [load]);
  useAppActive(() => void load());
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`plans-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plans' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trainer_plan_prices' }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [userId, load]);

  return plans;
}
