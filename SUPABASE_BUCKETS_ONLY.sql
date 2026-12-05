-- ============================================================================
-- CREATE THE MISSING STORAGE BUCKETS
-- ============================================================================
-- Both buckets are confirmed missing: probing their public paths returns HTTP 400,
-- which is how an unknown bucket answers.
--
-- illustrations -> Chapter Studio illustration upload (currently errors)
-- avatars       -> profile pictures, and the comment/reply avatars
--
-- This is the smallest possible fix. It creates buckets and grants: public read,
-- authenticated write. No table is touched, no data is dropped.
--
-- Supabase -> SQL Editor -> New query -> paste -> Run
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('illustrations', 'illustrations', true)
on conflict (id) do update set public = true;

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

-- Public read: the site displays these images with no auth.
drop policy if exists "Public read media" on storage.objects;
create policy "Public read media"
  on storage.objects for select
  using (bucket_id in ('illustrations', 'avatars'));

-- Signed-in write. Avatars go in a folder named after the user's uid; illustrations
-- take any path. Kept deliberately simple: if this still fails it will say so plainly,
-- which is more useful than a policy too clever to diagnose.
drop policy if exists "Signed-in users can upload media" on storage.objects;
create policy "Signed-in users can upload media"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('illustrations', 'avatars')
    and (
      bucket_id = 'illustrations'
      or (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
    )
  );

drop policy if exists "Signed-in users can replace media" on storage.objects;
create policy "Signed-in users can replace media"
  on storage.objects for update
  to authenticated
  using (bucket_id in ('illustrations', 'avatars'));

drop policy if exists "Signed-in users can delete media" on storage.objects;
create policy "Signed-in users can delete media"
  on storage.objects for delete
  to authenticated
  using (bucket_id in ('illustrations', 'avatars'));

-- ---------------------------------------------------------------------------
-- VERIFY - expect two rows, public = true
-- ---------------------------------------------------------------------------
--   select id, public from storage.buckets order by id;
--
--   select policyname, cmd from pg_policies
--    where schemaname = 'storage' and tablename = 'objects'
--    order by cmd;
