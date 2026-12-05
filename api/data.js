'use strict';
/*
 * GET /api/data
 * Returns the full dashboard payload. Refresh-on-visit: if the newest
 * snapshot is older than 20 minutes (or none exists), a fresh collection
 * runs first and is awaited, so a visit always reflects uploads made up
 * to ~20 minutes ago. (Vercel Hobby has no reliable cron for this
 * project — hence this design. The window was 2 hours until 2026-12-04,
 * when Rajender reported that real-time changes were not reflecting;
 * collection is parallel + timeout-bounded, so the shorter window is
 * safe. The 2-hour rule still applies to his private Space dashboard.)
 */
const { collect } = require('../lib/collector');
const store = require('../lib/store');
const { mergeSeed } = require('../lib/seed');

const STALE_MS = 20 * 60 * 1000;
let collecting = null; // de-dupe concurrent refreshes in the same instance

async function refreshIfStale() {
  const latest = await store.getLatestSnapshot();
  const age = latest ? Date.now() - new Date(latest.collectedAt).getTime() : Infinity;
  const communityNotCollectedYet = latest && latest.accounts && latest.accounts.yt_enjoy &&
    latest.accounts.yt_enjoy.communityPostsCount == null;
  const playlistsNotCollectedYet = latest && !(latest.playlists && latest.playlists.length);
  if (latest && age < STALE_MS && !communityNotCollectedYet && !playlistsNotCollectedYet) return;
  if (!collecting) {
    collecting = (async () => {
      const snapshot = await collect(latest);
      await store.saveSnapshot(snapshot);
    })().finally(() => {
      collecting = null;
    });
  }
  await collecting;
}

module.exports = async (req, res) => {
  try {
    await refreshIfStale();
    const raw = await store.getPayload();
    if (!raw) {
      res.status(503).json({
        error: 'No data collected yet. Try again in a moment.',
        collectedAt: null,
        accounts: {},
        videos: [],
        history: [],
        communityPosts: [],
        playlists: [],
      });
      return;
    }
    // Fill past-week history (videos + day snapshots) from the recorded
    // seed — live DB rows always win; the seed only fills gaps.
    const payload = mergeSeed(raw);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(payload);
  } catch (e) {
    res.status(500).json({
      error: 'Data service unavailable: ' + e.message,
      collectedAt: null,
      accounts: {},
      videos: [],
      history: [],
      communityPosts: [],
    });
  }
};
