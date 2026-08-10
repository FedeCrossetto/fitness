-- trainer_sync_client_goal usaba current_date (reloj del SERVIDOR, en UTC).
-- Pasada cierta hora, Argentina (UTC-3) sigue "en el día de hoy" mientras el
-- servidor ya rodó a mañana — la función terminaba tocando (o creando) una
-- fila de daily_goals de una fecha que el alumno todavía no vive, y la fila
-- de HOY real (la que lee la app) quedaba sin actualizar. Ahora la fecha la
-- manda el que llama (misma fecha local que usa el resto de la app).
drop function if exists public.trainer_sync_client_goal(uuid, text);

create or replace function public.trainer_sync_client_goal(p_user_id uuid, p_goal_type text, p_date date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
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
    and a.start_date <= p_date and a.end_date >= p_date
  limit 1;

  if v_assignment.id is not null and v_assignment.target_value <= 0 then
    delete from public.daily_goals
    where user_id = p_user_id and date = p_date and goal_type = p_goal_type;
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
      where user_id = p_user_id and date = p_date and goal_type = p_goal_type;
      return;
    end if;
    v_title := v_template.title;
    v_target := v_template.target_value;
    v_unit := v_template.target_unit;
    v_template_id := v_template.id;
  end if;

  select * into v_existing from public.daily_goals
  where user_id = p_user_id and date = p_date and goal_type = p_goal_type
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
      (p_user_id, p_date, v_title, p_goal_type, v_target, v_unit, (p_goal_type <> 'custom'), v_template_id, 0, 0, false);
  end if;
end;
$$;

drop function if exists public.trainer_sync_client_goal(uuid, text);
grant execute on function public.trainer_sync_client_goal(uuid, text, date) to authenticated;
