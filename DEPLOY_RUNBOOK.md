# DEPLOY RUNBOOK — Public Accounts Dashboard
### For the parent agent: follow these steps WITH the user. The app is finished and tested; only repo creation, Vercel import and one env var remain.

## What exists
- Complete app in `~/workspace/public-dashboard/` (static SPA + 2 Vercel serverless functions + collector/store libs).
- Verified locally: live collector returns real data for both YouTube channels; store/API structure tests pass; all 9 SPA pages render in a jsdom smoke test with real collected data.
- The ONLY runtime dependency is the `pg` driver (in package.json). No build step.

## Step 1 — Create the GitHub repo and push
1. Create a NEW GitHub repo for this project (suggested name: `public-dashboard`). Do NOT reuse the OIBSIP repo.
2. Push the contents of `~/workspace/public-dashboard/` to it (repo root = project root: `public/`, `api/`, `lib/`, `vercel.json`, `package.json` all at the top level).
   - ⚠️ `node_modules/` and `.env` are gitignored — never push them, and never push any real connection string.
   - The previous OIBSIP push used the GitHub connector's `push-files` snapshot route from the VM (plain `git push` has no credentials on the VM) — the same route works here.

## Step 2 — Import on Vercel
1. Vercel dashboard → Add New → Project → import the new GitHub repo.
2. **Root Directory: repo root** (leave as `./` — do NOT point it at `public/`; the API functions live in `/api` at the root and `vercel.json` handles routing).
3. Framework Preset: **Other**. No build command, no output-directory override (defaults are correct: `public/` is served statically, `api/*.js` become functions automatically).
4. Before deploying, add the environment variable (Step 3), then Deploy.

## Step 3 — Create the Supabase project + the one env var
Storage is PostgreSQL on **Supabase**, in a brand-new free project created for
THIS dashboard only. ⚠️ Do NOT reuse any other project's database — projects
stay separate. (Rajender's decision, 2026-12-03: Supabase, not Neon/MongoDB.)

1. Go to https://supabase.com → **New project**:
   - Name: `public-dashboard`
   - Region: the closest available (South Asia / Mumbai if offered, else Singapore).
   - Database password: **Rajender sets this himself** in the browser — never invent, read, or store it.
2. In the new project: **Project Settings → Database → Connection string** →
   copy the **Session pooler** string (port 6543 — the right one for Vercel
   serverless; it looks like
   `postgres://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres`).
   If the string shows a `[YOUR-PASSWORD]` placeholder, Rajender replaces it
   with the password he set in step 1.
3. In Vercel → Project → Settings → Environment Variables (Production), add:

| Name | Value |
|---|---|
| `DATABASE_URL` | The Supabase Session-pooler connection string from step 2. The env key MUST be named exactly `DATABASE_URL`. |

No table setup is needed — the app creates the `snapshots` and `videos`
tables automatically on first use. Supabase needs no IP allowlist changes
(password-authenticated, reachable from Vercel by default).

Optional: also set `ADMIN_KEY` to any secret string to protect `/api/collect` from abuse (callers then need header `x-admin-key: <value>`). Not required — collection only reads public data.

## Step 4 — Post-deploy verification checks
Run these in order; all must pass before telling the user it's live:
1. Open the site URL → Home loads (spinner resolves, no error banner).
2. The four account cards show REAL numbers for both YouTube channels (subscribers + total views). Instagram cards may show "— / stale" — that is correct honest behaviour (IG login-walls anonymous reads); it is NOT a deployment failure.
3. "Last updated" stamp shows the current time (first visit triggers the first collection — allow ~10–20 s on a cold start).
4. Open `<site>/api/data` directly → JSON with `collectedAt`, 4 keys under `accounts`, and a non-empty `videos` array (30 videos on first run: 15 per YouTube channel from RSS).
5. Click through all 9 pages (Home, YouTube, Instagram, Day-wise, Top Charts, Hafta Report, Goals, Library, Compare) — each renders content, charts draw, no blank pages.
6. Check the Supabase console → project `public-dashboard` → SQL Editor: `SELECT count(*) FROM snapshots;` (≥ 1) and `SELECT count(*) FROM videos;` (~30 rows) confirm writes landed.
7. Revisit the site after a minute → "Last updated" unchanged (data < 2h old, no re-collection). Data older than 2h refreshes automatically on the next visit.
8. (Optional) Trigger a manual collection: `GET <site>/api/collect` (with `x-admin-key` header if ADMIN_KEY was set) → returns per-account summary JSON.

## Known honest limitations (tell the user plainly if asked)
- Instagram numbers depend on Instagram serving public profile data to anonymous visitors; from most datacenter IPs (including Vercel's) it usually does NOT, so IG cards will typically show last-known/"—" until a working public source exists. YouTube data is fully live.
- Per-video likes/comments are not published by YouTube RSS or Instagram → Top Charts ranks by views; likes/comments tabs explain this instead of inventing numbers.
- First-ever page load can take ~10–20 s (cold function + first collection). Later loads are fast; refresh happens at most once per 2 hours.
- Follower-growth history (Hafta/Day-wise follower deltas) gets richer as snapshots accumulate — the append-only history starts from deployment day.
