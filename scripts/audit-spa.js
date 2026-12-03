'use strict';
/* Full SPA audit for the SAME-TO-SAME mirror build: feeds a REAL payload
 * (live /api/data fixture, or a fresh live fetch) into the page in jsdom,
 * renders all 13 pages, exercises the interactive controls, and reports
 * per-page PASS/FAIL with specifics.
 *
 * Usage:
 *   PAYLOAD_FILE=/path/to/payload.json node scripts/audit-spa.js
 *   node scripts/audit-spa.js            (fetches the live /api/data)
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
  console.log('payload collectedAt:', payload.collectedAt, '| accounts:', Object.keys(payload.accounts || {}).length, '| videos:', (payload.videos || []).length, '| history:', (payload.history || []).length);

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
  check('sidebar has 13 pages', doc.querySelectorAll('#sideNav .nav-item').length === 13, 'got ' + doc.querySelectorAll('#sideNav .nav-item').length);
  check('bottom nav has exactly 4 tabs', doc.querySelectorAll('#bottomNav .nav-item').length === 4, 'got ' + doc.querySelectorAll('#bottomNav .nav-item').length);
  const bottomLabels = [...doc.querySelectorAll('#bottomNav .nav-item')].map((b) => b.textContent.trim());
  check('bottom tabs = Home/YouTube/Instagram/Day-wise', ['Home', 'YouTube', 'Instagram', 'Day-wise'].every((l) => bottomLabels.some((x) => x.includes(l))), bottomLabels.join('|'));
  check('NO Chatbot in any nav', !doc.querySelector('#sideNav').innerHTML.includes('Chatbot') && !doc.querySelector('#bottomNav').innerHTML.includes('Chatbot'));
  check('page title = Home', doc.querySelector('#pageTitle').textContent === 'Home');
  check('updated stamp filled + LIVE pulse', (doc.querySelector('#updatedStamp').innerHTML || '').includes('Last updated'));
  check('CSS: mobile breakpoint + 4-tab bottom nav + light theme', /@media \(max-width:900px\)/.test(css) && /data-theme="light"/.test(css));

  /* ---------- home ---------- */
  currentPage = 'home';
  await sleep(1500); // counters settle
  let v = viewHtml();
  check('navigation tiles on top (12)', (v.match(/nav-tile/g) || []).length >= 12, 'tiles=' + (v.match(/nav-tile/g) || []).length);
  check('hero "aaj ka haal" + LIVE badge', v.includes('aaj ka haal') && v.includes('LIVE'));
  check('hero full date with weekday', /(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)/.test(v));
  check('"Aaj ka progress" card with per-account rows', v.includes('Aaj ka progress') && (v.match(/prog-row/g) || []).length === 4);
  check('4 account cards', (v.match(/acct-head/g) || []).length === 4);
  check('big subscribers number animated to 115', v.includes('115'));
  check('Enjoy total views 59,360', v.includes('59,360'));
  check('milestone bar on card', v.includes('Next milestone'));
  check('Top upload on card', v.includes('Top upload'));
  check('avg views line on card', v.includes('Avg views / upload'));
  check('IG stale pill honest', v.includes('stale — last known'));
  const t3 = [...view().querySelectorAll('.top3-btn')][0];
  check('Top-3 expandable button exists', !!t3);
  if (t3) { t3.click(); await sleep(200); check('Top-3 expands to 3 ranked rows', !doc.querySelector('#top3-yt_enjoy').hidden && rows(doc.querySelector('#top3-yt_enjoy').innerHTML) === 3); }
  check('"Naye uploads — chaaron accounts, ek saath" box', v.includes('Naye uploads — chaaron accounts, ek saath') && rows(v) >= 10);

  /* ---------- youtube ---------- */
  await goto('youtube', 1200);
  v = viewHtml();
  check('both channels listed', (v.match(/acct-head/g) || []).length >= 2 && v.includes('@enjoy_multi_games') && v.includes('@Hindi_Studio_00'));
  check('detail buttons present', view().querySelectorAll('[data-open]').length === 2);
  view().querySelector('[data-open="yt_enjoy"]').click();
  await sleep(600);
  v = viewHtml();
  check('account detail opens (Top + Latest)', v.includes('Top uploads') && v.includes('Latest uploads'));
  check('back button present', !!doc.querySelector('#backBtn'));
  doc.querySelector('#backBtn').click();
  await sleep(400);
  check('back returns to channel list', viewHtml().includes('Poora detail dekho'));

  /* ---------- instagram ---------- */
  await goto('instagram');
  v = viewHtml();
  check('both IG accounts listed', (v.match(/acct-head/g) || []).length >= 2 && v.includes('@hindi_studio_0'));
  check('honest IG explainer', v.includes('Instagram does not publish'));
  view().querySelector('[data-open="ig_enjoy"]').click();
  await sleep(400);
  check('IG detail opens with honest note', viewHtml().includes('About this data'));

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
  check('likes metric -> honest no-graph note', viewHtml().includes('public nahi dete'));
  [...view().querySelectorAll('#dwMetric button')].find((b) => b.dataset.m === 'views').click(); await sleep(300);
  check('views metric -> graph back', viewHtml().includes('<polyline'));

  /* ---------- pooradekho ---------- */
  await goto('pooradekho');
  v = viewHtml();
  check('"Abhi latest" section with latest upload', v.includes('Abhi latest') && rows(v) >= 1);
  check('honest live-work note', v.includes('private Muse dashboard'));
  check('4 pipeline boxes', ['Skibidi Toilet', 'OddBloxx', 'Main Tenu Phir Milangi', 'GTA — MasterNGTA'].every((s) => v.includes(s)));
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
  check('likes tab honest note, no fake ranking', v.includes('do not publish per-video likes') && rows(v) === 0);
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
  check('all 30 uploads listed', rows(v) === 30, 'rows=' + rows(v));
  check('CSV export button', !!doc.querySelector('#libCsv'));
  const q = doc.querySelector('#libQ');
  q.value = 'Skibidi'; q.dispatchEvent(new window.Event('input', { bubbles: true }));
  await sleep(600);
  const sr = rows(viewHtml());
  check('search filters rows (debounced, list-only update)', sr > 0 && sr < 30, 'rows=' + sr);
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
