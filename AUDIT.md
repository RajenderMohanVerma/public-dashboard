# AUDIT.md — Public Dashboard: audit + same-to-same mirror of the Muse Accounts Dashboard

Site: https://public-dashboard-peach.vercel.app/ · Data: `GET /api/data` (unchanged contract)
Mirror target: Rajender's private Muse Space **Accounts Dashboard** (slug `accounts-dashboard`),
inspected via `artifact.list_actions` + `getdashboard` on 2026-12-03.

---

## Phase 1 — Audit of the previous public build (before the mirror)

Method: real live payload from `/api/data` saved as a fixture; the SPA was run in jsdom against
it (`scripts/audit-spa.js`, first version) — every page rendered, controls exercised, JS errors captured.

**Result: 54/54 checks passed, 0 JS errors.** Nothing was functionally broken:

| Page | Status | Notes |
|---|---|---|
| Home | works | Per-account cards + new uploads; but structure did NOT match the Space (no nav tiles, no "aaj ka haal" hero, no Aaj ka progress, no expandable Top-3) |
| YouTube / Instagram | works | Detail inline; the Space instead uses per-account pages behind buttons |
| Day-wise | works, weak | Only prev/next + 14-day chart; Space has Date Navigator, day bars/chips, Din ka summary, 5 metric toggles, type filter/sort, multi-day + CSV — all missing |
| Top Charts | works, weak | Ranked list only; Space has top-3 podium, Records, series leaderboard |
| Hafta Report | works | Bars + deltas; missing activity bars, streak header, Summary-copy |
| Goals | works | Ladders; missing real crossing dates, badges, custom goals |
| Library | works, weak | Search re-rendered the whole page per keystroke (focus juggling); no CSV |
| Compare | works | — |
| Missing entirely | — | **Poora Dekho, Alerts, Growth Planner, Settings (theme)** pages did not exist; bottom nav had 9 items instead of the Space's tab bar |

Design weaknesses: static numbers (no counters), no page transitions, no skeleton loader,
milestone bars static, no light theme.

## Direction change (Rajender, 2026-12-03)

