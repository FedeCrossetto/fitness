-- ════════════════════════════════════════════════════════════════
-- Integración con Strava (alumno).
--
-- La política de la API de Strava (vigente desde el 1/6/2026) define el diseño:
--   · 2.3 / 6.1 / 6.2: los datos de Strava se muestran solo a su dueño. Por eso
--     NO hay política para el entrenador: él ve el registro que carga el alumno.
--   · 6.2: no se guardan más de 7 días.
--   · 7.4: al desconectar se borran.
-- ════════════════════════════════════════════════════════════════

-- Credenciales: solo las lee el servidor (service role).
create table if not exists public.strava_connections (
  user_id       uuid        primary key references auth.users(id) on delete cascade,
  athlete_id    bigint      not null unique,
  access_token  text        not null,
  refresh_token text        not null,
  expires_at    timestamptz not null,
  scope         text,
  connected_at  timestamptz not null default now(),
  last_sync_at  timestamptz
);
alter table public.strava_connections enable row level security;
revoke all on public.strava_connections from anon, authenticated;

-- `state` de un solo uso del OAuth.
create table if not exists public.strava_oauth_states (
  state      uuid        primary key,
  user_id    uuid        not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.strava_oauth_states enable row level security;
revoke all on public.strava_oauth_states from anon, authenticated;

-- Copia temporal de las actividades recientes.
create table if not exists public.strava_activities (
  id               bigint      primary key,
  user_id          uuid        not null references auth.users(id) on delete cascade,
  name             text        not null,
  sport_type       text        not null,
  start_at         timestamptz not null,
  local_date       date        not null,
  distance_m       numeric,
  moving_seconds   integer,
  elapsed_seconds  integer,
  average_hr       numeric,
  max_hr           numeric,
  elevation_m      numeric,
  device_name      text,
  fetched_at       timestamptz not null default now()
);
create index if not exists idx_strava_activities_user on public.strava_activities(user_id, start_at desc);
alter table public.strava_activities enable row level security;
revoke all on public.strava_activities from anon, authenticated;
grant select on public.strava_activities to authenticated;

drop policy if exists "strava_activities: owner reads recent" on public.strava_activities;
create policy "strava_activities: owner reads recent" on public.strava_activities
  for select to authenticated
  using (user_id = auth.uid() and fetched_at > now() - interval '7 days');

-- Estado de la conexión sin exponer credenciales.
create or replace function public.get_my_strava_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object('connected', true, 'connected_at', c.connected_at, 'last_sync_at', c.last_sync_at)
       from public.strava_connections c where c.user_id = auth.uid()),
    jsonb_build_object('connected', false)
  );
$$;
revoke all on function public.get_my_strava_status() from public, anon;
grant execute on function public.get_my_strava_status() to authenticated;

-- Borrado físico de lo vencido, cada hora.
create or replace function private.purge_expired_strava_data()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.strava_activities where fetched_at <= now() - interval '7 days';
  delete from public.strava_oauth_states where created_at <= now() - interval '1 day';
$$;
revoke all on function private.purge_expired_strava_data() from public, anon, authenticated;

create extension if not exists pg_cron with schema extensions;
do $cron$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'purge-expired-strava-data';
end $cron$;
select cron.schedule('purge-expired-strava-data', '17 * * * *', 'select private.purge_expired_strava_data()');

notify pgrst, 'reload schema';
