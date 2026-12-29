-- ════════════════════════════════════════════════════════════════
-- Perfil social: seguidores, bloqueos, reportes, contactos y avisos.
--
-- Reglas:
--   · Toda cuenta nace privada: para ver los entrenamientos hay que pedir
--     seguirla y que la persona acepte.
--   · Solo se comparten los entrenamientos marcados como públicos
--     (workout_logs.visibility); los demás los ve su dueño y su entrenador.
--   · Nunca salen: notas, comentarios de la sesión, RPE, gimnasio, medidas,
--     fotos de progreso ni la conversación con el entrenador.
--   · Lo de otra persona se lee solo con las funciones social_*, que devuelven
--     lo justo. Las tablas de seguidores, bloqueos y reportes no tienen acceso
--     directo.
-- ════════════════════════════════════════════════════════════════

create table if not exists public.social_profiles (
  user_id            uuid primary key references auth.users(id) on delete cascade,
  username           text not null unique check (username ~ '^[a-z0-9._]{3,30}$'),
  bio                text check (char_length(bio) <= 200),
  link               text check (char_length(link) <= 200 and link ~* '^https?://[^\s]+$'),
  is_private         boolean not null default true,
  -- Aparece al buscar por nombre o usuario (solo nombre y foto).
  searchable         boolean not null default true,
  -- Lo encuentran quienes ya tienen su teléfono o email agendado. Se activa a mano.
  discoverable       boolean not null default false,
  show_suggestions   boolean not null default true,
  default_visibility text not null default 'private' check (default_visibility in ('private', 'public')),
  sex                text check (sex in ('male', 'female', 'other')),
  birthday           date check (birthday > '1900-01-01'),
  -- Avisos apagados: {"like": false}. Lo que no está, está prendido.
  notify             jsonb not null default '{}'::jsonb check (jsonb_typeof(notify) = 'object'),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table if not exists public.user_follows (
  follower_id  uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists idx_user_follows_following on public.user_follows(following_id, status);

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists idx_user_blocks_blocked on public.user_blocks(blocked_id);

create table if not exists public.user_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  reported_id uuid not null references auth.users(id) on delete cascade,
  reason      text not null check (char_length(reason) between 1 and 500),
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists idx_user_reports_reported on public.user_reports(reported_id);

create table if not exists public.social_notifications (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  actor_id       uuid not null references auth.users(id) on delete cascade,
  kind           text not null check (kind in ('follow', 'request', 'accepted', 'like', 'comment', 'discussion')),
  workout_log_id uuid references public.workout_logs(id) on delete cascade,
  created_at     timestamptz not null default now(),
  read_at        timestamptz
);
create index if not exists idx_social_notifications_user on public.social_notifications(user_id, created_at desc);
-- Sacar y volver a poner un me gusta (o seguir y dejar de seguir) no avisa de nuevo.
create unique index if not exists idx_social_notifications_once on public.social_notifications
  (user_id, actor_id, kind, coalesce(workout_log_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where kind in ('follow', 'request', 'accepted', 'like');

-- Cuántos contactos comparó cada persona por día (freno a quien pruebe números al azar).
create table if not exists public.social_contact_lookups (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null default current_date,
  hashes  int not null default 0,
  primary key (user_id, day)
);

alter table public.social_profiles        enable row level security;
alter table public.user_follows           enable row level security;
alter table public.user_blocks            enable row level security;
alter table public.user_reports           enable row level security;
alter table public.social_notifications   enable row level security;
alter table public.social_contact_lookups enable row level security;
revoke all on public.social_profiles, public.user_follows, public.user_blocks, public.user_reports,
  public.social_notifications, public.social_contact_lookups from anon, authenticated;

-- Los reportes los revisa el entrenador de la persona reportada.
grant select, update (reviewed_at) on public.user_reports to authenticated;
drop policy if exists "user_reports: trainer reviews" on public.user_reports;
create policy "user_reports: trainer reviews" on public.user_reports for select using (private.is_my_client(reported_id));
drop policy if exists "user_reports: trainer marks" on public.user_reports;
create policy "user_reports: trainer marks" on public.user_reports for update using (private.is_my_client(reported_id)) with check (private.is_my_client(reported_id));

-- Cada uno lee y edita su propia ficha; las demás, solo por las funciones.
grant select on public.social_profiles to authenticated;
grant update (username, bio, link, is_private, searchable, discoverable, show_suggestions, default_visibility, sex, birthday, notify)
  on public.social_profiles to authenticated;
drop policy if exists "social_profiles: select own" on public.social_profiles;
create policy "social_profiles: select own" on public.social_profiles for select using (user_id = auth.uid());
drop policy if exists "social_profiles: update own" on public.social_profiles;
create policy "social_profiles: update own" on public.social_profiles for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── Alta de la ficha ──────────────────────────────────────────────
create or replace function private.plain_text(p text) returns text
language sql immutable set search_path = '' as $$
  select translate(lower(coalesce(p, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc')
$$;

create or replace function private.ensure_social_profile(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_base text;
  v_name text;
begin
  if exists (select 1 from public.social_profiles where user_id = p_user) then return; end if;
  select left(regexp_replace(private.plain_text(full_name), '[^a-z0-9]+', '', 'g'), 22) into v_base
    from public.profiles where id = p_user;
  if not found then return; end if;
  if char_length(coalesce(v_base, '')) < 3 then v_base := 'atleta'; end if;
  v_name := v_base;
  for i in 1..20 loop
    begin
      insert into public.social_profiles (user_id, username) values (p_user, v_name) on conflict (user_id) do nothing;
      return;
    exception when unique_violation then
      v_name := v_base || floor(random() * 90000 + 10000)::int;
    end;
  end loop;
end $$;

create or replace function private.on_profile_social() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.ensure_social_profile(new.id);
  return new;
exception when others then
  -- La ficha se crea igual la primera vez que abre el perfil: nunca frenar un registro.
  return new;
end $$;
drop trigger if exists on_profile_social on public.profiles;
create trigger on_profile_social after insert on public.profiles for each row execute function private.on_profile_social();

select private.ensure_social_profile(id) from public.profiles;

-- El sexo ya lo eligieron en la encuesta de ingreso.
update public.social_profiles s set sex = m.gender
  from (select distinct on (user_id) user_id, gender from public.body_measurements where gender is not null order by user_id, date desc) m
  where m.user_id = s.user_id and s.sex is null;

-- Al hacerse pública, las solicitudes pendientes quedan aceptadas.
create or replace function private.on_social_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if old.is_private and not new.is_private then
    update public.user_follows set status = 'accepted' where following_id = new.user_id and status = 'pending';
    delete from public.social_notifications where user_id = new.user_id and kind = 'request';
  end if;
  return new;
end $$;
drop trigger if exists on_social_profile_update on public.social_profiles;
create trigger on_social_profile_update before update on public.social_profiles
  for each row execute function private.on_social_profile_update();

-- ── Quién ve qué ──────────────────────────────────────────────────
create or replace function private.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

create or replace function private.can_view_profile(p_viewer uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_viewer = p_user or (
    not private.is_blocked_between(p_viewer, p_user)
    and exists (
      select 1 from public.social_profiles s
      where s.user_id = p_user and (
        not s.is_private
        or exists (select 1 from public.user_follows f where f.follower_id = p_viewer and f.following_id = p_user and f.status = 'accepted')
      )
    )
  )
$$;

create or replace function private.can_view_shared_log(p_viewer uuid, p_log uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workout_logs l
    where l.id = p_log and (l.user_id = p_viewer or (l.visibility = 'public' and private.can_view_profile(p_viewer, l.user_id))))
$$;

-- La foto de un entrenamiento público. La carpeta tiene que ser la del dueño del
-- entrenamiento: si no, alguien podría apuntar su registro a la foto de otro.
create or replace function private.can_see_workout_photo(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workout_logs l
    where l.photo_url = p_name and split_part(p_name, '/', 1) = l.user_id::text
      and l.visibility = 'public' and private.can_view_profile(auth.uid(), l.user_id))
$$;
grant execute on function private.can_see_workout_photo(text) to authenticated;
create index if not exists idx_workout_logs_photo on public.workout_logs(photo_url) where photo_url is not null;
drop policy if exists "progress-photos: shared workout photo" on storage.objects;
create policy "progress-photos: shared workout photo" on storage.objects for select to authenticated
  using (bucket_id = 'progress-photos' and private.can_see_workout_photo(name));

create index if not exists idx_workout_logs_user_when on public.workout_logs(user_id, (coalesce(performed_at, created_at)) desc);

-- El cardio cargado a mano quedaba con 0 segundos en vez de "sin dato", y se veía como "0 min".
alter table public.workout_logs alter column elapsed_seconds drop default;
update public.workout_logs set elapsed_seconds = null where elapsed_seconds = 0;

-- Los entrenamientos nuevos arrancan con la visibilidad que eligió en Ajustes.
create or replace function private.default_log_visibility() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility is distinct from 'public' then
    new.visibility := coalesce((select default_visibility from public.social_profiles where user_id = new.user_id), 'private');
  end if;
  return new;
end $$;
drop trigger if exists on_workout_log_visibility on public.workout_logs;
create trigger on_workout_log_visibility before insert on public.workout_logs
  for each row execute function private.default_log_visibility();

-- ── Tarjeta de una persona ────────────────────────────────────────
create or replace function private.social_card(p_viewer uuid, p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.full_name, 'username', s.username, 'avatar_url', p.avatar_url,
    'is_private', s.is_private,
    'follow', coalesce((select f.status from public.user_follows f where f.follower_id = p_viewer and f.following_id = p_user), 'none'),
    'follows_me', exists (select 1 from public.user_follows f where f.follower_id = p_user and f.following_id = p_viewer and f.status = 'accepted')
  )
  from public.profiles p join public.social_profiles s on s.user_id = p.id
  where p.id = p_user
$$;

-- Yo: mi ficha completa y lo que tengo pendiente.
create or replace function public.social_me() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  perform private.ensure_social_profile(me);
  return (select to_jsonb(s) || jsonb_build_object(
      'name', p.full_name, 'avatar_url', p.avatar_url,
      'followers', (select count(*) from public.user_follows where following_id = me and status = 'accepted'),
      'following', (select count(*) from public.user_follows where follower_id = me and status = 'accepted'),
      'requests',  (select count(*) from public.user_follows where following_id = me and status = 'pending'),
      'workouts',  (select count(*) from public.workout_logs where user_id = me and completed is not false),
      'unread',    (select count(*) from public.social_notifications where user_id = me and read_at is null))
    from public.social_profiles s join public.profiles p on p.id = s.user_id where s.user_id = me);
end $$;

-- search | suggestions | followers | following | requests | blocked
create or replace function public.social_people(p_kind text, p_query text default null, p_user uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  target uuid := coalesce(p_user, me);
  q text := replace(replace(replace(private.plain_text(trim(coalesce(p_query, ''))), '\', '\\'), '%', '\%'), '_', '\_');
begin
  if me is null then raise exception 'not_authenticated'; end if;
  q := ltrim(q, '@');

  if p_kind = 'search' then
    if char_length(q) < 2 then return '[]'::jsonb; end if;
    return coalesce((select jsonb_agg(private.social_card(me, id)) from (
      select p.id from public.social_profiles s join public.profiles p on p.id = s.user_id
      where s.searchable and p.id <> me and coalesce(trim(p.full_name), '') <> ''
        and (s.username like q || '%' or private.plain_text(p.full_name) like '%' || q || '%')
        and not private.is_blocked_between(me, p.id)
      order by (s.username = q) desc, (s.username like q || '%') desc, p.full_name limit 30) found), '[]'::jsonb);
  end if;

  if p_kind = 'suggestions' then
    return coalesce((select jsonb_agg(private.social_card(me, id) || jsonb_build_object('reason', reason)) from (
      select p.id,
        case when exists (select 1 from public.user_follows f where f.follower_id = p.id and f.following_id = me and f.status = 'accepted') then 'follows_you'
             when p.id = mine.trainer_id then 'coach'
             when p.trainer_id = me then 'client'
             when p.trainer_id = mine.trainer_id then 'same_coach'
             else 'friends' end as reason,
        (select count(*) from public.user_follows a join public.user_follows b on b.follower_id = a.following_id
          where a.follower_id = me and a.status = 'accepted' and b.following_id = p.id and b.status = 'accepted') as friends
      from public.profiles p join public.social_profiles s on s.user_id = p.id
      cross join (select trainer_id from public.profiles where id = me) mine
      where p.id <> me and s.searchable and coalesce(trim(p.full_name), '') <> ''
        and not exists (select 1 from public.user_follows f where f.follower_id = me and f.following_id = p.id)
        and not private.is_blocked_between(me, p.id)
        and (p.id = mine.trainer_id or p.trainer_id = coalesce(mine.trainer_id, me)
          or exists (select 1 from public.user_follows f where f.follower_id = p.id and f.following_id = me and f.status = 'accepted')
          or exists (select 1 from public.user_follows a join public.user_follows b on b.follower_id = a.following_id
              where a.follower_id = me and a.status = 'accepted' and b.following_id = p.id and b.status = 'accepted'))
      order by friends desc, p.full_name limit 20) found), '[]'::jsonb);
  end if;

  if p_kind in ('followers', 'following') then
    if not private.can_view_profile(me, target) then return '[]'::jsonb; end if;
    return coalesce((select jsonb_agg(private.social_card(me, id)) from (
      select x.id from (
        select case when p_kind = 'followers' then f.follower_id else f.following_id end as id, f.created_at
        from public.user_follows f
        where f.status = 'accepted' and (case when p_kind = 'followers' then f.following_id else f.follower_id end) = target) x
      where x.id = me or not private.is_blocked_between(me, x.id)
      order by x.created_at desc limit 500) found), '[]'::jsonb);
  end if;

  if p_kind = 'requests' then
    return coalesce((select jsonb_agg(private.social_card(me, follower_id) order by created_at desc)
      from public.user_follows where following_id = me and status = 'pending'), '[]'::jsonb);
  end if;

  if p_kind = 'blocked' then
    return coalesce((select jsonb_agg(private.social_card(me, blocked_id) order by created_at desc)
      from public.user_blocks where blocker_id = me), '[]'::jsonb);
  end if;

  raise exception 'invalid_kind';
end $$;

-- Perfil de otra persona. null = no existe, o no te deja verlo (te bloqueó).
create or replace function public.social_profile(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  visible boolean;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.user_blocks where blocker_id = p_user and blocked_id = me) then return null; end if;
  visible := private.can_view_profile(me, p_user);
  return (select private.social_card(me, p_user) || jsonb_build_object(
      'bio', s.bio, 'link', s.link, 'can_view', visible,
      'blocked', exists (select 1 from public.user_blocks where blocker_id = me and blocked_id = p_user),
      'requested_me', exists (select 1 from public.user_follows where follower_id = p_user and following_id = me and status = 'pending'),
      'followers', (select count(*) from public.user_follows where following_id = p_user and status = 'accepted'),
      'following', (select count(*) from public.user_follows where follower_id = p_user and status = 'accepted'),
      'workouts', (select count(*) from public.workout_logs where user_id = p_user and completed is not false and visibility = 'public'),
      'followed_by', coalesce((select jsonb_agg(x.full_name) from (
        select p.full_name from public.user_follows mine
        join public.user_follows theirs on theirs.follower_id = mine.following_id and theirs.following_id = p_user and theirs.status = 'accepted'
        join public.profiles p on p.id = mine.following_id
        where mine.follower_id = me and mine.status = 'accepted' and not private.is_blocked_between(me, p.id)
        order by theirs.created_at limit 3) x), '[]'::jsonb),
      'photos', case when visible then coalesce((select jsonb_agg(jsonb_build_object('log_id', x.id, 'path', x.photo_url)) from (
        select l.id, l.photo_url from public.workout_logs l
        where l.user_id = p_user and l.visibility = 'public' and l.photo_url is not null and split_part(l.photo_url, '/', 1) = p_user::text
        order by coalesce(l.performed_at, l.created_at) desc limit 12) x), '[]'::jsonb) else '[]'::jsonb end)
    from public.social_profiles s where s.user_id = p_user);
end $$;

-- ── Entrenamientos ────────────────────────────────────────────────
-- Solo lo que se ve en una tarjeta: sin notas, RPE ni indicaciones del entrenador.
create or replace function private.shared_exercises(p_detail jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'exerciseId', e -> 'exerciseId', 'exerciseName', e -> 'exerciseName', 'imageUrl', e -> 'imageUrl',
      'bodyPart', e -> 'bodyPart', 'targetMuscles', e -> 'targetMuscles', 'supersetGroup', e -> 'supersetGroup', 'bestMarks', e -> 'bestMarks',
      'sets', done.sets) order by ord), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p_detail -> 'exercises') = 'array' then p_detail -> 'exercises' else '[]'::jsonb end) with ordinality x(e, ord)
  cross join lateral (
    select jsonb_agg(jsonb_build_object('id', s -> 'id', 'setNumber', s -> 'setNumber', 'weightKg', s -> 'weightKg', 'reps', s -> 'reps', 'type', coalesce(s -> 'type', '"normal"'::jsonb), 'completed', true) order by n) as sets
    from jsonb_array_elements(case when jsonb_typeof(e -> 'sets') = 'array' then e -> 'sets' else '[]'::jsonb end) with ordinality y(s, n)
    where s ->> 'completed' = 'true') done
  where done.sets is not null
$$;

-- me | user | following | discover | log. Página: los anteriores a (p_before, p_before_id).
create or replace function public.social_feed(
  p_scope text, p_user uuid default null, p_log uuid default null,
  p_before timestamptz default null, p_before_id uuid default null, p_limit int default 10
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_scope not in ('me', 'user', 'following', 'discover', 'log') then raise exception 'invalid_scope'; end if;
  return coalesce((select jsonb_agg(item order by at desc, id desc) from (
    select l.id, l.at, jsonb_build_object(
      'id', l.id, 'mine', l.user_id = me, 'at', l.at, 'date', l.date, 'title', l.workout_name, 'type', l.workout_type,
      'user', jsonb_build_object('id', p.id, 'name', p.full_name, 'username', s.username, 'avatar_url', p.avatar_url),
      'seconds', coalesce(l.elapsed_seconds, l.duration_seconds, l.duration_min * 60, 0),
      'volume_kg', l.total_volume_kg, 'sets', l.completed_sets, 'visibility', l.visibility,
      'activity', l.cardio_activity, 'distance', l.distance, 'distance_unit', l.distance_unit,
      'photo', case when split_part(l.photo_url, '/', 1) = l.user_id::text then l.photo_url end,
      'note', case when l.user_id = me then nullif(l.comments, '') end,
      'exercises', private.shared_exercises(l.session_detail),
      'likes', (select count(*) from public.workout_likes k where k.workout_log_id = l.id),
      'liked', exists (select 1 from public.workout_likes k where k.workout_log_id = l.id and k.author_id = me),
      'liked_by', coalesce((select jsonb_agg(jsonb_build_object('name', q.full_name, 'avatar_url', q.avatar_url)) from (
        select kp.full_name, kp.avatar_url from public.workout_likes k join public.profiles kp on kp.id = k.author_id
        where k.workout_log_id = l.id and k.author_id <> me and not private.is_blocked_between(me, k.author_id)
        order by k.created_at desc limit 3) q), '[]'::jsonb),
      'comments', (select count(*) from public.workout_comments c where c.workout_log_id = l.id
        and (l.user_id = me or (c.audience = 'social' and not private.is_blocked_between(me, c.author_id))))
    ) as item
    from (
      select w.*, coalesce(w.performed_at, w.created_at) as at from public.workout_logs w
      where w.completed is not false
        and case p_scope
          when 'me' then w.user_id = me
          when 'user' then w.user_id = p_user
          when 'log' then w.id = p_log
          when 'following' then w.user_id = me or w.user_id in (select f.following_id from public.user_follows f where f.follower_id = me and f.status = 'accepted')
          else w.user_id <> me and w.user_id in (select d.user_id from public.social_profiles d where not d.is_private)
        end
        and (w.user_id = me or (w.visibility = 'public' and private.can_view_profile(me, w.user_id)))
        and (p_before is null or (coalesce(w.performed_at, w.created_at), w.id) < (p_before, coalesce(p_before_id, '00000000-0000-0000-0000-000000000000'::uuid)))
      order by coalesce(w.performed_at, w.created_at) desc, w.id desc
      limit least(greatest(p_limit, 1), 30)
    ) l
    join public.profiles p on p.id = l.user_id
    left join public.social_profiles s on s.user_id = l.user_id
  ) page), '[]'::jsonb);
end $$;

-- Horas, volumen, repeticiones y entrenamientos de las últimas p_weeks semanas (lunes a domingo).
create or replace function public.social_weekly(p_user uuid, p_weeks int default 12) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  n int := least(greatest(p_weeks, 1), 520);
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not private.can_view_profile(me, p_user) then return '[]'::jsonb; end if;
  return (select jsonb_agg(jsonb_build_object('week', w.start, 'seconds', coalesce(t.seconds, 0), 'volume_kg', coalesce(t.volume, 0), 'reps', coalesce(t.reps, 0), 'workouts', coalesce(t.workouts, 0)) order by w.start)
    from (select (date_trunc('week', current_date)::date - 7 * i) as start from generate_series(0, n - 1) i) w
    left join (
      select date_trunc('week', l.date)::date as start, count(*) as workouts,
        sum(coalesce(l.elapsed_seconds, l.duration_seconds, l.duration_min * 60, 0)) as seconds,
        sum(coalesce(l.total_volume_kg, 0)) as volume,
        sum((select coalesce(sum((s ->> 'reps')::numeric), 0)
          from jsonb_array_elements(private.shared_exercises(l.session_detail)) e cross join lateral jsonb_array_elements(e -> 'sets') s
          where s ->> 'type' <> 'warmup')) as reps
      from public.workout_logs l
      where l.user_id = p_user and l.completed is not false and (p_user = me or l.visibility = 'public')
        and l.date >= date_trunc('week', current_date)::date - 7 * (n - 1)
      group by 1
    ) t on t.start = w.start);
end $$;

-- Comparación con otra persona: últimos 90 días y el mejor peso en los ejercicios en común.
create or replace function public.social_compare(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if me = p_user or not private.can_view_profile(me, p_user) then return null; end if;
  return (
    with logs as (
      select l.* from public.workout_logs l
      where l.completed is not false and (l.user_id = me or (l.user_id = p_user and l.visibility = 'public'))
    ), totals as (
      select user_id, jsonb_build_object('workouts', count(*),
        'seconds', sum(coalesce(elapsed_seconds, duration_seconds, duration_min * 60, 0)),
        'volume_kg', sum(coalesce(total_volume_kg, 0)), 'sets', sum(coalesce(completed_sets, 0))) as t
      from logs where date >= current_date - 90 group by user_id
    ), best as (
      select distinct on (l.user_id, e ->> 'exerciseId') l.user_id, e ->> 'exerciseId' as exercise_id,
        (s ->> 'weightKg')::numeric as kg, (s ->> 'reps')::numeric::int as reps
      from logs l
      cross join lateral jsonb_array_elements(private.shared_exercises(l.session_detail)) e
      cross join lateral jsonb_array_elements(e -> 'sets') s
      where s ->> 'type' <> 'warmup' and (s ->> 'weightKg')::numeric > 0 and (s ->> 'reps')::numeric >= 1
      order by l.user_id, e ->> 'exerciseId', (s ->> 'weightKg')::numeric desc, (s ->> 'reps')::numeric desc
    )
    select jsonb_build_object(
      'me', (select t from totals where user_id = me), 'them', (select t from totals where user_id = p_user),
      'exercises', coalesce((select jsonb_agg(jsonb_build_object('exercise_id', x.id, 'name', x.name,
          'name_es', x.metadata #>> '{i18n,es,name}', 'name_en', x.metadata #>> '{i18n,en,name}', 'image_url', x.image_url,
          'my_kg', a.kg, 'my_reps', a.reps, 'their_kg', b.kg, 'their_reps', b.reps) order by greatest(a.kg, b.kg) desc)
        from best a join best b on b.exercise_id = a.exercise_id and b.user_id = p_user
        join public.exercises x on x.id = a.exercise_id where a.user_id = me), '[]'::jsonb)));
end $$;

-- ── Seguir, bloquear, reportar ────────────────────────────────────
create or replace function private.social_notify(p_user uuid, p_actor uuid, p_kind text, p_log uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.social_notifications (user_id, actor_id, kind, workout_log_id)
  select p_user, p_actor, p_kind, p_log
  where p_user <> p_actor and not private.is_blocked_between(p_user, p_actor)
  on conflict do nothing
$$;

-- Devuelve cómo quedó: accepted (cuenta pública) o pending (espera su OK).
create or replace function public.social_follow(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_status text;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  perform private.ensure_social_profile(me);
  if me = p_user or private.is_blocked_between(me, p_user) then raise exception 'not_allowed'; end if;
  select status into v_status from public.user_follows where follower_id = me and following_id = p_user;
  if found then return v_status; end if;
  if (select count(*) from public.user_follows where follower_id = me and created_at > now() - interval '1 day') >= 200 then raise exception 'too_many'; end if;
  select case when is_private then 'pending' else 'accepted' end into v_status from public.social_profiles where user_id = p_user;
  if v_status is null then raise exception 'not_found'; end if;
  insert into public.user_follows (follower_id, following_id, status) values (me, p_user, v_status) on conflict do nothing;
  perform private.social_notify(p_user, me, case when v_status = 'pending' then 'request' else 'follow' end);
  return v_status;
end $$;

create or replace function public.social_unfollow(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.user_follows where follower_id = auth.uid() and following_id = p_user;
  delete from public.social_notifications where user_id = p_user and actor_id = auth.uid() and kind = 'request';
end $$;

-- Responde una solicitud; con false también saca a un seguidor que ya tenías.
create or replace function public.social_respond(p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if p_accept then
    update public.user_follows set status = 'accepted' where follower_id = p_user and following_id = me and status = 'pending';
    if found then
      perform private.social_notify(p_user, me, 'accepted');
      -- El pedido pasa a "empezó a seguirte", con el botón para seguir también.
      update public.social_notifications n set kind = 'follow', read_at = now()
        where user_id = me and actor_id = p_user and kind = 'request'
          and not exists (select 1 from public.social_notifications x where x.user_id = me and x.actor_id = p_user and x.kind = 'follow');
    end if;
  else
    delete from public.user_follows where follower_id = p_user and following_id = me;
  end if;
  delete from public.social_notifications where user_id = me and actor_id = p_user and kind = 'request';
end $$;

create or replace function public.social_block(p_user uuid, p_block boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not p_block then delete from public.user_blocks where blocker_id = me and blocked_id = p_user; return; end if;
  insert into public.user_blocks (blocker_id, blocked_id) values (me, p_user) on conflict do nothing;
  delete from public.user_follows where (follower_id = me and following_id = p_user) or (follower_id = p_user and following_id = me);
  delete from public.social_notifications where (user_id = me and actor_id = p_user) or (user_id = p_user and actor_id = me);
end $$;

create or replace function public.social_report(p_user uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if me = p_user or (select count(*) from public.user_reports where reporter_id = me and created_at > now() - interval '1 day') >= 20 then raise exception 'not_allowed'; end if;
  insert into public.user_reports (reporter_id, reported_id, reason) values (me, p_user, left(trim(p_reason), 500));
end $$;

-- ── Me gusta y comentarios ────────────────────────────────────────
-- Los comentarios que ya existían son la conversación con el entrenador: quedan
-- aparte de los que ven los seguidores.
alter table public.workout_comments add column if not exists audience text not null default 'coach' check (audience in ('coach', 'social'));

drop policy if exists "workout_comments: see" on public.workout_comments;
create policy "workout_comments: see" on public.workout_comments for select using (
  private.can_see_workout_log(workout_log_id) and (audience = 'coach' or author_id = auth.uid()
    or exists (select 1 from public.workout_logs l where l.id = workout_log_id and l.user_id = auth.uid()))
);

create or replace function public.social_like(p_log uuid, p_like boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not p_like then delete from public.workout_likes where workout_log_id = p_log and author_id = me; return; end if;
  if me is null or not private.can_view_shared_log(me, p_log) then raise exception 'not_allowed'; end if;
  insert into public.workout_likes (workout_log_id, author_id) values (p_log, me) on conflict do nothing;
end $$;

create or replace function public.social_comments(p_log uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  own boolean;
begin
  if me is null or not private.can_view_shared_log(me, p_log) then return '[]'::jsonb; end if;
  own := exists (select 1 from public.workout_logs where id = p_log and user_id = me);
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'at', c.created_at, 'audience', c.audience,
      'can_delete', own or c.author_id = me,
      'user', jsonb_build_object('id', p.id, 'name', p.full_name, 'username', s.username, 'avatar_url', p.avatar_url)) order by c.created_at)
    from public.workout_comments c join public.profiles p on p.id = c.author_id left join public.social_profiles s on s.user_id = p.id
    where c.workout_log_id = p_log and (own or c.audience = 'social') and not private.is_blocked_between(me, c.author_id)), '[]'::jsonb);
end $$;

create or replace function public.social_comment(p_log uuid, p_body text, p_audience text default 'social') returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  own boolean;
begin
  if me is null or not private.can_view_shared_log(me, p_log) then raise exception 'not_allowed'; end if;
  if (select count(*) from public.workout_comments where author_id = me and created_at > now() - interval '1 hour') >= 100 then raise exception 'too_many'; end if;
  own := exists (select 1 from public.workout_logs where id = p_log and user_id = me);
  insert into public.workout_comments (workout_log_id, author_id, body, audience)
  values (p_log, me, trim(p_body), case when own and p_audience = 'coach' then 'coach' else 'social' end);
end $$;

create or replace function public.social_delete_comment(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.workout_comments c using public.workout_logs l
  where c.id = p_id and l.id = c.workout_log_id and (c.author_id = auth.uid() or l.user_id = auth.uid())
$$;

create or replace function private.on_workout_like() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.social_notify(l.user_id, new.author_id, 'like', l.id) from public.workout_logs l where l.id = new.workout_log_id;
  return new;
end $$;
drop trigger if exists on_workout_like on public.workout_likes;
create trigger on_workout_like after insert on public.workout_likes for each row execute function private.on_workout_like();

create or replace function private.on_workout_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select user_id into owner from public.workout_logs where id = new.workout_log_id;
  perform private.social_notify(owner, new.author_id, 'comment', new.workout_log_id);
  if new.audience = 'social' then
    perform private.social_notify(x.author_id, new.author_id, 'discussion', new.workout_log_id)
    from (select distinct author_id from public.workout_comments where workout_log_id = new.workout_log_id and audience = 'social') x
    where x.author_id <> owner and private.can_view_shared_log(x.author_id, new.workout_log_id);
  end if;
  return new;
end $$;
drop trigger if exists on_workout_comment on public.workout_comments;
create trigger on_workout_comment after insert on public.workout_comments for each row execute function private.on_workout_comment();

-- Últimos avisos. p_mark_read los da por leídos después de devolverlos.
create or replace function public.social_inbox(p_mark_read boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  result jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'at', n.created_at, 'read', n.read_at is not null,
      'user', private.social_card(me, n.actor_id), 'log_id', n.workout_log_id, 'title', l.workout_name, 'log_mine', l.user_id = me) order by n.created_at desc), '[]'::jsonb)
  into result
  from (select * from public.social_notifications where user_id = me order by created_at desc limit 60) n
  left join public.workout_logs l on l.id = n.workout_log_id;
  if p_mark_read then update public.social_notifications set read_at = now() where user_id = me and read_at is null; end if;
  return result;
end $$;

-- ── Contactos del teléfono ────────────────────────────────────────
-- La app manda solo el sha-256 de cada teléfono (últimos 9 dígitos: evita las
-- diferencias de prefijo) o email. No se guardan: se comparan y se descartan.
-- Aparece solo quien activó que lo encuentren así.
create or replace function private.contact_hash(p text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

create or replace function public.social_contacts(p_hashes text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  used int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if coalesce(cardinality(p_hashes), 0) = 0 then return '[]'::jsonb; end if;
  if cardinality(p_hashes) > 1000 then raise exception 'too_many'; end if;
  insert into public.social_contact_lookups (user_id, hashes) values (me, cardinality(p_hashes))
    on conflict (user_id, day) do update set hashes = public.social_contact_lookups.hashes + excluded.hashes
    returning hashes into used;
  if used > 20000 then raise exception 'too_many'; end if;
  return coalesce((select jsonb_agg(private.social_card(me, x.id) || jsonb_build_object('hash', x.hash)) from (
    select distinct on (p.id) p.id, h.hash
    from public.social_profiles s
    join public.profiles p on p.id = s.user_id
    join auth.users u on u.id = p.id
    cross join lateral (values
      (case when char_length(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g')) >= 9
        then private.contact_hash(right(regexp_replace(p.phone, '\D', '', 'g'), 9)) end),
      (private.contact_hash(lower(u.email)))) h(hash)
    where s.discoverable and p.id <> me and h.hash = any (p_hashes) and not private.is_blocked_between(me, p.id)) x), '[]'::jsonb);
end $$;

-- ── Push ──────────────────────────────────────────────────────────
insert into public.push_webhook_config (name, secret)
values ('social', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (name) do nothing;

create or replace function private.push_social() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_secret text;
begin
  select secret into v_secret from public.push_webhook_config where name = 'social';
  if v_secret is not null then
    perform net.http_post(
      url := 'https://lddadlaqvvqelbftvgpd.supabase.co/functions/v1/push-social',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-webhook-secret', v_secret),
      body := jsonb_build_object('id', new.id));
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists on_social_notification on public.social_notifications;
create trigger on_social_notification after insert on public.social_notifications for each row execute function private.push_social();

-- Los mensajes uno a uno avisan en los dos sentidos: antes solo al alumno.
create or replace function public.trigger_push_new_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_secret text;
begin
  select secret into v_secret from public.push_webhook_config where name = 'messages';
  if v_secret is not null then
    perform net.http_post(
      url := 'https://lddadlaqvvqelbftvgpd.supabase.co/functions/v1/push-new-message',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-webhook-secret', v_secret),
      body := jsonb_build_object('type', 'INSERT', 'record', to_jsonb(new)));
  end if;
  return new;
exception when others then
  return new;
end $$;

-- Un teléfono recibe los avisos de una sola cuenta: la última que entró.
create or replace function private.one_account_per_device() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.push_tokens set is_active = false where expo_token = new.expo_token and user_id <> new.user_id and is_active;
  return null;
end $$;
drop trigger if exists on_push_token_active on public.push_tokens;
create trigger on_push_token_active after insert or update of is_active on public.push_tokens
  for each row when (new.is_active) execute function private.one_account_per_device();

-- ── Permisos ──────────────────────────────────────────────────────
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname like 'social\_%')
       or (n.nspname = 'private' and p.proname in ('plain_text', 'ensure_social_profile', 'on_profile_social', 'on_social_profile_update',
         'is_blocked_between', 'can_view_profile', 'can_view_shared_log', 'social_card', 'shared_exercises', 'social_notify',
         'on_workout_like', 'on_workout_comment', 'contact_hash', 'push_social', 'one_account_per_device', 'default_log_visibility', 'can_see_workout_photo'))
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig);
    elsif f.proname <> 'can_see_workout_photo' then execute format('revoke all on function %s from authenticated', f.sig); end if;
  end loop;
end $$;
