-- "Solo yo y mi equipo": el equipo es quien participa de la comunidad de su plan, con su entrenador.
-- Cada opción incluye a la anterior: private < coach < team < public. Por eso lo público también lo ve el equipo,
-- aunque el perfil sea privado. La nota y el esfuerzo no salen por acá: siguen siendo solo del dueño y su coach.
alter table public.workout_logs drop constraint if exists workout_logs_visibility_check;
alter table public.workout_logs add constraint workout_logs_visibility_check check (visibility in ('private', 'coach', 'team', 'public'));
alter table public.social_profiles drop constraint if exists social_profiles_default_visibility_check;
alter table public.social_profiles add constraint social_profiles_default_visibility_check check (default_visibility in ('private', 'coach', 'team', 'public'));

-- Con quiénes comparto comunidad hoy, yo incluido. Vacío si no tengo plan.
create or replace function private.team_people(p_viewer uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select x.id from public.communities c
  cross join lateral (
    select c.trainer_id as id
    union select m.user_id from public.community_members m where m.community_id = c.id and private.is_live_member(c.id, m.user_id)
  ) x
  where c.auto_plan and c.is_active and (c.trainer_id = p_viewer or private.is_live_member(c.id, p_viewer))
    and not private.is_blocked_between(p_viewer, x.id)
$$;

create or replace function private.can_view_log(p_viewer uuid, p_owner uuid, p_visibility text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_viewer = p_owner
    or (p_visibility = 'public' and private.can_view_profile(p_viewer, p_owner))
    or (p_visibility in ('team', 'public') and p_owner in (select private.team_people(p_viewer)))
$$;
revoke all on function private.team_people(uuid) from public, anon, authenticated;
revoke all on function private.can_view_log(uuid, uuid, text) from public, anon, authenticated;

-- De acá salen los me gusta y los comentarios.
create or replace function private.can_view_shared_log(p_viewer uuid, p_log uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workout_logs l where l.id = p_log and private.can_view_log(p_viewer, l.user_id, l.visibility))
$$;

create or replace function private.can_see_workout_photo(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workout_logs l
    where l.photo_url = p_name and split_part(p_name, '/', 1) = l.user_id::text and private.can_view_log(auth.uid(), l.user_id, l.visibility))
$$;

-- `team`: el nombre de mi comunidad, o null.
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
      'team',      (select c.name from public.communities c where c.auto_plan and c.is_active and (c.trainer_id = me or private.is_live_member(c.id, me))
                      order by (c.trainer_id = me) desc limit 1),
      'requests',  (select count(*) from public.user_follows where following_id = me and status = 'pending'),
      'workouts',  (select count(*) from public.workout_logs where user_id = me and completed is not false),
      'unread',    (select count(*) from public.social_notifications where user_id = me and read_at is null))
    from public.social_profiles s join public.profiles p on p.id = s.user_id where s.user_id = me);
end $$;

-- me | user | following | discover | team | log. Página: los anteriores a (p_before, p_before_id).
create or replace function public.social_feed(
  p_scope text, p_user uuid default null, p_log uuid default null,
  p_before timestamptz default null, p_before_id uuid default null, p_limit int default 10
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  team uuid[];
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_scope not in ('me', 'user', 'following', 'discover', 'team', 'log') then raise exception 'invalid_scope'; end if;
  if p_scope = 'team' then team := array(select private.team_people(me)); end if;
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
          when 'team' then w.visibility in ('team', 'public') and w.user_id = any(team)
          else w.user_id <> me and w.user_id in (select d.user_id from public.social_profiles d where not d.is_private)
        end
        and (p_scope = 'team' or private.can_view_log(me, w.user_id, w.visibility))
        and (p_before is null or (coalesce(w.performed_at, w.created_at), w.id) < (p_before, coalesce(p_before_id, '00000000-0000-0000-0000-000000000000'::uuid)))
      order by coalesce(w.performed_at, w.created_at) desc, w.id desc
      limit least(greatest(p_limit, 1), 30)
    ) l
    join public.profiles p on p.id = l.user_id
    left join public.social_profiles s on s.user_id = l.user_id
  ) page), '[]'::jsonb);
