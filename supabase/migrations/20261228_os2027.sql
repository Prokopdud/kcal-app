-- Volitelná idempotentní migrace pro Osobní aplikaci 2027 (bezpečné pro existující kcal-app)
-- Spusťte ručně v Supabase SQL Editoru, pokud chcete cloudovou synchronizaci stavu a Obsidian fronty.

create table if not exists public.os2027_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.os2027_state enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'os2027_state' and policyname = 'os2027_state_owner'
  ) then
    create policy os2027_state_owner on public.os2027_state
      for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;

create table if not exists public.obsidian_inbox_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  title text not null,
  markdown text not null,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  synced_at timestamptz
);

alter table public.obsidian_inbox_queue enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'obsidian_inbox_queue' and policyname = 'obsidian_inbox_queue_owner'
  ) then
    create policy obsidian_inbox_queue_owner on public.obsidian_inbox_queue
      for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;
