import { describe, expect, it } from 'vitest';
import { currentSubscription, isAutoRenewing, isLiveSubscription, periodEnd } from './subscription';

const DAY = 86_400_000;
const inDays = (n: number): string => new Date(Date.now() + n * DAY).toISOString();
const row = (over = {}) => ({
  status: 'active' as const, started_at: inDays(-10), expires_at: inDays(20), mp_preapproval_id: null, mp_status: null,
  apple_original_id: null, apple_renews: false, plan: { plan_type: 'base' }, ...over,
});

describe('suscripciones', () => {
  it('da acceso activa sin vencer, o cancelada dentro del período pagado', () => {
    expect(isLiveSubscription(row())).toBe(true);
    expect(isLiveSubscription(row({ expires_at: null }))).toBe(true);
    expect(isLiveSubscription(row({ expires_at: inDays(-1) }))).toBe(false);
    expect(isLiveSubscription(row({ status: 'cancelled' }))).toBe(true);
    expect(isLiveSubscription(row({ status: 'cancelled', started_at: null }))).toBe(false);
    expect(isLiveSubscription(row({ status: 'pending' }))).toBe(false);
  });

  it('elige el plan con entrenador antes que Pro', () => {
    const pro = row({ plan: { plan_type: 'pro' } });
    const base = row();
    expect(currentSubscription([pro, base])).toBe(base);
    expect(currentSubscription([pro, row({ expires_at: inDays(-1) })])).toBe(pro);
    expect(currentSubscription([row({ status: 'expired' })])).toBeUndefined();
  });

  it('descuenta los días de gracia solo si se cobra sola', () => {
    const auto = row({ mp_preapproval_id: 'mp', mp_status: 'authorized' });
    expect(isAutoRenewing(auto)).toBe(true);
    expect(periodEnd(auto)?.slice(0, 10)).toBe(inDays(15).slice(0, 10));
    const manual = row();
    expect(periodEnd(manual)).toBe(manual.expires_at);
    expect(isAutoRenewing(row({ mp_preapproval_id: 'mp', mp_status: 'cancelled' }))).toBe(false);
    expect(isAutoRenewing(row({ apple_original_id: 'a', apple_renews: true }))).toBe(true);
    expect(isAutoRenewing(row({ apple_original_id: 'a', mp_preapproval_id: 'mp' }))).toBe(false);
    // Vencida pero todavía en los días de gracia: vence hoy, nunca en el pasado.
    expect(new Date(periodEnd(row({ mp_preapproval_id: 'mp', expires_at: inDays(2) }))!).getTime()).toBeGreaterThan(Date.now() - 5000);
  });
});
