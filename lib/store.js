'use strict';
/*
 * PostgreSQL storage layer (Neon).
 *  - "snapshots" table: APPEND-ONLY history. Every collection run adds one
 *    row (collected_at, payload JSONB holding { accounts }) — this powers
 *    Day-wise / Hafta / follower-growth views. Never overwritten.
 *  - "videos" table: one row per upload (keyed by the store's composite
 *    video id, e.g. "youtube:<id>"), upserted on each run so view counts
 *    stay current while the full catalogue accumulates beyond the 15 items
 *    a YouTube RSS feed returns.
 * Exported functions and return shapes mirror the previous MongoDB store
 * exactly, so api/*.js and the frontend payload are unchanged.
 */
const { Pool } = require('pg');

let pool = null;
let tablesReady = null;

function getPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  if (!pool) {
    pool = new Pool({
      connectionString: url,
      ssl: { rejectUnauthorized: false }, // required by Neon
      max: 5,
    });
    pool.on('error', (e) => console.error('pg pool error:', e.message));
  }
  return pool;
}

/** Create tables on first use (idempotent). */
function ensureTables() {
  if (!tablesReady) {
    const p = getPool();
    tablesReady = (async () => {
      await p.query(`
        CREATE TABLE IF NOT EXISTS snapshots (
          id BIGSERIAL PRIMARY KEY,
          collected_at TIMESTAMPTZ NOT NULL,
          payload JSONB NOT NULL
        )`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS videos (
          video_id TEXT PRIMARY KEY,
          account TEXT,
          platform TEXT,
          video_ref TEXT,
          title TEXT,
          url TEXT,
          published_at TIMESTAMPTZ,
          views BIGINT,
          likes BIGINT,
          comments BIGINT,
          thumbnail TEXT,
          kind TEXT,
          first_seen_at TIMESTAMPTZ,
          last_seen_at TIMESTAMPTZ,
          updated_at TIMESTAMPTZ
        )`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS community_posts (
          post_id TEXT PRIMARY KEY,
          account TEXT,
          platform TEXT,
          topic TEXT,
          text TEXT,
          options JSONB,
          total_votes BIGINT,
          likes BIGINT,
          comments BIGINT,
          impressions BIGINT,
          impressions_recorded_at TIMESTAMPTZ,
          image TEXT,
          url TEXT,
          published_at TIMESTAMPTZ,
          published_text TEXT,
          first_seen_at TIMESTAMPTZ,
          last_seen_at TIMESTAMPTZ,
          updated_at TIMESTAMPTZ
        )`);
      await p.query('ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS impressions BIGINT');
      await p.query('ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS impressions_recorded_at TIMESTAMPTZ');
      await p.query(
        'CREATE INDEX IF NOT EXISTS snapshots_collected_at_idx ON snapshots (collected_at)'
      );
      await p.query(
        'CREATE INDEX IF NOT EXISTS community_posts_published_at_idx ON community_posts (published_at)'
      );
      await p.query(
        'CREATE INDEX IF NOT EXISTS videos_published_at_idx ON videos (published_at)'
      );
    })().catch((e) => {
      tablesReady = null;
      throw e;
    });
  }
  return tablesReady;
}

async function query(text, params) {
  await ensureTables();
  return getPool().query(text, params);
}

async function getLatestSnapshot() {
  const { rows } = await query(
    'SELECT collected_at, payload FROM snapshots ORDER BY collected_at DESC, id DESC LIMIT 1'
  );
  if (!rows.length) return null;
  return {
    collectedAt: rows[0].collected_at,
    accounts: (rows[0].payload && rows[0].payload.accounts) || {},
    playlists: (rows[0].payload && rows[0].payload.playlists) || [],
  };
}

/** Save one collection run: append snapshot + upsert its videos. */
async function saveSnapshot(snapshot) {
  const collectedAt = new Date(snapshot.collectedAt);
  await query('INSERT INTO snapshots (collected_at, payload) VALUES ($1, $2)', [
    collectedAt,
    JSON.stringify({ accounts: snapshot.accounts, playlists: snapshot.playlists || [] }),
  ]);
  if (Array.isArray(snapshot.videos) && snapshot.videos.length) {
    for (const v of snapshot.videos) {
      await query(
        `INSERT INTO videos (
           video_id, account, platform, video_ref, title, url, published_at,
           views, likes, comments, thumbnail, kind,
           first_seen_at, last_seen_at, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13,$13)
         ON CONFLICT (video_id) DO UPDATE SET
           account = EXCLUDED.account,
           platform = EXCLUDED.platform,
           video_ref = EXCLUDED.video_ref,
           title = EXCLUDED.title,
           url = EXCLUDED.url,
           published_at = EXCLUDED.published_at,
           views = EXCLUDED.views,
           likes = EXCLUDED.likes,
           comments = EXCLUDED.comments,
           thumbnail = EXCLUDED.thumbnail,
           kind = EXCLUDED.kind,
           last_seen_at = EXCLUDED.last_seen_at,
           updated_at = EXCLUDED.updated_at`,
        [
          v.id,
          v.accountKey,
          v.platform,
          v.videoId,
          v.title,
          v.link,
          v.publishedAt ? new Date(v.publishedAt) : null,
          v.views,
          v.likes,
          v.comments,
          v.thumbnail,
          v.kind,
          collectedAt,
        ]
      );
    }
  }
  if (Array.isArray(snapshot.communityPosts) && snapshot.communityPosts.length) {
    for (const post of snapshot.communityPosts) {
      await query(
        `INSERT INTO community_posts (
           post_id, account, platform, topic, text, options, total_votes,
           likes, comments, impressions, impressions_recorded_at,
           image, url, published_at, published_text,
           first_seen_at, last_seen_at, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$16,$16)
         ON CONFLICT (post_id) DO UPDATE SET
           account = EXCLUDED.account,
           platform = EXCLUDED.platform,
           topic = EXCLUDED.topic,
           text = EXCLUDED.text,
           options = EXCLUDED.options,
           total_votes = EXCLUDED.total_votes,
           likes = EXCLUDED.likes,
           comments = EXCLUDED.comments,
           impressions = COALESCE(EXCLUDED.impressions, community_posts.impressions),
           impressions_recorded_at = COALESCE(EXCLUDED.impressions_recorded_at, community_posts.impressions_recorded_at),
           image = EXCLUDED.image,
           url = EXCLUDED.url,
           published_at = COALESCE(community_posts.published_at, EXCLUDED.published_at),
           published_text = EXCLUDED.published_text,
           last_seen_at = EXCLUDED.last_seen_at,
           updated_at = EXCLUDED.updated_at`,
        [
          post.postId,
          post.accountKey,
          post.platform,
          post.topic,
          post.text,
          JSON.stringify(post.options || []),
          post.totalVotes,
          post.likes,
          post.comments,
          typeof post.impressions === 'number' ? post.impressions : null,
          post.impressionsRecordedAt ? new Date(post.impressionsRecordedAt) : null,
          post.image,
          post.link,
          post.publishedAt ? new Date(post.publishedAt) : null,
          post.publishedText,
          collectedAt,
        ]
      );
    }
  }
}

