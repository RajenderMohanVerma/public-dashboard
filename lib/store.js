'use strict';
/*
 * MongoDB storage layer.
 *  - "snapshots" collection: APPEND-ONLY history. Every collection run adds
 *    one document { collectedAt, accounts } — this powers Day-wise / Hafta /
 *    follower-growth views. Never overwritten.
 *  - "videos" collection: one document per upload (keyed by platform video
 *    id), upserted on each run so view counts stay current while the full
 *    catalogue accumulates beyond the 15 items a YouTube RSS feed returns.
 */
const { MongoClient } = require('mongodb');

const DB_NAME = 'public-dashboard';
let clientPromise = null;

function getClient() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  if (!clientPromise) {
    const client = new MongoClient(uri, { maxPoolSize: 5 });
    clientPromise = client.connect().catch((e) => {
      clientPromise = null;
      throw e;
    });
  }
  return clientPromise;
}

async function db() {
  const client = await getClient();
  return client.db(DB_NAME);
}

async function getLatestSnapshot() {
  const d = await db();
  const doc = await d
    .collection('snapshots')
    .find({})
    .sort({ collectedAt: -1 })
    .limit(1)
    .next();
  return doc || null;
}

/** Save one collection run: append snapshot + upsert its videos. */
async function saveSnapshot(snapshot) {
  const d = await db();
  await d.collection('snapshots').insertOne({
    collectedAt: new Date(snapshot.collectedAt),
    accounts: snapshot.accounts,
  });
  if (Array.isArray(snapshot.videos) && snapshot.videos.length) {
    const ops = snapshot.videos.map((v) => ({
      updateOne: {
        filter: { id: v.id },
        update: {
          $set: {
            accountKey: v.accountKey,
            platform: v.platform,
            videoId: v.videoId,
            title: v.title,
            link: v.link,
            publishedAt: v.publishedAt ? new Date(v.publishedAt) : null,
            views: v.views,
            likes: v.likes,
            comments: v.comments,
            thumbnail: v.thumbnail,
            kind: v.kind,
            lastSeenAt: new Date(snapshot.collectedAt),
          },
          $setOnInsert: { firstSeenAt: new Date(snapshot.collectedAt) },
        },
        upsert: true,
      },
    }));
    await d.collection('videos').bulkWrite(ops, { ordered: false });
  }
}

async function getVideos() {
  const d = await db();
  const docs = await d
    .collection('videos')
    .find({})
    .sort({ publishedAt: -1 })
    .limit(2000)
    .toArray();
  return docs.map((v) => ({
    id: v.id,
    accountKey: v.accountKey,
    platform: v.platform,
    videoId: v.videoId,
    title: v.title,
    link: v.link,
    publishedAt: v.publishedAt ? new Date(v.publishedAt).toISOString() : null,
    views: typeof v.views === 'number' ? v.views : null,
    likes: typeof v.likes === 'number' ? v.likes : null,
    comments: typeof v.comments === 'number' ? v.comments : null,
    thumbnail: v.thumbnail || null,
    kind: v.kind || 'video',
  }));
}

/** Compact history for charts: one entry per snapshot, last 90 days. */
async function getHistory() {
  const d = await db();
  const since = new Date(Date.now() - 90 * 24 * 3600 * 1000);
  const docs = await d
    .collection('snapshots')
    .find({ collectedAt: { $gte: since } })
    .sort({ collectedAt: 1 })
    .project({ collectedAt: 1, accounts: 1 })
    .limit(500)
    .toArray();
  return docs.map((s) => {
    const accounts = {};
    for (const [key, a] of Object.entries(s.accounts || {})) {
      accounts[key] = {
        followers: typeof a.followers === 'number' ? a.followers : null,
        totalViews: typeof a.totalViews === 'number' ? a.totalViews : null,
        uploadsCount: typeof a.uploadsCount === 'number' ? a.uploadsCount : null,
      };
    }
    return { collectedAt: new Date(s.collectedAt).toISOString(), accounts };
  });
}

/** Full payload for the frontend: latest snapshot + videos + history. */
async function getPayload() {
  const [latest, videos, history] = await Promise.all([
    getLatestSnapshot(),
    getVideos(),
    getHistory(),
  ]);
  if (!latest) return null;
  return {
    collectedAt: new Date(latest.collectedAt).toISOString(),
    accounts: latest.accounts || {},
    videos,
    history,
  };
}

module.exports = { getLatestSnapshot, saveSnapshot, getVideos, getHistory, getPayload };
