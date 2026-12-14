-- =============================================================================
-- Fitko: spánek z Obsidianu. NESPPOUŠTÍ SE SAMO.
-- Plugin Prokop Sync (složka obsidian-plugin/) sem upsertuje řádky
-- pod přihlášením uživatele. Veřejný klíč stačí, RLS pustí jen vlastní den.
-- Appka spánek jen čte. Sekce „Fitko“ v poznámce (zápis zpátky) je pozdější
-- krok; tabulka obsidian_sync_state je na ni připravená a plugin ji zatím
-- nepoužívá.
-- =============================================================================

begin;

create table if not exists public.sleep_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  day date not null,
  sleep_hours numeric,
  energy smallint,
  mood smallint,
  stress smallint,
  trained_manual smallint,
  steps integer,
  source text not null default 'obsidian',
  source_mtime timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sleep_logs_day_unique unique (user_id, day),
  constraint sleep_logs_hours_check check (sleep_hours is null or (sleep_hours >= 0 and sleep_hours <= 24)),
  constraint sleep_logs_energy_check check (energy is null or energy between 1 and 10),
  constraint sleep_logs_mood_check check (mood is null or mood between 1 and 10),
  constraint sleep_logs_stress_check check (stress is null or stress between 1 and 10),
  constraint sleep_logs_trained_check check (trained_manual is null or trained_manual in (0, 1)),
  constraint sleep_logs_steps_check check (steps is null or (steps >= 0 and steps <= 200000)),
  constraint sleep_logs_source_check check (source in ('obsidian', 'app'))
);

comment on table public.sleep_logs is
  'Denní hodnoty z frontmatteru poznámky. spanek jsou desetinné hodiny (9,5 = 9,5 h). Zdroj pravdy je Obsidian.';
comment on column public.sleep_logs.sleep_hours is
  'Hodiny spánku jako desetinné číslo. 9.5 znamená 9 h 30 min.';

create table if not exists public.obsidian_sync_state (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  day date not null,
  last_pushed_hash text,
  last_pushed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, day),
  constraint obsidian_sync_state_hash_check check (
    last_pushed_hash is null or char_length(last_pushed_hash) <= 128
  )
);

comment on table public.obsidian_sync_state is
  'Otisk posledního zápisu sekce Fitko do denní poznámky. Plugin ho začne plnit až se souhrnem appka → Obsidian.';

drop trigger if exists sleep_logs_set_updated_at on public.sleep_logs;
create trigger sleep_logs_set_updated_at
  before update on public.sleep_logs
  for each row execute function private.set_updated_at();

drop trigger if exists obsidian_sync_state_set_updated_at on public.obsidian_sync_state;
create trigger obsidian_sync_state_set_updated_at
  before update on public.obsidian_sync_state
  for each row execute function private.set_updated_at();

create index if not exists sleep_logs_user_day_idx
  on public.sleep_logs (user_id, day desc);

alter table public.sleep_logs enable row level security;
alter table public.obsidian_sync_state enable row level security;

drop policy if exists sleep_logs_select_own on public.sleep_logs;
create policy sleep_logs_select_own on public.sleep_logs
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists sleep_logs_insert_own on public.sleep_logs;
create policy sleep_logs_insert_own on public.sleep_logs
  for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists sleep_logs_update_own on public.sleep_logs;
create policy sleep_logs_update_own on public.sleep_logs
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists sleep_logs_delete_own on public.sleep_logs;
create policy sleep_logs_delete_own on public.sleep_logs
  for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists obsidian_sync_state_select_own on public.obsidian_sync_state;
create policy obsidian_sync_state_select_own on public.obsidian_sync_state
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists obsidian_sync_state_insert_own on public.obsidian_sync_state;
create policy obsidian_sync_state_insert_own on public.obsidian_sync_state
  for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists obsidian_sync_state_update_own on public.obsidian_sync_state;
create policy obsidian_sync_state_update_own on public.obsidian_sync_state
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists obsidian_sync_state_delete_own on public.obsidian_sync_state;
create policy obsidian_sync_state_delete_own on public.obsidian_sync_state
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.sleep_logs, public.obsidian_sync_state
  from public, anon, authenticated;
grant select, insert, update, delete on table
  public.sleep_logs, public.obsidian_sync_state
to authenticated;

commit;
