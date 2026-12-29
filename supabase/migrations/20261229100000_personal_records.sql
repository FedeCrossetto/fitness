-- Récords de peso por alumno.
--
-- Los de los entrenamientos registrados NO se guardan: se calculan de
-- workout_logs, así corregir o borrar un entreno corrige el récord. Esta tabla
-- es solo para los que se cargan a mano (marcas hechas fuera de la app), por
-- el alumno o por su entrenador.
create table if not exists public.personal_records (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  exercise_id  text not null references public.exercises(id) on delete restrict,
  weight_kg    numeric(6,2) not null check (weight_kg > 0 and weight_kg <= 1000),
  reps         int not null default 1 check (reps between 1 and 100),
  achieved_on  date not null default current_date,
  note         text check (char_length(note) <= 300),
  created_by   uuid default auth.uid() references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists idx_personal_records_user on public.personal_records(user_id, exercise_id);
create index if not exists idx_personal_records_exercise on public.personal_records(exercise_id);

alter table public.personal_records enable row level security;
revoke all on public.personal_records from anon;
grant select, insert, update, delete on public.personal_records to authenticated;

drop policy if exists "personal_records: select own" on public.personal_records;
create policy "personal_records: select own" on public.personal_records for select
  using (auth.uid() = user_id);
drop policy if exists "personal_records: insert own" on public.personal_records;
create policy "personal_records: insert own" on public.personal_records for insert
  with check (auth.uid() = user_id and private.is_active_client());
drop policy if exists "personal_records: update own" on public.personal_records;
create policy "personal_records: update own" on public.personal_records for update
  using (auth.uid() = user_id and private.is_active_client())
  with check (auth.uid() = user_id);
drop policy if exists "personal_records: delete own" on public.personal_records;
create policy "personal_records: delete own" on public.personal_records for delete
  using (auth.uid() = user_id);
drop policy if exists "personal_records: trainer manages clients" on public.personal_records;
create policy "personal_records: trainer manages clients" on public.personal_records for all
  using (private.is_my_client(user_id)) with check (private.is_my_client(user_id));

-- Mejor marca de cada ejercicio: más peso, mejor 1RM estimado (Epley) y mejor
-- serie (kg × reps). Las series de calentamiento no cuentan. Es SECURITY
-- INVOKER: cada uno ve lo suyo y el entrenador lo de sus alumnos, por RLS.
-- La misma cuenta está en packages/shared/src/training/records.ts.
create or replace function public.get_personal_records(p_user_id uuid)
returns table (
  exercise_id text, name text, name_es text, name_en text, image_url text,
  weight_kg numeric, weight_reps int, weight_on date,
  one_rm numeric, one_rm_weight_kg numeric, one_rm_reps int, one_rm_on date,
  volume_kg numeric, volume_weight_kg numeric, volume_reps int, volume_on date
)
language sql stable security invoker set search_path = ''
as $$
  with logged as (
    select l.date, l.session_detail -> 'exercises' as exercises
    from public.workout_logs l
    where l.user_id = p_user_id and jsonb_typeof(l.session_detail -> 'exercises') = 'array'
  ), sets as (
    select ex ->> 'exerciseId' as exercise_id, (s ->> 'weightKg')::numeric as kg, (s ->> 'reps')::numeric::int as reps, l.date as done_on
    from logged l
    cross join lateral jsonb_array_elements(l.exercises) ex
    cross join lateral jsonb_array_elements(case when jsonb_typeof(ex -> 'sets') = 'array' then ex -> 'sets' else '[]'::jsonb end) s
    where s ->> 'completed' = 'true' and coalesce(s ->> 'type', 'normal') <> 'warmup'
    union all
    select r.exercise_id, r.weight_kg, r.reps, r.achieved_on from public.personal_records r where r.user_id = p_user_id
  ), scored as (
    select s.*, case when s.reps = 1 then s.kg else s.kg * (1 + s.reps / 30.0) end as rm, s.kg * s.reps as volume
    from sets s where s.kg > 0 and s.reps >= 1
  ),
  w as (select distinct on (exercise_id) * from scored order by exercise_id, kg desc, reps desc, done_on),
  r as (select distinct on (exercise_id) * from scored order by exercise_id, rm desc, kg desc, done_on),
  v as (select distinct on (exercise_id) * from scored order by exercise_id, volume desc, kg desc, done_on)
  select w.exercise_id, e.name, e.metadata #>> '{i18n,es,name}', e.metadata #>> '{i18n,en,name}', e.image_url,
         w.kg, w.reps, w.done_on,
         round(r.rm, 1), r.kg, r.reps, r.done_on,
         v.volume, v.kg, v.reps, v.done_on
  from w
  join r on r.exercise_id = w.exercise_id
  join v on v.exercise_id = w.exercise_id
  join public.exercises e on e.id = w.exercise_id
$$;

revoke all on function public.get_personal_records(uuid) from public, anon;
grant execute on function public.get_personal_records(uuid) to authenticated;
