-- =============================================================================
-- Fitko: cviky a tréninky. NESPPOUŠTÍ SE SAMO.
-- Projekt kcal-app (fsbuccsnbwxjxzshfndu). Spusť ručně v SQL editoru,
-- až migraci schválíš. Předpokládá už nasazené supabase/schema.sql
-- (profiles, private.set_updated_at, private.immutable_unaccent, pg_trgm).
-- Existující tabulky kcal appky se nemění. weight_logs se jen čte a zapisuje
-- z klienta jako doteď.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- exercises — vestavěná knihovna (owner_id null) + vlastní cviky
-- -----------------------------------------------------------------------------

create table if not exists public.exercises (
  id uuid primary key,
  owner_id uuid references public.profiles (user_id) on delete cascade,
  name text not null,
  name_search text generated always as (
    private.immutable_unaccent(lower(name))
  ) stored,
  primary_muscle text not null,
  secondary_muscles text[] not null default '{}',
  equipment text,
  is_bodyweight boolean not null default false,
  default_rest_s smallint not null default 90,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exercises_name_check check (length(trim(name)) > 0 and char_length(name) <= 120),
  constraint exercises_muscle_check check (primary_muscle in (
    'hrudnik', 'zada', 'ramena', 'paze', 'nohy', 'zadek', 'lytka', 'bricho'
  )),
  constraint exercises_secondary_check check (
    secondary_muscles <@ array['hrudnik', 'zada', 'ramena', 'paze', 'nohy', 'zadek', 'lytka', 'bricho']::text[]
  ),
  constraint exercises_rest_check check (default_rest_s between 15 and 600)
);

comment on table public.exercises is
  'Knihovna cviků. owner_id null = vestavěný cvik, jinak vlastní cvik uživatele.';

drop trigger if exists exercises_set_updated_at on public.exercises;
create trigger exercises_set_updated_at
  before update on public.exercises
  for each row execute function private.set_updated_at();

create index if not exists exercises_owner_idx on public.exercises (owner_id);
create index if not exists exercises_name_search_trgm_idx
  on public.exercises using gin (name_search extensions.gin_trgm_ops);


-- -----------------------------------------------------------------------------
-- workout_templates — šablony (tabulka je v modelu; editor v appce až později)
-- -----------------------------------------------------------------------------

create table if not exists public.workout_templates (
  id uuid primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_templates_name_check check (length(trim(name)) > 0 and char_length(name) <= 80)
);

