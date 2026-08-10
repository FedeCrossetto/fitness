-- Metas globales por coach: goal_templates pasa a admitir un "dueño" opcional,
-- mismo patrón que plans.trainer_id (20260703182408_trainer_custom_plans.sql).
-- trainer_id nulo = default de la plataforma (visible a todos); con valor =
-- override de ESE coach, que prevalece sobre el default de plataforma pero
-- no afecta a los alumnos de otros coaches.
alter table public.goal_templates
  add column if not exists trainer_id uuid references auth.users(id) on delete cascade;

create index if not exists idx_goal_templates_trainer
  on public.goal_templates(trainer_id, goal_type);

-- Lectura: sigue abierta a cualquier authenticated (policy "goal_templates: read" sin cambios).

-- Escritura: el entrenador gestiona únicamente sus propias filas (trainer_id = auth.uid()).
drop policy if exists "goal_templates: trainer manages own" on public.goal_templates;
create policy "goal_templates: trainer manages own" on public.goal_templates for all
  to authenticated
  using (trainer_id = auth.uid())
  with check (
    trainer_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'trainer')
  );

-- La policy "goal_templates: admin all" no se toca — sigue gobernando trainer_id is null.
