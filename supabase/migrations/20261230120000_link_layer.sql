-- =============================================================================
-- Propojeni osobniho systemu 2027. NESPOUSTI SE SAMO.
-- Kazda hodnota dne je ulozena jednou za (den, pole, zdroj) s casem.
-- Rucni zdroje (app, obsidian) zapisuje prihlaseny uzivatel.
-- Automaticke zdroje (health, anki) a kalendar zapisuji jen edge funkce.
-- =============================================================================

begin;

create table if not exists public.link_observations (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  field text not null,
  source text not null,
  value jsonb not null,
  base_value jsonb,
  observed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, day, field, source),
  constraint link_obs_source_check check (source in ('app', 'obsidian', 'health', 'anki')),
  constraint link_obs_field_check check (field in (
    'spanek', 'trenink', 'trava', 'nalada', 'energie', 'stres', 'kroky', 'kcal',
    'anki', 'ankiCards', 'poznamka', 'vaha', 'beh', 'cteni', 'malovani', 'psani')),
  constraint link_obs_value_size check (octet_length(value::text) <= 8000)
);
comment on table public.link_observations is
  'Hodnoty dne podle zdroje. Vysledny denni zaznam sklada os2027/os2027-link-core.js.';

create table if not exists public.link_resolutions (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  field text not null,
  source text not null check (source in ('app', 'obsidian')),
  resolved_at timestamptz not null default now(),
  primary key (user_id, day, field)
);

create table if not exists public.link_sources (
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('obsidian', 'calendar', 'anki', 'health')),
  last_sync_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 300),
  last_error_at timestamptz,
  detail jsonb not null default '{}'::jsonb,
  primary key (user_id, source)
);

create table if not exists public.link_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  scope text not null check (scope in ('health', 'anki')),
  label text not null default '' check (char_length(label) <= 60),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists link_tokens_user_idx on public.link_tokens (user_id);
comment on column public.link_tokens.token_hash is 'SHA-256 tokenu. Samotny token se nikam neuklada.';

create table if not exists public.link_calendar_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  uid text not null check (char_length(uid) <= 300),
  day date not null,
  time text check (time is null or time ~ '^\d{2}:\d{2}$'),
  title text not null check (char_length(title) <= 300),
  is_exam boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, uid)
);
create index if not exists link_calendar_events_day_idx on public.link_calendar_events (user_id, day);

-- Tajna adresa kalendare. Klient k ni nema zadny pristup.
create table if not exists public.link_calendar_feeds (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ics_url text not null check (ics_url like 'https://calendar.google.com/calendar/ical/%'),
  updated_at timestamptz not null default now()
);

create table if not exists public.link_anki_decks (
  user_id uuid not null references auth.users (id) on delete cascade,
  deck text not null check (char_length(deck) between 1 and 200),
  total integer not null default 0,
  "new" integer not null default 0,
  learning integer not null default 0,
  young integer not null default 0,
  mature integer not null default 0,
  due integer not null default 0,
  reviewed integer not null default 0,
  synced_at timestamptz not null default now(),
  primary key (user_id, deck)
);

-- Starsi hodnota stejneho zdroje neprepise novejsi.
create or replace function private.link_keep_newer()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.observed_at < old.observed_at then
    return old;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.link_keep_newer() from public, anon, authenticated;

drop trigger if exists link_observations_keep_newer on public.link_observations;
create trigger link_observations_keep_newer
  before update on public.link_observations
  for each row execute function private.link_keep_newer();

-- Odvolany token uz nejde obnovit.
create or replace function private.link_token_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.revoked_at is not null then
    new.revoked_at := old.revoked_at;
  end if;
  return new;
end;
$$;
revoke all on function private.link_token_guard() from public, anon, authenticated;
drop trigger if exists link_tokens_guard on public.link_tokens;
create trigger link_tokens_guard
  before update on public.link_tokens
  for each row execute function private.link_token_guard();

alter table public.link_observations enable row level security;
alter table public.link_resolutions enable row level security;
alter table public.link_sources enable row level security;
alter table public.link_tokens enable row level security;
alter table public.link_calendar_events enable row level security;
alter table public.link_calendar_feeds enable row level security;
alter table public.link_anki_decks enable row level security;

revoke all on table public.link_observations, public.link_resolutions, public.link_sources,
  public.link_tokens, public.link_calendar_events, public.link_calendar_feeds, public.link_anki_decks
  from public, anon, authenticated;
grant all on table public.link_observations, public.link_resolutions, public.link_sources,
  public.link_tokens, public.link_calendar_events, public.link_calendar_feeds, public.link_anki_decks
  to service_role;

grant select, insert, update, delete on public.link_observations, public.link_resolutions to authenticated;
grant select, insert, update on public.link_sources to authenticated;
grant select on public.link_calendar_events, public.link_anki_decks to authenticated;
grant select (id, user_id, scope, label, created_at, last_used_at, revoked_at) on public.link_tokens to authenticated;
grant insert (user_id, scope, label, token_hash) on public.link_tokens to authenticated;
grant update (revoked_at) on public.link_tokens to authenticated;

drop policy if exists link_obs_select on public.link_observations;
create policy link_obs_select on public.link_observations for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists link_obs_insert on public.link_observations;
create policy link_obs_insert on public.link_observations for insert to authenticated
  with check (user_id = (select auth.uid()) and source in ('app', 'obsidian'));
drop policy if exists link_obs_update on public.link_observations;
create policy link_obs_update on public.link_observations for update to authenticated
  using (user_id = (select auth.uid()) and source in ('app', 'obsidian'))
  with check (user_id = (select auth.uid()) and source in ('app', 'obsidian'));
drop policy if exists link_obs_delete on public.link_observations;
create policy link_obs_delete on public.link_observations for delete to authenticated
  using (user_id = (select auth.uid()) and source in ('app', 'obsidian'));

drop policy if exists link_res_owner on public.link_resolutions;
create policy link_res_owner on public.link_resolutions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists link_src_select on public.link_sources;
create policy link_src_select on public.link_sources for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists link_src_insert on public.link_sources;
create policy link_src_insert on public.link_sources for insert to authenticated
  with check (user_id = (select auth.uid()) and source = 'obsidian');
drop policy if exists link_src_update on public.link_sources;
create policy link_src_update on public.link_sources for update to authenticated
  using (user_id = (select auth.uid()) and source = 'obsidian')
  with check (user_id = (select auth.uid()) and source = 'obsidian');

drop policy if exists link_tok_select on public.link_tokens;
create policy link_tok_select on public.link_tokens for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists link_tok_insert on public.link_tokens;
create policy link_tok_insert on public.link_tokens for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists link_tok_update on public.link_tokens;
create policy link_tok_update on public.link_tokens for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists link_cal_select on public.link_calendar_events;
create policy link_cal_select on public.link_calendar_events for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists link_anki_select on public.link_anki_decks;
create policy link_anki_select on public.link_anki_decks for select to authenticated
  using (user_id = (select auth.uid()));

commit;
