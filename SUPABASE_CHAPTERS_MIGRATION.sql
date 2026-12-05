-- ============================================================================
-- CHAPTERS TABLE + ILLUSTRATION STORAGE
-- ============================================================================
-- CORRECTION: an earlier draft of this file claimed the chapters table was
-- never created. That was wrong — the table already exists in this project
-- (a SELECT returns 200). It is listed below anyway so a fresh project works.
--
-- What actually needs fixing is the constraint the author desk's upsert
-- depends on, and the storage buckets. Run this whole file; it is additive
-- and never drops data.
--
-- Run this once, in Supabase → SQL Editor → New query → paste → Run.
-- It is idempotent: running it twice is harmless.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. The table
-- ---------------------------------------------------------------------------
create table if not exists public.chapters (
  book_key        text        not null,
  chapter_num     integer     not null,
  title           text        not null,
  body_html       text        not null default '',
  illustration_url text       not null default '',
  words           integer     not null default 0,
  read_mins       integer     not null default 1,
  updated_at      timestamptz not null default now(),

  -- The composite key is what makes `on_conflict=book_key,chapter_num` work.
  -- Chapter Studio upserts on these two columns; without it Postgres rejects
  -- the request with "there is no unique or exclusion constraint matching
  -- the ON CONFLICT specification".
  primary key (book_key, chapter_num)
);

create index if not exists chapters_book_key_idx on public.chapters (book_key);
create index if not exists chapters_updated_idx  on public.chapters (updated_at desc);

-- ---------------------------------------------------------------------------
-- 2b. The constraint that makes `on_conflict=book_key,chapter_num` legal
-- ---------------------------------------------------------------------------
-- PostgREST resolves on_conflict against a UNIQUE or PRIMARY KEY constraint. If
-- the live table is keyed on a surrogate `id` with nothing unique on these two
-- columns, every save fails with:
--   "there is no unique or exclusion constraint matching the ON CONFLICT specification"
-- The CREATE TABLE above already declares this pair as PRIMARY KEY on a fresh
-- project; this block covers an existing table that does not have it yet.
do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'chapters'
      and c.contype in ('u', 'p')
      and (
        select array_agg(a.attname order by a.attname)
        from unnest(c.conkey) k
        join pg_attribute a on a.attrelid = t.oid and a.attnum = k
      ) = array['book_key', 'chapter_num']::name[]
  ) then
    -- If duplicate (book_key, chapter_num) rows already exist this fails.
    -- That failure is informative: dedupe first, then re-run.
    alter table public.chapters
      add constraint chapters_book_key_chapter_num_key unique (book_key, chapter_num);
    raise notice 'Added UNIQUE (book_key, chapter_num) to chapters.';
  else
    raise notice 'UNIQUE (book_key, chapter_num) already present - nothing to do.';
  end if;
end $$;

alter table public.chapters enable row level security;

-- ---------------------------------------------------------------------------
-- 2. Policies
-- ---------------------------------------------------------------------------
-- Readers use the anon key, so SELECT has to be open.
drop policy if exists "Chapters are readable by everyone" on public.chapters;
create policy "Chapters are readable by everyone"
  on public.chapters for select
  using (true);

-- Writes require a signed-in user whose profile row says author or moderator.
-- This is the real lock: hiding the Studio button in the UI is only convenience.
drop policy if exists "Authors can insert chapters" on public.chapters;
create policy "Authors can insert chapters"
  on public.chapters for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('author', 'moderator')
    )
  );

drop policy if exists "Authors can update chapters" on public.chapters;
create policy "Authors can update chapters"
  on public.chapters for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('author', 'moderator')
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('author', 'moderator')
    )
  );

drop policy if exists "Authors can delete chapters" on public.chapters;
create policy "Authors can delete chapters"
  on public.chapters for delete
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('author', 'moderator')
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Storage buckets
-- ---------------------------------------------------------------------------
-- `illustrations` is used by Chapter Studio; `avatars` by the profile page.
insert into storage.buckets (id, name, public)
values ('illustrations', 'illustrations', true)
on conflict (id) do update set public = true;

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

-- Public read, author-only write, on both buckets.
drop policy if exists "Public read illustrations" on storage.objects;
create policy "Public read illustrations"
  on storage.objects for select
  using (bucket_id in ('illustrations', 'avatars'));

drop policy if exists "Authors upload illustrations" on storage.objects;
create policy "Authors upload illustrations"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('illustrations', 'avatars')
    and (
      -- anyone may write their own avatar folder
      (bucket_id = 'avatars'  and (storage.foldername(name))[1] = auth.uid()::text)
      -- only authors may write illustrations
      or (bucket_id = 'illustrations' and exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role in ('author', 'moderator')
      ))
    )
  );

drop policy if exists "Owners can replace their uploads" on storage.objects;
create policy "Owners can replace their uploads"
  on storage.objects for update
  to authenticated
  using (
    bucket_id in ('illustrations', 'avatars')
    and (
      (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
      or (bucket_id = 'illustrations' and exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role in ('author', 'moderator')
      ))
    )
  );

drop policy if exists "Owners can remove their uploads" on storage.objects;
create policy "Owners can remove their uploads"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('illustrations', 'avatars')
    and (
      (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
      or (bucket_id = 'illustrations' and exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role in ('author', 'moderator')
      ))
    )
  );

commit;

-- ---------------------------------------------------------------------------
-- 4. Confirm it worked
-- ---------------------------------------------------------------------------
-- 1. The constraint exists (must list BOTH book_key and chapter_num):
--   select c.conname, c.contype, array_agg(a.attname) as columns
--     from pg_constraint c
--     join pg_class t on t.oid = c.conrelid
--     join unnest(c.conkey) k on true
--     join pg_attribute a on a.attrelid = t.oid and a.attnum = k
--    where t.relname = 'chapters' and c.contype in ('u','p')
--    group by c.conname, c.contype;
--
-- 2. Buckets (expect avatars + illustrations, public = true):
--   select id, public from storage.buckets;
--
-- 3. Policies on chapters (expect 4):
--   select policyname, cmd from pg_policies where tablename = 'chapters';
--
-- 4. Your role (expect author on your own row):
--   select id, display_name, role from public.profiles order by role desc;
--
-- If your profile row shows role 'reader', promote yourself once:
--   update public.profiles set role = 'author' where id = auth.uid();
-- (Run that while signed in as yourself in the SQL editor's auth context,
--  or paste your user id from Authentication → Users.)
-- ============================================================================
