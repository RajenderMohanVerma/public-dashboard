'use strict';
/* SPA smoke test: builds a realistic payload from the REAL collector, feeds
 * it to the page in jsdom, and renders every page checking for content. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { collect } = require('../lib/collector');

(async () => {
  const snap = await collect(null);
  const payload = {
    collectedAt: snap.collectedAt,
    accounts: snap.accounts,
    videos: snap.videos,
    communityPosts: snap.communityPosts || [],
    playlists: snap.playlists || [],
    history: [{ collectedAt: snap.collectedAt, accounts: {} }],
  };
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  window.fetch = async () => ({ json: async () => payload });
  window.eval(js);
  await new Promise((r) => setTimeout(r, 300));

  const view = () => window.document.querySelector('#view').innerHTML;
  const assert = (cond, msg) => { if (!cond) throw new Error('ASSERT: ' + msg); };

  let v = view();
  assert(v.includes('Enjoy Multi Games') && v.includes('Hindi Studio'), 'home shows both channel names');
  assert(v.includes('home-grid') && v.includes('data-goto="totals"'), 'home buttons-only with Total on top');
  assert(!v.includes('acct-head'), 'home has no information cards');
  assert(v.includes('data-goto="community"'), 'home small boxes include Community Posts');
  console.log('page home       OK (' + v.length + ' chars)');

  for (const p of ['totals', 'nextday', 'playlists-enjoy', 'playlists-hindi', 'acct-yt_enjoy', 'youtube', 'instagram', 'panchayat', 'gta', 'community', 'daywise', 'charts', 'hafta', 'goals', 'library', 'compare']) {
    window.location.hash = p;
    window.dispatchEvent(new window.Event('hashchange'));
    await new Promise((r) => setTimeout(r, 60));
    v = view();
    assert(v.length > 200, p + ' renders content');
    console.log('page ' + p.padEnd(10) + ' OK (' + v.length + ' chars)');
  }
  assert(view().includes('cmp') || view().includes('Metric'), 'compare renders table');
  console.log('\nSPA SMOKE TEST PASSED');
})().catch((e) => { console.error('SMOKE FAILED:', e); process.exit(1); });
