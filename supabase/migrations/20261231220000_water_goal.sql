-- Cuánta agua toma por día cada persona, elegido por ella desde la app.
-- Vale lo último que se cambió: si después el entrenador ajusta la meta, manda la del entrenador.
create table if not exists public.water_settings (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  goal_ml    int not null check (goal_ml between 1000 and 5000),
  updated_at timestamptz not null default now()
);
alter table public.water_settings enable row level security;
drop policy if exists "water_settings: select own" on public.water_settings;
create policy "water_settings: select own" on public.water_settings for select to authenticated using (auth.uid() = user_id);
revoke all on public.water_settings from public, anon, authenticated;
grant select on public.water_settings to authenticated;

create or replace function private.own_water_goal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare chosen int;
begin
  select w.goal_ml into chosen from public.water_settings w
  where w.user_id = new.user_id and not exists (
    select 1 from public.goal_assignments a
    where a.user_id = new.user_id and a.goal_type = 'hydration' and a.is_active
      and new.date between a.start_date and a.end_date and a.updated_at > w.updated_at);
  if chosen is not null then new.target_value := chosen; end if;
  return new;
end $$;
revoke all on function private.own_water_goal() from public, anon, authenticated;

drop trigger if exists on_water_goal_day on public.daily_goals;
create trigger on_water_goal_day before insert on public.daily_goals
  for each row when (new.goal_type = 'hydration' and new.auto_track) execute function private.own_water_goal();

-- Guarda la meta y cambia también la de hoy.
create or replace function public.set_water_goal(p_goal_ml int, p_date date) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'No autorizado'; end if;
  if p_goal_ml is null or p_goal_ml not between 1000 and 5000 then raise exception 'Meta fuera de rango'; end if;
  if p_date is null or p_date not between current_date - 1 and current_date + 1 then raise exception 'Fecha fuera de rango'; end if;
  insert into public.water_settings (user_id, goal_ml) values (me, p_goal_ml)
  on conflict (user_id) do update set goal_ml = excluded.goal_ml, updated_at = now();
  update public.daily_goals set target_value = p_goal_ml, completed = coalesce(current_value, 0) >= p_goal_ml
  where user_id = me and date = p_date and goal_type = 'hydration' and auto_track;
  update public.hydration_logs set goal_ml = p_goal_ml where user_id = me and date = p_date;
end $$;
revoke all on function public.set_water_goal(int, date) from public, anon;
grant execute on function public.set_water_goal(int, date) to authenticated;
