-- =============================================================================
-- Fitko: název a provedení cviku (sklon, úchop, pozice). NESPPOUŠTÍ SE SAMO.
-- Projekt kcal-app. Spusť ručně v SQL editoru, až migraci schválíš.
-- Předpokládá nasazené supabase/migrations/20261215120000_gym_core.sql.
-- Tabulky jídelníčku se nemění. Vestavěné cviky (owner_id null) se neupravují:
-- jejich RLS exercises_update_own to nedovolí a knihovna je společná.
-- Osobní rekordy dál drží exercise_id, takže přejmenování historii nerozbije.
-- Schování cviku (hidden) ho vezme ze seznamu. Vestavěný cvik ani cvik,
-- na který už ukazuje trénink, se nemaže.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Snímek na řádku tréninku. Null = tenkrát se jelo podle knihovního názvu
-- a bez vlastního nastavení. „Jen odteď“ přepíše jen aktuální trénink,
-- „všechny záznamy“ přepíšou i starší řádky. Budoucí trénink si snímek
-- zkopíruje z user_exercise_profiles.
-- -----------------------------------------------------------------------------

alter table public.workout_exercises
  add column if not exists display_name text,
  add column if not exists incline_deg smallint,
  add column if not exists grip text,
  add column if not exists setup_note text;

alter table public.workout_exercises drop constraint if exists workout_exercises_display_name_check;
alter table public.workout_exercises
  add constraint workout_exercises_display_name_check
  check (
    display_name is null
    or (char_length(btrim(display_name)) > 0 and char_length(display_name) <= 120)
  );

alter table public.workout_exercises drop constraint if exists workout_exercises_incline_check;
alter table public.workout_exercises
  add constraint workout_exercises_incline_check
  check (incline_deg is null or incline_deg between -30 and 90);

alter table public.workout_exercises drop constraint if exists workout_exercises_grip_check;
alter table public.workout_exercises
  add constraint workout_exercises_grip_check
  check (grip is null or (char_length(btrim(grip)) > 0 and char_length(grip) <= 40));

alter table public.workout_exercises drop constraint if exists workout_exercises_setup_note_check;
alter table public.workout_exercises
  add constraint workout_exercises_setup_note_check
  check (
    setup_note is null
    or (char_length(btrim(setup_note)) > 0 and char_length(setup_note) <= 60)
  );

comment on column public.workout_exercises.display_name is
  'Název, pod kterým byl cvik zapsaný v tomhle tréninku. Null = název z exercises.';
comment on column public.workout_exercises.incline_deg is
  'Sklon lavice nebo opěrky ve stupních, -30 až 90. Null = nevyplněno.';
comment on column public.workout_exercises.grip is
  'Úchop nebo adaptér, třeba „Široký úchop“.';
comment on column public.workout_exercises.setup_note is
  'Pozice na stroji, třeba „Sedadlo 4“.';

create index if not exists workout_exercises_user_exercise_idx
  on public.workout_exercises (user_id, exercise_id);


-- -----------------------------------------------------------------------------
-- Aktuální nastavení uživatele. Platí pro vestavěný i vlastní cvik, protože
-- řádek v exercises se pro knihovnu nemění. Nový trénink si ho zkopíruje.
-- -----------------------------------------------------------------------------

create table if not exists public.user_exercise_profiles (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  display_name text,
  incline_deg smallint,
  grip text,
  setup_note text,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id),
  constraint user_exercise_profiles_display_name_check check (
    display_name is null
    or (char_length(btrim(display_name)) > 0 and char_length(display_name) <= 120)
  ),
  constraint user_exercise_profiles_incline_check check (
    incline_deg is null or incline_deg between -30 and 90
  ),
  constraint user_exercise_profiles_grip_check check (
    grip is null or (char_length(btrim(grip)) > 0 and char_length(grip) <= 40)
  ),
  constraint user_exercise_profiles_setup_note_check check (
    setup_note is null
    or (char_length(btrim(setup_note)) > 0 and char_length(setup_note) <= 60)
  )
);

comment on table public.user_exercise_profiles is
  'Jak uživatel cvik jezdí teď: název, sklon, úchop, pozice. Jedna řádka na cvik. Vestavěný cvik se tím nemění.';
comment on column public.user_exercise_profiles.hidden is
  'true = cvik není v seznamu pro přidání. Historie tréninků zůstává. Vestavěný cvik a cvik s vazbou na trénink se maže jen takhle.';

drop trigger if exists user_exercise_profiles_set_updated_at on public.user_exercise_profiles;
create trigger user_exercise_profiles_set_updated_at
  before update on public.user_exercise_profiles
  for each row execute function private.set_updated_at();

create index if not exists user_exercise_profiles_exercise_idx
  on public.user_exercise_profiles (exercise_id);


-- -----------------------------------------------------------------------------
-- RLS. Vidí a píše jen vlastník. Cvik musí být vestavěný, nebo jeho.
-- -----------------------------------------------------------------------------

alter table public.user_exercise_profiles enable row level security;

drop policy if exists user_exercise_profiles_select on public.user_exercise_profiles;
create policy user_exercise_profiles_select
  on public.user_exercise_profiles
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists user_exercise_profiles_insert on public.user_exercise_profiles;
create policy user_exercise_profiles_insert
  on public.user_exercise_profiles
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id
        and (e.owner_id is null or e.owner_id = (select auth.uid()))
    )
  );

drop policy if exists user_exercise_profiles_update on public.user_exercise_profiles;
create policy user_exercise_profiles_update
  on public.user_exercise_profiles
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id
        and (e.owner_id is null or e.owner_id = (select auth.uid()))
    )
  );

drop policy if exists user_exercise_profiles_delete on public.user_exercise_profiles;
create policy user_exercise_profiles_delete
  on public.user_exercise_profiles
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.user_exercise_profiles from public, anon, authenticated;
grant select, insert, update, delete on table public.user_exercise_profiles to authenticated;

commit;
