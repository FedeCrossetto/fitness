-- R3SET Pro pagado en el iPhone con la compra dentro de la app de Apple.
alter table public.subscriptions
  add column if not exists apple_original_id text unique,
  add column if not exists apple_renews boolean not null default false;
comment on column public.subscriptions.apple_original_id is 'Id de la suscripción en el App Store. Vacío: se paga con Mercado Pago o a mano.';
comment on column public.subscriptions.apple_renews is 'Apple la sigue cobrando. Solo la persona puede cancelarla, desde su iPhone.';

-- Guarda lo que Apple dice de una suscripción. Con un plan de entrenador activo, que ya incluye Pro,
-- queda como cancelada: así no lo reemplaza y sirve hasta que venza. Devuelve su id si quedó activa.
create or replace function public.save_apple_subscription(
  p_user uuid, p_plan text, p_original text, p_started timestamptz, p_until timestamptz, p_renews boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_coach boolean := private.has_coach_plan(p_user);
  v_status text := case when p_until <= now() then 'expired' when p_renews and not v_coach then 'active' else 'cancelled' end;
  v_id uuid;
begin
  insert into public.subscriptions as s (user_id, plan_id, status, started_at, expires_at, apple_original_id, apple_renews)
  values (p_user, p_plan, v_status, p_started, p_until, p_original, p_renews)
  on conflict (apple_original_id) do update set
    user_id = excluded.user_id, plan_id = excluded.plan_id, status = excluded.status,
    started_at = excluded.started_at, expires_at = excluded.expires_at, apple_renews = excluded.apple_renews
  returning s.id into v_id;
  if v_status <> 'expired' and not v_coach then
    update public.profiles set free_since = coalesce(free_since, now()) where id = p_user;
  end if;
  return case when v_status = 'active' then v_id end;
end $$;
revoke all on function public.save_apple_subscription(uuid, text, text, timestamptz, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.save_apple_subscription(uuid, text, text, timestamptz, timestamptz, boolean) to service_role;
