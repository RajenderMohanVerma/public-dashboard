'use strict';
/* Live collector test — hits the real public sources, prints what came back.
 * Usage: node scripts/test-collect.js */
const { collect } = require('../lib/collector');

(async () => {
  const snap = await collect(null);
  console.log('collectedAt:', snap.collectedAt);
  for (const [key, a] of Object.entries(snap.accounts)) {
    console.log(
      `\n== ${key} (${a.platform}) ok=${a.ok} stale=${!!a.stale}` +
        `\n   followers/subs=${a.followers} totalViews=${a.totalViews} uploadsCount=${a.uploadsCount}` +
        (a.error ? `\n   note: ${a.error}` : '') +
        (a.topUpload
          ? `\n   topUpload: "${a.topUpload.title}" views=${a.topUpload.views}`
          : '')
    );
  }
  console.log('\nvideos fetched:', snap.videos.length);
  console.log('playlists fetched:', (snap.playlists || []).length);
  for (const pl of snap.playlists || []) console.log(` - [${pl.accountKey}] "${pl.title}" count=${pl.videoCount} views=${pl.views} members=${(pl.videoIds || []).length}`);
  console.log('community posts fetched:', (snap.communityPosts || []).length);
  for (const post of snap.communityPosts || []) {
    console.log(` - [${post.accountKey}] ${post.publishedAt} likes=${post.likes} comments=${post.comments} votes=${post.totalVotes} "${post.topic}" options=${post.options.length}`);
  }
  for (const v of snap.videos.slice(0, 6)) {
    console.log(
      ` - [${v.accountKey}] ${v.publishedAt} views=${v.views} "${String(v.title).slice(0, 70)}"`
    );
  }
})().catch((e) => {
  console.error('COLLECT FAILED:', e);
  process.exit(1);
});
