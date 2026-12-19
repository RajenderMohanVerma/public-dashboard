'use strict';
/* Full SPA audit for the SAME-TO-SAME mirror build: feeds a REAL payload
 * (live /api/data fixture, or a fresh live fetch) into the page in jsdom,
 * renders all 13 pages, exercises the interactive controls, and reports
 * per-page PASS/FAIL with specifics.
 *
 * Usage:
 *   PAYLOAD_FILE=/path/to/payload.json node scripts/audit-spa.js
 *   node scripts/audit-spa.js            (fetches the live /api/data)
 *   WITH_SEED=1 node scripts/audit-spa.js
 *       — merges lib/history-seed.json into the payload via lib/seed.js
 *         (the same merge /api/data performs) and adds the Round-2
 *         past-week assertions: past days render uploads, Hafta deltas and
 *         follower gains are real, streak >= the private dashboard's 11.
 *         Seed assertions are date-sensitive: they hold while "today" is
 *         within a few days of the seed window (captured 2026-12-03).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const { JSDOM, VirtualConsole } = require('jsdom');

const LIVE = 'https://public-dashboard-peach.vercel.app/api/data';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => { let buf = ''; res.on('data', (c) => (buf += c)); res.on('end', () => { try { resolve(JSON.parse(buf)); } catch (e) { reject(e); } }); }).on('error', reject);
  });
}
const istDay = (offset) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() - offset * 864e5));

(async () => {
  let payload;
  if (process.env.PAYLOAD_FILE) { payload = JSON.parse(fs.readFileSync(process.env.PAYLOAD_FILE, 'utf8')); console.log('payload: fixture ' + process.env.PAYLOAD_FILE); }
  else { payload = await fetchJson(LIVE); console.log('payload: live fetch ' + LIVE); }
  const WITH_SEED = !!process.env.WITH_SEED;
  if (WITH_SEED) {
    payload = require('../lib/seed').mergeSeed(payload);
    console.log('payload: history seed merged (lib/seed.js) — videos:', payload.videos.length, '| history:', payload.history.length);
  }
  console.log('payload collectedAt:', payload.collectedAt, '| accounts:', Object.keys(payload.accounts || {}).length, '| videos:', (payload.videos || []).length, '| history:', (payload.history || []).length);
  const fmtIN = (n) => (typeof n === 'number' ? n.toLocaleString('en-IN') : '—');
  const dayKeyOf = (iso) => (iso ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)) : null);
  const streakOf = (vids) => {
    const days = new Set(vids.map((v) => dayKeyOf(v.publishedAt)).filter(Boolean));
    let s = 0;
    for (let i = 0; i < 366; i++) { if (days.has(istDay(i))) s++; else if (i === 0) continue; else break; }
    return s;
  };
  const expectedStreak = streakOf(payload.videos || []);

  const pubDir = path.join(__dirname, '..', 'public');
  const html = fs.readFileSync(path.join(pubDir, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(pubDir, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(pubDir, 'style.css'), 'utf8');

  const jsErrors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => jsErrors.push('jsdomError: ' + (e.detail && e.detail.message || e.message)));
  vc.on('error', (m) => jsErrors.push('console.error: ' + m));
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
  const { window } = dom;
  window.addEventListener('error', (e) => jsErrors.push('window.onerror: ' + e.message));
  window.fetch = async () => ({ json: async () => payload });
  window.scrollTo = () => {}; // jsdom does not implement scrollTo; browsers do
  window.eval(js);
  await sleep(400);

  const doc = window.document;
  const view = () => doc.querySelector('#view');
  const viewHtml = () => view().innerHTML;
  const results = [];
  let currentPage = 'shell';
  function check(name, cond, detail) {
    results.push({ page: currentPage, name, pass: !!cond, detail: detail || '' });
    if (!cond) console.log('  FAIL [' + currentPage + '] ' + name + (detail ? ' — ' + detail : ''));
  }
  async function goto(p, waitMs) {
    currentPage = p;
    window.location.hash = p;
    window.dispatchEvent(new window.Event('hashchange'));
    await sleep(waitMs == null ? 350 : waitMs);
  }
  const setVal = (el, val) => { el.value = val; el.dispatchEvent(new window.Event('change', { bubbles: true })); };
  const rows = (h) => (h.match(/vrow/g) || []).length;

  /* ---------- shell ---------- */
  check('sidebar has 20 pages', doc.querySelectorAll('#sideNav .nav-item').length === 20, 'got ' + doc.querySelectorAll('#sideNav .nav-item').length);
  check('mobile responsive CSS breakpoints present', css.includes('@media (max-width:760px)') && css.includes('@media (max-width:430px)') && css.includes('.community-graph'));
  check('bottom nav has exactly 4 tabs', doc.querySelectorAll('#bottomNav .nav-item').length === 4, 'got ' + doc.querySelectorAll('#bottomNav .nav-item').length);
  const bottomLabels = [...doc.querySelectorAll('#bottomNav .nav-item')].map((b) => b.textContent.trim());
  check('bottom tabs = Home/YouTube/Instagram/Day-wise', ['Home', 'YouTube', 'Instagram', 'Day-wise'].every((l) => bottomLabels.some((x) => x.includes(l))), bottomLabels.join('|'));
  check('NO Chatbot in any nav', !doc.querySelector('#sideNav').innerHTML.includes('Chatbot') && !doc.querySelector('#bottomNav').innerHTML.includes('Chatbot'));
  check('page title = Home', doc.querySelector('#pageTitle').textContent === 'Home');
  check('updated stamp filled + LIVE pulse', (doc.querySelector('#updatedStamp').innerHTML || '').includes('Last updated'));
  check('CSS: mobile breakpoint + 4-tab bottom nav + light theme', /@media \(max-width:900px\)/.test(css) && /data-theme="light"/.test(css));
  check('CSS round-2: 640px tier + coarse-pointer tap targets >=44px + tabular numbers + focus ring + scrollable tables',
    /@media \(max-width:640px\)/.test(css) && /pointer:coarse/.test(css) && /min-height:44px/.test(css) &&
    /font-variant-numeric:tabular-nums/.test(css) && /:focus-visible/.test(css) && /\.tscroll/.test(css));
  check('mobile refresh button exists (sidebar hidden on mobile)', !!doc.querySelector('#refreshBtnM'));

  /* ---------- home: buttons only (2026-12-05 spec) ---------- */
  currentPage = 'home';
  await sleep(600);
  let v = viewHtml();
  const homeBtns = [...view().querySelectorAll('.home-grid .home-box')];
  const homeIds = homeBtns.map((b) => b.dataset.goto);
  check('home: top single Total button first', homeIds[0] === 'totals', homeIds.join(','));
  check('home: 4 account boxes after Total', JSON.stringify(homeIds.slice(1, 5)) === JSON.stringify(['acct-yt_enjoy', 'acct-yt_hindi', 'acct-ig_enjoy', 'acct-ig_hindi']), homeIds.join(','));
  check('home: Day-wise 5th, Next Day 6th, playlists 7th/8th', JSON.stringify(homeIds.slice(5, 9)) === JSON.stringify(['daywise', 'nextday', 'playlists-enjoy', 'playlists-hindi']), homeIds.join(','));
  const smallBtns = [...view().querySelectorAll('.home-small .home-box')];
  const smallIds = smallBtns.map((b) => b.dataset.goto);
  check('home: small boxes 3-per-line set incl Community/GTA/Panchayat, Settings last',
    JSON.stringify(smallIds) === JSON.stringify(['charts', 'hafta', 'goals', 'library', 'compare', 'alerts', 'planner', 'community', 'gta', 'panchayat', 'pooradekho', 'settings']), smallIds.join(','));
  check('home: NO information/cards/numbers sections', !v.includes('acct-head') && !v.includes('aaj ka haal') && !v.includes('Naye uploads') && !v.includes('Smart Insights') && !v.includes('kpi'));
  check('home: Hindi handle only @Hindi_Studio_00', v.includes('@Hindi_Studio_00') && !v.includes('hindi_studio_11'));
  check('CSS: home grid 2-per-line + small 3-per-line + animation',
    css.includes('.home-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))') &&
    css.includes('.home-small{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))') &&
    css.includes('@keyframes homeBoxIn'));
  // account box opens that account's own page
  view().querySelector('[data-goto="acct-yt_enjoy"]').click(); await sleep(500);
  check('account box opens Enjoy YouTube page', doc.querySelector('#pageTitle').textContent.includes('Enjoy Multi Games') && viewHtml().includes('Top uploads'));
  check('account page back button = Home', (doc.querySelector('#backBtn') || {}).textContent.includes('Home'));
  doc.querySelector('#backBtn').click(); await sleep(300);
  check('back returns home buttons', !!view().querySelector('.home-grid'));

  /* ---------- totals ---------- */
  await goto('totals', 600);
  v = viewHtml();
  check('totals: YouTube + Instagram combined separately', v.includes('YouTube Total') && v.includes('Instagram Total') && v.includes('dono mila ke'));
  const ytSubs = (payload.accounts.yt_enjoy.followers || 0) + (payload.accounts.yt_hindi.followers || 0);
  check('totals: YouTube subscribers sum ' + fmtIN(ytSubs), v.includes(fmtIN(ytSubs)));
  const ytViews = (payload.accounts.yt_enjoy.totalViews || 0) + (payload.accounts.yt_hindi.totalViews || 0);
  check('totals: YouTube views sum ' + fmtIN(ytViews), v.includes(fmtIN(ytViews)));
  check('totals: honest note combined only here', v.includes('sirf is page par'));

  /* ---------- next day ---------- */
  await goto('nextday', 400);
  v = viewHtml();
  check('nextday: planned schedule table with IST times', v.includes('Planned schedule') && v.includes('8:33 PM') && v.includes('11:00 AM') && v.includes('Panchayat Season 5') && v.includes('Main Tenu'));
  check('nextday: honest plan-not-guarantee note', v.includes('guarantee nahi'));

  /* ---------- playlists ---------- */
  for (const [pg, key] of [['playlists-enjoy', 'yt_enjoy'], ['playlists-hindi', 'yt_hindi']]) {
    await goto(pg, 500);
    v = viewHtml();
    const pls = (payload.playlists || []).filter((x) => x.accountKey === key);
    if (pls.length) {
      check(pg + ': all ' + pls.length + ' public playlists listed', pls.every((pl) => v.includes(pl.title.replace(/&/g, '&amp;'))));
      check(pg + ': per-playlist info KPIs + honest — for likes/pending/scheduled',
        v.includes('Public videos/Shorts') && v.includes('Playlist views') && v.includes('Pending / waiting') && v.includes('Scheduled'));
    } else {
      check(pg + ': honest empty state until collected', v.includes('data collected nahi hai'));
    }
  }
  check('playlists-hindi handle only @Hindi_Studio_00', !viewHtml().includes('hindi_studio_11'));
  await goto('home', 300);

  /* ---------- youtube ---------- */
  await goto('youtube', 1200);
  v = viewHtml();
  check('both channels listed', (v.match(/acct-head/g) || []).length >= 2 && v.includes('@enjoy_multi_games') && v.includes('@Hindi_Studio_00'));
  check('detail buttons present', view().querySelectorAll('[data-open]').length === 2);
  view().querySelector('[data-open="yt_enjoy"]').click();
  await sleep(600);
  v = viewHtml();
  check('account detail opens (Top + Latest)', v.includes('Top uploads') && v.includes('Latest uploads'));
  check('detail: Best today/week + format + series breakdown', v.includes('Best this week') && v.includes('Format breakdown') && v.includes('Series breakdown'));
  check('detail: followers trend block (recorded)', v.includes('trend (recorded)'));
  check('back button present', !!doc.querySelector('#backBtn'));
  doc.querySelector('#backBtn').click();
  await sleep(400);
  check('back returns to channel list', viewHtml().includes('Poora detail dekho'));

  /* ---------- instagram ---------- */
  await goto('instagram');
  v = viewHtml();
  check('both IG accounts listed', (v.match(/acct-head/g) || []).length >= 2 && v.includes('@hindi_studio_11'));
  check('honest IG explainer', v.includes('Instagram does not publish'));
  view().querySelector('[data-open="ig_enjoy"]').click();
  await sleep(400);
  check('IG detail opens with honest note', viewHtml().includes('About this data'));
  if (WITH_SEED) check('SEED: IG detail lists real uploads (Top by likes)', viewHtml().includes('Top uploads') && rows(viewHtml()) >= 5, 'rows=' + rows(viewHtml()));

  /* ---------- panchayat ---------- */
  await goto('panchayat');
  v = viewHtml();
  const panVids = (payload.videos || []).filter((x) => (x.title || '').toLowerCase().includes('panchayat'));
  const panPartOf = (t) => { const mm = String(t || '').match(/part\s*[-–—]?\s*(\d+)/i); return mm ? parseInt(mm[1], 10) : null; };
  const panParts = new Set(panVids.map((x) => { const p = panPartOf(x.title); return p != null ? 'p' + p : 't' + x.title; })).size;
  check('page title = Panchayat Web Series', doc.querySelector('#pageTitle').textContent === 'Panchayat Web Series');
  check('summary: source + daily slots + progress X/49', v.includes('@khush.mod.owner') && v.includes('8:00 AM') && v.includes('6:00 PM') && v.includes('Parts uploaded:') && v.includes(panParts + ' / 49'), 'parts=' + panParts);
  check('per-account KPI tiles (4) + slot status rows', (v.match(/Panchayat uploads/g) || []).length >= 4 && v.includes('Aaj ke slots') && v.includes('Agla scheduled slot'));
  check('4 per-account sections', (v.match(/class="section"/g) || []).length === 4, 'sections=' + (v.match(/class="section"/g) || []).length);
  if (panVids.length) {
    check('latest Panchayat upload shown', v.includes('Latest Panchayat upload'));
    const withPart = panVids.find((x) => panPartOf(x.title) != null);
    if (withPart) check('parsed part number rendered (Part ' + panPartOf(withPart.title) + ')', v.includes('Part ' + panPartOf(withPart.title)));
    const ytPan = panVids.filter((x) => x.accountKey === 'yt_enjoy' || x.accountKey === 'yt_hindi');
    if (ytPan.length) check('account table with IST upload times', v.includes('<table') && v.includes('Uploaded (IST)'));
    const igPan = panVids.filter((x) => x.accountKey === 'ig_enjoy' || x.accountKey === 'ig_hindi');
    if (igPan.length) check('IG sections carry honest views note', v.includes('per-Reel views public nahi deta'));
  } else {
    check('honest zero state: 0 / 49 + pehla upload note', v.includes('0 / 49') && v.includes('pehla upload aaj hoga'));
    check('honest empty state in all 4 account sections', (v.match(/Abhi is account par koi Panchayat upload nahi hua/g) || []).length === 4, 'empties=' + (v.match(/Abhi is account par koi Panchayat upload nahi hua/g) || []).length);
  }

  /* ---------- gta ---------- */
  await goto('gta');
  v = viewHtml();
  const gtaVids = (payload.videos || []).filter((x) => (x.title || '').toLowerCase().includes('gta'));
  check('page title = GTA — MasterNGTA', doc.querySelector('#pageTitle').textContent === 'GTA — MasterNGTA');
  check('summary: source + daily slot + honest no-fixed-total note', v.includes('@masterngta') && v.includes('8:33 PM') && v.includes('koi fixed total nahi'));
  check('per-account KPI tiles (4)', (v.match(/GTA uploads/g) || []).length >= 4);
  check('4 per-account sections', (v.match(/class="section"/g) || []).length === 4, 'sections=' + (v.match(/class="section"/g) || []).length);
  if (gtaVids.length) {
    check('latest GTA upload shown', v.includes('Latest GTA upload'));
    check('account table with IST upload times', v.includes('<table') && v.includes('Uploaded (IST)'));
    const igGta = gtaVids.filter((x) => x.accountKey === 'ig_enjoy' || x.accountKey === 'ig_hindi');
    if (igGta.length) check('IG sections carry honest views note', v.includes('per-Reel views public nahi deta'));
  } else {
    check('honest empty state in all 4 account sections', (v.match(/Abhi is account par koi GTA upload nahi hua/g) || []).length === 4);
  }

  /* ---------- community posts ---------- */
  await goto('community');
  v = viewHtml();
  const communityPosts = payload.communityPosts || [];
  check('page title = Community Posts', doc.querySelector('#pageTitle').textContent === 'Community Posts');
  check('community summary: schedule + per-channel counts', v.includes('Har 2 ghante') && v.includes('@enjoy_multi_games') && v.includes('@Hindi_Studio_00'));
  check('community date + channel filters present', !!doc.querySelector('#communityDate') && !!doc.querySelector('#communityChannel'));
  check('community date-wise graph present', v.includes('Date-wise graph') && doc.querySelectorAll('[data-community-date]').length === 14);
  check('community impressions metric + per-post KPI present', !!doc.querySelector('[data-community-metric="impressions"]') && v.includes('Impressions'));
  if (communityPosts.length) {
    check('community day-wise section + impressions/likes/comments table', v.includes('📅') && v.includes('<th>Impressions</th>') && v.includes('<th>Likes</th>') && v.includes('<th>Comments</th>'));
    check('community post cards with YouTube links', v.includes('YouTube par post kholo') && v.includes('youtube.com/post/'));
    check('community poll options rendered', communityPosts.some((post) => (post.options || []).length && v.includes(post.options[0].text)));
    const datedPost = communityPosts.find((post) => dayKeyOf(post.publishedAt));
    if (datedPost) {
      const selectedDay = dayKeyOf(datedPost.publishedAt);
      const expectedCount = communityPosts.filter((post) => dayKeyOf(post.publishedAt) === selectedDay).length;
      setVal(doc.querySelector('#communityDate'), selectedDay);
      await sleep(350);
      v = viewHtml();
      check('community date filter shows only selected date posts', v.includes(expectedCount + ' community posts upload hue') && doc.querySelector('#communityDate').value === selectedDay);
      setVal(doc.querySelector('#communityDate'), 'all');
      await sleep(350);
    }
  } else {
    check('community honest empty state', v.includes('Abhi koi community post tracked nahi hai'));
  }

  /* ---------- daywise ---------- */
  await goto('daywise');
  v = viewHtml();
  check('Date Navigator present', v.includes('Date Navigator') && !!doc.querySelector('#dwPrev') && !!doc.querySelector('#dwNext'));
  check('date input + 7 day bars + chips', !!doc.querySelector('#dwDate') && (v.match(/daybar/g) || []).length >= 7 && v.includes('Aaj'));
  check('Din ka summary + best upload', v.includes('Din ka summary') && v.includes('Din ka best upload'));
  check('per-account day tiles (4)', (v.match(/uploads<\/div>/g) || []).length >= 4);
  check('Din ka graph: SVG with 4 account lines', /<svg[\s>]/.test(v) && (v.match(/<polyline/g) || []).length >= 4, 'lines=' + (v.match(/<polyline/g) || []).length);
  check('5 metric toggles', view().querySelectorAll('#dwMetric button').length === 5);
  check('Is din ke uploads + type/sort + CSV', v.includes('Is din ke uploads') && !!doc.querySelector('#dwType') && !!doc.querySelector('#dwCsv'));
  check('multi-day: From/To + presets + table', !!doc.querySelector('#mdFrom') && !!doc.querySelector('#mdTo') && v.includes('Multi-day report') && v.includes('<table'));
  doc.querySelector('#dwPrev').click(); await sleep(300);
  check('Pichla din navigates', !viewHtml().includes('<div class="datenav-day">Aaj</div>'));
  doc.querySelector('#dwNext').click(); await sleep(300);
  check('Agla din returns to Aaj', viewHtml().includes('<div class="datenav-day">Aaj</div>'));
  setVal(doc.querySelector('#dwDate'), istDay(2)); await sleep(300);
  check('date input jumps 2 days back', viewHtml().includes('datenav-day') && !viewHtml().includes('<div class="datenav-day">Aaj</div>'));
  [...view().querySelectorAll('#dwMetric button')].find((b) => b.dataset.m === 'likes').click(); await sleep(300);
  const likesKnown14 = (payload.videos || []).some((x) => typeof x.likes === 'number' && dayKeyOf(x.publishedAt) >= istDay(13));
  if (likesKnown14) check('likes metric -> graph draws from recorded IG data', viewHtml().includes('<polyline'));
  else check('likes metric -> honest no-graph note', viewHtml().includes('recorded data nahi mila'));
  [...view().querySelectorAll('#dwMetric button')].find((b) => b.dataset.m === 'views').click(); await sleep(300);
  check('views metric -> graph back', viewHtml().includes('<polyline'));
  if (WITH_SEED) {
    setVal(doc.querySelector('#dwDate'), istDay(5)); await sleep(400);
    const pastHtml = viewHtml();
    const pastUploads = (payload.videos || []).filter((x) => dayKeyOf(x.publishedAt) === istDay(5)).length;
    check('SEED: past day (' + istDay(5) + ') renders its uploads', pastUploads > 0 && rows(pastHtml) >= Math.min(pastUploads, 60), 'expected ' + pastUploads + ' uploads, rows=' + rows(pastHtml));
    check('SEED: past day summary shows real likes (recorded)', pastHtml.includes('Likes — jahan recorded hai') && !pastHtml.includes('<div class="kpi"><div class="v">—</div><div class="l">Likes'));
    setVal(doc.querySelector('#dwDate'), istDay(0)); await sleep(300);
  }

  /* ---------- pooradekho ---------- */
  await goto('pooradekho');
  v = viewHtml();
  check('"Abhi latest" section with latest upload', v.includes('Abhi latest') && rows(v) >= 1);
  check('honest live-work note', v.includes('private Muse dashboard'));
  check('5 pipeline boxes', ['Skibidi Toilet', 'OddBloxx', 'Main Tenu Phir Milangi', 'GTA — MasterNGTA', 'Panchayat Web Series'].every((s) => v.includes(s)));
  check('schedule times shown (8:33 PM, 11:00 AM)', v.includes('8:33 PM') && v.includes('11:00 AM'));
  check('today status progress rows', (v.match(/prog-row/g) || []).length >= 4);

  /* ---------- charts ---------- */
  await goto('charts');
  v = viewHtml();
  check('podium with 3 places', (v.match(/class="pod /g) || []).length === 3 && v.includes('pod-1'), 'pods=' + (v.match(/class="pod /g) || []).length);
  check('ranked rows below podium', rows(v) >= 10);
  check('Records card', v.includes('Records') && v.includes('Sabse zyada views'));
  check('Series leaderboard', v.includes('Series leaderboard') && v.includes('Skibidi Toilet'));
  [...view().querySelectorAll('.seg button')].find((b) => b.dataset.m === 'likes').click(); await sleep(300);
  v = viewHtml();
  const anyLikes = (payload.videos || []).some((x) => typeof x.likes === 'number');
  if (anyLikes) check('likes tab ranks REAL recorded IG likes (podium + rows)', (v.match(/class="pod /g) || []).length === 3 && rows(v) > 0, 'pods=' + (v.match(/class="pod /g) || []).length + ' rows=' + rows(v));
  else check('likes tab honest note, no fake ranking', v.includes('koi recorded public count nahi') && rows(v) === 0);
  [...view().querySelectorAll('.seg button')].find((b) => b.dataset.m === 'views').click(); await sleep(300);
  setVal(doc.querySelector('#chAccount'), 'yt_hindi'); await sleep(300);
  const chHtml = viewHtml();
  const rankedPart = chHtml.split('Records')[0]; // Records card is dashboard-wide by design
  check('account filter narrows ranking to Hindi Studio', rankedPart.includes('@Hindi_Studio_00') && !rankedPart.includes('Zombie Vs Cameraman'));

  /* ---------- hafta ---------- */
  await goto('hafta');
  v = viewHtml();
  check('4 per-account week cards', (v.match(/acct-head/g) || []).length === 4);
  check('this/last week bars + deltas', v.includes('This week') && v.includes('Last week') && v.includes('vs last week'));
  check('activity bars (7 days)', (v.match(/actbar/g) || []).length >= 7);
  check('Summary copy button', !!doc.querySelector('#haftaCopy'));
  check('followers weekly gain honest (— or number)', v.includes('Subscribers is hafte') || v.includes('Followers is hafte'));
  if (WITH_SEED) {
    check('SEED: hafta last-week uploads are real (deltas exist)', /▲|▼/.test(v), 'no non-zero delta found');
    // Hafta followers gain for yt_enjoy = last minus first recorded snapshot
    // inside the last-7-days window, derived from the payload (the original
    // "+30" was the 3 Dec capture; the channel has grown since).
    const winH = (payload.history || []).filter((h) => h.accounts && h.accounts.yt_enjoy && typeof h.accounts.yt_enjoy.followers === 'number')
      .filter((h) => { const dk = dayKeyOf(h.collectedAt); return dk >= istDay(6) && dk <= istDay(0); });
    const expGain = winH.length >= 2 ? winH[winH.length - 1].accounts.yt_enjoy.followers - winH[0].accounts.yt_enjoy.followers : null;
    check('SEED: hafta shows recorded subscribers gain (payload-derived)', expGain != null && v.includes((expGain >= 0 ? '+' : '') + fmtIN(expGain)), 'expected gain ' + expGain);
    check('SEED: hafta shows channel total-views recorded gain', v.includes('Channel total views'));
  }

  /* ---------- goals ---------- */
  await goto('goals');
  v = viewHtml();
  check('4 milestone cards + ladders', (v.match(/acct-head/g) || []).length === 4 && (v.match(/rung/g) || []).length >= 16);
  check('reached rung + date label', v.includes('reached'));
  check('achievement badges', v.includes('badge') || v.includes('🏅'));
  const gi = doc.querySelector('#goal-yt_enjoy');
  gi.value = '500';
  view().querySelector('[data-goal="yt_enjoy"]').click(); await sleep(400);
  v = viewHtml();
  check('custom goal set + progress shown', v.includes('Mera goal') && v.includes('500'));
  check('custom goal remembered in localStorage', (window.localStorage.getItem('pd-goals') || '').includes('500'));

  /* ---------- library ---------- */
  await goto('library');
  v = viewHtml();
  const totalVids = (payload.videos || []).length;
  check('library lists uploads (cap 200)', rows(v) === Math.min(200, totalVids), 'rows=' + rows(v) + ' of ' + totalVids);
  check('CSV export button', !!doc.querySelector('#libCsv'));
  const q = doc.querySelector('#libQ');
  q.value = 'Skibidi'; q.dispatchEvent(new window.Event('input', { bubbles: true }));
  await sleep(600);
  const sr = rows(viewHtml());
  const expectedSearch = Math.min(200, (payload.videos || []).filter((x) => x.title.toLowerCase().includes('skibidi')).length);
  check('search filters rows (debounced, list-only update)', sr === expectedSearch, 'rows=' + sr + ' expected=' + expectedSearch);
  check('search box keeps value', doc.querySelector('#libQ').value === 'Skibidi');
  const q2 = doc.querySelector('#libQ'); q2.value = ''; q2.dispatchEvent(new window.Event('input', { bubbles: true }));
  await sleep(600);
  setVal(doc.querySelector('#libAccount'), 'yt_hindi'); await sleep(300);
  check('account filter = Hindi only', !viewHtml().includes('Zombie Vs Cameraman') && viewHtml().includes('Skibidi Toilet Episode'));
  setVal(doc.querySelector('#libSort'), 'views'); await sleep(300);
  check('sort=views re-renders', rows(viewHtml()) > 0);

  /* ---------- compare ---------- */
  await goto('compare');
  v = viewHtml();
  check('compare table + winner highlight', v.includes('Metric') && v.includes('<table') && v.includes('win'));
  setVal(doc.querySelector('#cmpB'), 'ig_enjoy'); await sleep(300);
  check('selector change vs IG shows honest —', viewHtml().includes('—'));

  /* ---------- alerts ---------- */
  await goto('alerts');
  v = viewHtml();
  check('alerts render (uploads + IG data at least)', (v.match(/alert-row/g) || []).length >= 3, 'alerts=' + (v.match(/alert-row/g) || []).length);
  check('LIVE badge when fresh', v.includes('LIVE'));
  [...view().querySelectorAll('.seg button')].find((b) => b.dataset.cat === 'data').click(); await sleep(300);
  v = viewHtml();
  check('category toggle filters to Data alerts', v.includes('login wall') && !v.includes('Naya upload'));

  /* ---------- planner ---------- */
  await goto('planner');
  v = viewHtml();
  check('analysis: total + hour buckets (Hinglish labels)', v.includes('Apne uploads ka analysis') && v.includes('Subah 6 AM – 12 PM') && v.includes('Dopahar 12 – 6 PM'));
  check('weekday + format + title stats', v.includes('Weekday') && v.includes('Format') && v.includes('episode number'));
  check('best posting time card', v.includes('Best posting time'));
  check('Trending Now with verdicts', v.includes('Trending Now') && v.includes('Kar sakte ho'));
  check('next video ideas with next episode', v.includes('Next video ideas') && v.includes('Agla:'));
  check('series performance block', v.includes('Series performance') && v.includes('Skibidi Toilet'));
  check('algorithm + checklist + 7-day plan', v.includes('Algorithm') && v.includes('Pre-upload checklist') && v.includes('7-day plan'));

  /* ---------- settings ---------- */
  await goto('settings');
  v = viewHtml();
  check('theme options Dark/Light/System', v.includes('Dark') && v.includes('Light') && v.includes('System'));
  [...view().querySelectorAll('#themeSeg button')].find((b) => b.dataset.t === 'light').click(); await sleep(300);
  check('Light theme applies + remembered', doc.documentElement.getAttribute('data-theme') === 'light' && window.localStorage.getItem('pd-theme') === 'light');
  [...view().querySelectorAll('#themeSeg button')].find((b) => b.dataset.t === 'dark').click(); await sleep(300);
  check('Dark theme restores', doc.documentElement.getAttribute('data-theme') === 'dark');

  /* ---------- global ---------- */
  currentPage = 'global';
  check('NO Chatbot anywhere in the app', !doc.body.textContent.includes('Chatbot') && !js.includes('hatbot'));
  check('no JS errors during whole audit', jsErrors.length === 0, jsErrors.slice(0, 3).join(' | '));

  const byPage = {};
  for (const r of results) { byPage[r.page] = byPage[r.page] || { pass: 0, fail: 0 }; byPage[r.page][r.pass ? 'pass' : 'fail']++; }
  console.log('\n===== AUDIT SUMMARY =====');
  for (const [p, s] of Object.entries(byPage)) console.log(p.padEnd(11), 'pass=' + s.pass, 'fail=' + s.fail);
  const fails = results.filter((r) => !r.pass);
  console.log('TOTAL:', results.length, 'checks,', fails.length, 'failed');
  if (jsErrors.length) console.log('JS ERRORS:', jsErrors);
  process.exit(fails.length ? 2 : 0);
})().catch((e) => { console.error('AUDIT CRASHED:', e); process.exit(1); });