async function getCommunityPosts() {
  const { rows } = await query(
    `SELECT post_id, account, platform, topic, text, options,
            total_votes::float8 AS total_votes, likes::float8 AS likes,
            comments::float8 AS comments, impressions::float8 AS impressions,
            impressions_recorded_at, image, url, published_at,
            published_text, first_seen_at, last_seen_at
       FROM community_posts
      ORDER BY published_at DESC NULLS LAST, last_seen_at DESC
      LIMIT 2000`
  );
  return rows.map((post) => ({
    id: 'youtube-post:' + post.post_id,
    postId: post.post_id,
    accountKey: post.account,
    platform: post.platform,
    topic: post.topic,
    text: post.text,
    options: Array.isArray(post.options) ? post.options : [],
    totalVotes: typeof post.total_votes === 'number' ? post.total_votes : null,
    likes: typeof post.likes === 'number' ? post.likes : null,
    comments: typeof post.comments === 'number' ? post.comments : null,
    impressions: typeof post.impressions === 'number' ? post.impressions : null,
    impressionsRecordedAt: post.impressions_recorded_at ? new Date(post.impressions_recorded_at).toISOString() : null,
    image: post.image || null,
    link: post.url,
    publishedAt: post.published_at ? new Date(post.published_at).toISOString() : null,
    publishedText: post.published_text || null,
    firstSeenAt: post.first_seen_at ? new Date(post.first_seen_at).toISOString() : null,
    lastSeenAt: post.last_seen_at ? new Date(post.last_seen_at).toISOString() : null,
  }));
}

async function getVideos() {
  const { rows } = await query(
    `SELECT video_id, account, platform, video_ref, title, url, published_at,
            views::float8 AS views, likes::float8 AS likes,
            comments::float8 AS comments, thumbnail, kind
       FROM videos
      ORDER BY published_at DESC NULLS LAST
      LIMIT 2000`
  );
  return rows.map((v) => ({
    id: v.video_id,
    accountKey: v.account,
    platform: v.platform,
    videoId: v.video_ref,
    title: v.title,
    link: v.url,
    publishedAt: v.published_at ? new Date(v.published_at).toISOString() : null,
    views: typeof v.views === 'number' ? v.views : null,
    likes: typeof v.likes === 'number' ? v.likes : null,
    comments: typeof v.comments === 'number' ? v.comments : null,
    thumbnail: v.thumbnail || null,
    kind: v.kind || 'video',
  }));
}

/** Compact history for charts: one entry per snapshot, last 90 days. */
async function getHistory() {
  const since = new Date(Date.now() - 90 * 24 * 3600 * 1000);
  const { rows } = await query(
    `SELECT collected_at, payload FROM snapshots
      WHERE collected_at >= $1
      ORDER BY collected_at ASC, id ASC
      LIMIT 500`,
    [since]
  );
  return rows.map((s) => {
    const accounts = {};
    const stored = (s.payload && s.payload.accounts) || {};
    for (const [key, a] of Object.entries(stored)) {
      accounts[key] = {
        followers: typeof a.followers === 'number' ? a.followers : null,
        totalViews: typeof a.totalViews === 'number' ? a.totalViews : null,
        uploadsCount: typeof a.uploadsCount === 'number' ? a.uploadsCount : null,
      };
    }
    return { collectedAt: new Date(s.collected_at).toISOString(), accounts };
  });
}

/** Full payload for the frontend: latest snapshot + videos + history. */
async function getPayload() {
  const [latest, videos, history, communityPosts] = await Promise.all([
    getLatestSnapshot(),
    getVideos(),
    getHistory(),
    getCommunityPosts(),
  ]);
  if (!latest) return null;
  return {
    collectedAt: new Date(latest.collectedAt).toISOString(),
    accounts: latest.accounts || {},
    playlists: latest.playlists || [],
    videos,
    history,
    communityPosts,
  };
}

module.exports = { getLatestSnapshot, saveSnapshot, getVideos, getHistory, getCommunityPosts, getPayload };
