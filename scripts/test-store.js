'use strict';
/* Structure test: stubs the `pg` driver with an in-memory fake Pool, then
 * exercises lib/store.js (append history + video upserts + payload) and the
 * /api/data + /api/collect handlers (fresh-snapshot path, ADMIN_KEY gate).
 * No real PostgreSQL and no network collection are involved — this verifies
 * the store's logic/semantics only, not a live Neon connection. */
const assert = require('assert');
const path = require('path');

// ---- in-memory fake pg ----
const state = { snapshots: [], videos: new Map(), communityPosts: new Map() };

class FakePool {
  on() {}
  async query(text, params = []) {
    const sql = text.replace(/\s+/g, ' ').trim();
    if (/^(CREATE (TABLE|INDEX)|ALTER TABLE)/i.test(sql)) return { rows: [] };
    if (/^INSERT INTO snapshots/i.test(sql)) {
      state.snapshots.push({
        collected_at: new Date(params[0]),
        payload: JSON.parse(params[1]),
      });
      return { rows: [] };
    }
    if (/^INSERT INTO videos/i.test(sql)) {
      const [video_id, account, platform, video_ref, title, url, published_at,
        views, likes, comments, thumbnail, kind, ts] = params;
      const prev = state.videos.get(video_id);
      const row = {
        video_id, account, platform, video_ref, title, url,
        published_at: published_at ? new Date(published_at) : null,
        views, likes, comments, thumbnail, kind,
        first_seen_at: prev ? prev.first_seen_at : ts, // ON CONFLICT keeps it
        last_seen_at: ts,
        updated_at: ts,
      };
      state.videos.set(video_id, row);
      return { rows: [] };
    }
    if (/^INSERT INTO community_posts/i.test(sql)) {
      const [post_id, account, platform, topic, text, options, total_votes,
        likes, comments, impressions, impressions_recorded_at,
        image, url, published_at, published_text, ts] = params;
      const prev = state.communityPosts.get(post_id);
      state.communityPosts.set(post_id, {
        post_id, account, platform, topic, text,
        options: JSON.parse(options), total_votes, likes, comments,
        impressions: impressions == null && prev ? prev.impressions : impressions,
        impressions_recorded_at: impressions_recorded_at || (prev && prev.impressions_recorded_at) || null,
        image, url,
        published_at: prev && prev.published_at ? prev.published_at : (published_at ? new Date(published_at) : null),
        published_text,
        first_seen_at: prev ? prev.first_seen_at : ts,
        last_seen_at: ts,
        updated_at: ts,
      });
      return { rows: [] };
    }
    if (/^SELECT .* FROM community_posts/i.test(sql)) {
      const rows = [...state.communityPosts.values()].sort((a, b) => new Date(b.published_at || 0) - new Date(a.published_at || 0));
      return { rows };
    }
    if (/^SELECT .* FROM snapshots/i.test(sql) && /ORDER BY collected_at DESC/i.test(sql)) {
      const sorted = state.snapshots.slice()
        .sort((a, b) => new Date(b.collected_at) - new Date(a.collected_at));
      return { rows: sorted.slice(0, 1) };
    }
    if (/^SELECT .* FROM snapshots/i.test(sql) && /WHERE collected_at >=/i.test(sql)) {
      const since = new Date(params[0]);
      const rows = state.snapshots
        .filter((s) => new Date(s.collected_at) >= since)
        .sort((a, b) => new Date(a.collected_at) - new Date(b.collected_at))
        .slice(0, 500);
      return { rows };
    }
    if (/^SELECT .* FROM videos/i.test(sql)) {
      const rows = [...state.videos.values()].sort((a, b) => {
        if (!a.published_at && !b.published_at) return 0;
        if (!a.published_at) return 1; // NULLS LAST
        if (!b.published_at) return -1;
        return new Date(b.published_at) - new Date(a.published_at);
      }).slice(0, 2000);
      return { rows };
    }
    throw new Error('FakePool: unhandled SQL: ' + sql.slice(0, 80));
  }
}

const pgPath = require.resolve('pg', { paths: [path.join(__dirname, '..')] });
require.cache[pgPath] = {
  id: pgPath, filename: pgPath, loaded: true,
  exports: { Pool: FakePool },
};

process.env.DATABASE_URL = 'postgres://fake.invalid/test';