The creative-freedom redesign was **superseded**: the site must be a faithful **same-to-same
(approx)** replica of the Muse Accounts Dashboard Space — same pages, order, sections, cards,
labels and layout. Final refinements: **Chatbot is removed entirely** (no page, no nav entry —
it lives only in Rajender's private Muse app), and the **bottom nav is 4 tabs:
Home / YouTube / Instagram / Day-wise**. Desktop sidebar carries all data pages, no Chatbot.

---

## Phase 2 — Mirror checklist (Space section → replicated?)

### Shell
| Space | Replicated | Notes |
|---|---|---|
| Desktop left sidebar with all pages | ✅ yes | 13 pages, same set minus Chatbot |
| Bottom 5-tab nav (Home/YouTube/Instagram/Chatbot/Day-wise) | ✅ yes, adapted | 4 tabs — Chatbot removed on Rajender's order |
| Chatbot page | ❌ no — deliberately | Removed entirely per Rajender's final instruction; the word appears nowhere in the app |
| Settings: Dark default + Light/System, remembered | ✅ yes | `localStorage 'pd-theme'`, applied pre-paint; Light theme fully styled |

### Home
| Space section | Replicated | Notes |
|---|---|---|
| Navigation tiles on top | ✅ yes | 12 tiles, one per page |
| Hero "Dashboard — aaj ka haal", full date + weekday, LIVE badge | ✅ yes | Pulsing LIVE dot; per-account stat tiles (never combined) |
| "Aaj ka progress" card | ✅ yes, adapted | Space's % comes from private plan-tasks; public version shows each account's today-uploads vs its own previous-7-day average %, labelled honestly |
| Streak line | ✅ yes | In the progress card |
| 4 per-account cards: avatar, name, platform+handle, big subs/followers, views/likes/comments/uploads, milestone bar, Top upload, avg line, expandable Top-3 | ✅ yes | Likes/Comments totals show "—" (platforms don't publish them); avg = tracked uploads; Top-3 expands in place |
| "Naye uploads — chaaron accounts, ek saath" box | ✅ yes | Exact label; every row carries its own account |

### YouTube / Instagram pages
| Space section | Replicated | Notes |
|---|---|---|
| Both channels/accounts with per-account pages behind buttons | ✅ yes | "Poora detail dekho →" opens the account detail (Top uploads + Latest uploads for YT; honest data note for IG), back button returns |
| IG honest unavailable state | ✅ yes | "—" + stale pill + explainer, as in the Space |

### Day-wise
| Space section | Replicated | Notes |
|---|---|---|
| Date Navigator (Pichla/Agla din, big day + weekday + uploads count) | ✅ yes | Plus last-7-days tappable bars, date input, day chips (Aaj/Kal/…) |
| Din ka summary (4 stat tiles, Din ka best upload, per-account tiles) | ✅ yes | Likes/Comments tiles honestly "—" (not published per-day) |
| Din ka graph (zigzag; Views/Likes/Comments/Uploads/Score toggles) | ✅ yes, adapted | Views/Uploads draw 4 per-account lines; Likes/Comments/Score show an honest "public nahi dete" note instead of a fake line |
| Is din ke uploads (cards, type filter, sort) | ✅ yes | + CSV export button |
| Multi-day section (From–To + presets, multi-day graph, day-summary table) | ✅ yes | Table is per-account columns only (no combined totals); Summary CSV export added |

### Poora Dekho
| Space section | Replicated | Notes |
|---|---|---|
| "Abhi latest" (running work / next scheduled / today's pipeline status) | ✅ yes, adapted | Public site has no live worker feed: shows the latest real upload + an honest note that live work runs in the private dashboard |
| Scheduling boxes (Skibidi, OddBloxx, Main Tenu, GTA) with daily times + today's status + real progress | ✅ yes | Times mirrored (e.g. Main Tenu 11:00 AM + 4:00 PM; GTA 8:33 PM); progress = today's real uploads vs the pipeline's daily target, per account; OddBloxx honestly shows channel totals (its titles can't be series-split reliably) |

### Top Charts
| Space section | Replicated | Notes |
|---|---|---|
| Views/Likes/Comments tabs | ✅ yes | Likes/Comments → honest no-data note (no public per-video counts) |
| Top-3 podium | ✅ yes | Animated medals, account-labelled |
| Records | ✅ yes | Most-viewed upload, busiest day, streak — all from real data |
| Series leaderboard | ✅ yes | Series derived from titles (Skibidi Toilet, Main Tenu…, avg views) |

### Hafta Report
| Space section | Replicated | Notes |
|---|---|---|
| This week vs last week per account (bars + deltas) | ✅ yes | Uploads + views-on-uploads |
| Upload streak + activity bars | ✅ yes | 7-day activity bars in the header card |
| "Summary copy karo" | ✅ yes | Clipboard copy of the per-account summary |
| Weekly followers/views gains | ⚠️ partial | Followers gain shown only when snapshot history covers the week; otherwise "— (snapshot history abhi chhoti hai)" — never estimated |

### Goals & Milestones
| Space section | Replicated | Notes |
|---|---|---|
| Per-account milestone ladder with real dates | ✅ yes | Dates from this dashboard's snapshot history; pre-tracking crossings labelled "tracking se pehle" |
| Custom goal setting + progress + ETA ("andaz") | ✅ yes | Stored per-visitor in localStorage; ETA from snapshot growth rate, labelled andaz |
| Achievement badges | ✅ yes | One badge per crossed milestone |

### Content Library
| Space section | Replicated | Notes |
|---|---|---|
| All uploads, search / filter / sort | ✅ yes | Search now updates only the results list (debounced) — focus is never lost |
| CSV export | ✅ yes | Exports the current filtered list |

### Compare
| Space section | Replicated | Notes |
|---|---|---|
| Any two accounts head-to-head | ✅ yes | Same metric rows; winner cell highlighted; "—" where unpublished |

### Alerts
| Space section | Replicated | Notes |
|---|---|---|
| Real-change signals + LIVE badge | ✅ yes | New uploads (24h), follower deltas between snapshots, milestone proximity, streak, IG data-stale warnings |
| Category toggles | ✅ yes | Sab / Uploads / Growth / Milestones / Data |

### Growth Planner (data-driven parts)
| Space section | Replicated | Notes |
|---|---|---|
| Own-uploads analysis (hour buckets "Subah/Dopahar/Shaam/Raat", weekday, format, series, title stats) | ✅ yes | Computed from the public payload's real publish times + views; Space bucket labels mirrored exactly |
| Best posting times | ✅ yes | Derived from his own data (labelled as such) |
| "Trending Now" with kar-sakta-hun verdicts | ✅ yes, adapted | No live trend feed exists on a public page — verdicts are computed from his own series performance and labelled "apne data ke hisaab se" |
| Next-video ideas | ✅ yes | Next episode/part numbers per running series |
| Algorithm explainer, 7-day plan, checklist | ✅ yes | Static sections mirroring the Space's content |

---

## Final verification (after the mirror build)

- `scripts/audit-spa.js` — **85/85 checks passed, 0 JS errors**, run twice: against the saved
  live fixture and against a fresh live fetch of `/api/data`. Every page renders real content;
  all interactions exercised (Top-3 expand, account-detail open/back, date navigation by buttons,
  bars, chips and date input, metric toggles, podium + tab/filter behaviour, custom-goal set +
  persistence, library search/filter/sort, compare selectors, alert category filter, theme
  Dark→Light→Dark with persistence).
- `scripts/test-spa.js` (original smoke test) — **PASSED** (one assertion updated to the mirrored
  Space label "Naye uploads").
- `scripts/test-store.js` — **PASSED** (storage layer untouched).
- `node --check` — clean on all JS (public/, api/, lib/, scripts/).
- Secret scan — clean.
- `api/`, `lib/`, `package.json`, `vercel.json` — **not modified**.

## Honest limitations (unchanged by design)

- Instagram profile counts are login-walled for anonymous collection → IG cards show "—"/stale.
- YouTube per-video likes/comments are not in the public feed → Likes/Comments rankings, totals
  and per-day values stay "—" with an explanation, never invented.
- Snapshot history starts 2026-12-03 → weekly follower gains and milestone dates firm up as
  history grows. **(Superseded in Round 2 — see below: history is now seeded from the private
  dashboard's recordings, 2026-11-23 → 2026-12-03.)**
- No combined totals anywhere: every number belongs to one named account; ranked/activity
  lists label each row with its own account.

## Files changed in this pass

- `public/index.html` — theme pre-paint script, skeleton loader markup
- `public/app.js` — full mirror rewrite (13 pages)
- `public/style.css` — mirror layout + tasteful animation + Light theme
- `scripts/audit-spa.js` — new full audit (85 checks)
- `scripts/test-spa.js` — one label assertion updated to the mirrored label
- `AUDIT.md` — this file

---

# Round 2 (2026-12-03, later) — feature parity + history seed + design elevation

Rajender's feedback on the mirror: it matched "a little". Orders: (A) every page MORE
professional, interactive, responsive, mobile-friendly, zero execution gaps; (B) ALL private
dashboard features present; (C) fix the missing past-week data. Structure stays same-to-same;
Chatbot stays out; per-account numbers only; honest "—".

## Root cause of the data gap (confirmed)

The public Neon DB's first snapshot is 2026-12-03 ~9:10 PM IST and the collector only fetches
the latest 15 RSS videos per YouTube channel → the public payload had 30 videos and 2 history
entries, all from one evening. The private Muse dashboard holds recorded data back to
2026-11-23 (313 uploads). Fix = seed that recorded history into the public payload (below).

## 1) Feature-parity diff (private Space → public site)

Private features inventoried from `getdashboard` (accounts' full field set, dailyBreakdown,
growthPlan, seriesOverview, undatedUploads) + the Space's pages.

| Feature (private) | Public before R2 | Round-2 action |
|---|---|---|
| Followers / total views per account | ✅ | — |
| IG total likes/comments per account (recorded: 1,009 / 100 on @enjoy_multi_games) | ❌ always "—" | ✅ FIXED — card tiles show tracked sums ("Likes (tracked uploads)") |
| Avg views / avg likes / avg comments per account | ⚠️ avg views only | ✅ FIXED — avg likes fallback for IG; tracked avgs |
| Followers delta on card (e.g. +30) | ❌ | ✅ FIXED — delta chip from merged history ("pichle record se") |
| Milestone ladder + progress | ✅ | Dates deepened by seed history |
| Followers/views trend per account | ❌ no trend UI | ✅ FIXED — recorded followers trend chart in account detail |
| Best today / Best this week per account | ❌ | ✅ FIXED — detail page "Best — aaj aur is hafte" |
| Format (kind) breakdown per account | ❌ | ✅ FIXED — detail page |
| Series breakdown per account | ❌ (global only) | ✅ FIXED — detail page; Planner gained a Series performance block (count/avg/best/latest) |
| Day-wise: per-day likes/comments/score | ❌ "—" + no-graph note | ✅ FIXED — summed over uploads where actually recorded (IG); graph lines draw; note only when a range has NO recorded data |
| Day-wise summary tiles | ⚠️ best-upload + "—" tiles | ✅ FIXED — Uploads / Views / Likes / Comments real tiles; per-account tiles add recorded followers for the day |
| Hafta: followers gain + channel total-views gain | ⚠️ followers only if history covered | ✅ FIXED via seed — +30 subscribers (85→115) and "+24,131 total views (recorded: 2 Dec → 3 Dec)" style lines with real recorded days |
| Upload streak | ⚠️ 1 day (no history) | ✅ FIXED via seed — **11 days**, equal to the private dashboard |
| Milestone crossing dates | ⚠️ from 3 Dec only | ✅ FIXED — from recorded history (2026-12-02 recordings onward; earlier crossings still honestly "tracking se pehle" — the private dashboard itself first recorded followers on 2026-12-02) |
| Content Library size | ❌ 30 uploads | ✅ FIXED via seed — **313 uploads** incl. the 88 undated ones ("date n/a") |
| Top Charts likes/comments rankings | ❌ honest empty note | ✅ FIXED — real rankings + podium from recorded IG likes/comments; note only when a metric has no data at all |
| IG account detail uploads | ❌ note only | ✅ FIXED — Top (by likes) + Latest lists from seed |
| Alerts growth signals | ⚠️ compared last two snapshots (same-day pairs hid growth) | ✅ FIXED — compares newest snapshot vs newest of an earlier day |
| Growth Planner stats (hour/weekday/format/title/series) | ✅ computed | Now computed over 313 uploads instead of 30 |
| Poora Dekho / scheduling boxes | ✅ | Today's counts now backed by the full library |
| `fastestGrowing` list | ❌ | ⛔ NOT portable — it ranks by per-video viewsGain, which the private records themselves store as null; nothing honest to rank by. Covered indirectly by Top Charts |
| `engagementRate` | ❌ | ⛔ NOT portable — needs per-post likes+comments on both platforms; YouTube's are unpublished (null in the private records too) |
| IG `following` count | ❌ | ⛔ Not publicly collectable (login wall) → stays "—" |
| Combined totals / platform totals / audience trend | ✅ in private | ⛔ Deliberately NOT ported — hard rule: per-account numbers only, never combined |
| Chatbot, Planner chat, plan tasks | ✅ in private | ⛔ Stays out — Rajender's standing order for the public site |

## 2) History seed — `lib/history-seed.json` + `lib/seed.js`

Source: the Space's `getdashboard` action, captured 2026-12-03T15:47:19Z (its own
`lastUpdatedAt`). Wired into `api/data.js`: after `store.getPayload()`, `mergeSeed()` adds
seed videos whose id the DB does not have and seed day-entries for IST days the DB history
does not cover. **Live DB rows always win** (verified: a DB video keeps its fresher view
count; the DB's own 2026-12-03 snapshots replace the seed's 12-03 entry). Response shape
unchanged; collector/store contracts untouched.

Coverage (exact):
- **Videos: 313** — yt_enjoy 120, yt_hindi 86, ig_enjoy 61, ig_hindi 46 (= the private
  dashboard's `uploadsTracked` total). **225 dated** (2026-11-23T10:09Z → 2026-12-03T15:38Z),
  **88 undated** (library-only, shown "date n/a").
- **Metrics:** 206 videos with views, 107 with likes, 107 with comments (every Instagram
  reel carries recorded likes/comments; IG likes total 1,009 on @enjoy_multi_games — matches
  the private dashboard exactly).
- **History: 11 day entries, 2026-11-23 → 2026-12-03** — per-account uploadsCount for every
  day (47/46/30/23/17/9/12/13/26/1/1 uploads per day); followers + totalViews recorded only
  for **2026-12-02 and 2026-12-03** (85→115 subs etc.) — that is where the private
  dashboard's own snapshot history begins (its `trend`/`audienceTrend` confirm). Earlier
  days' followers stay **null** — not back-filled, not estimated.
- **Thumbnails:** YouTube derived from the video id (same URL pattern the collector uses);
  Instagram thumbnails are NOT portable (the private dashboard stores internal blob paths)
  → the UI shows a platform placeholder tile instead.
- **What the Space could NOT provide:** publish dates for the 88 undated uploads; followers
  before 2026-12-02; YouTube per-video likes/comments (never recorded anywhere); Instagram
  per-Reel views (do not exist publicly); per-video view-gain history (null in its records).

Result targets — all verified in the merged-payload audit: Day-wise navigates the full week+
with real uploads per day; Hafta shows real this-vs-last-week uploads/views plus recorded
follower and total-views gains; streak = 11 days (private: 11); milestone dates resolve from
2026-12-02 recordings.

## 3) Design elevation (structure/labels unchanged)

- **Global:** tabular numerals on every stat; `:focus-visible` rings; press-down feedback on
  buttons/chips/tiles/nav; animated hero glow; day-bars grow upward; skeleton loader retained;
  sidebar Refresh now has a **mobile twin button** in the topbar (the sidebar — and its button —
  is hidden on mobile).
- **Responsive:** new 1100px tier (slimmer sidebar), **640px tier** (stacked topbar, wrapping
  progress rows, 2-col KPIs, smaller video rows/podium, full-width search), **420px tier**;
  all grids use `minmax(min(x,100%),1fr)` so nothing overflows at 320px; wide tables wrapped
  in `.tscroll` (Day-wise multi-day, Compare, Planner plan); `@media (pointer:coarse)` gives
  ≥44px tap targets (chips, segment buttons, nav, day bars, inputs); bottom-nav items ≥54px.
- **Per page:** Home — followers-delta chips, IG tracked likes/comments; Day-wise — real KPI
  tiles + recorded followers in day tiles; Top Charts — podium/rankings for likes & comments;
  Account detail — Best today/week, format + series breakdown, followers trend chart, IG lists;
  Hafta — recorded total-views gain lines; Compare — avg-views, tracked-likes and
  followers-delta rows; Planner — Series performance block; Alerts — day-over-day growth.

## Round-2 verification

- `scripts/audit-spa.js` (live payload) — **91/91 checks passed, 0 JS errors.**
- `scripts/audit-spa.js` with `WITH_SEED=1` (live payload + `lib/seed.js` merge, the exact
  code path `/api/data` runs) — **101/101 checks passed, 0 JS errors**, including: streak ≥ 11,
  IG tracked-likes total on the card, +30 delta chip, a past day (5 days back) rendering its
  real uploads and recorded likes, likes podium/ranking from real IG data, Hafta deltas +
  +30 subscribers + total-views gain, IG detail listing real uploads, library = 313-video
  payload behaviour (200-row cap), CSS round-2 checks (640px tier, ≥44px targets,
  tabular-nums, focus ring, .tscroll, mobile refresh button).
  Note: seed assertions are date-sensitive — they hold while "today" is within a few days of
  the 2026-12-03 capture; the merge itself is permanent.
- `scripts/test-store.js` — **PASSED** (its /api/data assertion updated to the merge contract:
  1 stub DB video + 313 seed videos = 314, DB row keeps its own values, ≥11 history days).
- `scripts/test-spa.js` (collector-driven smoke) — **PASSED** (all pages render).
- `node --check` — clean on all JS. Secret scan — clean (only a localhost dummy URL in the
  store test and placeholders in `.env.example`; the seed contains public video data only —
  zero internal blob URLs).
- Files changed in Round 2: `lib/history-seed.json` (new), `lib/seed.js` (new),
  `api/data.js` (merge call), `public/app.js`, `public/style.css`, `public/index.html`
  (mobile refresh button), `scripts/audit-spa.js`, `scripts/test-store.js`, `README.md`,
  `AUDIT.md`. Collector and store contracts unchanged. No push, no deploy (parent's step).

# Panchayat Web Series section (2026-12-04)

Rajender's ask: NO separate dashboard — the existing public dashboard gets a
"Panchayat Web Series" box on Home (with a button) and a dedicated Panchayat
page inside the same SPA, fed by the existing `/api/data` payload.

## What was added (all in `public/app.js`)

- **Match rule:** a video counts as Panchayat when its title contains
  "panchayat" (case-insensitive) — the same rule the upload pipeline's titles
  guarantee. Part numbers are parsed from the title ("Part N" / "Part - N");
  an unparseable title is shown without a part number, never invented.
- **Home box** (after the four account cards, before "Naye uploads"): series
  name + Season 5 pill, source (Instagram @khush.mod.owner), schedule
  (roz 2 parts — 8:00 AM + 6:00 PM IST), a "Parts uploaded: X / 49" progress
  bar (X = distinct parts seen on any account), per-account uploaded counts,
  today's slot counts (subah window before 12 PM / shaam window from 12 PM)
  + next scheduled slot, and a **"Panchayat page kholo →"** button.
  With zero uploads it honestly shows 0 / 49 and "Pehla upload aaj hoga".
- **Panchayat page** (new SPA page, sidebar item #14; bottom nav stays the
  fixed 4 tabs, like the other non-tab pages): summary card (progress,
  per-account KPI tiles, today's slot status, next slot, latest upload) +
  one section per account (YouTube Enjoy, YouTube Hindi, Instagram Enjoy,
  Instagram Hindi), each a table in part order: Part, linked title,
  uploaded date + time (IST, 12-hour), views, likes, comments. Instagram
  sections carry the honest note that per-Reel views are not public ("—").
  Empty accounts show "Abhi is account par koi Panchayat upload nahi hua."
- Also: `seriesOf()` now recognises "Panchayat" (series breakdowns/planner),
  and Poora Dekho gained the Panchayat pipeline box (roz 2, chaaron accounts,
  8:00 AM + 6:00 PM). No new CSS was needed — existing card/KPI/table/mile
  classes and theme variables are reused; tables sit in `.tscroll`.
- The private chat page remains absent, as before.

## Audit changes (`scripts/audit-spa.js`, `scripts/test-spa.js`)

- Sidebar count 13 → 14; new Panchayat checks: Home box presence + button
  click-through to the page; page title; summary (source, slots, X/49
  progress derived from the payload); 4 KPI tiles; 4 account sections;
  populated path (latest upload, parsed "Part N", IST table, IG honest note)
  and zero path (0/49, "pehla upload aaj hoga", 4 honest empty states).
- `test-spa.js` page list now includes `panchayat`.
- Two Round-2 seed assertions were made payload-derived: the hard-coded
  "+30 subscribers" expectations described the 3 Dec capture (85 → 115);
  Enjoy Multi Games has since grown to 126, so the delta-chip and Hafta-gain
  checks now compute the expected values from the payload's recorded
  history instead of a frozen number. No app logic changed for this.

## Verification (2026-12-04)

- `scripts/audit-spa.js` (live payload, 321 videos, 0 Panchayat yet) —
  **100/100 checks passed, 0 JS errors** (Panchayat zero-state path: 6/6).
- `scripts/audit-spa.js` with a fixture payload (live payload + 4 injected
  Panchayat uploads across all four accounts, incl. a "Part - 1" title and
  one part-less title) — **102/102 checks passed, 0 JS errors**
  (Panchayat populated path: 8/8; progress computed as 2 / 50 distinct parts).
- `scripts/audit-spa.js` with `WITH_SEED=1` — **110/110 checks passed,
  0 JS errors.**
- `scripts/test-store.js` — **PASSED**. `scripts/test-spa.js` — **PASSED**
  (Panchayat page renders, 2,842 chars on collector data).
- `node --check` clean on `public/app.js`, `scripts/audit-spa.js`,
  `scripts/test-spa.js`.
- Files changed in this pass: `public/app.js`, `scripts/audit-spa.js`,
  `scripts/test-spa.js`, `AUDIT.md`.

## Correction (2026-12-04, later the same day): total is 49 parts, not 50

The in-scope Panchayat total was initially written as 50. Verified against
`~/workspace/panchayat-clips/INVENTORY.md`: the source account's 3 Dec items
included 1 story (not a part), so the real scope is **49 parts** (18 reels on
2 Dec + 31 reels on 3 Dec). `PANCHAYAT_TOTAL_PARTS` in `public/app.js` is now
**49** — Home box progress and the Panchayat page summary both read "X / 49"
from that single constant. The two hard-coded audit assertions
(`scripts/audit-spa.js`: summary "X / 49" and zero-state "0 / 49") were
updated to match. Re-verification after the fix:

- `scripts/audit-spa.js` (live payload) — **100/100 checks passed,
  0 JS errors** (Panchayat zero-state path: 6/6, showing "0 / 49").
- `scripts/audit-spa.js` with a fixture payload (live payload + 4 injected
  Panchayat uploads across all four accounts) — **102/102 checks passed,
  0 JS errors** (Panchayat populated path: 8/8).
- `scripts/audit-spa.js` with `WITH_SEED=1` — **110/110 checks passed,
  0 JS errors.**
- `scripts/test-spa.js` — **PASSED**.
- Files changed in this correction: `public/app.js`, `scripts/audit-spa.js`,
  `AUDIT.md`.

## Home layout (2026-12-04): GTA + Panchayat boxes in one row

On Rajender's order, the Home page now places the GTA box and the Panchayat
Web Series box **together in one row** (`.grid.two`, equal width on desktop,
stacking on mobile), immediately **after the four account cards** and before
the "Naye uploads" section. The Panchayat box content is unchanged — only its
position/wrapping moved (its old inline `margin-top` now lives on the row
wrapper).

The public Home previously had **no GTA box** (GTA appeared only in the
Poora Dekho pipeline list), so a new `gtaBox()` was added in the same card
style, fed only by the `/api/data` payload: a video counts as GTA when its
title contains "gta" (case-insensitive, same rule as `seriesOf()`). It shows
the static pipeline line ("@masterngta GTA — roz 1 video, raat 8:33 PM IST"),
total GTA uploads, per-account counts, the latest upload (title + IST date
and 12-hour time), an honest empty state when none are tracked, and a button
to the existing Poora Dekho page (no new page built). Against the live
payload at build time it renders populated: 20 GTA-titled uploads
(yt_enjoy 16, yt_hindi 2, ig_enjoy 1, ig_hindi 1), latest "GTA 5 Part 2"
(3 Dec 2026).

Two audit checks were added (`scripts/audit-spa.js`, Home section): the GTA
box renders with pipeline + schedule + counts, and the GTA + Panchayat boxes
share one `grid two` row between the account cards and "Naye uploads".
Re-verification:

- `scripts/audit-spa.js` (live payload) — **102/102 checks passed,
  0 JS errors** (100 before + the 2 new checks).
- `scripts/audit-spa.js` with `WITH_SEED=1` — **112/112 checks passed,
  0 JS errors**.
- `scripts/test-spa.js` — **PASSED**.
- `node --check` clean on `public/app.js` and `scripts/audit-spa.js`.
- Files changed in this pass: `public/app.js`, `scripts/audit-spa.js`,
  `AUDIT.md`.

# Round 3 (2026-12-04) — real-time freshness fix + GTA page + parity top-up

Rajender's complaints: (1) "public wale me kuch changes nahi ho rahe real
life real time pe" — today's uploads were not reflecting; (2) make the
public site much better — every private-dashboard feature except the
Chatbot page, which stays completely absent (his standing order).

## 1) What was blocking real-time updates — and the fix

The freshness chain had four weak links, all confirmed against live data:

- **The 2-hour refresh window.** `/api/data` only collected when the newest
  snapshot was >2h old. On 2026-12-04 the last collection ran 05:01Z;
  Panchayat Part 1 (YouTube Enjoy, published 05:51Z) and Main Tenu Part 11
  (both channels, ~05:30Z) landed after it, so visits kept serving the
  05:01Z snapshot. **Fix:** the window is now **20 minutes**
  (`STALE_MS` in `api/data.js`). The 2-hour rule still applies to the
  private Space dashboard; it was Rajender's explicit complaint here that
  authorised the shorter window for the public site.
- **Sequential, unbounded collection.** The collector fetched the four
  accounts one after another with no timeout, so one slow source (the IG
  login-wall attempts) could eat the function's whole budget and risk a
  timeout that left stale data in place. **Fix:** all four accounts are
  collected in parallel and every fetch has a 12-second abort timeout.
  A full collection now takes ~2.5s (verified with
  `scripts/test-collect.js`: 29 videos, Panchayat Part 1 and Main Tenu
  Part 11 included). `vercel.json` also sets `maxDuration: 60` for both
  API functions.
- **An open page never re-fetched.** The SPA loaded `/api/data` once.
  **Fix:** the page quietly re-checks every 5 minutes while open (and when
  the tab becomes visible again), skipping the reload while the user is
  typing in a field. Stamps and the Settings page now state the real
  behaviour ("20 minute se purana ho to visit par khud refresh").
- **Instagram uploads only existed in the 3 Dec seed.** The collector can
  never read IG posts (login wall), so 4 Dec IG uploads were invisible.
  **Fix (recorded-data refresh, same mechanism as Round 2):** 8 Instagram
  posts of 4 Dec were verified first-hand through the linked Instagram
  account and appended to `lib/history-seed.json` — including Panchayat
  Part 1 on both IG accounts, Main Tenu Part 11 on both, Skibidi Ep.26/33
  and the OddBloxx story on both — with true UTC publish times, real
  likes/comments, views `null`. The seed also gained recorded IG follower
  counts (83 / 8, captured from the private dashboard 2026-12-04T05:59Z);
  `lib/seed.js` fills ONLY null account fields with them and marks the
  account `stale` with its `recordedAt`, so the cards honestly show
  "stale — last known" plus the recorded date. Live values always win.

**Panchayat count, verified honestly:** the public site counts a video as
Panchayat only when it is publicly real. At this pass, Part 1 is publicly
verifiable on 3 of 4 accounts — YouTube Enjoy (live RSS), IG Enjoy and IG
Hindi (connector-verified, in the seed). The Hindi Studio YouTube upload
was **not public yet** (absent from the channel RSS and channel pages;
the video id linked from the IG caption returns Not Found on oEmbed — it
is the claimed/replaced upload chain still settling). It was NOT invented
into the data: the moment it goes public, the RSS + 20-minute refresh put
it on the site automatically and the count becomes 4 with no manual step.
The private dashboard's "5" was also explained in passing: it counted both
Enjoy uploads (the claimed original and its replacement) plus the
not-yet-public Hindi one.

**Deliberately not done:** a YouTube channel-grid scrape to widen the
RSS 15-item window. The Shorts grid carries no publish dates at all (only
title + views), so grid-only videos could not be day-bucketed honestly,
and the videos-grid markup is brittle. RSS-15 + 20-minute refresh +
recorded-seed backfill is the robust honest chain; documented here as the
accepted residual gap (an unvisited stretch over ~a day on the
17-uploads/day Hindi channel can miss items until a seed refresh).

## 2) Feature parity added this round

- **Dedicated GTA page** (the private dashboard has one; the public GTA
  box previously detoured to Poora Dekho). Mirrors the Panchayat page:
  pipeline summary, per-account KPI tiles, latest upload, per-account
  tables (Part, title, IST upload time, views/likes/comments) with the
  honest IG views note, and an explicit note that the series has no fixed
  total. The Home GTA box button now opens it. Sidebar is 15 pages;
  bottom nav stays exactly 4 tabs; no Chatbot anywhere (asserted).
- **Smart Insights strip on Home** (the private Home has an insights
  strip): today's best upload, biggest recorded followers gain, nearest
  milestone, latest upload — all derived from the same payload.
- **Day-wise per-account tiles** now also show the recorded followers
  change vs the previous recorded day.
- **Design elevation:** sticky topbar (title + last-updated stay visible),
  table-row and KPI hover states, themed sidebar scrollbar, selection
  colour, bottom-nav active indicator. Mirror structure and labels
  unchanged.

**Still not portable (unchanged, by design):** the private dashboard's
combined totals / audience trend / platform totals (Rajender's
per-account-only rule for this dashboard), its plan-task board and chat
page (private work state; the Chatbot is banned outright), IG per-Reel
views and fresh IG profile counts (not public — recorded values are shown
labelled instead), YouTube per-video likes/comments (RSS does not publish
them), and IG thumbnails (internal blob paths in the private records).

## 3) Round-3 verification

- `scripts/test-store.js` — **PASSED** (assertions now derive the seed
  size from the seed file and cover the recorded-IG fill + stale marking).
- `scripts/test-spa.js` — **PASSED** (all pages incl. the new GTA page).
- `scripts/audit-spa.js` (live payload) — **112/112 checks, 0 JS errors**.
- `scripts/audit-spa.js` with `WITH_SEED=1` — **123/123 checks, 0 JS
  errors** (new: 15-page sidebar, GTA page section, GTA box click-through,
  Smart Insights).
- `scripts/test-collect.js` — full collection in ~2.5s, 29 videos.
- `node --check` clean on all touched files; secret scan clean before push.
- Files changed: `api/data.js`, `lib/collector.js`, `lib/seed.js`,
  `lib/history-seed.json`, `public/app.js`, `public/style.css`,
  `vercel.json`, `scripts/audit-spa.js`, `scripts/test-spa.js`,
  `scripts/test-store.js`, `README.md`, `AUDIT.md`.

**Post-deploy outcome (same day):** the Hindi Studio YouTube upload went
public at 2026-12-04T06:05:16Z while this pass was being verified, and the
fixed chain picked it up with no manual step — the live `/api/data` then
showed **Panchayat = exactly 4** (YouTube Enjoy 05:51:07Z, YouTube Hindi
06:05:16Z, IG Hindi 05:41:57Z, IG Enjoy 05:34:57Z), 22 uploads dated
2026-12-04 including Main Tenu Part 11 on all four accounts, IG followers
filled as recorded values (83 / 8, stale-labelled), and the final live
audit passed **114/114 checks, 0 JS errors**.

