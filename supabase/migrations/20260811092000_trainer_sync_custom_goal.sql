-- Metas personalizadas por alumno: goal_type='custom' puede repetirse varias
-- veces para un mismo cliente (varias metas custom a la vez), así que no se
-- puede sincronizar "el día de hoy" por goal_type como hace
-- trainer_sync_client_goal (que asume una sola fila activa por tipo). Esta
-- función sincroniza puntualmente por goal_assignments.id.
create or replace function public.trainer_sync_custom_goal(p_assignment_id uuid, p_date date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assignment record;
  v_trainer_id uuid;
  v_existing record;
begin
  select * into v_assignment from public.goal_assignments where id = p_assignment_id;
  if v_assignment.id is null then
    raise exception 'Asignación no encontrada';
  end if;

  select trainer_id into v_trainer_id from public.profiles where id = v_assignment.user_id;
  if v_trainer_id is distinct from auth.uid() then
    raise exception 'No autorizado';
  end if;

  -- Deshabilitada, inactiva o fuera de rango de fecha: se saca del día
  -- (matcheando por título, ya que varias metas custom conviven bajo el
  -- mismo goal_type y daily_goals no tiene columna de assignment_id).
  if not v_assignment.is_active
     or v_assignment.target_value <= 0
     or p_date < v_assignment.start_date
     or p_date > v_assignment.end_date then
    delete from public.daily_goals
    where user_id = v_assignment.user_id and date = p_date
      and goal_type = 'custom' and text = v_assignment.title;
    return;
  end if;

  select * into v_existing from public.daily_goals
  where user_id = v_assignment.user_id and date = p_date
    and goal_type = 'custom' and text = v_assignment.title
  limit 1;

  if v_existing.id is not null then
    update public.daily_goals
       set target_value = v_assignment.target_value,
           target_unit = v_assignment.target_unit,
           template_id = v_assignment.template_id
     where id = v_existing.id;
  else
    insert into public.daily_goals
      (user_id, date, text, goal_type, target_value, target_unit, auto_track, template_id, sort_order, current_value, completed)
    values
      (v_assignment.user_id, p_date, v_assignment.title, 'custom', v_assignment.target_value,
       v_assignment.target_unit, false, v_assignment.template_id, 100, 0, false);
  end if;
end;
$$;

grant execute on function public.trainer_sync_custom_goal(uuid, date) to authenticated;
