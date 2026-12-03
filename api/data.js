'use strict';
/*
 * GET /api/data
 * Returns the full dashboard payload. Refresh-on-visit: if the newest
 * snapshot is older than 2 hours (or none exists), a fresh collection runs
 * first and is awaited, so visitors always see data at most ~2h old.
 * (Vercel Hobby has no reliable cron for this project — hence this design.)
 */
const { collect } = require('../lib/collector');
const store = require('../lib/store');
const { mergeSeed } = require('../lib/seed');

const STALE_MS = 2 * 3600 * 1000;
let collecting = null; // de-dupe concurrent refreshes in the same instance

async function refreshIfStale() {
  const latest = await store.getLatestSnapshot();
  const age = latest ? Date.now() - new Date(latest.collectedAt).getTime() : Infinity;
  if (latest && age < STALE_MS) return;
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
    });
  }
};