create table if not exists public.workout_template_items (
  id uuid primary key,
  template_id uuid not null references public.workout_templates (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  exercise_id uuid not null references public.exercises (id),
  position smallint not null,
  target_sets smallint,
  target_reps smallint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_template_items_position_check check (position >= 0 and position < 100),
  constraint workout_template_items_sets_check check (target_sets is null or target_sets between 1 and 20),
  constraint workout_template_items_reps_check check (target_reps is null or target_reps between 1 and 200),
  constraint workout_template_items_unique unique (template_id, position)
);

drop trigger if exists workout_templates_set_updated_at on public.workout_templates;
create trigger workout_templates_set_updated_at
  before update on public.workout_templates
  for each row execute function private.set_updated_at();

drop trigger if exists workout_template_items_set_updated_at on public.workout_template_items;
create trigger workout_template_items_set_updated_at
  before update on public.workout_template_items
  for each row execute function private.set_updated_at();

create index if not exists workout_templates_user_idx
  on public.workout_templates (user_id, name);


-- -----------------------------------------------------------------------------
-- workout_sessions, workout_exercises, workout_sets
-- id generuje klient, aby šel zápis i bez sítě.
-- -----------------------------------------------------------------------------

create table if not exists public.workout_sessions (
  id uuid primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  title text,
  template_id uuid references public.workout_templates (id) on delete set null,
  session_rpe numeric,
  fatigue_after smallint,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_sessions_title_check check (title is null or char_length(title) <= 80),
  constraint workout_sessions_notes_check check (notes is null or char_length(notes) <= 2000),
  constraint workout_sessions_time_check check (ended_at is null or ended_at >= started_at),
  constraint workout_sessions_rpe_check check (session_rpe is null or (session_rpe >= 1 and session_rpe <= 10)),
  constraint workout_sessions_fatigue_check check (fatigue_after is null or fatigue_after between 1 and 10)
);

comment on table public.workout_sessions is
  'Jeden trénink. ended_at null = rozjetý. Den se počítá v Europe/Prague.';

create table if not exists public.workout_exercises (
  id uuid primary key,
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  exercise_id uuid not null references public.exercises (id),
  position smallint not null,
  superset_group text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_exercises_position_check check (position >= 0 and position < 100),
  constraint workout_exercises_notes_check check (notes is null or char_length(notes) <= 500),
  constraint workout_exercises_session_pos_unique unique (session_id, position)
);

create table if not exists public.workout_sets (
  id uuid primary key,
  workout_exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  set_index smallint not null,
  set_type text not null default 'working',
  weight_kg numeric,
  reps smallint,
  rir numeric,
  rpe numeric,
  duration_s integer,
  distance_m numeric,
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_sets_index_check check (set_index >= 0 and set_index < 100),
  constraint workout_sets_type_check check (set_type in ('warmup', 'working', 'drop')),
  constraint workout_sets_weight_check check (weight_kg is null or (weight_kg >= 0 and weight_kg <= 1000)),
  constraint workout_sets_reps_check check (reps is null or (reps >= 0 and reps <= 200)),
  constraint workout_sets_rir_check check (rir is null or (rir >= 0 and rir <= 4 and rir = trunc(rir))),
  constraint workout_sets_rpe_check check (rpe is null or (rpe >= 1 and rpe <= 10)),
  constraint workout_sets_duration_check check (duration_s is null or (duration_s >= 0 and duration_s <= 86400)),
  constraint workout_sets_distance_check check (distance_m is null or (distance_m >= 0 and distance_m <= 200000)),
  constraint workout_sets_unique unique (workout_exercise_id, set_index)
);

comment on column public.workout_sets.rir is
  'Opakování v rezervě, volitelné, jedno klepnutí 0–4. Null = nevyplněno.';
comment on column public.workout_sets.set_type is
  'warmup se nepočítá do objemu ani do osobních rekordů.';

drop trigger if exists workout_sessions_set_updated_at on public.workout_sessions;
create trigger workout_sessions_set_updated_at
  before update on public.workout_sessions
  for each row execute function private.set_updated_at();

drop trigger if exists workout_exercises_set_updated_at on public.workout_exercises;
create trigger workout_exercises_set_updated_at
  before update on public.workout_exercises
  for each row execute function private.set_updated_at();

drop trigger if exists workout_sets_set_updated_at on public.workout_sets;
create trigger workout_sets_set_updated_at
  before update on public.workout_sets
  for each row execute function private.set_updated_at();

create index if not exists workout_sessions_user_started_idx
  on public.workout_sessions (user_id, started_at desc);
create index if not exists workout_sessions_open_idx
  on public.workout_sessions (user_id)
  where ended_at is null;
create index if not exists workout_exercises_session_idx
  on public.workout_exercises (session_id, position);
create index if not exists workout_exercises_exercise_idx
  on public.workout_exercises (exercise_id);
create index if not exists workout_sets_parent_idx
  on public.workout_sets (workout_exercise_id, set_index);
create index if not exists workout_sets_user_idx
  on public.workout_sets (user_id);


-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.exercises enable row level security;
alter table public.workout_templates enable row level security;
alter table public.workout_template_items enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;

drop policy if exists exercises_select on public.exercises;
create policy exercises_select on public.exercises
  for select to authenticated
  using (owner_id is null or owner_id = (select auth.uid()));
drop policy if exists exercises_insert_own on public.exercises;
create policy exercises_insert_own on public.exercises
  for insert to authenticated
  with check (owner_id = (select auth.uid()));
drop policy if exists exercises_update_own on public.exercises;
create policy exercises_update_own on public.exercises
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
drop policy if exists exercises_delete_own on public.exercises;
create policy exercises_delete_own on public.exercises
  for delete to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists workout_templates_select_own on public.workout_templates;
create policy workout_templates_select_own on public.workout_templates
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists workout_templates_insert_own on public.workout_templates;
create policy workout_templates_insert_own on public.workout_templates
  for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists workout_templates_update_own on public.workout_templates;
create policy workout_templates_update_own on public.workout_templates
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists workout_templates_delete_own on public.workout_templates;
create policy workout_templates_delete_own on public.workout_templates
  for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists workout_template_items_select_own on public.workout_template_items;
create policy workout_template_items_select_own on public.workout_template_items
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists workout_template_items_insert_own on public.workout_template_items;
create policy workout_template_items_insert_own on public.workout_template_items
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.workout_templates t
      where t.id = template_id and t.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id
        and (e.owner_id is null or e.owner_id = (select auth.uid()))
    )
  );
