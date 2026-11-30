# Reader Login & Comments Setup (Supabase)

`Workspace-Version-2` runs as a pure static app on GitHub Pages, so persistent reader accounts and shared chapter/lore comments connect directly to **Supabase** (Postgres + Auth) using your **Project URL** and **public anon key** protected by Row-Level Security (RLS).

> **Security rule:** Never place your Supabase `service_role` key in `config.js` or anywhere in this repository. Only the **Project URL** and **anon / publishable key** belong in client-side code.

> **What RLS will and will not protect.** The `service_role` key must never ship —
> it bypasses every policy below. But the policies themselves are the real
> boundary, and one of them is deliberately loose: readers may update their own
> `profiles` row **only while `role = 'reader'`**. That `with check` is what stops
> a reader from promoting themselves to `author` and inheriting the comment-delete
> and newsletter-read policies. Do not "simplify" it away.

## 1. Create a Supabase Project

1. Sign in at <https://supabase.com> and create a project.
2. In **Project Settings -> Data API / API Keys**, copy:
   - **Project URL** (e.g. `https://abcdefghijklmno.supabase.co`)
   - **anon public key**

## 2. Run the SQL Schema

Run the SQL schema from `My-Workspace-Novels-/Website/SUPABASE_SETUP.md` (tables: `public.profiles`, `public.comments`, `public.comment_likes`, `public.newsletter_subscribers`, plus RLS policies and triggers).

To enable the **Newsletter** form directly from the site, also run:

```sql
-- Reader profiles, comments and likes. The v2 frontend queries all three of
-- these (profiles, comments, comment_likes) from js/community.js, so they must
-- exist before the newsletter block or every comment call 404s.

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

## 3. Configure Auth Redirect URLs

In **Authentication -> URL Configuration** in Supabase:
- **Site URL:** `https://sarvagya-sitara-hub.github.io/land-of-myths`
- **Additional Redirect URLs:**
  - `https://sarvagya-sitara-hub.github.io/land-of-myths/**`
  - `http://127.0.0.1:8780/**` (for local preview via `serve.ps1`)

## 4. Connect `config.js`

Edit `config.js` in the repository root:

```js
window.SITE_AUTH = {
  url: "https://YOUR_PROJECT_ID.supabase.co",
  anonKey: "YOUR_PUBLIC_ANON_KEY"
};
```

Commit and push to `main`.

## 5. Grant yourself the author/moderator badge

Nothing in the UI can do this, and nothing should — role is a database fact, not a
toggle. Every reader signs up as `role = 'reader'`, and the RLS policy on `profiles`
forbids a reader from widening their own role. So promotion is a one-line statement
you run yourself in the Supabase **SQL Editor**, never in the browser:

```sql
-- 1. find your user id
select id, display_name, role from public.profiles order by created_at desc;

-- 2. promote that row
update public.profiles set role = 'author' where id = 'YOUR-USER-UUID';
```

Use `'moderator'` if you want the badge without implying authorship.

### What the badge actually grants

| Capability | reader | author / moderator |
|---|---|---|
| Post comments, like, delete own | yes | yes |
| Delete **anyone's** comment | no | **yes** |
| Read all newsletter subscribers | no | **yes** |
| Display an author badge on comments | no | **yes** |

The badge is rendered client-side from `profiles.role`, so the name is cosmetic —
the three permissions above are enforced by RLS and are the part that matters.

### Locking it down

The client is the anon key, so a determined reader could still try to write
`profiles.role` directly. The `with check (auth.uid() = id and role = 'reader')`
policy is what stops them. If you want a second wall, do the promotion from the SQL
editor only (as above) and keep `profiles` update rights narrower than the defaults
in section 2.

> **Verifying that RLS is actually on.** This is the whole security model, so check
> it rather than assuming:
>
> ```sql
> select tablename, rowsecurity from pg_tables where schemaname = 'public';
> -- every row must show rowsecurity = true
> ```
>
> With RLS off, the public anon key in `config.js` lets anyone on the internet
> `DELETE FROM comments` with a single request. With it on, the key is harmless.

## 5. Bot & Connection Verification

The site ships with server-enforced bot protection via the **`verify-connection`** Supabase Edge Function (`https://sugjmqnjvadvjyroqtda.supabase.co/functions/v1/verify-connection`):

- **Signed Single-Use Challenges (`public.bot_challenges`)**: Every auth and newsletter form fetches a short-lived HMAC-signed challenge consumed once on submission (blocking replay attacks).
- **Timing & Honeypot Traps**: Instantaneous script submissions (`< 900 ms`) or filled hidden honeypot fields are rejected server-side (`403`/`429`).
- **Protected Newsletter Writes**: Direct anonymous REST `INSERT`s to `public.newsletter_subscribers` are blocked by RLS; subscriptions must pass `verify-connection`.

### Optional Upgrade: Cloudflare Turnstile / hCaptcha
1. Create a Turnstile widget at Cloudflare and copy the **Site Key** and **Secret Key**.
2. Set `window.SITE_CAPTCHA = { provider: "turnstile", siteKey: "YOUR_SITE_KEY" }` in `config.js`.
3. Enable **Authentication → Bot and Abuse Protection (CAPTCHA)** in Supabase Dashboard with your Turnstile **Secret Key** (and optionally add `CLOUDFLARE_SECRET_KEY` in Edge Function Secrets for newsletter Turnstile validation).
