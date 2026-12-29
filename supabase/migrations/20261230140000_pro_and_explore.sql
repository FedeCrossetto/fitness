-- Niveles de la app (gratis, Pro, con entrenador) y programas del entrenador a la venta.

-- ── Niveles ───────────────────────────────────────────────────────
alter table public.profiles
  add column if not exists free_since timestamptz,
  add column if not exists active_program_id uuid references public.programs(id) on delete set null;
comment on column public.profiles.free_since is 'Cuándo eligió usar la app sin entrenador (gratis o Pro).';

-- Pro se muestra en dólares. price_ars es lo que cobra Mercado Pago, que solo cobra en pesos.
alter table public.plans add column if not exists price_usd numeric;
insert into public.plans (id, name, description, price_ars, price_usd, duration_days, plan_type, active) values
  ('pro_monthly', 'R3SET Pro mensual', 'Todas las funciones de la app, sin entrenador.', 6600, 4, 30, 'pro', true),
  ('pro_yearly', 'R3SET Pro anual', 'Todas las funciones de la app, sin entrenador.', 39600, 24, 360, 'pro', true)
on conflict (id) do nothing;

create or replace function private.has_coach_plan(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_user and role in ('trainer', 'admin'))
    or exists (select 1 from public.subscriptions s join public.plans p on p.id = s.plan_id
      where s.user_id = p_user and p.plan_type <> 'pro' and private.is_live_subscription(s.status, s.started_at, s.expires_at))
$$;
create or replace function private.access_tier(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when private.has_coach_plan(p_user) then 'coach' when private.has_live_plan(p_user) then 'pro' else 'free' end
$$;
revoke all on function private.access_tier(uuid) from public, anon, authenticated;
grant execute on function private.has_coach_plan(uuid) to authenticated;

-- El nivel y cuándo vence el próximo plan: en ese momento la app vuelve a preguntar.
create or replace function public.my_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tier', private.access_tier(auth.uid()), 'until', (
    select min(s.expires_at) from public.subscriptions s
    where s.user_id = auth.uid() and private.is_live_subscription(s.status, s.started_at, s.expires_at)))
$$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;

-- "Seguir gratis": entra a la app sin elegir un plan con entrenador.
create or replace function public.continue_free() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set free_since = coalesce(free_since, now()) where id = auth.uid()
$$;
revoke all on function public.continue_free() from public, anon;
grant execute on function public.continue_free() to authenticated;

-- Un plan que se activa, por cualquier camino, define cómo entra la persona a la app.
-- Pagar Pro no la convierte en alumna activa del entrenador, y si ya lo es no cambia nada.
create or replace function private.on_plan_active() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select plan_type from public.plans where id = new.plan_id) = 'pro' then
    update public.profiles set free_since = coalesce(free_since, now()) where id = new.user_id and not private.has_coach_plan(new.user_id);
  else
    update public.profiles set client_status = 'active', free_since = null where id = new.user_id;
  end if;
  return null;
end $$;
drop trigger if exists on_plan_active on public.subscriptions;
create trigger on_plan_active after insert or update of status on public.subscriptions
  for each row when (new.status = 'active') execute function private.on_plan_active();

-- Antes la app completaba este dato si faltaba; ahora lo hace el trigger.
update public.profiles set client_status = 'active' where role = 'client' and client_status = 'pending' and private.has_coach_plan(id);

create or replace function private.guard_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') or private.is_admin() then return new; end if;
  new.role := old.role;
  new.trainer_id := old.trainer_id;
  new.free_since := old.free_since;
  new.active_program_id := old.active_program_id;
  if old.id = auth.uid() then
    new.assigned_program_key := old.assigned_program_key;
    if new.client_status is distinct from old.client_status and not private.has_coach_plan(old.id) then
      new.client_status := old.client_status;
    end if;
  end if;
  return new;
end $$;

-- Quien usa la app gratis o con Pro también puede cargar entrenamientos y comidas.
create or replace function private.is_active_client() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
    where p.id = auth.uid() and (p.role in ('trainer', 'admin') or p.client_status = 'active' or p.free_since is not null))
$$;

-- El chat con el entrenador viene con sus planes.
drop policy if exists "messages: insert own" on public.messages;
create policy "messages: insert own" on public.messages for insert
  with check (auth.uid() = client_id and sender_role = 'client' and private.has_coach_plan(auth.uid()));

-- Gratis: hasta 4 rutinas propias. Las que ya tiene no se tocan.
create or replace function private.limit_free_routines() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.access_tier(new.client_id) = 'free'
    and (select count(*) from public.workouts where client_id = new.client_id and format = 'gym') >= 4 then
    raise exception 'routine_limit';
  end if;
  return new;
