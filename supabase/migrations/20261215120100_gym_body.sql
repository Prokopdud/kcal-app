-- =============================================================================
-- Fitko: tělesné míry a progresové fotky. NESPPOUŠTÍ SE SAMO.
-- Spusť až po 20261215120000_gym_core.sql, v SQL editoru projektu kcal-app.
-- Bucket progress-photos je soukromý. Žádná veřejná URL.
-- Cesta souboru: <user_id>/<YYYY-MM-DD>/<pose>-<id>.jpg|webp
-- Zobrazení jen přes podepsané URL (klient žádá platnost 10 minut).
-- =============================================================================

begin;

create table if not exists public.body_measurements (
  id uuid primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  measured_on date not null,
  waist_cm numeric,
  chest_cm numeric,
  hips_cm numeric,
  arm_l_cm numeric,
  arm_r_cm numeric,
  thigh_l_cm numeric,
  thigh_r_cm numeric,
  calf_cm numeric,
  neck_cm numeric,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint body_measurements_day_unique unique (user_id, measured_on),
  constraint body_measurements_notes_check check (notes is null or char_length(notes) <= 500),
  constraint body_measurements_waist_check check (waist_cm is null or (waist_cm between 20 and 300)),
  constraint body_measurements_chest_check check (chest_cm is null or (chest_cm between 20 and 300)),
  constraint body_measurements_hips_check check (hips_cm is null or (hips_cm between 20 and 300)),
  constraint body_measurements_arm_l_check check (arm_l_cm is null or (arm_l_cm between 10 and 80)),
  constraint body_measurements_arm_r_check check (arm_r_cm is null or (arm_r_cm between 10 and 80)),
  constraint body_measurements_thigh_l_check check (thigh_l_cm is null or (thigh_l_cm between 20 and 120)),
  constraint body_measurements_thigh_r_check check (thigh_r_cm is null or (thigh_r_cm between 20 and 120)),
  constraint body_measurements_calf_check check (calf_cm is null or (calf_cm between 15 and 80)),
  constraint body_measurements_neck_check check (neck_cm is null or (neck_cm between 20 and 80)),
  constraint body_measurements_some_check check (
    waist_cm is not null or chest_cm is not null or hips_cm is not null
    or arm_l_cm is not null or arm_r_cm is not null
    or thigh_l_cm is not null or thigh_r_cm is not null
    or calf_cm is not null or neck_cm is not null
  )
);

comment on table public.body_measurements is
  'Obvody. Jedna sada na den. Měř ráno, na stejném místě.';

create table if not exists public.progress_photos (
  id uuid primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  taken_on date not null,
  pose text not null,
  storage_path text not null,
  width integer,
  height integer,
  weight_kg_snapshot numeric,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint progress_photos_pose_check check (pose in ('front', 'side', 'back')),
  constraint progress_photos_path_check check (
    char_length(storage_path) between 8 and 300
    and storage_path not like '/%'
    and storage_path not like '%..%'
  ),
  constraint progress_photos_size_check check (
    (width is null or (width between 1 and 4000))
    and (height is null or (height between 1 and 4000))
  ),
  constraint progress_photos_weight_check check (
    weight_kg_snapshot is null or (weight_kg_snapshot > 0 and weight_kg_snapshot <= 500)
  ),
  constraint progress_photos_notes_check check (notes is null or char_length(notes) <= 500),
  constraint progress_photos_path_unique unique (user_id, storage_path)
);

comment on table public.progress_photos is
  'Metadata fotek. Soubor je v privátním bucketu progress-photos, cesta začíná user_id.';

drop trigger if exists body_measurements_set_updated_at on public.body_measurements;
create trigger body_measurements_set_updated_at
  before update on public.body_measurements
  for each row execute function private.set_updated_at();

drop trigger if exists progress_photos_set_updated_at on public.progress_photos;
create trigger progress_photos_set_updated_at
  before update on public.progress_photos
  for each row execute function private.set_updated_at();

create index if not exists body_measurements_user_day_idx
  on public.body_measurements (user_id, measured_on desc);
create index if not exists progress_photos_user_day_idx
  on public.progress_photos (user_id, taken_on desc, pose);

alter table public.body_measurements enable row level security;
alter table public.progress_photos enable row level security;

drop policy if exists body_measurements_select_own on public.body_measurements;
create policy body_measurements_select_own on public.body_measurements
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists body_measurements_insert_own on public.body_measurements;
create policy body_measurements_insert_own on public.body_measurements
  for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists body_measurements_update_own on public.body_measurements;
create policy body_measurements_update_own on public.body_measurements
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists body_measurements_delete_own on public.body_measurements;
create policy body_measurements_delete_own on public.body_measurements
  for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists progress_photos_select_own on public.progress_photos;
create policy progress_photos_select_own on public.progress_photos
  for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists progress_photos_insert_own on public.progress_photos;
create policy progress_photos_insert_own on public.progress_photos
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and split_part(storage_path, '/', 1) = (select auth.uid())::text
  );
drop policy if exists progress_photos_update_own on public.progress_photos;
create policy progress_photos_update_own on public.progress_photos
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and split_part(storage_path, '/', 1) = (select auth.uid())::text
  );
drop policy if exists progress_photos_delete_own on public.progress_photos;
create policy progress_photos_delete_own on public.progress_photos
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.body_measurements, public.progress_photos
  from public, anon, authenticated;
grant select, insert, update, delete on table
  public.body_measurements, public.progress_photos
to authenticated;


-- -----------------------------------------------------------------------------
-- Privátní bucket. public = false. Limit 5 MB, jen JPEG a WebP
-- (klient fotku před odesláním zmenší na max. 1080 px a tím smaže EXIF).
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'progress-photos',
  'progress-photos',
  false,
  5242880,
  array['image/jpeg', 'image/webp']::text[]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists progress_photos_storage_select on storage.objects;
create policy progress_photos_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists progress_photos_storage_insert on storage.objects;
create policy progress_photos_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists progress_photos_storage_update on storage.objects;
create policy progress_photos_storage_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists progress_photos_storage_delete on storage.objects;
create policy progress_photos_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

commit;
