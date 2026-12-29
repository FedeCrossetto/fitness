-- Límites de la versión gratis (3 rutinas propias, comidas solo con Pro), plan anual a USD 36
-- y el nombre de la app: Reset.

-- ── Precio y nombre ───────────────────────────────────────────────
update public.plans set name = 'Reset Pro mensual' where id = 'pro_monthly';
-- Lo cobra Apple: el precio en pesos queda solo como referencia, con el mismo cambio que el mensual.
update public.plans set name = 'Reset Pro anual', price_usd = 36, price_ars = 59400 where id = 'pro_yearly';

alter table public.trainer_branding alter column app_name set default 'Reset';
update public.trainer_branding set app_name = 'Reset' where app_name ~* '^\s*(m[eé]todo\s+)?r[3e]s[3e]t(\s*fit(ness)?)?\s*$';

-- ── Rutinas propias: hasta 3. Las que ya tiene no se tocan ────────
create or replace function private.limit_free_routines() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.access_tier(new.client_id) = 'free'
    and (select count(*) from public.workouts where client_id = new.client_id and format = 'gym') >= 3 then
    raise exception 'routine_limit';
  end if;
  return new;
end $$;

-- ── Comidas: con Pro o con entrenador. Las ya cargadas quedan ─────
create or replace function private.meals_need_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.access_tier(new.user_id) = 'free' then raise exception 'meals_need_plan'; end if;
  return new;
end $$;
revoke all on function private.meals_need_plan() from public, anon, authenticated;
drop trigger if exists on_meal_needs_plan on public.meal_logs;
create trigger on_meal_needs_plan before insert on public.meal_logs
  for each row execute function private.meals_need_plan();

-- Sin comidas tampoco hay meta de comidas: si no, el día nunca se completaría.
create or replace function private.skip_meals_goal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  return case when private.access_tier(new.user_id) <> 'free' then new end;
end $$;
revoke all on function private.skip_meals_goal() from public, anon, authenticated;
drop trigger if exists on_meals_goal_day on public.daily_goals;
create trigger on_meals_goal_day before insert on public.daily_goals
  for each row when (new.goal_type = 'meals' and new.auto_track) execute function private.skip_meals_goal();

-- La app la llama al abrir el día. Además de la meta de entrenar en un día de descanso,
-- saca la de comidas si la cuenta es gratis. Lo ya cumplido queda.
create or replace function public.drop_training_goal_if_rest(p_date date) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or p_date not between current_date - 1 and current_date + 1 then return false; end if;
  delete from public.daily_goals where user_id = me and date = p_date and auto_track and not completed and (
    (goal_type = 'training' and not private.has_training_on(me, p_date))
    or (goal_type = 'meals' and private.access_tier(me) = 'free'));
  if not found then return false; end if;
  perform public.try_award_trophy_day(me, p_date);
  return true;
end $$;
revoke all on function public.drop_training_goal_if_rest(date) from public, anon;
grant execute on function public.drop_training_goal_if_rest(date) to authenticated;