(async () => {
  const store = require('../lib/store');
  const snap1 = {
    collectedAt: new Date().toISOString(),
    accounts: {
      yt_enjoy: { followers: 100, totalViews: 5000, uploadsCount: null, communityPostsCount: 1 },
      ig_enjoy: { followers: null, totalViews: null, uploadsCount: null },
      ig_hindi: { followers: null, totalViews: null, uploadsCount: null },
    },
    videos: [
      { id: 'youtube:aaa', accountKey: 'yt_enjoy', platform: 'youtube', videoId: 'aaa', title: 'T1', link: 'https://x', publishedAt: new Date().toISOString(), views: 10, likes: null, comments: null, thumbnail: '', kind: 'short' },
    ],
    playlists: [
      { playlistId: 'PLtest123', accountKey: 'yt_enjoy', title: 'Test Playlist', videoCount: 3, views: 10, likes: null, pending: null, scheduled: null, videoIds: ['aaa'], shortIds: ['aaa'], link: 'https://www.youtube.com/playlist?list=PLtest123' },
    ],
    communityPosts: [
      { postId: 'post1', accountKey: 'yt_enjoy', platform: 'youtube', topic: 'Banana Poll', text: 'Banana?', options: [{ text: 'Peela Banana', image: null, votes: null, votePercentage: 50 }], totalVotes: 20, likes: 12, comments: 3, impressions: 345, impressionsRecordedAt: new Date().toISOString(), image: null, link: 'https://www.youtube.com/post/post1', publishedAt: new Date().toISOString(), publishedText: '1 hour ago' },
    ],
  };
  await store.saveSnapshot(snap1);
  // second run: appends history, upserts same video with new views
  const snap2 = JSON.parse(JSON.stringify(snap1));
  snap2.collectedAt = new Date(Date.now() + 1000).toISOString();
  snap2.videos[0].views = 42;
  snap2.communityPosts[0].likes = 15;
  snap2.communityPosts[0].comments = 4;
  await store.saveSnapshot(snap2);

  assert.strictEqual(state.snapshots.length, 2, 'history must APPEND (2 snapshots)');
  assert.strictEqual(state.videos.size, 1, 'video upsert must not duplicate');
  assert.strictEqual(state.videos.get('youtube:aaa').views, 42, 'views must update');
  assert.strictEqual(state.communityPosts.size, 1, 'community post upsert must not duplicate');
  assert.strictEqual(state.communityPosts.get('post1').likes, 15, 'community likes must update');
  assert.strictEqual(state.communityPosts.get('post1').comments, 4, 'community comments must update');

  const payload = await store.getPayload();
  assert.strictEqual(payload.videos.length, 1);
  assert.strictEqual(payload.videos[0].id, 'youtube:aaa');
  assert.strictEqual(payload.videos[0].views, 42);
  assert.strictEqual(payload.videos[0].accountKey, 'yt_enjoy');
  assert.strictEqual(payload.videos[0].link, 'https://x');
  assert.strictEqual(payload.history.length, 2);
  assert.strictEqual(payload.accounts.yt_enjoy.followers, 100);
  assert.strictEqual(payload.communityPosts.length, 1);
  assert.strictEqual(payload.playlists.length, 1);
  assert.strictEqual(payload.playlists[0].title, 'Test Playlist');
  assert.strictEqual(payload.communityPosts[0].topic, 'Banana Poll');
  assert.strictEqual(payload.communityPosts[0].likes, 15);
  assert.strictEqual(payload.communityPosts[0].comments, 4);
  assert.strictEqual(payload.communityPosts[0].impressions, 345);
  console.log('store.js (pg): append-history + video-upsert + payload  OK');

  // /api/data with a fresh snapshot -> no collection, returns payload.
  // The handler merges lib/history-seed.json (recorded videos; 313 at the
  // Round-2 capture, 321 after the 2026-12-04 refresh); the stub DB video
  // must survive with its own fresher values (DB wins). The expected total
  // is derived from the seed file itself so seed refreshes don't break it.
  const seedFile = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'history-seed.json'), 'utf8'));
  const dataHandler = require('../api/data');
  let statusCode = null, body = null;
  const res = { status(c) { statusCode = c; return this; }, json(o) { body = o; return this; }, setHeader() {} };
  await dataHandler({}, res);
  assert.strictEqual(statusCode, 200);
  assert.strictEqual(body.videos.length, 1 + seedFile.videos.length, 'merged payload = 1 DB video + all seed videos');
  const stub = body.videos.find((v) => v.id === 'youtube:aaa');
  assert.ok(stub && stub.views === 42, 'DB row wins over seed');
  assert.ok(body.history.length >= 11, 'seed history days merged in');
  // Recorded IG stats fill only null fields and arrive marked stale.
  assert.strictEqual(body.accounts.ig_enjoy.followers, seedFile.accounts.ig_enjoy.followers, 'recorded IG followers filled from seed');
  assert.strictEqual(body.accounts.ig_enjoy.stale, true, 'recorded IG followers marked stale');
  assert.ok(body.accounts.ig_enjoy.recordedAt, 'recorded IG followers carry their capture time');
  assert.strictEqual(body.accounts.yt_enjoy.followers, 100, 'live DB followers never overwritten by seed');
  console.log('api/data.js: fresh snapshot + seed merge served, HTTP', statusCode, ' OK');

  // /api/collect ADMIN_KEY gate
  process.env.ADMIN_KEY = 'test-key';
  delete require.cache[require.resolve('../api/collect')];
  const collectHandler = require('../api/collect');
  statusCode = null; body = null;
  await collectHandler({ headers: {}, query: {} }, res);
  assert.strictEqual(statusCode, 401);
  console.log('api/collect.js: ADMIN_KEY gate returns 401 without key  OK');

  console.log('\nALL STRUCTURE TESTS PASSED');
})().catch((e) => { console.error('TEST FAILED:', e); process.exit(1); });
