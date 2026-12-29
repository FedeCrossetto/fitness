-- La meta de entrenar aparece solo los días que hay entrenamiento.
--   · Plan con días fijos: los días que tienen una rutina.
--   · Plan sin días fijos: mientras quede alguna rutina sin hacer esa semana.
--   · Sin plan vigente: no hay meta.
create or replace function private.has_training_on(p_user uuid, p_date date) returns boolean
language sql stable security definer set search_path = '' as $$
  with days as (
    select d.day_of_week, d.workout_id
    from public.training_days d join public.training_phases f on f.id = d.phase_id
    where f.program_key = public.resolve_active_program_key(p_user)
      and f.is_active and d.workout_id is not null and d.day_type <> 'descanso'
  )
  select case
    when exists (select 1 from days where day_of_week is not null)
      then exists (select 1 from days where day_of_week = extract(isodow from p_date)::int - 1)
    else exists (select 1 from days where not exists (
      select 1 from public.workout_logs l
      where l.user_id = p_user and l.workout_id = days.workout_id and l.completed is not false
        and l.date >= date_trunc('week', p_date)::date and l.date < p_date))
  end
$$;
revoke all on function private.has_training_on(uuid, date) from public, anon, authenticated;

create or replace function private.skip_training_goal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  return case when private.has_training_on(new.user_id, new.date) then new end;
end $$;
revoke all on function private.skip_training_goal() from public, anon, authenticated;

-- Vale para todos los que crean metas: la app al abrir el día y el panel del entrenador.
drop trigger if exists on_training_goal_day on public.daily_goals;
create trigger on_training_goal_day before insert on public.daily_goals
  for each row when (new.goal_type = 'training' and new.auto_track) execute function private.skip_training_goal();

-- Si el plan cambió después de crearse la meta de hoy, se saca. Lo ya cumplido queda.
create or replace function public.drop_training_goal_if_rest(p_date date) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or p_date not between current_date - 1 and current_date + 1 or private.has_training_on(me, p_date) then return false; end if;
  delete from public.daily_goals where user_id = me and date = p_date and goal_type = 'training' and auto_track and not completed;
  if not found then return false; end if;
  perform public.try_award_trophy_day(me, p_date);
  return true;
end $$;
revoke all on function public.drop_training_goal_if_rest(date) from public, anon;
grant execute on function public.drop_training_goal_if_rest(date) to authenticated;
