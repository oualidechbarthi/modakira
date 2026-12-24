-- Documents attached to an activity. The files are kept in a private storage bucket.
-- Safe to run again. Nothing is deleted.
-- one row per file; the file itself is in the bucket "materials", under <user_id>/<file_id>
create table if not exists public.lesson_files (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  file_id     text not null check (file_id ~ '^[A-Za-z0-9_-]+$'),
  day         date not null,
  session_id  text not null check (session_id ~ '^[A-Za-z0-9_-]+$'),
  activity    smallint not null check (activity in (0, 1)),
  file_name   text not null check (char_length(file_name) between 1 and 200),
  mime_type   text,
  size_bytes  bigint not null check (size_bytes >= 0),
  updated_at  timestamptz not null default now(),
  primary key (user_id, file_id)
);
alter table public.lesson_files enable row level security;
drop policy if exists own_rows on public.lesson_files;
create policy own_rows on public.lesson_files for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.lesson_files from anon;
grant select, insert, update, delete on public.lesson_files to authenticated;
drop trigger if exists touch on public.lesson_files;
create trigger touch before update on public.lesson_files for each row execute function public.modakira_touch();

-- private bucket, 25 MB per file; each account reaches only the folder that carries its own id
insert into storage.buckets (id, name, public, file_size_limit) values ('materials', 'materials', false, 26214400)
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;
drop policy if exists materials_read on storage.objects;
create policy materials_read on storage.objects for select to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists materials_add on storage.objects;
create policy materials_add on storage.objects for insert to authenticated
  with check (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists materials_delete on storage.objects;
create policy materials_delete on storage.objects for delete to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text);
