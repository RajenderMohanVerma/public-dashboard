# DEPLOY RUNBOOK — Public Accounts Dashboard
### For the parent agent: follow these steps WITH the user. The app is finished and tested; only repo creation, Vercel import and one env var remain.

## What exists
- Complete app in `~/workspace/public-dashboard/` (static SPA + 2 Vercel serverless functions + collector/store libs).
- Verified locally: live collector returns real data for both YouTube channels; store/API structure tests pass; all 9 SPA pages render in a jsdom smoke test with real collected data.
- The ONLY runtime dependency is the `mongodb` driver (in package.json). No build step.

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

## Step 3 — The one env var
In Vercel → Project → Settings → Environment Variables (Production):

| Name | Value |
|---|---|
| `MONGODB_URI` | The Atlas connection string for the existing Cluster0 — same style as the pizza project, but it can point at the same cluster: the app uses database **`public-dashboard`** (created automatically on first write; the DB name is fixed in code, not in the URI). |

Optional: also set `ADMIN_KEY` to any secret string to protect `/api/collect` from abuse (callers then need header `x-admin-key: <value>`). Not required — collection only reads public data.

Atlas side: the cluster's Network Access must allow Vercel's egress — the existing cluster already has `0.0.0.0/0` Active (set during the pizza deployment), so nothing to change. If a NEW cluster is ever used, add `0.0.0.0/0` there too.

## Step 4 — Post-deploy verification checks
Run these in order; all must pass before telling the user it's live:
1. Open the site URL → Home loads (spinner resolves, no error banner).
2. The four account cards show REAL numbers for both YouTube channels (subscribers + total views). Instagram cards may show "— / stale" — that is correct honest behaviour (IG login-walls anonymous reads); it is NOT a deployment failure.
3. "Last updated" stamp shows the current time (first visit triggers the first collection — allow ~10–20 s on a cold start).
4. Open `<site>/api/data` directly → JSON with `collectedAt`, 4 keys under `accounts`, and a non-empty `videos` array (30 videos on first run: 15 per YouTube channel from RSS).
5. Click through all 9 pages (Home, YouTube, Instagram, Day-wise, Top Charts, Hafta Report, Goals, Library, Compare) — each renders content, charts draw, no blank pages.
6. Check MongoDB Atlas → database `public-dashboard` → collections `snapshots` (1 doc) and `videos` (~30 docs) exist.
7. Revisit the site after a minute → "Last updated" unchanged (data < 2h old, no re-collection). Data older than 2h refreshes automatically on the next visit.
8. (Optional) Trigger a manual collection: `GET <site>/api/collect` (with `x-admin-key` header if ADMIN_KEY was set) → returns per-account summary JSON.

## Known honest limitations (tell the user plainly if asked)
- Instagram numbers depend on Instagram serving public profile data to anonymous visitors; from most datacenter IPs (including Vercel's) it usually does NOT, so IG cards will typically show last-known/"—" until a working public source exists. YouTube data is fully live.
- Per-video likes/comments are not published by YouTube RSS or Instagram → Top Charts ranks by views; likes/comments tabs explain this instead of inventing numbers.
- First-ever page load can take ~10–20 s (cold function + first collection). Later loads are fast; refresh happens at most once per 2 hours.
- Follower-growth history (Hafta/Day-wise follower deltas) gets richer as snapshots accumulate — the append-only history starts from deployment day.
