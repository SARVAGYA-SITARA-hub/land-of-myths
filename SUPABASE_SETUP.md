# Reader Login & Comments Setup (Supabase)

`Workspace-Version-2` runs as a pure static app on GitHub Pages, so persistent reader accounts and shared chapter/lore comments connect directly to **Supabase** (Postgres + Auth) using your **Project URL** and **public anon key** protected by Row-Level Security (RLS).

> **Security rule:** Never place your Supabase `service_role` key in `config.js` or anywhere in this repository. Only the **Project URL** and **anon / publishable key** belong in client-side code.

## 1. Create a Supabase Project

1. Sign in at <https://supabase.com> and create a project.
2. In **Project Settings -> Data API / API Keys**, copy:
   - **Project URL** (e.g. `https://abcdefghijklmno.supabase.co`)
   - **anon public key**

## 2. Run the SQL Schema

Run the SQL schema from `My-Workspace-Novels-/Website/SUPABASE_SETUP.md` (tables: `public.profiles`, `public.comments`, `public.comment_likes`, `public.newsletter_subscribers`, plus RLS policies and triggers).

To enable the **Newsletter** form directly from the site, also run:

```sql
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

## 5. Bot & Connection Verification

The site ships with server-enforced bot protection via the **`verify-connection`** Supabase Edge Function (`https://sugjmqnjvadvjyroqtda.supabase.co/functions/v1/verify-connection`):

- **Signed Single-Use Challenges (`public.bot_challenges`)**: Every auth and newsletter form fetches a short-lived HMAC-signed challenge consumed once on submission (blocking replay attacks).
- **Timing & Honeypot Traps**: Instantaneous script submissions (`< 900 ms`) or filled hidden honeypot fields are rejected server-side (`403`/`429`).
- **Protected Newsletter Writes**: Direct anonymous REST `INSERT`s to `public.newsletter_subscribers` are blocked by RLS; subscriptions must pass `verify-connection`.

### Optional Upgrade: Cloudflare Turnstile / hCaptcha
1. Create a Turnstile widget at Cloudflare and copy the **Site Key** and **Secret Key**.
2. Set `window.SITE_CAPTCHA = { provider: "turnstile", siteKey: "YOUR_SITE_KEY" }` in `config.js`.
3. Enable **Authentication → Bot and Abuse Protection (CAPTCHA)** in Supabase Dashboard with your Turnstile **Secret Key** (and optionally add `CLOUDFLARE_SECRET_KEY` in Edge Function Secrets for newsletter Turnstile validation).
