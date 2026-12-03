# Public Accounts Dashboard

A standalone, public, **dynamic** website version of Rajender Mohan Verma's
Accounts Dashboard — the same 9-page structure as the private Muse dashboard,
built as a real Vercel web app anyone can open from a link.

**Accounts (always shown per-account — combined totals are never displayed):**

| Key | Platform | Account |
|---|---|---|
| `yt_enjoy` | YouTube | Enjoy Multi Games — @enjoy_multi_games |
| `yt_hindi` | YouTube | Hindi Studio — @Hindi_Studio_00 |
| `ig_enjoy` | Instagram | @enjoy_multi_games |
| `ig_hindi` | Instagram | @hindi_studio_0 |

## Pages

1. **Home** — today's per-account uploads, activity streak, 4 account cards, new uploads across accounts
2. **YouTube** — both channels in detail with top + latest per-video lists
3. **Instagram** — both accounts in detail, with an honest note about what IG publishes
4. **Day-wise** — per-day uploads/views per account, 14-day SVG line chart, day navigation
5. **Top Charts** — uploads ranked by views (likes/comments show an honest "not published" note)
6. **Hafta Report** — this week vs last week per account (uploads + views, bar charts, deltas)
7. **Goals & Milestones** — per-account follower/subscriber milestone ladders
8. **Content Library** — every tracked upload, searchable / filterable / sortable
9. **Compare** — any two accounts head-to-head

## Architecture

```
public/            Static SPA (index.html + app.js + style.css, no build step)
api/data.js        GET  /api/data    -> full payload; refresh-on-visit (see below)
api/collect.js     GET|POST /api/collect -> run a collection now (ADMIN_KEY optional)
lib/collector.js   Public data collection (YouTube RSS + /about scrape, best-effort IG)
lib/store.js       PostgreSQL layer (Neon)
```

**Refresh-on-visit (no cron needed):** `/api/data` checks the newest snapshot.
If it is older than **2 hours** (or none exists), it runs a fresh collection
and awaits it before answering — so visitors always get data at most ~2h old,
on any Vercel plan including Hobby.

**Data model (PostgreSQL on Neon):**

- `snapshots` — **append-only history**: one row per collection run
  (`collected_at` + `payload` JSONB holding `{ accounts }`). Powers
  growth/history views; never overwritten.
- `videos` — one row per upload, **upserted** by video id, so the
  catalogue accumulates far beyond the 15 items a YouTube RSS feed returns,
  with current view counts and original publish dates.

Tables are created automatically on first use (`CREATE TABLE IF NOT EXISTS`).

**History seed:** the DB only started collecting on 2026-12-03, so
`lib/history-seed.json` carries the REAL recorded history from Rajender's
private Muse Accounts Dashboard (313 uploads + per-day aggregates,
2026-11-23 → 2026-12-03). `lib/seed.js` merges it into every `/api/data`
response — live DB rows always win; the seed only fills videos/days the DB
does not have yet. This is what gives Day-wise / Hafta Report / streak /
milestones their past-week depth from day one.

## Honest-data rules

- Every number comes from a real public fetch. Unavailable metrics are `null`
  in the API and render as **“—”** in the UI — never estimated or invented.
- YouTube per-video **views** are exact (official RSS `media:statistics`).
  RSS does not publish per-video likes/comments → shown as unavailable.
- **Instagram** does not publish per-Reel views/likes/comments publicly, and
  profile pages are usually login-walled for anonymous scrapers. The collector
  tries two public routes; on failure the account keeps its **last known**
  values flagged `stale`, or “—” if never fetched.
- Channel subscriber/total-view counts are read from the public YouTube
  /about page exactly as YouTube renders them.

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string from this project's own Neon project (see DEPLOY_RUNBOOK.md) |
| `ADMIN_KEY` | optional | If set, `/api/collect` requires header `x-admin-key` (or `?key=`) |

## Local development / tests

```bash
npm install
node scripts/test-collect.js   # live collector test against real public sources
node scripts/test-store.js     # store + API structure test (in-memory fake pg)
node scripts/test-spa.js       # renders all 9 pages in jsdom with real collected data
```

## Deployment

See **DEPLOY_RUNBOOK.md** for the exact step-by-step deployment procedure.
