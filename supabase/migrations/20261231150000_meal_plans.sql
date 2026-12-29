-- Plan de comidas: lo arma el entrenador para cada alumno. Cuando el alumno marca una comida,
-- queda registrada en meal_logs (con su foto) apuntando a la comida del plan.

create table if not exists public.meal_plan_items (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.profiles(id) on delete cascade,
  trainer_id  uuid default auth.uid() references public.profiles(id) on delete set null,
  meal_type   text not null check (meal_type in ('PRE','DES','ALM','MER','CEN','COL')),
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  notes       text check (char_length(notes) <= 1000),
  -- [{ name, amount, unit, icon_key, trainer_food_id, kcal, protein, carbs, fat }]
  foods       jsonb not null default '[]'::jsonb check (jsonb_typeof(foods) = 'array' and jsonb_array_length(foods) <= 40),
  -- 0 = lunes … 6 = domingo. Vacío = todos los días.
  days        smallint[] not null default '{}' check (days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  energy_kcal numeric check (energy_kcal >= 0),
  protein_g   numeric check (protein_g >= 0),
  carbs_g     numeric check (carbs_g >= 0),
  fat_g       numeric check (fat_g >= 0),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, client_id)
);
create index if not exists meal_plan_items_client_idx on public.meal_plan_items (client_id, sort_order);

drop trigger if exists meal_plan_items_updated_at on public.meal_plan_items;
create trigger meal_plan_items_updated_at before update on public.meal_plan_items
  for each row execute function public.handle_updated_at();

alter table public.meal_plan_items enable row level security;
drop policy if exists "meal_plan_items: client reads own" on public.meal_plan_items;
create policy "meal_plan_items: client reads own" on public.meal_plan_items for select
  using (auth.uid() = client_id);
drop policy if exists "meal_plan_items: trainer manages clients" on public.meal_plan_items;
create policy "meal_plan_items: trainer manages clients" on public.meal_plan_items for all
  using (private.is_my_client(client_id)) with check (private.is_my_client(client_id));
revoke all on public.meal_plan_items from anon;
grant select, insert, update, delete on public.meal_plan_items to authenticated;

-- Una comida del plan se marca una sola vez por día, y solo la propia. Si el entrenador la saca
-- del plan, lo que el alumno ya registró queda.
alter table public.meal_logs add column if not exists plan_meal_id uuid;
alter table public.meal_logs drop constraint if exists meal_logs_plan_meal_fkey;
alter table public.meal_logs add constraint meal_logs_plan_meal_fkey
  foreign key (plan_meal_id, user_id) references public.meal_plan_items (id, client_id)
  on delete set null (plan_meal_id);
create unique index if not exists meal_logs_plan_once_idx on public.meal_logs (plan_meal_id, date) where plan_meal_id is not null;