drop policy if exists workout_template_items_update_own on public.workout_template_items;
create policy workout_template_items_update_own on public.workout_template_items
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.workout_templates t
      where t.id = template_id and t.user_id = (select auth.uid())
    )
  );
drop policy if exists workout_template_items_delete_own on public.workout_template_items;
create policy workout_template_items_delete_own on public.workout_template_items
  for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists workout_sessions_select_own on public.workout_sessions;
create policy workout_sessions_select_own on public.workout_sessions
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists workout_sessions_insert_own on public.workout_sessions;
create policy workout_sessions_insert_own on public.workout_sessions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      template_id is null
      or exists (
        select 1 from public.workout_templates t
        where t.id = template_id and t.user_id = (select auth.uid())
      )
    )
  );
drop policy if exists workout_sessions_update_own on public.workout_sessions;
create policy workout_sessions_update_own on public.workout_sessions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists workout_sessions_delete_own on public.workout_sessions;
create policy workout_sessions_delete_own on public.workout_sessions
  for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists workout_exercises_select_own on public.workout_exercises;
create policy workout_exercises_select_own on public.workout_exercises
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists workout_exercises_insert_own on public.workout_exercises;
create policy workout_exercises_insert_own on public.workout_exercises
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.workout_sessions s
      where s.id = session_id and s.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id
        and (e.owner_id is null or e.owner_id = (select auth.uid()))
    )
  );
drop policy if exists workout_exercises_update_own on public.workout_exercises;
create policy workout_exercises_update_own on public.workout_exercises
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.workout_sessions s
      where s.id = session_id and s.user_id = (select auth.uid())
    )
  );
drop policy if exists workout_exercises_delete_own on public.workout_exercises;
create policy workout_exercises_delete_own on public.workout_exercises
  for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists workout_sets_select_own on public.workout_sets;
create policy workout_sets_select_own on public.workout_sets
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists workout_sets_insert_own on public.workout_sets;
create policy workout_sets_insert_own on public.workout_sets
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.workout_exercises we
      where we.id = workout_exercise_id and we.user_id = (select auth.uid())
    )
  );
drop policy if exists workout_sets_update_own on public.workout_sets;
create policy workout_sets_update_own on public.workout_sets
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.workout_exercises we
      where we.id = workout_exercise_id and we.user_id = (select auth.uid())
    )
  );
drop policy if exists workout_sets_delete_own on public.workout_sets;
create policy workout_sets_delete_own on public.workout_sets
  for delete to authenticated
  using (user_id = (select auth.uid()));


-- -----------------------------------------------------------------------------
-- Práva. anon nic. authenticated CRUD, řádky omezí RLS.
-- -----------------------------------------------------------------------------

revoke all on table
  public.exercises,
  public.workout_templates,
  public.workout_template_items,
  public.workout_sessions,
  public.workout_exercises,
  public.workout_sets
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.exercises,
  public.workout_templates,
  public.workout_template_items,
  public.workout_sessions,
  public.workout_exercises,
  public.workout_sets
to authenticated;


-- -----------------------------------------------------------------------------
-- Vestavěná knihovna. Id drží gym/catalog.js.
-- -----------------------------------------------------------------------------

