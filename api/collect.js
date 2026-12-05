'use strict';
/*
 * GET/POST /api/collect — run a collection immediately and store it.
 * If ADMIN_KEY is set in the environment, callers must provide it via the
 * "x-admin-key" header or ?key= query param. If unset, the endpoint is open
 * (it only ever reads public data and appends one snapshot).
 */
const { collect } = require('../lib/collector');
const store = require('../lib/store');

module.exports = async (req, res) => {
  const adminKey = process.env.ADMIN_KEY;
  if (adminKey) {
    const provided = req.headers['x-admin-key'] || (req.query && req.query.key);
    if (provided !== adminKey) {
      res.status(401).json({ error: 'Missing or wrong admin key.' });
      return;
    }
  }
  try {
    const previous = await store.getLatestSnapshot().catch(() => null);
    const snapshot = await collect(previous);
    await store.saveSnapshot(snapshot);
    const summary = {};
    for (const [key, a] of Object.entries(snapshot.accounts)) {
      summary[key] = {
        ok: a.ok,
        stale: !!a.stale,
        followers: a.followers != null ? a.followers : null,
        totalViews: a.totalViews != null ? a.totalViews : null,
        error: a.error || null,
      };
    }
    res.status(200).json({
      collectedAt: snapshot.collectedAt,
      videosFetched: snapshot.videos.length,
      communityPostsFetched: (snapshot.communityPosts || []).length,
      accounts: summary,
    });
  } catch (e) {
    res.status(500).json({ error: 'Collection failed: ' + e.message });
  }
};
