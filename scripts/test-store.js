'use strict';
/* Structure test: stubs the mongodb driver with an in-memory fake, then
 * exercises lib/store.js (append history + video upserts + payload) and the
 * /api/data + /api/collect handlers (fresh-snapshot path, ADMIN_KEY gate).
 * No real MongoDB and no network collection are involved. */
const assert = require('assert');
const path = require('path');

// ---- in-memory fake driver ----
const collections = { snapshots: [], videos: new Map() };
class Cursor {
  constructor(docs) { this.docs = docs.slice(); }
  sort(spec) {
    const [k, dir] = Object.entries(spec)[0];
    this.docs.sort((a, b) => (new Date(a[k]) - new Date(b[k])) * dir);
    return this;
  }
  limit(n) { this.docs = this.docs.slice(0, n); return this; }
  project() { return this; }
  async next() { return this.docs[0] || null; }
  async toArray() { return this.docs; }
}
function matches(doc, filter) {
  return Object.entries(filter).every(([k, v]) => {
    if (v && v.$gte) return new Date(doc[k]) >= v.$gte;
    return doc[k] === v;
  });
}
const fakeDb = {
  collection(name) {
    if (name === 'snapshots') {
      return {
        find: (f) => new Cursor(collections.snapshots.filter((d) => matches(d, f || {}))),
        insertOne: async (doc) => { collections.snapshots.push(doc); return { insertedId: 1 }; },
      };
    }
    return {
      find: (f) => new Cursor([...collections.videos.values()].filter((d) => matches(d, f || {}))),
      bulkWrite: async (ops) => {
        for (const op of ops) {
          const id = op.updateOne.filter.id;
          const prev = collections.videos.get(id) || {};
          collections.videos.set(id, Object.assign({}, prev, op.updateOne.update.$set,
            prev.id ? {} : op.updateOne.update.$setOnInsert));
        }
        return { ok: 1 };
      },
    };
  },
};
class FakeMongoClient {
  async connect() { return this; }
  db() { return fakeDb; }
}
const mongoPath = require.resolve('mongodb', { paths: [path.join(__dirname, '..')] });
require.cache[mongoPath] = {
  id: mongoPath, filename: mongoPath, loaded: true,
  exports: { MongoClient: FakeMongoClient },
};

process.env.MONGODB_URI = 'mongodb://fake.invalid/test';

(async () => {
  const store = require('../lib/store');
  const snap1 = {
    collectedAt: new Date().toISOString(),
    accounts: { yt_enjoy: { followers: 100, totalViews: 5000, uploadsCount: null } },
    videos: [
      { id: 'youtube:aaa', accountKey: 'yt_enjoy', platform: 'youtube', videoId: 'aaa', title: 'T1', link: 'https://x', publishedAt: new Date().toISOString(), views: 10, likes: null, comments: null, thumbnail: '', kind: 'short' },
    ],
  };
  await store.saveSnapshot(snap1);
  // second run: appends history, upserts same video with new views
  const snap2 = JSON.parse(JSON.stringify(snap1));
  snap2.collectedAt = new Date(Date.now() + 1000).toISOString();
  snap2.videos[0].views = 42;
  await store.saveSnapshot(snap2);

  assert.strictEqual(collections.snapshots.length, 2, 'history must APPEND (2 snapshots)');
  assert.strictEqual(collections.videos.size, 1, 'video upsert must not duplicate');
  assert.strictEqual(collections.videos.get('youtube:aaa').views, 42, 'views must update');

  const payload = await store.getPayload();
  assert.strictEqual(payload.videos.length, 1);
  assert.strictEqual(payload.history.length, 2);
  assert.strictEqual(payload.accounts.yt_enjoy.followers, 100);
  console.log('store.js: append-history + video-upsert + payload  OK');

  // /api/data with a fresh snapshot -> no collection, returns payload
  const dataHandler = require('../api/data');
  let statusCode = null, body = null;
  const res = { status(c) { statusCode = c; return this; }, json(o) { body = o; return this; }, setHeader() {} };
  await dataHandler({}, res);
  assert.strictEqual(statusCode, 200);
  assert.strictEqual(body.videos.length, 1);
  console.log('api/data.js: fresh snapshot served, HTTP', statusCode, ' OK');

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
