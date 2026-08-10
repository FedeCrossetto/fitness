-- 1) assign_goals_for_date: una asignación activa con target_value <= 0
--    significa "el coach desactivó esta meta para este alumno" — no se
--    genera esa meta ese día, y tampoco cae al default del catálogo
--    (justamente porque SÍ hay una asignación activa, solo que en 0).
create or replace function public.assign_goals_for_date(p_user_id uuid, p_date date)
returns void as $$
begin
  if auth.uid() is distinct from p_user_id then
    raise exception 'No autorizado';
  end if;

  insert into public.daily_goals (user_id,date,text,goal_type,target_value,target_unit,auto_track,sort_order,template_id)
  select p_user_id, p_date, a.title, a.goal_type, a.target_value, a.target_unit,
         a.goal_type <> 'custom', row_number() over (order by a.created_at), a.template_id
  from public.goal_assignments a
  where a.user_id = p_user_id and a.is_active and a.start_date <= p_date and a.end_date >= p_date
    and a.target_value > 0
  on conflict (user_id,date,text) do nothing;

  insert into public.daily_goals (user_id,date,text,goal_type,target_value,target_unit,auto_track,sort_order,template_id)
  select p_user_id, p_date, t.title, t.goal_type, t.target_value, t.target_unit,
         t.goal_type <> 'custom', t.sort_order, t.id
  from public.goal_templates t
  where t.is_active
    and not (
      t.goal_type <> 'custom'
      and exists (
        select 1 from public.goal_assignments a
        where a.user_id = p_user_id and a.is_active
          and a.start_date <= p_date and a.end_date >= p_date
          and a.goal_type = t.goal_type
      )
    )
  on conflict (user_id,date,text) do nothing;
end;
$$ language plpgsql security definer set search_path = '';

grant execute on function public.assign_goals_for_date(uuid, date) to authenticated;

-- 2) trainer_sync_client_goal: cuando el coach edita/deshabilita una meta
--    desde el panel web, la fila de HOY del alumno ya puede existir (creada
--    antes del cambio) y assign_goals_for_date no la toca — solo inserta lo
--    que falta. Esta función arregla el día de hoy en el momento: actualiza
--    (o borra, si quedó deshabilitada) la meta ya materializada, preservando
--    el progreso (current_value) y recalculando `completed` contra el nuevo
--    target.
create or replace function public.trainer_sync_client_goal(p_user_id uuid, p_goal_type text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date := current_date;
  v_assignment record;
  v_template record;
  v_title text;
  v_target numeric;
  v_unit text;
  v_template_id uuid;
  v_existing record;
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = p_user_id and p.trainer_id = auth.uid()
  ) then
    raise exception 'No autorizado';
  end if;

  select * into v_assignment
  from public.goal_assignments a
  where a.user_id = p_user_id and a.goal_type = p_goal_type and a.is_active
    and a.start_date <= v_date and a.end_date >= v_date
  limit 1;

  -- Asignación activa en 0 = deshabilitada explícitamente: se saca del día.
  if v_assignment.id is not null and v_assignment.target_value <= 0 then
    delete from public.daily_goals
    where user_id = p_user_id and date = v_date and goal_type = p_goal_type;
    return;
  end if;

  if v_assignment.id is not null then
    v_title := v_assignment.title;
    v_target := v_assignment.target_value;
    v_unit := v_assignment.target_unit;
    v_template_id := v_assignment.template_id;
  else
    select * into v_template from public.goal_templates t
    where t.goal_type = p_goal_type and t.is_active limit 1;
    if v_template.id is null then
      delete from public.daily_goals
      where user_id = p_user_id and date = v_date and goal_type = p_goal_type;
      return;
    end if;
    v_title := v_template.title;
    v_target := v_template.target_value;
    v_unit := v_template.target_unit;
    v_template_id := v_template.id;
  end if;

  select * into v_existing from public.daily_goals
  where user_id = p_user_id and date = v_date and goal_type = p_goal_type
  limit 1;

  if v_existing.id is not null then
    update public.daily_goals
       set text = v_title,
           target_value = v_target,
           target_unit = v_unit,
           template_id = v_template_id,
           auto_track = (p_goal_type <> 'custom'),
           completed = (v_existing.current_value >= v_target)
     where id = v_existing.id;
  else
    insert into public.daily_goals
      (user_id, date, text, goal_type, target_value, target_unit, auto_track, template_id, sort_order, current_value, completed)
    values
      (p_user_id, v_date, v_title, p_goal_type, v_target, v_unit, (p_goal_type <> 'custom'), v_template_id, 0, 0, false);
  end if;
end;
$$;

grant execute on function public.trainer_sync_client_goal(uuid, text) to authenticated;
