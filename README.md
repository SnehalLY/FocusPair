# FocusPair

FocusPair is a private collaborative study/work app for friends. It combines shared tasks and goals, a photo diary, mood and sticker check-ins, supportive habit tracking, a realtime focus room, and in-app reminders.

The original approved static design is preserved at `design/prototype.html`; the production app is a Next.js App Router project in this directory.

## Stack

- Next.js 16, React and TypeScript
- Supabase Auth, Postgres, Realtime and private Storage
- Plain global CSS design tokens—no heavy UI framework
- Vitest for deterministic timer reconstruction tests

## Local setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local` and fill in:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   ```

3. In the Supabase SQL editor, run these migrations in filename order:
   - `supabase/migrations/202612120001_focuspair_schema.sql`
   - `supabase/migrations/202612180001_circle_invite_links.sql`

   With the Supabase CLI you can instead link the project and run `supabase db push`.
4. In Authentication → URL Configuration, set the local site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` as a redirect URL.
5. Install and start:

   ```bash
   npm install
   npm run dev
   ```

Open `http://localhost:3000`. Without environment variables, the login and authenticated routes deliberately show a setup screen rather than crashing.

## Database, security and storage

The migration creates profiles, circles/members/invites, goals, tasks, diary entries/photos/reactions, habits/check-ins, focus sessions and reminders. Every user-facing table has RLS enabled. Security-definer membership helpers use an explicit empty `search_path`, and circle creation/joining happen through narrow RPCs.

The migration also creates the private `diary-media` bucket with a 6 MB limit and JPEG/PNG/WebP MIME allowlist. Upload paths follow:

```text
{circle_id}/{user_id}/{entry_id}/{uuid}-{safe_filename}
```

Files are rendered through one-hour signed URLs. Storage policies verify the uploader path and the linked diary entry audience.

## Realtime behavior

The migration adds collaborative tables to `supabase_realtime` idempotently. UI subscriptions refresh tasks, goals, diary entries/reactions, habits/check-ins and focus sessions after changes.

The focus room uses:

- Presence for online members and current labels.
- Broadcast for prompt start/pause/resume/finish events.
- A persisted `focus_sessions` row for refresh/reconnect recovery.
- Timestamp math in each browser—there are no per-second database writes.

## Circle invitation links

Circle owners can create a shareable link from **Circles**. Each link:

- Uses a cryptographically random 32-byte token; only its SHA-256 digest is stored.
- Expires after seven days and accepts at most 20 new members.
- Is replaced when the owner creates a newer link for the same circle.
- Can be copied, opened through the device Share sheet, or disabled by the owner.
- Returns a friend to the invitation after sign-in or email confirmation.

The public invitation preview exposes only the circle name and expiry. Joining is handled by an authenticated, atomic RPC and is idempotent for existing members, including after the link reaches its new-member limit. The original short invite-code flow remains available as a fallback and follows the same repeat-join rule.

Create and revoke operations both take a PostgreSQL `FOR UPDATE` lock on the same circle row. Because PostgreSQL retains that row lock until the transaction ends, concurrent create/create and create/revoke requests execute in a single deterministic order: whichever operation acquires the lock last defines the final active-link state.

Owners can inspect only non-secret metadata for their most recent link—expiry, use count, limit, revocation time and creation time—through a dedicated RPC. Direct table access remains revoked, and the metadata RPC never returns `token_hash` or a raw token.

## Reminders

Reminder records are persisted and upcoming items appear in the app header. Browser notification permission is requested only from the explicit button in Settings. Local notifications work while the app is open. Closed-browser web push and email require a scheduled server/Edge Function plus a push or email provider and are intentionally not represented as working here.

## Validation

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

## Deploy to Vercel

1. Push the folder to a Git provider and import it into Vercel.
2. Add the two environment variables from `.env.example` to the Vercel project.
3. Add `https://YOUR_DOMAIN/auth/callback` to Supabase Auth redirect URLs and update the Supabase site URL.
4. Deploy. No service-role key is required by this application.

## Current limitations

- Reminder recurrence is stored as human-readable metadata; a future scheduler must interpret it for closed-browser delivery.
- Diary entry deletion removes database metadata through cascades. Production cleanup of orphaned Storage objects should be handled through a trusted server/Edge Function using the Storage API.
- Notification delivery while the application is closed is not implemented.
