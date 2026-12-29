-- Rutinas propias del alumno: guardar de una sola vez, y el historial de un ejercicio.

-- Crea (p_id null) o reemplaza una rutina propia con todos sus ejercicios. Corre
-- con los permisos de quien llama: mandan las políticas de workouts.
create or replace function public.save_my_routine(p_id uuid, p_title text, p_exercises jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_title text := btrim(coalesce(p_title, ''));
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if char_length(v_title) not between 1 and 80 then raise exception 'invalid_title'; end if;
  if jsonb_typeof(p_exercises) is distinct from 'array' or jsonb_array_length(p_exercises) not between 1 and 50 then
    raise exception 'invalid_exercises';
  end if;

  if v_id is null then
    insert into public.workouts (client_id, title, workout_type, format)
    values (auth.uid(), v_title, 'fuerza', 'gym') returning id into v_id;
  else
    update public.workouts set title = v_title where id = v_id and client_id = auth.uid() and format = 'gym';
    if not found then raise exception 'not_found'; end if;
    delete from public.workout_exercises where workout_id = v_id;
  end if;

  insert into public.workout_exercises
    (workout_id, exercise_id, sort_order, sets, reps, weight_kg, rest_seconds, notes, superset_group, sets_detail)
  select v_id, e->>'exercise_id', (n - 1)::int,
    least(greatest(jsonb_array_length(e->'sets_detail'), 1), 30),
    left(coalesce(nullif(btrim(e->>'reps'), ''), '10'), 20),
    (e->>'weight_kg')::numeric, (e->>'rest_seconds')::int, nullif(left(btrim(e->>'notes'), 1000), ''),
    case when nullif(e->>'superset', '') is not null then md5(v_id::text || ':' || (e->>'superset'))::uuid end,
    e->'sets_detail'
  from jsonb_array_elements(p_exercises) with ordinality as x(e, n);
  return v_id;
end $$;
revoke all on function public.save_my_routine(uuid, text, jsonb) from public, anon;
grant execute on function public.save_my_routine(uuid, text, jsonb) to authenticated;

-- Todas las veces que hice un ejercicio, de la más nueva a la más vieja. Devuelve
-- solo ese ejercicio: traer las sesiones enteras al teléfono pesaba demasiado.
create or replace function public.my_exercise_history(p_exercise text, p_limit int default 300)
returns table (log_id uuid, date date, workout_name text, exercise jsonb)
language sql stable security invoker set search_path = '' as $$
  select l.id, l.date, l.workout_name, e
  from public.workout_logs l
  cross join lateral jsonb_array_elements(l.session_detail->'exercises') e
  where l.user_id = auth.uid()
    and l.session_detail @> jsonb_build_object('exercises', jsonb_build_array(jsonb_build_object('exerciseId', p_exercise)))
    and e->>'exerciseId' = p_exercise
    and e->'sets' @> '[{"completed": true}]'
  order by l.date desc, l.created_at desc
  limit least(greatest(p_limit, 1), 500)
$$;
revoke all on function public.my_exercise_history(text, int) from public, anon;
grant execute on function public.my_exercise_history(text, int) to authenticated;

-- Totales y ejercicios desde una fecha, para la pantalla de Estadísticas.
create or replace function public.my_training_stats(p_since date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with logs as (
    select l.id, l.date, l.created_at, l.session_detail, coalesce(l.total_volume_kg, 0) as volume_kg,
      coalesce(l.elapsed_seconds, l.duration_seconds, l.duration_min * 60, 0) as seconds
    from public.workout_logs l
    where l.user_id = auth.uid() and l.completed is not false and l.date >= p_since
  ), done as (
    select l.id, l.date, l.created_at, e, (select count(*) from jsonb_array_elements(e -> 'sets') s where s -> 'completed' = 'true') as sets
    from logs l
    cross join lateral jsonb_array_elements(case when jsonb_typeof(l.session_detail -> 'exercises') = 'array' then l.session_detail -> 'exercises' else '[]' end) e
  ), exercises as (
    select e ->> 'exerciseId' as id, sum(sets) as sets, count(distinct done.id) as workouts, (array_agg(e order by date desc, created_at desc))[1] as last
    from done where sets > 0 group by 1
  )
  select jsonb_build_object(
    'workouts', (select count(*) from logs),
    'seconds', (select coalesce(sum(seconds), 0) from logs),
    'volume_kg', (select coalesce(sum(volume_kg), 0) from logs),
    'exercises', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'name', x.last ->> 'exerciseName', 'image_url', x.last ->> 'imageUrl',
        'bodyPart', x.last ->> 'bodyPart', 'targetMuscles', x.last -> 'targetMuscles', 'sets', x.sets, 'workouts', x.workouts
      ) order by x.sets desc, x.last ->> 'exerciseName'), '[]'::jsonb) from exercises x))
$$;
revoke all on function public.my_training_stats(date) from public, anon;
grant execute on function public.my_training_stats(date) to authenticated;

-- Las rutinas que arma un alumno las ven solo esa persona y su entrenador. Hasta
-- ahora las podía leer cualquier usuario con sesión.
drop policy if exists "workouts: read" on public.workouts;
create policy "workouts: read" on public.workouts for select to authenticated
  using (client_id is null or client_id = (select auth.uid()) or private.is_my_client(client_id));

drop policy if exists "workout_exercises: read" on public.workout_exercises;
create policy "workout_exercises: read" on public.workout_exercises for select to authenticated
  using (exists (select 1 from public.workouts w where w.id = workout_id));
