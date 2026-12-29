-- Nadie se da permisos solo. La política "profiles: update own" dejaba escribir
-- cualquier columna (rol, entrenador, estado) y las de subscriptions dejaban
-- crear o activar la suscripción propia sin pagar.

-- Las suscripciones las escriben solo las Edge Functions de Mercado Pago y
-- register_manual_payment. La persona y su entrenador las siguen leyendo.
drop policy if exists "subscriptions: insert own" on public.subscriptions;
drop policy if exists "subscriptions: update own" on public.subscriptions;

-- Tiene un plan pago al día. Uno cancelado vale hasta el final del período pagado.
create or replace function private.is_live_subscription(p_status text, p_started timestamptz, p_expires timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select case p_status
    when 'active' then p_expires is null or p_expires > now()
    when 'cancelled' then p_started is not null and p_expires > now()
    else false end
$$;
create or replace function private.has_live_plan(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions s
    where s.user_id = p_user and private.is_live_subscription(s.status, s.started_at, s.expires_at))
$$;
grant execute on function private.has_live_plan(uuid) to authenticated;

-- Corre con los permisos de quien escribe: desde la app el usuario es
-- "authenticated"; dentro de una función propia o del backend, no.
create or replace function private.guard_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') or private.is_admin() then return new; end if;
  new.role := old.role;
  new.trainer_id := old.trainer_id;
  if old.id = auth.uid() then
    new.assigned_program_key := old.assigned_program_key;
    if new.client_status is distinct from old.client_status and not private.has_live_plan(old.id) then
      new.client_status := old.client_status;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists on_profile_guard on public.profiles;
create trigger on_profile_guard before update on public.profiles for each row execute function private.guard_profile();

-- Las usan solo los triggers. Llamadas directo, cualquiera podía mandarle a otra
-- persona los mensajes automáticos de su entrenador.
revoke all on function public.try_send_auto_message(uuid, text), public.try_award_trophy_day(uuid, date)
  from public, anon, authenticated;

-- De un mensaje enviado solo cambia si se leyó, no lo que dice.
revoke update on public.messages from anon, authenticated;
grant update (read) on public.messages to authenticated;