end $$;
drop trigger if exists on_free_routine_limit on public.workouts;
create trigger on_free_routine_limit before insert on public.workouts
  for each row when (new.client_id is not null and new.format = 'gym') execute function private.limit_free_routines();

-- ── Programas a la venta ──────────────────────────────────────────
alter table public.programs add column if not exists purchased boolean not null default false;

create table if not exists public.program_listings (
  program_id uuid primary key references public.programs(id) on delete cascade,
  trainer_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text check (char_length(description) <= 1000),
  level text check (level in ('beginner', 'intermediate', 'advanced')),
  -- 0 = gratis. Mercado Pago no cobra montos más chicos que estos.
  price_ars numeric not null check (price_ars = 0 or price_ars between 100 and 10000000),
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.program_listings enable row level security;
drop policy if exists "program_listings: trainer manages own" on public.program_listings;
create policy "program_listings: trainer manages own" on public.program_listings for all to authenticated
  using (trainer_id = (select auth.uid()))
  with check (trainer_id = (select auth.uid()) and exists (
    select 1 from public.programs g where g.id = program_id and g.trainer_id = (select auth.uid()) and g.client_id is null));
grant select, insert, update, delete on public.program_listings to authenticated;

create table if not exists public.program_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  program_id uuid references public.programs(id) on delete set null,
  trainer_id uuid references public.profiles(id) on delete set null,
  copy_id uuid references public.programs(id) on delete set null,
  title text not null,
  price_ars numeric not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'refunded')),
  mp_payment_id text,
  client_return_url text,
  created_at timestamptz not null default now(),
  approved_at timestamptz
);
create index if not exists program_purchases_buyer on public.program_purchases (user_id, program_id);
create index if not exists program_purchases_trainer on public.program_purchases (trainer_id, status);
alter table public.program_purchases enable row level security;
drop policy if exists "program_purchases: read" on public.program_purchases;
create policy "program_purchases: read" on public.program_purchases for select to authenticated
  using (user_id = (select auth.uid()) or trainer_id = (select auth.uid()));
revoke insert, update, delete on public.program_purchases from anon, authenticated;
grant select on public.program_purchases to authenticated;

-- Copia un programa entero. Es el cuerpo de clone_program, que ahora solo valida.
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
    insert into public.training_phases (program_key, trainer_id, phase_number, name, description, sort_order, is_active)
    values (v_new_key, v_src.trainer_id, v_phase.phase_number, v_phase.name, v_phase.description, v_phase.sort_order, v_phase.is_active)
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
revoke all on function private.copy_program(uuid, text, uuid, date, boolean) from public, anon, authenticated;