end $$;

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
      'workouts', (select count(*) from public.workout_logs where user_id = p_user and completed is not false
        and (visibility = 'public' or (visibility = 'team' and private.can_view_log(me, p_user, 'team')))),
      'followed_by', coalesce((select jsonb_agg(x.full_name) from (
        select p.full_name from public.user_follows mine
        join public.user_follows theirs on theirs.follower_id = mine.following_id and theirs.following_id = p_user and theirs.status = 'accepted'
        join public.profiles p on p.id = mine.following_id
        where mine.follower_id = me and mine.status = 'accepted' and not private.is_blocked_between(me, p.id)
        order by theirs.created_at limit 3) x), '[]'::jsonb),
      'photos', case when visible then coalesce((select jsonb_agg(jsonb_build_object('log_id', x.id, 'path', x.photo_url)) from (
        select l.id, l.photo_url from public.workout_logs l
        where l.user_id = p_user and l.visibility = 'public' and l.photo_url is not null and split_part(l.photo_url, '/', 1) = p_user::text
        order by coalesce(l.performed_at, l.created_at) desc limit 12) x), '[]'::jsonb) else '[]'::jsonb end,
      'community', (select jsonb_build_object('id', c.id, 'name', c.name, 'avatar_url', c.avatar_url) from public.communities c
        where c.auto_plan and c.is_active and (c.trainer_id = p_user or private.is_live_member(c.id, p_user))
          and (visible or private.is_community_member(c.id))
        order by (c.trainer_id = p_user) desc limit 1))
    from public.social_profiles s where s.user_id = p_user);
end $$;

-- ── De qué se trata la comunidad ──────────────────────────────────
-- Texto inicial, con lo que cuenta la página del coach. Se cambia desde el panel.
create or replace function private.community_intro(p_trainer uuid) returns text
language sql stable security definer set search_path = '' as $$
  select 'Cambiamos hábitos, no solo el peso: mente, entrenamiento y nutrición, sin extremos ni culpa. '
    || 'Compartí tus entrenamientos, sacate dudas y festejá cada avance con el equipo'
    || coalesce(' de ' || nullif(split_part(trim(full_name), ' ', 1), ''), '') || '.'
  from public.profiles where id = p_trainer
$$;
revoke all on function private.community_intro(uuid) from public, anon, authenticated;

create or replace function private.auto_community(p_trainer uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text; v_logo text;
begin
  select id into v_id from public.communities where trainer_id = p_trainer and auto_plan;
  if found then return v_id; end if;
  select 'Comunidad ' || coalesce(nullif(trim(b.app_name), ''), 'Reset') || coalesce(' by ' || nullif(trim(p.full_name), ''), ''), b.logo_url
    into v_name, v_logo
    from public.profiles p left join public.trainer_branding b on b.trainer_id = p.id
    where p.id = p_trainer and p.role in ('trainer', 'admin');
  if v_name is null then return null; end if;
  insert into public.communities (trainer_id, name, description, avatar_url, auto_plan)
    values (p_trainer, v_name, private.community_intro(p_trainer), v_logo, true)
    on conflict (trainer_id) where auto_plan do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.communities where trainer_id = p_trainer and auto_plan;
  else
    insert into public.community_messages (community_id, sender_id, content, kind)
      values (v_id, p_trainer, '¡Te damos la bienvenida a la comunidad! Acá compartimos avances, dudas y motivación.', 'system');
  end if;
  return v_id;
end $$;

update public.communities set description = private.community_intro(trainer_id)
  where auto_plan and description = 'El grupo de quienes entrenan con un plan Base o Mentoría 1 a 1.';
