# Reader Login & Comments Setup (Supabase)

`Workspace-Version-2` runs as a pure static app on GitHub Pages, so persistent reader accounts and shared chapter/lore comments connect directly to **Supabase** (Postgres + Auth) using your **Project URL** and **public anon key** protected by Row-Level Security (RLS).

> **Security rule:** Never place your Supabase `service_role` key in `config.js` or anywhere in this repository. Only the **Project URL** and **anon / publishable key** belong in client-side code.

## 1. Create a Supabase Project

1. Sign in at <https://supabase.com> and create a project.
2. In **Project Settings -> Data API / API Keys**, copy:
   - **Project URL** (e.g. `https://abcdefghijklmno.supabase.co`)
   - **anon public key**

## 2. Run the SQL Schema

Run the SQL schema from `My-Workspace-Novels-/Website/SUPABASE_SETUP.md` (tables: `public.profiles`, `public.comments`, `public.comment_likes`, plus RLS policies and `handle_new_user` / `sync_comment_likes_count` triggers).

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
