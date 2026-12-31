-- Librería del entrenador: ejercicios propios con video. Los ven él, sus alumnos con plan y quien compró un programa que los usa.
alter table public.exercises add column if not exists trainer_id uuid references public.profiles(id) on delete cascade;
create index if not exists idx_exercises_trainer on public.exercises(trainer_id) where trainer_id is not null;
comment on column public.exercises.trainer_id is 'Dueño del ejercicio. null = incluido en Reset, lo ven todos.';
comment on column public.exercises.video_url is 'Enlace, o ruta dentro de exercise-videos si es un video subido por el entrenador.';

create or replace function private.is_trainer() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('trainer', 'admin'))
$$;

-- De quién puedo ver los ejercicios: los míos y, con un plan del entrenador vigente, los suyos.
create or replace function private.my_exercise_coaches() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select auth.uid()
  union
  select t.id from public.profiles me
  join public.profiles t on t.role in ('trainer', 'admin') and t.id = coalesce(me.trainer_id, t.id)
  where me.id = auth.uid() and private.has_coach_plan(me.id)
$$;

create or replace function private.my_purchased_exercises() returns setof text
language sql stable security definer set search_path = '' as $$
  select distinct x.exercise_id from public.programs p
  join public.training_phases f on f.program_key = p.program_key
  join public.training_days d on d.phase_id = f.id
  join public.workout_exercises x on x.workout_id = d.workout_id
  where p.client_id = auth.uid() and p.purchased and x.exercise_id is not null
$$;
revoke all on function private.is_trainer(), private.my_exercise_coaches(), private.my_purchased_exercises() from public, anon;
grant execute on function private.is_trainer(), private.my_exercise_coaches(), private.my_purchased_exercises() to authenticated;

drop policy if exists "exercises: read" on public.exercises;
create policy "exercises: read" on public.exercises for select to authenticated
  using (trainer_id is null or trainer_id in (select private.my_exercise_coaches()) or id in (select private.my_purchased_exercises()));
drop policy if exists "exercises: trainer manages own" on public.exercises;
create policy "exercises: trainer manages own" on public.exercises for all to authenticated
  using (trainer_id = (select auth.uid()) and (select private.is_trainer()))
  with check (trainer_id = (select auth.uid()) and (select private.is_trainer()));

-- ── Archivos: el video es privado; la portada es pública, con un nombre imposible de adivinar ──
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('exercise-videos', 'exercise-videos', false, 50 * 1024 * 1024, array['video/mp4']),
  ('exercise-covers', 'exercise-covers', true, 1024 * 1024, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "exercise-videos: read" on storage.objects;
create policy "exercise-videos: read" on storage.objects for select to authenticated
  using (bucket_id = 'exercise-videos' and (
    (storage.foldername(name))[1] in (select c::text from private.my_exercise_coaches() c)
    or name in (select e.video_url from public.exercises e where e.id in (select private.my_purchased_exercises()))));
drop policy if exists "exercise files: trainer reads own covers" on storage.objects;
create policy "exercise files: trainer reads own covers" on storage.objects for select to authenticated
  using (bucket_id = 'exercise-covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "exercise files: trainer uploads" on storage.objects;
create policy "exercise files: trainer uploads" on storage.objects for insert to authenticated
  with check (bucket_id in ('exercise-videos', 'exercise-covers') and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_trainer()));
drop policy if exists "exercise files: trainer deletes" on storage.objects;
create policy "exercise files: trainer deletes" on storage.objects for delete to authenticated
  using (bucket_id in ('exercise-videos', 'exercise-covers') and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Cuánto ocupa lo que subió el entrenador y cuánto queda en total: el panel avisa antes de llenarse.
create or replace function public.storage_used() returns bigint
language sql stable security definer set search_path = '' as $$
  select case when private.is_trainer() then (select coalesce(sum((metadata ->> 'size')::bigint), 0)::bigint from storage.objects) end
$$;
revoke all on function public.storage_used() from public, anon;
grant execute on function public.storage_used() to authenticated;

-- ── Etapas con duración: el alumno pasa solo a la siguiente ──
alter table public.training_phases add column if not exists duration_weeks int check (duration_weeks between 1 and 52);

-- Cuándo empezó mi programa: el alumno no lee la tabla programs.
create or replace function public.get_my_program_start(p_program_key text) returns date
language sql stable security definer set search_path = '' as $$
  select start_date from public.programs where program_key = p_program_key and client_id = auth.uid() limit 1
$$;
revoke all on function public.get_my_program_start(text) from public, anon;
grant execute on function public.get_my_program_start(text) to authenticated;

-- Igual que antes, más la duración de cada etapa.
create or replace function private.copy_program(p_program uuid, p_name text, p_client uuid, p_start date, p_purchased boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_src public.programs;
  v_new_id uuid;
  v_new_key text := 'program_' || replace(gen_random_uuid()::text, '-', '');
  v_phase record;
  v_new_phase_id uuid;
  v_day record;
  v_new_workout_id uuid;
begin
  select * into v_src from public.programs where id = p_program;
  if v_src is null then raise exception 'program_not_found'; end if;

  insert into public.programs (trainer_id, program_key, name, note, duration_weeks, start_date, client_id, source_program_id, folder_id, purchased)
  values (v_src.trainer_id, v_new_key, coalesce(p_name, v_src.name), v_src.note, v_src.duration_weeks, p_start, p_client, p_program, v_src.folder_id, p_purchased)
  returning id into v_new_id;

  for v_phase in select * from public.training_phases where program_key = v_src.program_key order by sort_order loop
    insert into public.training_phases (program_key, trainer_id, phase_number, name, description, sort_order, is_active, duration_weeks)
    values (v_new_key, v_src.trainer_id, v_phase.phase_number, v_phase.name, v_phase.description, v_phase.sort_order, v_phase.is_active, v_phase.duration_weeks)
    returning id into v_new_phase_id;

    for v_day in select * from public.training_days where phase_id = v_phase.id order by sort_order loop
      v_new_workout_id := null;
      if v_day.workout_id is not null then
        insert into public.workouts (trainer_id, client_id, title, workout_type, format, duration_min, blocks, calories_est, notes, cardio_plan)
        select trainer_id, client_id, title, workout_type, format, duration_min, blocks, calories_est, notes, cardio_plan
        from public.workouts where id = v_day.workout_id
        returning id into v_new_workout_id;

        insert into public.workout_exercises (
          workout_id, exercise_id, sort_order, sets, reps, weight_kg, tempo, rest_seconds,
          sets_detail, notes, superset_group, kind, duration_seconds, circuit_group, circuit_rounds)
        select v_new_workout_id, exercise_id, sort_order, sets, reps, weight_kg, tempo, rest_seconds,
          sets_detail, notes, superset_group, kind, duration_seconds, circuit_group, circuit_rounds
        from public.workout_exercises where workout_id = v_day.workout_id;
      end if;
      insert into public.training_days (phase_id, day_number, title, day_type, workout_id, sort_order, day_of_week)
      values (v_new_phase_id, v_day.day_number, v_day.title, v_day.day_type, v_new_workout_id, v_day.sort_order, v_day.day_of_week);
    end loop;
  end loop;
  return v_new_id;
end $$;

notify pgrst, 'reload schema';
