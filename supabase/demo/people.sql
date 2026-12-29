-- Personas ficticias para probar la parte social (seguidores, likes, comentarios).
-- Solo las ve la cuenta de __EMAIL__ (reemplazarlo al correrlo): perfil privado, fuera del buscador y sin coach.
-- No se puede entrar con ellas. Se borran con people_remove.sql. Correrlo de nuevo no duplica nada.
do $$
declare
  me uuid;
  queued bigint;
  ids uuid[] := '{}';
  my_logs uuid[];
  their_logs uuid[] := '{}';
  person jsonb;
  item jsonb;
  new_id uuid;
  i int;
begin
  select id into strict me from auth.users where email = '__EMAIL__';
  if exists (select 1 from auth.users where email like '%@demo.invalid') then
    raise notice 'Ya estaban cargadas.';
    return;
  end if;
  select coalesce(max(id), 0) into queued from net.http_request_queue;

  for person in select * from jsonb_array_elements('[
    {"name":"Martina Suárez","user":"martina.prueba","sex":"female","bio":"Fuerza 4 veces por semana. Cuenta de prueba."},
    {"name":"Lucas Ferreyra","user":"lucas.prueba","sex":"male","bio":"Empezando a cargar en serio. Cuenta de prueba."},
    {"name":"Camila Ortiz","user":"camila.prueba","sex":"female","bio":"Correr y pesas. Cuenta de prueba."},
    {"name":"Tomás Acosta","user":"tomas.prueba","sex":"male","bio":"Espalda y dominadas. Cuenta de prueba."},
    {"name":"Julieta Paz","user":"julieta.prueba","sex":"female","bio":"Volviendo después de un tiempo. Cuenta de prueba."},
    {"name":"Bruno Medina","user":"bruno.prueba","sex":"male","bio":"Cuenta de prueba."},
    {"name":"Sofía Luna","user":"sofia.prueba","sex":"female","bio":"Cuenta de prueba."},
    {"name":"Nahuel Ríos","user":"nahuel.prueba","sex":"male","bio":"Cuenta de prueba."}
  ]') loop
    new_id := gen_random_uuid();
    -- Sin contraseña ni forma de entrar: ".invalid" es un dominio que no existe.
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
    values ('00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated', (person ->> 'user') || '@demo.invalid', '', now(),
      '{"provider":"demo","providers":[]}', jsonb_build_object('full_name', person ->> 'name'), now() - interval '40 days', now(), '', '', '', '');
    perform private.ensure_social_profile(new_id);
    update public.social_profiles set username = person ->> 'user', bio = person ->> 'bio', sex = person ->> 'sex',
      is_private = true, searchable = false, discoverable = false, default_visibility = 'public' where user_id = new_id;
    ids := ids || new_id;
  end loop;

  -- 1 a 5: se siguen con la cuenta y entre ellas. 6 y 7 pidieron seguirla. 8: la cuenta la sigue, sin vuelta.
  insert into public.user_follows (follower_id, following_id, status, created_at)
  select a, b, 'accepted', now() - (random() * 20 + 1) * interval '1 day'
  from unnest(ids[1:5] || me) a cross join unnest(ids[1:5] || me) b where a <> b;
  insert into public.user_follows (follower_id, following_id, status) values
    (ids[6], me, 'pending'), (ids[7], me, 'pending'), (me, ids[8], 'accepted'), (ids[8], ids[2], 'accepted');
  insert into public.social_notifications (user_id, actor_id, kind) values (me, ids[6], 'request'), (me, ids[7], 'request');

  -- Entrenamientos. "x": ejercicio, kilos y repeticiones de cada serie.
  for item in select * from jsonb_array_elements('[
    {"p":1,"h":5,"min":62,"rpe":8,"t":"Piernas pesado","x":[["squat-barbell",[60,70,80,80],[8,6,5,5]],["romanian-deadlift-dumbbell",[20,22.5,22.5],[10,10,9]],["leg-press-machine",[120,140,140],[12,10,10]]]},
    {"p":2,"h":20,"min":48,"rpe":7,"t":"Empuje","x":[["bench-press-barbell",[50,60,60],[10,8,7]],["overhead-press-barbell",[30,35,35],[10,8,6]],["lateral-raise-dumbbell",[8,8,8],[15,14,12]]]},
    {"p":3,"h":28,"km":7.4,"sec":2520,"rpe":6,"t":"Rodaje suave"},
    {"p":4,"h":45,"min":55,"rpe":9,"t":"Tirón","x":[["pull-up",[0,0,0,0],[10,9,8,7]],["bent-over-row-barbell",[50,55,60],[10,8,8]],["bicep-curl-dumbbell",[12,14,14],[12,10,8]]]},
    {"p":5,"h":52,"min":35,"rpe":5,"t":"Full body tranquilo","x":[["goblet-squat",[12,14,14],[12,12,10]],["bench-press-dumbbell",[10,12,12],[12,10,10]],["dumbbell-row",[12,12,14],[12,12,10]]]},
    {"p":1,"h":77,"min":50,"rpe":7,"t":"Torso","x":[["bench-press-dumbbell",[16,18,18],[10,9,8]],["dumbbell-row",[20,22,22],[10,10,9]]]},
    {"p":8,"h":90,"min":70,"rpe":8,"t":"Pecho y hombros","x":[["bench-press-barbell",[70,80,85],[8,6,4]],["overhead-press-barbell",[40,45,45],[8,6,5]]]},
    {"p":3,"h":124,"min":44,"rpe":7,"t":"Fuerza para correr","x":[["squat-barbell",[40,45,45],[8,8,8]],["romanian-deadlift-dumbbell",[14,16,16],[10,10,10]]]}
  ]') loop
    insert into public.workout_logs (user_id, date, performed_at, created_at, workout_name, workout_type, completed, rpe, visibility,
      duration_min, elapsed_seconds, cardio_activity, distance, distance_unit, duration_seconds, session_detail, total_volume_kg, completed_sets)
    select ids[(item ->> 'p')::int], (at at time zone 'America/Argentina/Buenos_Aires')::date, at, at, item ->> 't', case when item ? 'km' then 'cardio' else 'fuerza' end, true, (item ->> 'rpe')::int, 'public',
      coalesce((item ->> 'min')::int, (item ->> 'sec')::int / 60), coalesce((item ->> 'min')::int * 60, (item ->> 'sec')::int),
      case when item ? 'km' then 'Correr' end, (item ->> 'km')::numeric, case when item ? 'km' then 'km' end, (item ->> 'sec')::int,
      case when item ? 'x' then jsonb_build_object('exercises', work.exercises) end, work.volume, coalesce(work.sets, 0)
    from (select now() - (item ->> 'h')::int * interval '1 hour' as at) w
    cross join lateral (
      select jsonb_agg(jsonb_build_object('exerciseId', e.id, 'exerciseName', coalesce(e.metadata #>> '{i18n,es,name}', e.name), 'imageUrl', e.image_url,
          'bodyPart', e.body_part, 'targetMuscles', e.target_muscles, 'secondaryMuscles', e.secondary_muscles, 'supersetGroup', null, 'sets', s.list) order by x.n) as exercises,
        sum(s.volume) as volume, sum(s.total)::int as sets
      from jsonb_array_elements(coalesce(item -> 'x', '[]')) with ordinality x(v, n)
      join public.exercises e on e.id = 'hevy-' || (x.v ->> 0)
      cross join lateral (
        select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'setNumber', n, 'weightKg', nullif(kg::numeric, 0), 'reps', reps::int, 'completed', true) order by n) as list,
          sum(kg::numeric * reps::int) as volume, count(*) as total
        from rows from (jsonb_array_elements_text(x.v -> 1), jsonb_array_elements_text(x.v -> 2)) with ordinality y(kg, reps, n)) s
    ) work
    returning id into new_id;
    their_logs := their_logs || new_id;
  end loop;

  -- Likes y comentarios entre ellas. "l": entrenamiento de la lista de arriba.
  insert into public.workout_likes (workout_log_id, author_id)
  select their_logs[l], ids[p] from (values (1,2),(1,3),(1,4),(2,1),(2,5),(3,1),(3,5),(4,1),(4,2),(4,3),(5,1),(5,3),(6,4),(8,1),(8,2)) v(l, p);
  insert into public.workout_comments (workout_log_id, author_id, body, audience, created_at)
  select their_logs[l], ids[p], body, 'social', now() - h * interval '1 hour' from (values
    (1, 2, '80 kilos ya! La semana pasada estabas en 75', 4.5), (1, 1, 'Sí, salió mejor de lo que esperaba', 4), (1, 3, 'Las rumanas después de eso son una tortura jaja', 3),
    (2, 4, 'Subiste en el press o me parece a mí?', 19), (2, 2, 'Subí 2,5 y la última serie casi no sale', 18.5),
    (3, 5, 'Qué lindo ritmo. Salís el sábado?', 26), (3, 3, 'Sí, a las 9. Sumate', 25),
    (4, 1, '10 dominadas de entrada, tremendo', 43), (4, 3, 'Yo todavía con la banda, ya voy a llegar', 40),
    (5, 1, 'Bien ahí volviendo de a poco', 50), (5, 4, 'Lo importante es arrancar', 49)) v(l, p, body, h);

  -- En los tres últimos entrenamientos de la cuenta.
  select array_agg(id) into my_logs from (select id from public.workout_logs where user_id = me and completed
    order by coalesce(performed_at, created_at) desc, id desc limit 3) recent;
  if cardinality(my_logs) = 3 then
    insert into public.workout_likes (workout_log_id, author_id)
    select my_logs[l], ids[p] from (values (1,1),(1,2),(1,5),(2,3),(2,4),(3,1),(3,3)) v(l, p);
    for i in 1..6 loop
      insert into public.workout_comments (workout_log_id, author_id, body, audience, created_at)
      select my_logs[l], ids[p], body, 'social', now() - h * interval '1 hour' from (values
        (1, 1, 1, 'Buenísimo! Cómo venís con las cargas?', 2.0), (2, 1, 2, 'Otro más a la lista, no parás', 1.5), (3, 1, 5, 'Me guardo esta rutina', 0.5),
        (4, 2, 4, 'Vamos! La próxima entrenamos juntos', 10.0), (5, 3, 3, 'Qué buen entrenamiento', 14.0), (6, 3, 1, 'Coincido, muy completo', 12.0)) v(n, l, p, body, h)
      where n = i;
    end loop;
  end if;

  -- Los avisos quedan en la app, pero no se mandan todos juntos al teléfono.
  delete from net.http_request_queue where id > queued and url like '%/push-social';
end $$;
