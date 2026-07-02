# Supabase Setup for Toktra

## 1. Create Project

Project **toktra** is already created:

- **Ref:** `trazjrwfdnjctsojszax`
- **URL:** `https://trazjrwfdnjctsojszax.supabase.co`
- **Region:** `us-west-2`

Local env is configured in `web/.env.local`.

## 2. Enable Auth Providers

In **Authentication → Providers**:

- **Email**: Enable, turn on "Confirm email" for magic links
- **GitHub**: Enable and add OAuth app credentials from GitHub Developer Settings
  - Callback URL: `https://trazjrwfdnjctsojszax.supabase.co/auth/v1/callback`
  - Also add `http://localhost:3000/auth/callback` for local dev

## 3. Run Migration

Migration `001_profiles.sql` is applied (table `profiles` + RLS + signup trigger).

## 4. Configure Environment

Already set in `web/.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://trazjrwfdnjctsojszax.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<configured>
TOKTRA_API_KEY=dev-local-key
```

## 5. Configure Redirect URLs

In **Authentication → URL Configuration**, add:

- Site URL: `http://localhost:3000`
- Redirect URLs:
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/**`

## Local Mode (No Supabase)

If env vars are empty, Toktra runs in local mode:
- Dashboard accessible without login
- All traces stored under `user_id = "local"`
- CLI uses `TOKTRA_API_KEY=dev-local-key` header
