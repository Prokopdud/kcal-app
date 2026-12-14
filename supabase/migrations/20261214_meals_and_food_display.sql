-- Náhledová větev (scan, zásoby, vzhled). Nespouštět automaticky.
-- Aplikuj ručně v SQL editoru projektu kcal-app, až budeš chtít nové sloty jídel.
-- Dokud to neběží, klient zapíše Snídani, Oběd, Večeři a starou Svačinu.
-- Dopolední svačina, Odpolední svačina a Druhá večeře spadnou na kontrolu meal.
--
-- 'svacina' v omezení zůstává, aby nasazená větev main dál zapisovala svačinu.

alter table public.diary_entries drop constraint if exists diary_meal_check;

alter table public.diary_entries
  add constraint diary_meal_check
  check (meal in (
    'snidane',
    'dopoledni',
    'obed',
    'odpoledni',
    'svacina',
    'vecere',
    'druha'
  ));

-- Na živém projektu už sloupce category a image_url jsou (nullable).
-- Tohle je pojistka pro databázi postavenou jen ze supabase/schema.sql,
-- kde je brand, ale category a image_url ještě ne.
alter table public.foods add column if not exists category text;
alter table public.foods add column if not exists image_url text;

comment on column public.foods.category is
  'Krátká kategorie pro filtry. Může být NULL.';
comment on column public.foods.image_url is
  'HTTPS náhled. Klient ho načítá lazy a při chybě ukáže emoji.';