insert into public.exercises (
  id, owner_id, name, primary_muscle, secondary_muscles, equipment, is_bodyweight, default_rest_s
) values
  ('00000000-0000-4000-8000-000000000001', null, 'Bench press', 'hrudnik', array['ramena', 'paze']::text[], 'osa', false, 180),
  ('00000000-0000-4000-8000-000000000002', null, 'Incline DB press', 'hrudnik', array['ramena', 'paze']::text[], 'jednorucky', false, 120),
  ('00000000-0000-4000-8000-000000000003', null, 'Tlaky nad hlavou', 'ramena', array['paze']::text[], 'osa', false, 150),
  ('00000000-0000-4000-8000-000000000004', null, 'Upažování', 'ramena', '{}'::text[], 'jednorucky', false, 90),
  ('00000000-0000-4000-8000-000000000005', null, 'Shyby', 'zada', array['paze']::text[], 'vlastni vaha', true, 150),
  ('00000000-0000-4000-8000-000000000006', null, 'Přítahy v předklonu', 'zada', array['paze']::text[], 'osa', false, 150),
  ('00000000-0000-4000-8000-000000000007', null, 'Stahování kladky', 'zada', array['paze']::text[], 'kladka', false, 120),
  ('00000000-0000-4000-8000-000000000008', null, 'Dřep', 'nohy', array['zadek']::text[], 'osa', false, 180),
  ('00000000-0000-4000-8000-000000000009', null, 'Rumunský mrtvý tah', 'nohy', array['zadek', 'zada']::text[], 'osa', false, 150),
  ('00000000-0000-4000-8000-00000000000a', null, 'Mrtvý tah', 'zada', array['nohy', 'zadek']::text[], 'osa', false, 180),
  ('00000000-0000-4000-8000-00000000000b', null, 'Leg press', 'nohy', array['zadek']::text[], 'stroj', false, 150),
  ('00000000-0000-4000-8000-00000000000c', null, 'Výpony', 'lytka', '{}'::text[], 'stroj', false, 90),
  ('00000000-0000-4000-8000-00000000000d', null, 'Bicepsový zdvih', 'paze', '{}'::text[], 'jednorucky', false, 90),
  ('00000000-0000-4000-8000-00000000000e', null, 'Francouzský tlak', 'paze', '{}'::text[], 'jednorucky', false, 90),
  ('00000000-0000-4000-8000-00000000000f', null, 'Kliky', 'hrudnik', array['ramena', 'paze']::text[], 'vlastni vaha', true, 90),
  ('00000000-0000-4000-8000-000000000010', null, 'Face pull', 'ramena', array['zada']::text[], 'kladka', false, 90),
  ('00000000-0000-4000-8000-000000000011', null, 'Hip thrust', 'zadek', array['nohy']::text[], 'osa', false, 120),
  ('00000000-0000-4000-8000-000000000012', null, 'Bulharský dřep', 'nohy', array['zadek']::text[], 'jednorucky', false, 120),
  ('00000000-0000-4000-8000-000000000013', null, 'Rozpažky na kladce', 'hrudnik', array['ramena']::text[], 'kladka', false, 90),
  ('00000000-0000-4000-8000-000000000014', null, 'Zvedání nohou', 'bricho', '{}'::text[], 'vlastni vaha', true, 60)
on conflict (id) do nothing;


-- -----------------------------------------------------------------------------
-- personal_records — jen čtení. Epley: weight_kg * (1 + reps / 30), reps 1–10.
-- Rozcvičky se nepočítají. security_invoker, takže platí RLS tabulek pod tím.
-- -----------------------------------------------------------------------------

create or replace view public.personal_records
  with (security_invoker = true)
as
with base as (
  select
    ws.user_id,
    we.exercise_id,
    ws.weight_kg,
    ws.reps,
    coalesce(ws.completed_at, ws.updated_at) as achieved_at,
    case
      when ws.reps between 1 and 10
        then round(ws.weight_kg * (1 + ws.reps / 30.0), 2)
      else null
    end as e1rm_kg
  from public.workout_sets ws
  join public.workout_exercises we on we.id = ws.workout_exercise_id
  where ws.completed
    and ws.set_type <> 'warmup'
    and ws.weight_kg is not null
    and ws.weight_kg > 0
    and ws.reps is not null
    and ws.reps > 0
),
e1 as (
  select distinct on (user_id, exercise_id)
    user_id, exercise_id, 'e1rm'::text as kind,
    weight_kg, reps, e1rm_kg, achieved_at
  from base
  where e1rm_kg is not null
  order by user_id, exercise_id, e1rm_kg desc, achieved_at desc
),
heavy as (
  select distinct on (user_id, exercise_id)
    user_id, exercise_id, 'weight'::text as kind,
    weight_kg, reps, e1rm_kg, achieved_at
  from base
  order by user_id, exercise_id, weight_kg desc, reps desc, achieved_at desc
),
reps as (
  select distinct on (user_id, exercise_id)
    user_id, exercise_id, 'reps'::text as kind,
    weight_kg, reps, e1rm_kg, achieved_at
  from base
  order by user_id, exercise_id, reps desc, weight_kg desc, achieved_at desc
)
select * from e1
union all
select * from heavy
union all
select * from reps;

comment on view public.personal_records is
  'Osobní rekordy z workout_sets: e1rm (Epley, do 10 opakování), nejvyšší váha, nejvíc opakování. Žádný zápis.';

revoke all on table public.personal_records from public, anon, authenticated;
grant select on table public.personal_records to authenticated;

commit;
