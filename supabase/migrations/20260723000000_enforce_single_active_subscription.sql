-- ════════════════════════════════════════════════════════════════
-- 0072 — Un usuario no puede tener más de una suscripción 'active' a la vez
--   El código (payments.ts:fetchActiveSubscription) ya asume esto — toma la
--   más reciente por created_at entre las 'active' vigentes — pero nada en
--   la base lo garantizaba: cada pago manual (register_manual_payment) o
--   reactivación (mp-webhook, mp-sync-subscription) inserta/actualiza una
--   fila sin tocar las demás. En la práctica Sebastian Riera (client de
--   prueba) terminó con 4 filas 'active' simultáneas por pagos manuales
--   repetidos.
--
--   Fix: trigger AFTER INSERT/UPDATE en subscriptions que, cuando una fila
--   pasa a 'active', cancela cualquier otra fila 'active' del mismo
--   user_id. Así el estado en la base refleja lo que la app ya asumía.
-- ════════════════════════════════════════════════════════════════

create or replace function private.enforce_single_active_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'active' then
    update public.subscriptions
    set status = 'cancelled'
    where user_id = new.user_id
      and id <> new.id
      and status = 'active';
  end if;
  return new;
end;
$$;

drop trigger if exists on_subscription_single_active on public.subscriptions;
create trigger on_subscription_single_active
  after insert or update on public.subscriptions
  for each row execute function private.enforce_single_active_subscription();

-- ── Backfill: dejar una sola 'active' por usuario (la más reciente) ────────
with ranked as (
  select id, user_id,
         row_number() over (partition by user_id order by created_at desc) as rn
  from public.subscriptions
  where status = 'active'
)
update public.subscriptions s
set status = 'cancelled'
from ranked r
where s.id = r.id
  and r.rn > 1;
