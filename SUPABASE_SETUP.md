# Reader Login & Comments Setup (Supabase)

`Land of Myths` builds as static files for GitHub Pages (`land-of-myths`), so persistent reader accounts and shared comments connect to **Supabase** (free Postgres + Auth) directly from the browser using your **public anon key** protected by Row-Level Security (RLS).

> **Security rule:** Never place your Supabase `service_role` key in `lib/config.py` or anywhere in `_site/`. Only the **Project URL** and **anon / publishable key** belong in client code.

---

## 1. Create a Supabase Project

1. Sign in at <https://supabase.com> and create a new project.
2. In **Project Settings -> Data API / API Keys**, copy:
   - **Project URL** (e.g. `https://abcdefghijklmno.supabase.co`)
   - **anon public key** (publishable client key)

---

## 2. Run the SQL Schema

Open **SQL Editor -> New query** in your Supabase dashboard and run:

> **Also run `SUPABASE_CHAPTERS_MIGRATION.sql` (in this folder).** The readers table
> schema below covers accounts, comments and newsletter signups — it does **not** create
> the `chapters` table or the `illustrations` storage bucket, which Chapter Studio needs.
> Without that migration every save in the author desk fails.

```sql
-- Public reader profiles (optional display name / role synced on signup)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  role text not null default 'reader' check (role in ('reader', 'author', 'moderator')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Profiles are readable by everyone"
  on public.profiles for select
  using (true);

create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update their own profile display name"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role = 'reader');

-- Auto-create profile row on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  raw_name text;
begin
  raw_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'user_name'), ''),
    split_part(coalesce(new.email, 'Reader'), '@', 1)
  );
  insert into public.profiles (id, display_name)
  values (new.id, left(raw_name, 60))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Chapter & Lore comments
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  page_id text not null,
  book_key text not null default '',
  parent_id uuid references public.comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null check (char_length(author_name) between 1 and 60),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  is_spoiler boolean not null default false,
  likes_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists comments_page_idx
  on public.comments (page_id, created_at desc);

alter table public.comments enable row level security;

create policy "Comments are readable by everyone"
  on public.comments for select
  using (true);

create policy "Signed-in readers can post comments as themselves"
  on public.comments for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Authors or comment owners can delete comments"
  on public.comments for delete
  to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('author', 'moderator')
    )
  );

-- Comment reactions / likes (one per user per comment)
create table if not exists public.comment_likes (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

alter table public.comment_likes enable row level security;

create policy "Likes are readable by everyone"
  on public.comment_likes for select
  using (true);

create policy "Signed-in readers can like comments"
  on public.comment_likes for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Signed-in readers can remove their own like"
  on public.comment_likes for delete
  to authenticated
  using (auth.uid() = user_id);

-- Keep comments.likes_count automatically synced
create or replace function public.sync_comment_likes_count()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    update public.comments set likes_count = likes_count + 1 where id = new.comment_id;
  elsif (tg_op = 'DELETE') then
    update public.comments set likes_count = greatest(0, likes_count - 1) where id = old.comment_id;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_comment_like_sync on public.comment_likes;
create trigger trg_comment_like_sync
  after insert or delete on public.comment_likes
  for each row execute procedure public.sync_comment_likes_count();

-- Newsletter subscribers (privacy-first: anyone can subscribe, only author/owner reads)
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(trim(email)) between 5 and 254),
  book_scope text not null default 'all' check (book_scope in ('all', 'chronicles', 'atth', 'killerpetals', 'alettertogod')),
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'unsubscribed')),
  created_at timestamptz not null default now(),
  unique (email, book_scope)
);

alter table public.newsletter_subscribers enable row level security;

create policy "Anyone can subscribe to newsletter"
  on public.newsletter_subscribers for insert
  to anon, authenticated
  with check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

create policy "Subscribers can view their own subscription"
  on public.newsletter_subscribers for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Authors can view all newsletter subscribers"
  on public.newsletter_subscribers for select
  to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('author', 'moderator')
  ));
```

---

## 3. Configure Auth Redirect URLs

In **Authentication -> URL Configuration** in Supabase:
- **Site URL:** `https://sarvagya-sitara-hub.github.io/land-of-myths`
- **Additional Redirect URLs:** add both:
  - `https://sarvagya-sitara-hub.github.io/land-of-myths/**`
  - `http://localhost:8000/**` (for local testing)

Optionally enable **Google** or **GitHub** under **Authentication -> Providers** if you want one-click social sign-in in addition to Email/Password.

---

## 4. Connect the Site Build

Edit `Website/lib/config.py`:

```python
"supabase": {
    "url": "https://YOUR_PROJECT_ID.supabase.co",
    "anon_key": "YOUR_PUBLIC_ANON_KEY",
},
```

*(Or pass them as `SUPABASE_URL` and `SUPABASE_ANON_KEY` environment variables during build.)*

Then rebuild and publish:

```bash
python Website/make.py
python Website/publish.py
```

### Giving Yourself the Author Badge / Moderator Permission

After signing up with your own reader account once, promote your row in Supabase **SQL Editor**:

```sql
update public.profiles
set role = 'author'
where id = 'YOUR-USER-UUID';
```