create or replace function public.clone_program(p_program_id uuid, p_new_name text, p_client_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_src public.programs;
begin
  select * into v_src from public.programs where id = p_program_id;
  if v_src is null then raise exception 'program_not_found'; end if;
  if v_src.trainer_id is distinct from auth.uid() then raise exception 'not_authorized'; end if;
  return private.copy_program(p_program_id, p_new_name, p_client_id, v_src.start_date, false);
end $$;

-- Entrega lo comprado. Llamarla dos veces por el mismo pago no copia de nuevo.
create or replace function private.grant_program(p_purchase uuid, p_payment text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.program_purchases;
begin
  select * into v from public.program_purchases where id = p_purchase for update;
  if v.id is null then raise exception 'purchase_not_found'; end if;
  if v.status <> 'pending' then return v.copy_id; end if;
  v.copy_id := private.copy_program(v.program_id, v.title, v.user_id, null, true);
  update public.program_purchases set status = 'approved', approved_at = now(), mp_payment_id = p_payment, copy_id = v.copy_id where id = p_purchase;
  -- Pasa a ser el programa en uso, salvo que ya siga un plan del entrenador.
  update public.profiles set active_program_id = v.copy_id where id = v.user_id and not private.has_coach_plan(v.user_id);
  return v.copy_id;
end $$;
revoke all on function private.grant_program(uuid, text) from public, anon, authenticated;

create or replace function public.settle_program_purchase(p_purchase uuid, p_payment text, p_refunded boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not p_refunded then perform private.grant_program(p_purchase, p_payment); return; end if;
  update public.program_purchases set status = 'refunded' where id = p_purchase and mp_payment_id = p_payment;
  update public.programs set archived_at = now() where id = (select copy_id from public.program_purchases where id = p_purchase and status = 'refunded');
end $$;
revoke all on function public.settle_program_purchase(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.settle_program_purchase(uuid, text, boolean) to service_role;

-- La página web a la que vuelve Mercado Pago necesita saber cómo reabrir la app.
create or replace function public.get_subscription_return_url(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select client_return_url from public.subscriptions where id = p_id),
    (select client_return_url from public.program_purchases where id = p_id))
$$;

create or replace function public.claim_free_program(p_program uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_purchase uuid; v public.program_listings;
begin
  select * into v from public.program_listings where program_id = p_program and published and price_ars = 0 and trainer_id = private.my_trainer_id();
  if v.program_id is null then raise exception 'not_free'; end if;
  if exists (select 1 from public.program_purchases where user_id = auth.uid() and program_id = p_program and status = 'approved') then return null; end if;
  insert into public.program_purchases (user_id, program_id, trainer_id, title, price_ars)
  values (auth.uid(), p_program, v.trainer_id, v.title, 0) returning id into v_purchase;
  return private.grant_program(v_purchase, null);
end $$;
revoke all on function public.claim_free_program(uuid) from public, anon;
grant execute on function public.claim_free_program(uuid) to authenticated;

-- ── Explorar ──────────────────────────────────────────────────────
create or replace function private.listing_card(l public.program_listings) returns jsonb
language sql stable security definer set search_path = '' as $$
  with days as (
    select d.id, d.workout_id from public.programs g
    join public.training_phases f on f.program_key = g.program_key and f.is_active
    join public.training_days d on d.phase_id = f.id
    where g.id = l.program_id and d.workout_id is not null)
  select jsonb_build_object(
    'id', l.program_id, 'title', l.title, 'description', l.description, 'level', l.level, 'price_ars', l.price_ars,
    'weeks', (select duration_weeks from public.programs where id = l.program_id),
    'days', (select count(*) from days),
    'images', coalesce((select jsonb_agg(image_url) from (
      select e.image_url from days join public.workout_exercises x on x.workout_id = days.workout_id
      join public.exercises e on e.id = x.exercise_id where e.image_url is not null
      group by e.image_url order by min(x.sort_order), e.image_url limit 4) i), '[]'::jsonb),
    'owned', exists (select 1 from public.program_purchases b where b.program_id = l.program_id and b.user_id = auth.uid() and b.status = 'approved'))
$$;
revoke all on function private.listing_card(public.program_listings) from public, anon, authenticated;

create or replace function public.explore_programs() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'coach', (select jsonb_build_object('name', full_name, 'avatar_url', avatar_url) from public.profiles where id = private.my_trainer_id()),
    'programs', coalesce((select jsonb_agg(private.listing_card(l) order by l.created_at desc)
      from public.program_listings l where l.published and l.trainer_id = private.my_trainer_id()), '[]'::jsonb))
$$;
revoke all on function public.explore_programs() from public, anon;
grant execute on function public.explore_programs() to authenticated;

-- Qué trae un programa antes de comprarlo: los ejercicios, sin series ni cargas.
create or replace function public.explore_program(p_program uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.listing_card(l) || jsonb_build_object('workouts', coalesce((
    select jsonb_agg(jsonb_build_object('title', w.title, 'phase', f.name, 'format', w.format, 'minutes', w.duration_min,
      'exercises', coalesce((select jsonb_agg(jsonb_build_object('es', coalesce(e.metadata->'i18n'->'es'->>'name', e.name),
          'en', coalesce(e.metadata->'i18n'->'en'->>'name', e.name), 'image_url', e.image_url) order by x.sort_order)
        from public.workout_exercises x join public.exercises e on e.id = x.exercise_id where x.workout_id = w.id), '[]'::jsonb))
      order by f.sort_order, coalesce(d.day_of_week, 7), d.sort_order)
    from public.programs g join public.training_phases f on f.program_key = g.program_key and f.is_active
    join public.training_days d on d.phase_id = f.id join public.workouts w on w.id = d.workout_id
    where g.id = l.program_id), '[]'::jsonb))
  from public.program_listings l
  where l.program_id = p_program and l.published and l.trainer_id = private.my_trainer_id()
$$;
revoke all on function public.explore_program(uuid) from public, anon;
grant execute on function public.explore_program(uuid) to authenticated;

-- ── Qué programa sigue cada persona ───────────────────────────────
-- Los comprados van aparte: los que arma el entrenador se eligen por fecha, como siempre.
create or replace function public.resolve_active_program_key(p_client_id uuid) returns text
language sql stable security definer set search_path = 'public' as $$
  select coalesce(
    (select program_key from public.programs
      where client_id = p_client_id and not purchased and archived_at is null
        and start_date is not null and duration_weeks is not null
        and current_date >= start_date and current_date < (start_date + (duration_weeks * 7))
      order by start_date desc limit 1),
    (select program_key from public.programs
      where client_id = p_client_id and not purchased and archived_at is null and start_date is null
      order by created_at desc limit 1))
$$;

create or replace function private.client_program_key(p_client uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select g.program_key from public.profiles p join public.programs g on g.id = p.active_program_id
      where p.id = p_client and g.client_id = p_client and g.purchased and g.archived_at is null),
    case when private.has_coach_plan(p_client) then public.resolve_active_program_key(p_client) end,
    (select program_key from public.programs where client_id = p_client and purchased and archived_at is null order by created_at desc limit 1))
$$;
revoke all on function private.client_program_key(uuid) from public, anon, authenticated;

create or replace function public.get_my_active_program_key() returns text
language sql stable security definer set search_path = '' as $$ select private.client_program_key(auth.uid()) $$;

create or replace function public.my_programs() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'title', g.name, 'purchased', g.purchased,
    'active', g.program_key = private.client_program_key(auth.uid())) order by g.purchased, g.created_at desc), '[]'::jsonb)
  from public.programs g
  where g.client_id = auth.uid() and g.archived_at is null
    and (g.purchased or g.program_key = case when private.has_coach_plan(auth.uid()) then public.resolve_active_program_key(auth.uid()) end)
