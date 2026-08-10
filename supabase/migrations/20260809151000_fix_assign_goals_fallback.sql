-- Arregla assign_goals_for_date: la versión anterior decidía "hay asignación
-- del coach" mirando cuántas filas insertó ESTA llamada (row_count). Eso
-- funcionaba la primera vez del día, pero en la segunda llamada las filas ya
-- existían (conflict do nothing → row_count=0) y el fallback a
-- goal_templates se disparaba igual, agregando metas default DUPLICADAS al
-- lado de las asignadas por el coach cada vez que se reabría la app —
-- inflando el total de metas del día y haciendo que nunca se pudiera
-- completar el 100% (el trofeo del día nunca se otorgaba).
--
-- Ahora la resolución es por goal_type: se insertan las asignaciones activas
-- del coach, y por cada tipo (hydration/steps/training/meals) que NO tenga
-- una asignación activa hoy, se usa el template default de ese tipo. Así el
-- coach puede personalizar solo el agua, por ejemplo, y pasos/entreno/comidas
-- siguen viniendo del default — sin duplicar nada al reabrir la app.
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
