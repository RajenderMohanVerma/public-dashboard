'use strict';
/*
 * History seed merge.
 *
 * The public Neon DB only started collecting on 2026-12-03, so Day-wise /
 * Hafta Report / streak / milestone views had no past-week history, while
 * Rajender's private Muse Accounts Dashboard holds REAL recorded data
 * going back to 2026-11-23 (313 uploads with publish dates + metrics, and
 * per-day per-account aggregates). That recorded history is baked into
 * lib/history-seed.json (public video data only — no credentials).
 *
 * Merge rules (live DB always wins):
 *  - videos: a seed video is added only when its id is NOT already in the
 *    DB payload. DB rows keep their fresher metrics untouched.
 *  - history: a seed day entry is added only when the DB history has NO
 *    entry on that IST day. Merged history stays ascending by collectedAt.
 *  - accounts (added 2026-12-04): Instagram profile counts are never
 *    publicly readable (login wall), so the collector always stores null
 *    for IG followers. The seed carries the private dashboard's last
 *    RECORDED IG follower counts (with their capture time); they fill
 *    ONLY null fields and mark the account stale, so the UI honestly
 *    shows them as "stale — last known", never as live data.
 * The payload shape returned to the frontend is unchanged (one optional
 * field, recordedAt, may appear on a filled account).
 */
const fs = require('fs');
const path = require('path');

let seedCache = null;
function loadSeed() {
  if (seedCache) return seedCache;
  try {
    seedCache = JSON.parse(fs.readFileSync(path.join(__dirname, 'history-seed.json'), 'utf8'));
  } catch (e) {
    seedCache = { videos: [], history: [] };
  }
  return seedCache;
}

const TZ = 'Asia/Kolkata';
function istDayKey(iso) {
  if (!iso) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(iso));
}

function mergeSeed(payload) {
  if (!payload) return payload;
  const seed = loadSeed();
  const out = Object.assign({}, payload);

  // videos — DB wins by id
  const dbVideos = Array.isArray(payload.videos) ? payload.videos : [];
  const seen = new Set(dbVideos.map((v) => v.id));
  const extra = (seed.videos || []).filter((v) => v && v.id && !seen.has(v.id));
  if (extra.length) {
    out.videos = dbVideos.concat(extra).sort((a, b) => {
      const ta = a.publishedAt ? new Date(a.publishedAt).getTime() : -Infinity;
      const tb = b.publishedAt ? new Date(b.publishedAt).getTime() : -Infinity;
      return tb - ta;
    });
  }

  // history — DB wins by IST day
  const dbHistory = Array.isArray(payload.history) ? payload.history : [];
  const dbDays = new Set(dbHistory.map((h) => istDayKey(h.collectedAt)).filter(Boolean));
  const extraDays = (seed.history || []).filter((h) => h && !dbDays.has(istDayKey(h.collectedAt)));
  if (extraDays.length) {
    out.history = dbHistory.concat(extraDays)
      .sort((a, b) => new Date(a.collectedAt) - new Date(b.collectedAt));
  }

  // accounts — recorded stats fill ONLY null fields (live always wins)
  if (seed.accounts && payload.accounts) {
    const filled = {};
    let changed = false;
    for (const [key, a] of Object.entries(payload.accounts)) {
      const rec = seed.accounts[key];
      if (a && rec && a.followers == null && typeof rec.followers === 'number') {
        filled[key] = Object.assign({}, a, {
          followers: rec.followers,
          stale: true,
          recordedAt: rec.recordedAt || null,
        });
        changed = true;
      } else {
        filled[key] = a;
      }
    }
    if (changed) out.accounts = filled;
  }
  // nextDayPlan — user-confirmed scheduled uploads for tomorrow, maintained
  // in the seed by Muse when the user schedules something. Empty = no plan.
  out.nextDayPlan = Array.isArray(seed.nextDayPlan) ? seed.nextDayPlan : [];
  return out;
}

module.exports = { mergeSeed, loadSeed };