$$;
revoke all on function public.my_programs() from public, anon;
grant execute on function public.my_programs() to authenticated;

create or replace function public.use_program(p_program uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- active_program_id guarda solo un programa comprado; vacío = el del entrenador.
  update public.profiles p set active_program_id = case when g.purchased then g.id end
  from public.programs g
  where p.id = auth.uid() and g.id = p_program and g.client_id = p.id and g.archived_at is null;
  if not found then raise exception 'not_found'; end if;
end $$;
revoke all on function public.use_program(uuid) from public, anon;
grant execute on function public.use_program(uuid) to authenticated;

-- Un plan nuevo del entrenador pasa a ser el que se sigue.
create or replace function private.follow_new_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set active_program_id = null where id = new.client_id and active_program_id is not null;
  return null;
end $$;
drop trigger if exists on_coach_program on public.programs;
create trigger on_coach_program after insert on public.programs
  for each row when (new.client_id is not null and not new.purchased) execute function private.follow_new_plan();

-- La meta de entrenar mira el programa que se está siguiendo, y de él la etapa en
-- curso: la del último entreno que se hizo o, si todavía no hizo ninguno, la primera.
-- Igual que getCurrentPhase en la app.
create or replace function private.has_training_on(p_user uuid, p_date date) returns boolean
language sql stable security definer set search_path = '' as $$
  with phase as (
    select f.id
    from public.training_phases f
    left join lateral (
      select max(l.created_at) as at
      from public.training_days d join public.workout_logs l on l.workout_id = d.workout_id
      where d.phase_id = f.id and l.user_id = p_user and l.completed is not false
    ) last on true
    where f.program_key = private.client_program_key(p_user) and f.is_active
    order by last.at desc nulls last, f.sort_order
    limit 1
  ), days as (
    select d.day_of_week, d.workout_id
    from public.training_days d join phase on phase.id = d.phase_id
    where d.workout_id is not null and d.day_type <> 'descanso'
  )
  select case
    when exists (select 1 from days where day_of_week is not null)
      then exists (select 1 from days where day_of_week = extract(isodow from p_date)::int - 1)
    else exists (select 1 from days where not exists (
      select 1 from public.workout_logs l
      where l.user_id = p_user and l.workout_id = days.workout_id and l.completed is not false
        and l.date >= date_trunc('week', p_date)::date and l.date < p_date))
  end
$$;

-- ── El contenido pago no se lee sin comprarlo ─────────────────────
-- Un entrenamiento del entrenador lo leen quienes lo tienen en un programa suyo.
-- Los que no cuelgan de ningún programa (los de fábrica) siguen abiertos.
create or replace function private.can_read_workout(p_workout uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.training_days d join public.training_phases f on f.id = d.phase_id
      join public.programs g on g.program_key = f.program_key where d.workout_id = p_workout)
    or exists (select 1 from public.training_days d join public.training_phases f on f.id = d.phase_id
      join public.programs g on g.program_key = f.program_key
      where d.workout_id = p_workout and g.client_id = auth.uid())
$$;
revoke all on function private.can_read_workout(uuid) from public, anon;
grant execute on function private.can_read_workout(uuid) to authenticated;
drop policy if exists "workouts: read" on public.workouts;
create policy "workouts: read" on public.workouts for select to authenticated
  using (client_id = (select auth.uid()) or (client_id is null and private.can_read_workout(id)) or private.is_my_client(client_id));
create index if not exists training_days_workout on public.training_days (workout_id);
