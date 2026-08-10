-- Permite al entrenador asignar/editar metas diarias (agua, pasos, comidas)
-- a sus propios alumnos desde el panel web. Antes solo el rol 'admin' podía
-- escribir en goal_assignments; el entrenador solo podía leer las suyas.

drop policy if exists "goal_assignments: trainer select clients" on public.goal_assignments;
create policy "goal_assignments: trainer select clients" on public.goal_assignments
  for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = goal_assignments.user_id
        and p.trainer_id = auth.uid()
    )
  );

drop policy if exists "goal_assignments: trainer insert clients" on public.goal_assignments;
create policy "goal_assignments: trainer insert clients" on public.goal_assignments
  for insert to authenticated
  with check (
    assigned_by = auth.uid()
    and exists (
      select 1 from public.profiles p
      where p.id = goal_assignments.user_id
        and p.trainer_id = auth.uid()
    )
  );

drop policy if exists "goal_assignments: trainer update clients" on public.goal_assignments;
create policy "goal_assignments: trainer update clients" on public.goal_assignments
  for update to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = goal_assignments.user_id
        and p.trainer_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = goal_assignments.user_id
        and p.trainer_id = auth.uid()
    )
  );

drop policy if exists "goal_assignments: trainer delete clients" on public.goal_assignments;
create policy "goal_assignments: trainer delete clients" on public.goal_assignments
  for delete to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = goal_assignments.user_id
        and p.trainer_id = auth.uid()
    )
  );
