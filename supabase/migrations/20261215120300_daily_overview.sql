-- =============================================================================
-- Fitko: společný denní pohled. NESPPOUŠTÍ SE SAMO.
-- Jen čtení nad diary_entries, weight_logs a workout_sessions.
-- security_invoker = true, takže platí RLS těch tabulek.
-- Den bez jídla má kcal a protein_g null (do průměru příjmu se nepočítá).
-- Tréninkové i váhové dny bez jídla v pohledu zůstanou.
-- Fitko do diary_entries, foods ani user_goals nic nezapisuje.
-- =============================================================================

begin;

create or replace view public.daily_overview
  with (security_invoker = true)
as
with days as (
  select user_id, eaten_on as day from public.diary_entries
  union
  select user_id, logged_on as day from public.weight_logs
  union
  select
    user_id,
    (timezone('Europe/Prague', started_at))::date as day
  from public.workout_sessions
)
select
  d.user_id,
  d.day,
  food.kcal,
  food.protein_g,
  w.kg as weight_kg,
  exists (
    select 1
    from public.workout_sessions s
    where s.user_id = d.user_id
      and (timezone('Europe/Prague', s.started_at))::date = d.day
  ) as trained
from days d
left join lateral (
  select
    sum(e.kcal) as kcal,
    sum(e.protein) as protein_g
  from public.diary_entries e
  where e.user_id = d.user_id
    and e.eaten_on = d.day
) food on true
left join public.weight_logs w
  on w.user_id = d.user_id
 and w.logged_on = d.day;

comment on view public.daily_overview is
  'Denní kcal, bílkoviny, váha a jestli ten den byl trénink. Jen čtení.';

revoke all on table public.daily_overview from public, anon, authenticated;
grant select on table public.daily_overview to authenticated;

commit;
