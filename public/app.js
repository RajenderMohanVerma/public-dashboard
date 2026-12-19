'use strict';
/* Public Accounts Dashboard — a same-to-same (approx) public mirror of
 * Rajender's private Muse "Accounts Dashboard" Space: same pages, same
 * order, same sections and labels, fed by GET /api/data.
 * HARD RULES: per-account numbers everywhere EXCEPT the Totals page, where
 * Rajender (2026-12-05) explicitly asked for YouTube-both and Instagram-both
 * combined totals shown separately; unavailable metrics are shown as "—",
 * never invented. (The private chat page of the
 * Space is intentionally NOT mirrored — it lives only in Rajender's Muse app.)
 */
const $ = (sel, el) => (el || document).querySelector(sel);
const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
const TZ = 'Asia/Kolkata';

const PAGES = [
  { id: 'home', label: 'Home', icon: '🏠', title: 'Home', sub: 'Sirf buttons — jo chahiye, us par click karo' },
  { id: 'totals', label: 'Total', icon: '🧮', title: 'Total — YouTube + Instagram', sub: 'YouTube dono channels mila ke aur Instagram dono accounts mila ke — alag-alag' },
  { id: 'youtube', label: 'YouTube', icon: '▶️', title: 'YouTube', sub: 'Dono channels — detail ke liye channel kholo' },
  { id: 'instagram', label: 'Instagram', icon: '📸', title: 'Instagram', sub: 'Dono Instagram accounts — detail ke liye account kholo' },
  { id: 'community', label: 'Community Posts', icon: '🗳️', title: 'Community Posts', sub: 'Dono YouTube channels ke community polls — day-wise, impressions, likes aur comments ke saath' },
  { id: 'daywise', label: 'Day-wise', icon: '📅', title: 'Day-wise Report', sub: 'Har din ke uploads, views, subscribers aur followers — per account' },
  { id: 'nextday', label: 'Next Day', icon: '⏭️', title: 'Next Day — Kal kya upload hoga', sub: 'Kal ke planned uploads — schedule ke hisaab se, video/Shorts ke saath' },
  { id: 'schedule', label: 'Schedule', icon: '🗓️', title: 'Schedule — Aane wale saare planned uploads', sub: 'Date-wise poora plan — kis din, kitne baje, kya upload hoga aur kis playlist me' },
  { id: 'status', label: 'Upload Status', icon: '✅', title: 'Upload Status — Roz ke uploads hue ya nahi', sub: 'Har din ke planned uploads — successful hue to ✅, nahi hue to ❌, aane wale ⏳' },
  { id: 'playlists-enjoy', label: 'Enjoy Playlists', icon: '▶️', title: 'YouTube Enjoy — Playlists', sub: 'Enjoy Multi Games ke saare public playlists — har playlist ki poori information' },
  { id: 'playlists-hindi', label: 'Hindi Playlists', icon: '▶️', title: 'YouTube Hindi — Playlists', sub: 'Hindi Studio @Hindi_Studio_00 ke saare public playlists — har playlist ki poori information' },
  { id: 'pooradekho', label: 'Poora Dekho', icon: '👀', title: 'Poora Dekho', sub: 'Abhi latest + saari pipelines ka schedule aur aaj ka status' },
  { id: 'charts', label: 'Top Charts', icon: '🏆', title: 'Top Charts', sub: 'Best uploads ki ranking — asli public counts se' },
  { id: 'hafta', label: 'Hafta Report', icon: '📊', title: 'Hafta Report', sub: 'Is hafta vs pichla hafta — per account' },
  { id: 'goals', label: 'Goals', icon: '🎯', title: 'Goals & Milestones', sub: 'Har account ki milestone seedhi aur apne goals' },
  { id: 'library', label: 'Library', icon: '🎬', title: 'Content Library', sub: 'Saare uploads — search, filter, sort, CSV' },
  { id: 'compare', label: 'Compare', icon: '⚖️', title: 'Compare Accounts', sub: 'Koi do accounts — aamne-saamne' },
  { id: 'alerts', label: 'Alerts', icon: '🔔', title: 'Alerts', sub: 'Badlav ke signals — naye uploads, growth, milestones' },
  { id: 'planner', label: 'Growth Planner', icon: '🚀', title: 'Growth Planner', sub: 'Apne uploads ka analysis, best time, 7-day plan' },
  { id: 'settings', label: 'Settings', icon: '⚙️', title: 'Settings', sub: 'Theme aur dashboard ki jaankari' },
];
const BOTTOM_TABS = ['home', 'youtube', 'instagram', 'daywise'];
/* Per-account pages opened from the four homepage account boxes. They are
 * real pages (hash-routable) but not sidebar items. */
const EXTRA_PAGES = {
  'acct-yt_enjoy': { title: 'YouTube — Enjoy Multi Games', sub: '@enjoy_multi_games — poora detail' },
  'acct-yt_hindi': { title: 'YouTube — Hindi Studio', sub: '@Hindi_Studio_00 — poora detail' },
  'acct-ig_enjoy': { title: 'Instagram — Enjoy Multi Games', sub: '@enjoy_multi_games — poora detail' },
  'acct-ig_hindi': { title: 'Instagram — Hindi Studio', sub: '@hindi_studio_11 — poora detail' },
};
const isKnownPage = (id) => PAGES.some((p) => p.id === id) || !!EXTRA_PAGES[id];

const ACCOUNT_ORDER = ['yt_enjoy', 'yt_hindi', 'ig_enjoy', 'ig_hindi'];
const ACCOUNT_META = {
  yt_enjoy: { name: 'Enjoy Multi Games', handle: '@enjoy_multi_games', platform: 'youtube', color: '#ff4e45', initials: 'EM' },
  yt_hindi: { name: 'Hindi Studio', handle: '@Hindi_Studio_00', platform: 'youtube', color: '#f59e0b', initials: 'HS' },
  ig_enjoy: { name: 'Enjoy Multi Games', handle: '@enjoy_multi_games', platform: 'instagram', color: '#ec4899', initials: 'EM' },
  ig_hindi: { name: 'Hindi Studio', handle: '@hindi_studio_11', platform: 'instagram', color: '#8b5cf6', initials: 'HS' },
};
const MILESTONES = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];

let DATA = null;
let page = 'home';
const uiState = {
  platform: { youtube: null, instagram: null }, // open account-detail key or null
  daywise: { dayOffset: 0, metric: 'views', type: 'all', sort: 'new', from: null, to: null, preset: '7' },
  charts: { metric: 'views', account: 'all' },
  library: { q: '', account: 'all', sort: 'new' },
  compare: { a: 'yt_enjoy', b: 'yt_hindi' },
  alerts: { cat: 'all' },
  community: { date: 'all', channel: 'all', metric: 'posts' },
};

/* ---------------- helpers ---------------- */
const isNum = (n) => typeof n === 'number' && isFinite(n);
function fmt(n) { if (!isNum(n)) return '—'; return n.toLocaleString('en-IN'); }
function fmtShort(n) {
  if (!isNum(n)) return '—';
  if (n >= 1e7) return (n / 1e7).toFixed(1).replace(/\.0$/, '') + ' Cr';
  if (n >= 1e5) return (n / 1e5).toFixed(1).replace(/\.0$/, '') + ' L';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
}
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function dayKey(iso) {
  if (!iso) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}
function todayKey(offsetDays) {
  const d = new Date(Date.now() - (offsetDays || 0) * 864e5);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
function prettyDay(key) {
  if (!key) return '';
  const d = new Date(key + 'T12:00:00+05:30');
  return new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}
function fullDateIST(d) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d || new Date());
}
function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  return Math.floor(s / 86400) + 'd ago';
}
function videosOf(key) { return (DATA.videos || []).filter((v) => v.accountKey === key); }
function account(key) { return (DATA.accounts && DATA.accounts[key]) || {}; }
function sortedByDate(vids) { return vids.slice().sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt)); }
function byViews(vids) { return vids.filter((v) => isNum(v.views)).slice().sort((a, b) => b.views - a.views); }
function byMetric(vids, metric) { return vids.filter((v) => isNum(v[metric])).slice().sort((a, b) => b[metric] - a[metric]); }
/* Sum of a metric over the uploads where the platform actually published it
 * (e.g. Instagram likes/comments from recorded data). null when none known. */
function trackedSum(key, metric) {
  const known = videosOf(key).filter((v) => isNum(v[metric]));
  if (!known.length) return null;
  return known.reduce((s, v) => s + v[metric], 0);
}
function trackedAvg(key, metric) {
  const known = videosOf(key).filter((v) => isNum(v[metric]));
  if (!known.length) return null;
  return Math.round(known.reduce((s, v) => s + v[metric], 0) / known.length);
}
/* Followers change between the last two DISTINCT days that have a recorded
 * snapshot value for this account (from merged history). null when unknown. */
function followersDelta(key) {
  const hs = (DATA.history || []).filter((h) => h.accounts && h.accounts[key] && isNum(h.accounts[key].followers))
    .slice().sort((a, b) => new Date(a.collectedAt) - new Date(b.collectedAt));
  if (hs.length < 2) return null;
  const last = hs[hs.length - 1];
  const lastDay = dayKey(last.collectedAt);
  for (let i = hs.length - 2; i >= 0; i--) {
    if (dayKey(hs[i].collectedAt) !== lastDay) {
      return { delta: last.accounts[key].followers - hs[i].accounts[key].followers, fromDay: dayKey(hs[i].collectedAt), toDay: lastDay };
    }
  }
  return null;
}
/* Recorded followers value for one account on one IST day (null = not recorded). */
function dayFollowers(key, day) {
  const hs = (DATA.history || []).filter((h) => dayKey(h.collectedAt) === day && h.accounts && h.accounts[key] && isNum(h.accounts[key].followers));
  return hs.length ? hs[hs.length - 1].accounts[key].followers : null;
}
/* Followers change on one IST day vs the most recent earlier recorded day
 * (null when either side is unrecorded — never estimated). */
function dayFollowersDelta(key, day) {
  const cur = dayFollowers(key, day);
  if (cur == null) return null;
  const earlier = (DATA.history || []).filter((h) => { const d = dayKey(h.collectedAt); return d && d < day && h.accounts && h.accounts[key] && isNum(h.accounts[key].followers); })
    .slice().sort((a, b) => new Date(a.collectedAt) - new Date(b.collectedAt));
  if (!earlier.length) return null;
  return cur - earlier[earlier.length - 1].accounts[key].followers;
}
function platPill(a) {
  return a.platform === 'youtube' ? '<span class="pill yt">▶ YouTube</span>' : '<span class="pill ig">📸 Instagram</span>';
}
function avatarHtml(key) {
  const a = account(key);
  const src = a.avatar || (window.BUNDLED_AVATARS && window.BUNDLED_AVATARS[key]) || null;
  if (src) return `<img class="avatar" src="${esc(src)}" alt="" loading="lazy" onerror="this.outerHTML=avatarFallback('${key}')"/>`;
  return avatarFallback(key);
}
function avatarFallback(key) {
  const m = ACCOUNT_META[key];
  return `<div class="avatar-fallback" style="background:linear-gradient(135deg,${m.color},#312e81)">${m.initials}</div>`;
}
window.avatarFallback = avatarFallback;

function milestoneInfo(followers) {
  if (!isNum(followers)) return null;
  let prev = 0, next = null;
  for (const ms of MILESTONES) { if (followers >= ms) prev = ms; if (followers < ms) { next = ms; break; } }
  if (next == null) return { prev, next: null, pct: 100, remaining: 0 };
  return { prev, next, pct: Math.max(0, Math.min(100, Math.round(((followers - prev) / (next - prev)) * 100))), remaining: next - followers };
}
function seriesOf(title) {
  const t = String(title || '').toLowerCase();
  if (t.includes('panchayat')) return 'Panchayat';
  if (t.includes('skibidi')) return 'Skibidi Toilet';
  if (t.includes('main tenu')) return 'Main Tenu Phir Milangi';
  if (t.includes('gta')) return 'GTA';
  if (t.includes('fantom')) return 'FANTOM';
  if (t.includes('pvz') || t.includes('plants vs')) return 'PVZ Fusion';
  if (t.includes('mob control')) return 'Mob Control';
  return 'Other uploads';
}
function episodeOf(title) {
  const m = String(title || '').match(/episode\s*(\d+)/i) || String(title || '').match(/part\s*(\d+)/i);
  return m ? parseInt(m[1], 10) : null;
}
/* ---------------- Panchayat Web Series (Season 5 clips pipeline) ----------------
 * A video counts as Panchayat when its title contains "panchayat"
 * (case-insensitive) — the same match the upload pipeline's titles guarantee.
 * Part numbers are parsed from the title ("Part N" / "Part - N"); when no
 * part number can be parsed the title is shown without one — never invented. */
const PANCHAYAT_TOTAL_PARTS = 49;
function isPanchayat(v) { return String(v.title || '').toLowerCase().includes('panchayat'); }
function panchayatVideos(key) { return (DATA.videos || []).filter((v) => isPanchayat(v) && (!key || v.accountKey === key)); }
function panchayatPart(title) {
  const m = String(title || '').match(/part\s*[-–—]?\s*(\d+)/i);
  return m ? parseInt(m[1], 10) : null;
}
/* Generic "Part N" parser (GTA page uses the same title convention). */
function partOf(title) { return panchayatPart(title); }
function panchayatProgress() {
  const vids = panchayatVideos();
  const seen = new Set(vids.map((v) => { const p = panchayatPart(v.title); return p != null ? 'part:' + p : 'title:' + v.title; }));
  return { uploadedParts: seen.size, total: PANCHAYAT_TOTAL_PARTS, totalUploads: vids.length };
}
function fmtTimeIST(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso));
}
function istHour(iso) {
  return parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso)), 10);
}
/* Today's two Panchayat slots (8:00 AM / 6:00 PM IST): uploads that landed
 * in the subah window (before 12 PM) and the shaam window (12 PM onward),
 * plus the next scheduled slot from the current IST time. Counts only —
 * a slot with 0 uploads honestly shows 0. */
function panchayatTodaySlots() {
  const tv = panchayatVideos().filter((v) => dayKey(v.publishedAt) === todayKey(0));
  const morning = tv.filter((v) => istHour(v.publishedAt) < 12).length;
  const evening = tv.filter((v) => istHour(v.publishedAt) >= 12).length;
  const h = istHour(new Date().toISOString());
  const next = h < 8 ? 'aaj subah 8:00 AM' : h < 18 ? 'aaj shaam 6:00 PM' : 'kal subah 8:00 AM';
  return { morning, evening, next, todayCount: tv.length };
}
function uploadStreak() {
  const daysWith = new Set((DATA.videos || []).map((v) => dayKey(v.publishedAt)).filter(Boolean));
  let streak = 0;
  for (let i = 0; i < 366; i++) {
    if (daysWith.has(todayKey(i))) streak++;
    else if (i === 0) continue;
    else break;
  }
  return streak;
}
function downloadCsv(filename, rows) {
  const csv = rows.map((r) => r.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------------- theme (Settings) ---------------- */
function themeMode() { try { return localStorage.getItem('pd-theme') || 'dark'; } catch (e) { return 'dark'; } }
function applyTheme(mode) {
  let eff = mode;
  if (mode === 'system') eff = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', eff);
  try { localStorage.setItem('pd-theme', mode); } catch (e) { /* private mode */ }
}

/* ---------------- animation ---------------- */
function animateCount(el, target, suffix) {
  if (!el) return;
  if (!isNum(target)) { el.textContent = '—'; return; }
  const dur = 850, t0 = (window.performance && performance.now()) || Date.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmt(Math.round(target * e)) + (suffix || '');
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function runCounters(root) { $$('[data-count]', root).forEach((el) => animateCount(el, parseFloat(el.dataset.count), el.dataset.suffix || '')); }
let revealIO = null;
function runReveal(root) {
  const els = $$('.reveal', root);
  if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
  if (!revealIO) revealIO = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); revealIO.unobserve(en.target); } }), { threshold: 0.06 });
  els.forEach((e) => revealIO.observe(e));
}
function postRender(root) { runCounters(root); runReveal(root); }

/* ---------------- shared components ---------------- */
function videoRow(v, opts) {
  opts = opts || {};
  const m = ACCOUNT_META[v.accountKey];
  const metricVal = opts.metric ? v[opts.metric] : v.views;
  const thumb = v.thumbnail
    ? `<img class="vthumb" src="${esc(v.thumbnail)}" alt="" loading="lazy"/>`
    : `<div class="vthumb vthumb-ph">${v.platform === 'instagram' ? '📸' : '▶️'}</div>`;
  return `<div class="vrow reveal">
    ${opts.rank ? `<div class="rank">${opts.rank <= 3 ? ['🥇', '🥈', '🥉'][opts.rank - 1] : '#' + opts.rank}</div>` : ''}
    <a href="${esc(v.link)}" target="_blank" rel="noopener">${thumb}</a>
    <div class="vmeta">
      <a class="vtitle" href="${esc(v.link)}" target="_blank" rel="noopener">${esc(v.title)}</a>
      <div class="vsub">
        <span style="color:${m.color};font-weight:700">${esc(m.name)} ${esc(m.handle)}</span>
        <span>${v.publishedAt ? prettyDay(dayKey(v.publishedAt)) + ' • ' + timeAgo(v.publishedAt) : 'date n/a'}</span>
        ${v.kind === 'short' ? '<span>Shorts</span>' : ''}${v.kind === 'reel' ? '<span>Reel</span>' : ''}
      </div>
    </div>
    <div class="vviews">${fmtShort(metricVal)}<small>${opts.metric || 'views'}</small></div>
  </div>`;
}

function accountCard(key) {
  const a = account(key), m = ACCOUNT_META[key];
  const vids = videosOf(key);
  const today = vids.filter((v) => dayKey(v.publishedAt) === todayKey(0)).length;
  const mi = milestoneInfo(a.followers);
  // Ranking: views first; Instagram uploads carry likes instead — rank by
  // likes there (real recorded values), never by an invented number.
  let ranked = byViews(vids);
  let rankMetric = 'views';
  if (!ranked.length) { ranked = byMetric(vids, 'likes'); rankMetric = 'likes'; }
  const top = a.topUpload || ranked[0] || null;
  const top3 = ranked.slice(0, 3);
  const avgViews = vids.length && byViews(vids).length ? Math.round(byViews(vids).reduce((s, v) => s + v.views, 0) / byViews(vids).length) : null;
  const likesSum = trackedSum(key, 'likes');
  const commentsSum = trackedSum(key, 'comments');
  const avgLikes = trackedAvg(key, 'likes');
  const fDelta = followersDelta(key);
  const subLabel = a.platform === 'youtube' ? 'Subscribers' : 'Followers';
  return `<div class="card reveal">
    <div class="acct-head">
      ${avatarHtml(key)}
      <div style="min-width:0">
        <div class="acct-name">${esc(a.name || m.name)}</div>
        <div class="acct-handle">${esc(a.handle || m.handle)}</div>
        <div style="margin-top:5px;display:flex;gap:6px;flex-wrap:wrap">
          ${platPill(m)}
          ${a.stale ? '<span class="pill stale">stale — last known</span>' : '<span class="pill live"><span class="pulse-dot"></span>live data</span>'}
        </div>
      </div>
      <div class="acct-big"><div class="big-num" data-count="${isNum(a.followers) ? a.followers : ''}">${fmt(a.followers)}</div><div class="big-lab">${subLabel}</div>${fDelta && fDelta.delta !== 0 ? `<div class="big-delta ${fDelta.delta > 0 ? 'up' : 'down'}">${fDelta.delta > 0 ? '▲ +' : '▼ '}${fmt(fDelta.delta)} <span>pichle record se</span></div>` : ''}</div>
    </div>
    <div class="stat-grid">
      <div class="stat"><div class="v">${fmt(a.totalViews)}</div><div class="l">${a.platform === 'youtube' ? 'Total views' : 'Views (not public)'}</div></div>
      <div class="stat"><div class="v">${likesSum == null ? '—' : fmt(likesSum)}</div><div class="l">${likesSum == null ? 'Likes (public nahi)' : 'Likes (tracked uploads)'}</div></div>
      <div class="stat"><div class="v">${commentsSum == null ? '—' : fmt(commentsSum)}</div><div class="l">${commentsSum == null ? 'Comments (public nahi)' : 'Comments (tracked uploads)'}</div></div>
      <div class="stat"><div class="v">${isNum(a.uploadsCount) ? fmt(a.uploadsCount) : fmt(vids.length)}</div><div class="l">${isNum(a.uploadsCount) ? 'Uploads' : 'Uploads tracked'}</div></div>
      <div class="stat"><div class="v">${fmt(today)}</div><div class="l">Uploads today</div></div>
      <div class="stat"><div class="v">${avgViews != null ? fmt(avgViews) : avgLikes != null ? fmt(avgLikes) : '—'}</div><div class="l">${avgViews != null ? 'Avg views / upload (tracked)' : avgLikes != null ? 'Avg likes / upload (tracked)' : 'Avg views / upload (tracked)'}</div></div>
    </div>
    ${mi && mi.next ? `<div class="mile">
      <div class="mile-txt"><span>Next milestone: ${fmt(mi.next)} ${subLabel.toLowerCase()}</span><span>${mi.pct}% • ${fmt(mi.remaining)} to go</span></div>
      <div class="mile-bar"><div class="mile-fill anim" style="width:${mi.pct}%"></div></div>
    </div>` : ''}
    ${top ? `<div class="top-upload">🏆 Top upload: <a href="${esc(top.link)}" target="_blank" rel="noopener">${esc(top.title)}</a><br/>${fmt(rankMetric === 'views' ? top.views : top.likes)} ${rankMetric}</div>` : ''}
    ${top3.length ? `<button class="btn ghost top3-btn" data-top3="${key}">Top 3 uploads dekho ▾</button>
    <div class="top3-list" id="top3-${key}" hidden>${top3.map((v, i) => videoRow(v, { rank: i + 1, metric: rankMetric })).join('')}</div>` : ''}
    ${a.platform === 'instagram' && !a.ok ? `<div class="top-upload">ℹ️ Instagram does not publish profile counts to anonymous visitors right now, so fresh numbers are unavailable — shown as “—” rather than guessed.${a.recordedAt ? `<br/>Followers upar last recorded value hai — ${new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(a.recordedAt))} IST ko record hua tha (private dashboard se), live count nahi hai.` : ''}</div>` : ''}
    <div style="margin-top:13px"><a href="${esc(a.url || '#')}" target="_blank" rel="noopener">Open channel →</a></div>
  </div>`;
}
function wireTop3(el) {
  $$('.top3-btn', el).forEach((b) => (b.onclick = () => {
    const list = $('#top3-' + b.dataset.top3);
    if (!list) return;
    const open = list.hidden;
    list.hidden = !open;
    b.textContent = open ? 'Top 3 uploads chhupao ▴' : 'Top 3 uploads dekho ▾';
  }));
}

/* ---------------- charts (SVG) ---------------- */
function lineChart(series, w, h) {
  const allDays = series[0].points.map((p) => p.x);
  const maxY = Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.y || 0)));
  const px = (i) => 44 + (i * (w - 58)) / Math.max(1, allDays.length - 1);
  const py = (v) => h - 26 - ((v || 0) / maxY) * (h - 44);
  let out = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img">`;
  for (let g = 0; g <= 3; g++) {
    const y = 10 + (g * (h - 44)) / 3;
    out += `<line x1="44" y1="${y}" x2="${w - 14}" y2="${y}" stroke="var(--border)" stroke-width="1"/>`;
    out += `<text x="4" y="${y + 4}">${fmtShort(Math.round(maxY * (1 - g / 3)))}</text>`;
  }
  allDays.forEach((d, i) => {
    if (i % Math.ceil(allDays.length / 7) === 0 || i === allDays.length - 1)
      out += `<text x="${px(i) - 14}" y="${h - 8}">${d.slice(5)}</text>`;
  });
  for (const s of series) {
    const pts = s.points.map((p, i) => (p.y == null ? null : `${px(i)},${py(p.y)}`)).filter(Boolean).join(' ');
    if (pts) out += `<polyline class="draw-line" pathLength="100" points="${pts}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
    s.points.forEach((p, i) => { if (p.y != null) out += `<circle cx="${px(i)}" cy="${py(p.y)}" r="3" fill="${s.color}"><title>${esc(s.label)} • ${p.x}: ${fmt(p.y)}</title></circle>`; });
  }
  out += '</svg>';
  out += '<div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:8px">' +
    series.map((s) => `<span style="font-size:12.5px;color:var(--muted)"><span style="color:${s.color}">━</span> ${esc(s.label)}</span>`).join('') + '</div>';
  return out;
}
function barPair(label, aVal, bVal, colorA, colorB, fmtFn) {
  const max = Math.max(1, aVal || 0, bVal || 0);
  const row = (v, c, l) =>
    `<div style="display:flex;align-items:center;gap:9px;margin:3px 0">
       <span style="width:74px;font-size:12px;color:var(--muted)">${l}</span>
       <div style="flex:1;height:15px;background:var(--track);border-radius:6px;overflow:hidden">
         <div class="bar-anim" style="height:100%;width:${Math.round(((v || 0) / max) * 100)}%;background:${c};border-radius:6px"></div>
       </div><span style="width:64px;text-align:right;font-weight:700;font-size:13px">${fmtFn(v)}</span></div>`;
  return `<div style="margin-bottom:14px"><div style="font-weight:700;font-size:13.5px;margin-bottom:5px">${esc(label)}</div>${row(aVal, colorA, 'This week')}${row(bVal, colorB, 'Last week')}</div>`;
}
function weekAgg(key, weeksAgo) {
  const vids = videosOf(key);
  const inWeek = (v) => {
    const dk = dayKey(v.publishedAt); if (!dk) return false;
    return dk >= todayKey(weeksAgo * 7 + 6) && dk <= todayKey(weeksAgo * 7);
  };
  const wv = vids.filter(inWeek);
  return { uploads: wv.length, views: wv.reduce((s, v) => s + (v.views || 0), 0) };
}
function deltaHtml(cur, prev) {
  if (!isNum(cur) || !isNum(prev)) return '';
  const d = cur - prev;
  if (d > 0) return `<span class="delta-up">▲ ${fmt(d)} vs last week</span>`;
  if (d < 0) return `<span class="delta-down">▼ ${fmt(Math.abs(d))} vs last week</span>`;
  return '<span class="delta-flat">■ same as last week</span>';
}

/* ---------------- GTA — MasterNGTA pipeline ----------------
 * A video counts as GTA when its title contains "gta" (case-insensitive),
 * matching seriesOf(). Fed only by the /api/data payload. */
function isGta(v) { return String(v.title || '').toLowerCase().includes('gta 5'); }
function gtaVideos(key) { return (DATA.videos || []).filter((v) => isGta(v) && (!key || v.accountKey === key)); }

/* GTA box on Home — shares one row with the Panchayat box, right after the
 * four account cards. Same card style as the Panchayat box. */
function gtaBox() {
  const vids = sortedByDate(gtaVideos());
  const latest = vids[0] || null;
  return `<div class="card reveal">
    <div class="hero-top"><h3>🚗 GTA — MasterNGTA</h3><span class="pill live">Roz 1 video</span></div>
    <p style="color:var(--muted);font-size:13.5px;line-height:1.6;margin-top:4px">Clips ka source: Instagram <b style="color:var(--text)">@masterngta</b> • Roz 1 video — raat 8:33 PM IST • Chaaron accounts par</p>
    <p class="note" style="margin-top:10px">GTA uploads ab tak: <b style="color:var(--text)">${vids.length}</b></p>
    <p class="note">Per account ab tak: ${ACCOUNT_ORDER.map((k) => `${esc(ACCOUNT_META[k].handle)}: <b style="color:var(--text)">${gtaVideos(k).length}</b>`).join(' • ')}</p>
    ${latest ? `<p class="note">Latest upload: <b style="color:var(--text)">${esc(latest.title)}</b> — ${prettyDay(dayKey(latest.publishedAt))}, ${fmtTimeIST(latest.publishedAt)} IST</p>` : '<p class="note">Abhi koi GTA upload tracked nahi hai.</p>'}
    <div style="margin-top:13px"><button class="btn" data-goto="gta">GTA page kholo →</button></div>
  </div>`;
}

/* Panchayat box on Home — series summary + button to the Panchayat page. */
function panchayatBox() {
  const prog = panchayatProgress();
  const slots = panchayatTodaySlots();
  const pct = Math.min(100, Math.round((prog.uploadedParts / prog.total) * 100));
  return `<div class="card reveal">
    <div class="hero-top"><h3>🎬 Panchayat Web Series</h3><span class="pill live">Season 5</span></div>
    <p style="color:var(--muted);font-size:13.5px;line-height:1.6;margin-top:4px">Clips ka source: Instagram <b style="color:var(--text)">@khush.mod.owner</b> • Roz 2 parts — subah 8:00 AM + shaam 6:00 PM IST • Chaaron accounts par</p>
    <div class="mile">
      <div class="mile-txt"><span>Parts uploaded: <b style="color:var(--text)">${prog.uploadedParts} / ${prog.total}</b></span><span>${prog.uploadedParts ? pct + '% ho gaya' : 'Pehla upload aaj hoga — Part 1'}</span></div>
      <div class="mile-bar"><div class="mile-fill anim" style="width:${pct}%"></div></div>
    </div>
    <p class="note">Per account ab tak: ${ACCOUNT_ORDER.map((k) => `${esc(ACCOUNT_META[k].handle)}: <b style="color:var(--text)">${panchayatVideos(k).length}</b>`).join(' • ')}</p>
    <p class="note">Aaj ke slots — 8:00 AM par ${slots.morning} uploads • 6:00 PM par ${slots.evening} uploads • Agla slot: ${slots.next}</p>
    <div style="margin-top:13px"><button class="btn" data-goto="panchayat">Panchayat page kholo →</button></div>
  </div>`;
}

/* ---------------- Community Posts (YouTube image polls) ---------------- */
function communityPosts(key) {
  return (DATA.communityPosts || [])
    .filter((p) => !key || p.accountKey === key)
    .slice()
    .sort((a, b) => new Date(b.publishedAt || b.lastSeenAt || 0) - new Date(a.publishedAt || a.lastSeenAt || 0));
}
function communitySum(posts, metric) {
  const known = posts.filter((p) => isNum(p[metric]));
  if (!known.length) return null;
  return known.reduce((sum, p) => sum + p[metric], 0);
}
function communityBox() {
  const keys = ['yt_enjoy', 'yt_hindi'];
  const latest = communityPosts()[0] || null;
  return `<div class="card reveal" style="margin-top:18px">
    <div class="hero-top"><h3>🗳️ Community Posts</h3><span class="pill live">Har 2 ghante</span></div>
    <p style="color:var(--muted);font-size:13.5px;line-height:1.6;margin-top:4px">Dono YouTube channels par naye random-topic image polls — har option ke saath usi ki alag pic. Day-wise saari information, impressions, likes aur comments andar dikhenge.</p>
    ${keys.map((k) => {
      const posts = communityPosts(k);
      const todayPosts = posts.filter((p) => dayKey(p.publishedAt) === todayKey(0));
      return `<div class="rec-row"><span>${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)}</span><b>${posts.length} posts • aaj ${todayPosts.length} • 👁️ ${fmt(communitySum(posts, 'impressions'))} impressions • ❤️ ${fmt(communitySum(posts, 'likes'))} likes • 💬 ${fmt(communitySum(posts, 'comments'))} comments</b></div>`;
    }).join('')}
    ${latest ? `<p class="note">Latest post: <b style="color:var(--text)">${esc(latest.topic || 'Community post')}</b> — ${esc(ACCOUNT_META[latest.accountKey].name)}, ${prettyDay(dayKey(latest.publishedAt))}, ${fmtTimeIST(latest.publishedAt)} IST</p>` : '<p class="note">Abhi koi community post tracked nahi hai.</p>'}
    <div style="margin-top:13px"><button class="btn" data-goto="community">Community Posts page kholo →</button></div>
  </div>`;
}

function smartInsights() {
  const rows = [];
  const todayVids = (DATA.videos || []).filter((v) => dayKey(v.publishedAt) === todayKey(0));
  const bestToday = byViews(todayVids)[0] || byMetric(todayVids, 'likes')[0] || null;
  if (bestToday) {
    const metric = isNum(bestToday.views) ? 'views' : 'likes';
    rows.push(`<div class="rec-row"><span>🏆 Aaj ka best upload</span><b style="text-align:right;max-width:62%">${esc(bestToday.title.slice(0, 46))}${bestToday.title.length > 46 ? '…' : ''} — ${fmt(bestToday[metric])} ${metric} • ${esc(ACCOUNT_META[bestToday.accountKey].handle)}</b></div>`);
  }
  let topDelta = null;
  for (const k of ACCOUNT_ORDER) {
    const d = followersDelta(k);
    if (d && d.delta > 0 && (!topDelta || d.delta > topDelta.d.delta)) topDelta = { k, d };
  }
  if (topDelta) rows.push(`<div class="rec-row"><span>📈 Sabse tez badlav (recorded)</span><b>${esc(ACCOUNT_META[topDelta.k].name)} ${esc(ACCOUNT_META[topDelta.k].handle)} — +${fmt(topDelta.d.delta)} followers/subscribers</b></div>`);
  let nearest = null;
  for (const k of ACCOUNT_ORDER) {
    const mi = milestoneInfo(account(k).followers);
    if (mi && mi.next && (!nearest || mi.remaining < nearest.mi.remaining)) nearest = { k, mi };
  }
  if (nearest) rows.push(`<div class="rec-row"><span>🎯 Sabse paas milestone</span><b>${esc(ACCOUNT_META[nearest.k].name)} ${esc(ACCOUNT_META[nearest.k].handle)} — ${fmt(nearest.mi.next)} se sirf ${fmt(nearest.mi.remaining)} door</b></div>`);
  const latest = sortedByDate(DATA.videos || [])[0] || null;
  if (latest) rows.push(`<div class="rec-row"><span>🆕 Sabse naya upload</span><b style="text-align:right;max-width:62%">${esc(latest.title.slice(0, 46))}${latest.title.length > 46 ? '…' : ''} • ${timeAgo(latest.publishedAt)} • ${esc(ACCOUNT_META[latest.accountKey].handle)}</b></div>`);
  if (!rows.length) return '';
  return `<div class="card reveal" style="margin-top:18px"><h3>💡 Smart Insights</h3><div style="margin-top:6px">${rows.join('')}</div></div>`;
}

/* ---------------- HOME — sirf buttons (Rajender, 2026-12-05) ----------------
 * Homepage par koi information/numbers nahi: sabse upar ek bada Total
 * button, phir har line me do-do box (4 accounts, Day-wise, Next Day,
 * Enjoy Playlists, Hindi Playlists), last me chhote box ek line me teen.
 * Har button apna alag page kholta hai; saari information andar hai. */
function homeBox(id, icon, label, cls, style) {
  return `<button class="home-box ${cls || ''}" data-goto="${id}" ${style ? `style="${style}"` : ''}>
    <span class="hb-ic">${icon}</span><span class="hb-lab">${label}</span><span class="hb-arrow">→</span>
  </button>`;
}
function renderHome(el) {
  const acctBox = (key, icon) => {
    const m = ACCOUNT_META[key];
    return homeBox('acct-' + key, icon, `${m.platform === 'youtube' ? 'YouTube' : 'Instagram'}<br/>${esc(m.name)}<span class="hb-handle">${esc(m.handle)}</span>`, 'hb-acct', `--hb:${m.color}`);
  };
  const small = [
    ['charts', '🏆', 'Top Charts'], ['hafta', '📊', 'Hafta Report'], ['goals', '🎯', 'Goals'],
    ['library', '🎬', 'Library'], ['compare', '⚖️', 'Compare'], ['alerts', '🔔', 'Alerts'],
    ['planner', '🚀', 'Growth Planner'], ['community', '🗳️', 'Community Posts'], ['schedule', '🗓️', 'Schedule'], ['status', '✅', 'Upload Status'],
    ['pooradekho', '👀', 'Poora Dekho'], ['settings', '⚙️', 'Settings'],
  ];
  el.innerHTML = `
    <div class="home-grid">
      ${homeBox('totals', '🧮', 'Total<span class="hb-handle">YouTube dono + Instagram dono — alag-alag</span>', 'hb-total')}
      ${acctBox('yt_enjoy', '▶️')}
      ${acctBox('yt_hindi', '▶️')}
      ${acctBox('ig_enjoy', '📸')}
      ${acctBox('ig_hindi', '📸')}
      ${homeBox('daywise', '📅', 'Day-wise Report<span class="hb-handle">Har din kya upload hua</span>', 'hb-acct', '--hb:#22d3ee')}
      ${homeBox('nextday', '⏭️', 'Next Day<span class="hb-handle">Kal kya upload hone wala hai</span>', 'hb-acct', '--hb:#34d399')}
      ${homeBox('playlists-enjoy', '▶️', 'YouTube Enjoy Playlists<span class="hb-handle">@enjoy_multi_games ke saare playlists</span>', 'hb-acct', '--hb:#ff4e45')}
      ${homeBox('playlists-hindi', '▶️', 'YouTube Hindi Playlists<span class="hb-handle">@Hindi_Studio_00 ke saare playlists</span>', 'hb-acct', '--hb:#f59e0b')}
    </div>
    <div class="home-small">
      ${small.map(([id, icon, label]) => homeBox(id, icon, label, 'hb-small')).join('')}
    </div>`;
  $$('[data-goto]', el).forEach((b) => (b.onclick = () => { page = b.dataset.goto; location.hash = page; render(); window.scrollTo({ top: 0 }); }));
  postRender(el);
}

/* ---------------- TOTAL (combined — sirf is page par) ---------------- */
function sumKnown(vals) {
  return vals.every((v) => isNum(v)) ? vals.reduce((a, b) => a + b, 0) : null;
}
function renderTotals(el) {
  const group = (title, icon, keys, followerLabel) => {
    const followers = sumKnown(keys.map((k) => account(k).followers));
    const totalViews = sumKnown(keys.map((k) => account(k).totalViews));
    const uploadsCount = sumKnown(keys.map((k) => account(k).uploadsCount));
    const tracked = keys.reduce((n, k) => n + videosOf(k).length, 0);
    const likesParts = keys.map((k) => trackedSum(k, 'likes'));
    const likes = likesParts.some((v) => v != null) ? likesParts.reduce((a, b) => a + (b || 0), 0) : null;
    const commentsParts = keys.map((k) => trackedSum(k, 'comments'));
    const comments = commentsParts.some((v) => v != null) ? commentsParts.reduce((a, b) => a + (b || 0), 0) : null;
    const trackedViewsParts = keys.map((k) => trackedSum(k, 'views'));
    const trackedViews = trackedViewsParts.some((v) => v != null) ? trackedViewsParts.reduce((a, b) => a + (b || 0), 0) : null;
    return `<div class="card reveal">
      <div class="hero-top"><h3>${icon} ${title}</h3><span class="pill live">Dono mila ke</span></div>
      <div class="kpis" style="margin-top:12px">
        <div class="kpi"><div class="v">${fmt(followers)}</div><div class="l">${followerLabel} — dono mila ke</div></div>
        <div class="kpi"><div class="v">${fmt(totalViews)}</div><div class="l">Total views — dono mila ke</div></div>
        <div class="kpi"><div class="v">${fmt(trackedViews)}</div><div class="l">Views — tracked uploads par</div></div>
        <div class="kpi"><div class="v">${fmt(likes)}</div><div class="l">Likes — jahan recorded hai</div></div>
        <div class="kpi"><div class="v">${fmt(comments)}</div><div class="l">Comments — jahan recorded hai</div></div>
        <div class="kpi"><div class="v">${uploadsCount != null ? fmt(uploadsCount) : fmt(tracked)}</div><div class="l">${uploadsCount != null ? 'Uploads — dono mila ke' : 'Uploads — tracked ginati'}</div></div>
      </div>
      <div style="margin-top:12px">
        ${keys.map((k) => { const a = account(k), m = ACCOUNT_META[k]; return `<div class="rec-row"><span>${esc(m.name)} ${esc(m.handle)}</span><b>${fmt(a.followers)} ${followerLabel.toLowerCase()} • ${fmt(a.totalViews)} views • ${videosOf(k).length} tracked uploads${a.stale ? ' • stale — last known' : ''}</b></div>`; }).join('')}
      </div>
    </div>`;
  };
  el.innerHTML = `
    ${group('YouTube Total', '▶️', ['yt_enjoy', 'yt_hindi'], 'Subscribers')}
    <div style="height:16px"></div>
    ${group('Instagram Total', '📸', ['ig_enjoy', 'ig_hindi'], 'Followers')}
    <p class="note" style="margin-top:14px">ℹ️ Combined totals sirf is page par hain (Rajender ke order se) — baaki poore dashboard me har account alag dikhta hai. Jo number platform public nahi deta (jaise Instagram ke total views) woh “—” hai, andaz se nahi bhara gaya. Instagram followers last recorded value ho sakte hain — jahan aisa hai wahan “stale — last known” likha hai.</p>`;
  postRender(el);
}

/* ---------------- NEXT DAY — kal ke planned uploads ----------------
 * Schedule asal pipelines ka hai (wahi jo roz chalta hai). Agla Part/Episode
 * number tracked uploads ke sabse bade number se nikala gaya hai aur
 * “tracked hisaab se” label ke saath hai — pakki guarantee nahi. */
function maxPartOf(vids, titleIncludes) {
  let mx = null;
  vids.forEach((v) => {
    if (titleIncludes && !String(v.title || '').toLowerCase().includes(titleIncludes)) return;
    const p = partOf(v.title);
    if (p != null && (mx == null || p > mx)) mx = p;
  });
  return mx;
}
let ndDay = null; // Next Day page: selected day (default = kal)
function renderNextDay(el) {
  const tomorrow = todayKey(-1);
  if (!ndDay || ndDay < tomorrow) ndDay = tomorrow;
  const days = [0, 1, 2, 3, 4].map((i) => todayKey(-1 - i));
  const rows = (DATA.nextDayPlan || []).filter((r) => r && r.date === ndDay);
  const chip = (d) => {
    const label = d === tomorrow ? 'Kal' : new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'short' }).format(new Date(d + 'T12:00:00+05:30'));
    const dt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short' }).format(new Date(d + 'T12:00:00+05:30'));
    return `<button class="btn ${d === ndDay ? '' : 'ghost'}" data-ndday="${d}" style="white-space:nowrap">${label} • ${dt}</button>`;
  };
  const filterHtml = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">${days.map(chip).join('')}</div>`;
  const head = `<div class="hero-top"><h3>⏭️ Next Day — ${prettyDay(ndDay)}</h3><span class="pill ${rows.length ? 'live' : ''}">${rows.length ? rows.length + ' plan' : 'Koi plan nahi'}</span></div>`;
  if (!rows.length) {
    el.innerHTML = filterHtml + `
    <div class="card reveal">
      ${head}
      <p class="note">Is din ke liye abhi koi upload plan nahi hai. Upar se dusra din chun ke dekho.</p>
    </div>`;
  } else {
    el.innerHTML = filterHtml + `
    <div class="card reveal">
      ${head}
      <div class="tscroll" style="margin-top:12px">
      <table class="cmp"><tr><th>Date</th><th>Time (IST)</th><th>Kya post hoga</th><th>Kahan</th><th>Playlist (YouTube)</th><th>Format</th></tr>
      ${rows.map((r) => `<tr><td style="white-space:nowrap"><b>${prettyDay(r.date)}</b></td><td style="white-space:nowrap"><b>${esc(r.time || '')}</b></td><td>${esc(r.what || '')}</td><td>${esc(r.where || '')}</td><td>${esc(r.playlist || '—')}</td><td>${esc(r.kind || '')}</td></tr>`).join('')}
      </table>
      </div>
    </div>`;
  }
  $$('[data-ndday]', el).forEach((b) => (b.onclick = () => { ndDay = b.dataset.ndday; renderNextDay(el); window.scrollTo({ top: 0 }); }));
  postRender(el);
}

/* ---------------- SCHEDULE — saare aane wale planned uploads, date-wise ---------------- */
function renderSchedule(el) {
  const today = todayKey(0);
  const plan = (DATA.nextDayPlan || []).filter((r) => r && r.date && r.date >= today)
    .slice().sort((p, q) => (p.date < q.date ? -1 : p.date > q.date ? 1 : String(p.time || '').localeCompare(String(q.time || ''))));
  if (!plan.length) {
    el.innerHTML = `<div class="card reveal"><div class="hero-top"><h3>🗓️ Schedule</h3><span class="pill">Koi plan nahi</span></div>
      <p class="note">Abhi aane wale dinon ke liye koi upload plan nahi hai. Jab plan banege to yahan date-wise dikhega.</p></div>`;
    postRender(el);
    return;
  }
  const byDate = {};
  plan.forEach((r) => { (byDate[r.date] = byDate[r.date] || []).push(r); });
  const dayLabel = (d) => d === today ? 'Aaj' : d === todayKey(-1) ? 'Kal' : '';
  el.innerHTML = Object.keys(byDate).sort().map((d) => `
    <div class="card reveal" style="margin-bottom:16px">
      <div class="hero-top"><h3>🗓️ ${prettyDay(d)}${dayLabel(d) ? ` — ${dayLabel(d)}` : ''}</h3><span class="pill${d === todayKey(-1) ? ' live' : ''}">${byDate[d].length} uploads</span></div>
      <div class="tscroll" style="margin-top:12px">
      <table class="cmp"><tr><th>Time (IST)</th><th>Kya post hoga</th><th>Kahan</th><th>Playlist (YouTube)</th><th>Format</th></tr>
      ${byDate[d].map((r) => `<tr><td style="white-space:nowrap"><b>${esc(r.time || '')}</b></td><td>${esc(r.what || '')}</td><td>${esc(r.where || '')}</td><td>${esc(r.playlist || '—')}</td><td>${esc(r.kind || '')}</td></tr>`).join('')}
      </table>
      </div>
    </div>`).join('');
  postRender(el);
}

/* ---------------- UPLOAD STATUS — planned vs asal uploads ---------------- */
function planStatusOf(r, todayStr) {
  const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2);
  const pw = new Set(words(r.what));
  let matched = null;
  (DATA.videos || []).forEach((v) => {
    if (dayKey(v.publishedAt) !== r.date) return;
    const vw = new Set(words(v.title));
    let hit = 0; pw.forEach((w) => { if (vw.has(w)) hit++; });
    if (pw.size && hit / pw.size >= 0.5) matched = v;
  });
  if (matched) return { s: 'done', label: '✅ Upload ho gaya', v: matched };
  const now = Date.now();
  const t = new Date(r.date + 'T23:59:59+05:30').getTime();
  if (r.date > todayStr) return { s: 'future', label: '⏳ Scheduled' };
  if (r.date === todayStr && now < t) return { s: 'today', label: '⏳ Aaj hona hai' };
  return { s: 'missed', label: '❌ Nahi hua / nahi mila' };
}
let stDay = null; // Upload Status page: selected day (default = aaj)
function renderStatus(el) {
  const todayStr = todayKey(0);
  const plan = (DATA.nextDayPlan || []).filter((r) => r && r.date)
    .slice().sort((p, q) => (p.date < q.date ? -1 : p.date > q.date ? 1 : String(p.time || '').localeCompare(String(q.time || ''))));
  if (!plan.length) {
    el.innerHTML = `<div class="card reveal"><div class="hero-top"><h3>✅ Upload Status</h3><span class="pill">Koi plan nahi</span></div>
      <p class="note">Abhi koi planned upload nahi hai, isliye status dikhane ko kuch nahi. Jab plan banege to yahan har upload ka status dikhega — hua to ✅, nahi hua to ❌.</p></div>`;
    postRender(el);
    return;
  }
  const dates = [...new Set(plan.map((r) => r.date))].sort();
  if (!stDay) stDay = dates.includes(todayStr) ? todayStr : dates[dates.length - 1];
  // Calendar dropdown (Rajender, 2026-12-08): click karo, calendar khulega,
  // date chuno, usi din ka status dikhega.
  const filterHtml = `<div class="controls" style="margin-bottom:14px;align-items:center"><label for="stDatePick" style="font-weight:700">📅 Date chuno:</label><input type="date" id="stDatePick" value="${stDay}" min="${dates[0]}" max="${dates[dates.length - 1]}"></div>`;
  const rows = plan.filter((r) => r.date === stDay).map((r) => ({ r, st: planStatusOf(r, todayStr) }));
  const done = rows.filter((y) => y.st.s === 'done').length;
  el.innerHTML = filterHtml + (rows.length ? `<div class="card reveal">
      <div class="hero-top"><h3>✅ Upload Status — ${prettyDay(stDay)}${stDay === todayStr ? ' (Aaj)' : ''}</h3><span class="pill ${done === rows.length ? 'live' : ''}">${done}/${rows.length} uploads hue</span></div>
      <div class="tscroll" style="margin-top:12px">
      <table class="cmp"><tr><th>Time (IST)</th><th>Kya post hoga tha</th><th>Playlist (YouTube)</th><th>Status</th></tr>
      ${rows.map(({ r, st }) => `<tr><td style="white-space:nowrap"><b>${esc(r.time || '')}</b></td><td>${esc(r.what || '')}</td><td>${esc(r.playlist || '—')}</td><td style="white-space:nowrap"><b>${st.label}</b></td></tr>`).join('')}
      </table>
      </div>
    </div>` : `<div class="card reveal">
      <div class="hero-top"><h3>✅ Upload Status — ${prettyDay(stDay)}${stDay === todayStr ? ' (Aaj)' : ''}</h3><span class="pill">Koi plan nahi</span></div>
      <p class="note">Is din ke liye koi planned upload nahi hai. Upar calendar se dusri date chun ke dekho.</p>
    </div>`);
  const pick = el.querySelector('#stDatePick');
  if (pick) pick.onchange = () => { if (pick.value) { stDay = pick.value; renderStatus(el); } };
  postRender(el);
}

/* ---------------- PLAYLISTS (per YouTube channel) ---------------- */
function renderPlaylists(el, key) {
  const m = ACCOUNT_META[key];
  const playlists = (DATA.playlists || []).filter((pl) => pl.accountKey === key);
  const trackedById = {};
  videosOf(key).forEach((v) => { if (v.videoId) trackedById[v.videoId] = v; });
  // Standing rule (Rajender, 2026-12-06): jis playlist me sabse latest upload
  // hua hai, wahi playlist page par sabse upar — har sync ke saath khud sort.
  const latestOf = (pl) => {
    let mx = null;
    (pl.videoIds || []).forEach((id) => {
      const tv = trackedById[id];
      if (tv && tv.publishedAt) { const t = new Date(tv.publishedAt).getTime(); if (mx == null || t > mx) mx = t; }
    });
    return mx;
  };
  playlists.sort((p, q) => {
    const lp = latestOf(p), lq = latestOf(q);
    if (lp == null && lq == null) return 0;
    if (lp == null) return 1;
    if (lq == null) return -1;
    return lq - lp;
  });
  const card = (pl) => {
    const memberIds = pl.videoIds || [];
    const shortSet = new Set(pl.shortIds || []);
    let shorts = 0, videos = 0, trackedViews = 0, viewsKnown = false;
    memberIds.forEach((id) => {
      const tv = trackedById[id];
      if (shortSet.has(id) || (tv && tv.kind === 'short')) shorts++;
      else if (tv && tv.kind === 'video') videos++;
      if (tv && isNum(tv.views)) { trackedViews += tv.views; viewsKnown = true; }
    });
    const splitKnown = shorts + videos > 0;
    return `<div class="card reveal">
      <div style="display:flex;gap:13px;align-items:center">
        ${pl.thumbnail ? `<img class="vthumb" src="${esc(pl.thumbnail)}" alt="" loading="lazy" onerror="this.style.display='none'"/>` : ''}
        <div style="min-width:0">
          <h3 style="margin:0"><a href="${esc(pl.link)}" target="_blank" rel="noopener" style="color:var(--text)">${esc(pl.title)}</a></h3>
          <p class="note" style="margin-top:3px">${esc(m.name)} ${esc(m.handle)} • <a href="${esc(pl.link)}" target="_blank" rel="noopener">YouTube par playlist kholo →</a></p>
        </div>
      </div>
      <div class="kpis" style="margin-top:13px">
        <div class="kpi"><div class="v">${fmt(pl.videoCount)}</div><div class="l">Public videos/Shorts</div></div>
        <div class="kpi"><div class="v">${splitKnown ? fmt(shorts) : '—'}</div><div class="l">Shorts (tracked members me)</div></div>
        <div class="kpi"><div class="v">${splitKnown ? fmt(videos) : '—'}</div><div class="l">Videos (tracked members me)</div></div>
        <div class="kpi"><div class="v">${fmt(pl.views)}</div><div class="l">Playlist views</div></div>
        <div class="kpi"><div class="v">${viewsKnown ? fmt(trackedViews) : '—'}</div><div class="l">Views — tracked members par</div></div>
        <div class="kpi"><div class="v">—</div><div class="l">Likes (YouTube public nahi deta)</div></div>
        <div class="kpi"><div class="v">—</div><div class="l">Pending / waiting (public nahi)</div></div>
        <div class="kpi"><div class="v">—</div><div class="l">Scheduled (public nahi)</div></div>
      </div>
    </div>`;
  };
  el.innerHTML = playlists.length
    ? `<div style="display:flex;flex-direction:column;gap:16px">${playlists.map(card).join('')}</div>
       <p class="note" style="margin-top:14px">ℹ️ Ye ${esc(m.name)} ${esc(m.handle)} ke saare public playlists hain, YouTube ke public playlists page se liye gaye. Public ginati aur playlist views YouTube jo dikhata hai wahi hain. Likes, pending/waiting aur scheduled ki ginati YouTube public nahi deta — isliye “—”, andaz se nahi bhara gaya.</p>`
    : `<div class="empty">Abhi ${esc(m.name)} ke playlists ka data collected nahi hai — data refresh hote hi yahan saare public playlists dikhenge.</div>`;
  postRender(el);
}

/* ---------------- YouTube / Instagram (platform page + account detail) ---------------- */
function platformPage(el, platform) {
  const openKey = uiState.platform[platform];
  const keys = ACCOUNT_ORDER.filter((k) => ACCOUNT_META[k].platform === platform);
  if (openKey && keys.includes(openKey)) { accountDetail(el, openKey, platform); return; }
  el.innerHTML = keys.map((key) => {
    const vids = sortedByDate(videosOf(key));
    return `<div class="section" style="margin-top:0">
      <div class="grid" style="grid-template-columns:1fr">${accountCard(key)}</div>
      <div style="margin-top:12px"><button class="btn" data-open="${key}">Poora detail dekho →</button></div>
      ${platform === 'youtube' ? `<div class="section"><div class="section-head"><h2>🕒 Latest uploads</h2></div>
        ${vids.length ? `<div class="vlist">${vids.slice(0, 5).map((v) => videoRow(v)).join('')}</div>` : '<div class="empty">No uploads tracked yet.</div>'}</div>`
      : `<div class="card" style="margin-top:16px"><h3>About this data</h3>
        <p style="color:var(--muted);font-size:14px;line-height:1.65;margin-top:6px">
          Instagram does not publish per-Reel views, likes or comments publicly, and profile counts are
          only shown when Instagram serves them to anonymous visitors. Anything unavailable is shown
          as “—” — never estimated or invented. ${account(key).error ? '<br/>Last check: ' + esc(account(key).error) : ''}
        </p></div>`}
    </div>`;
  }).join('<div style="height:14px"></div>');
  $$('[data-open]', el).forEach((b) => (b.onclick = () => { uiState.platform[platform] = b.dataset.open; render(); window.scrollTo({ top: 0 }); }));
  wireTop3(el);
  postRender(el);
}
function accountDetail(el, key, platform, fromHome) {
  const a = account(key), m = ACCOUNT_META[key];
  const vids = sortedByDate(videosOf(key));
  // Rank by views where they exist, else by likes (Instagram recorded data).
  const rankMetric = byViews(vids).length ? 'views' : 'likes';
  const top = byMetric(vids, rankMetric).slice(0, 5);
  const today = todayKey(0);
  const bestToday = byMetric(vids.filter((v) => dayKey(v.publishedAt) === today), rankMetric)[0] || null;
  const weekVids = vids.filter((v) => { const dk = dayKey(v.publishedAt); return dk && dk >= todayKey(6) && dk <= today; });
  const bestWeek = byMetric(weekVids, rankMetric)[0] || null;
  const kindMap = {};
  vids.forEach((v) => { kindMap[v.kind || 'video'] = (kindMap[v.kind || 'video'] || 0) + 1; });
  const seriesMap = {};
  vids.forEach((v) => { const s = seriesOf(v.title); seriesMap[s] = seriesMap[s] || { count: 0, latest: 0 }; seriesMap[s].count++; seriesMap[s].latest = Math.max(seriesMap[s].latest, episodeOf(v.title) || 0); });
  const seriesRows = Object.entries(seriesMap).map(([s, x]) => ({ s, ...x })).sort((a, b) => b.count - a.count).slice(0, 6);
  const trendPts = (DATA.history || []).filter((h) => h.accounts && h.accounts[key] && isNum(h.accounts[key].followers))
    .map((h) => ({ x: dayKey(h.collectedAt), y: h.accounts[key].followers }));
  // collapse to one point per day (last value of the day)
  const trendByDay = {};
  trendPts.forEach((p) => { if (p.x) trendByDay[p.x] = p.y; });
  const trendDays = Object.keys(trendByDay).sort();
  const bestRow = (label, v) => v ? `<div class="rec-row"><span>${label}</span><b style="text-align:right;max-width:62%">${esc(v.title.slice(0, 46))}${v.title.length > 46 ? '…' : ''} — ${fmt(v[rankMetric])} ${rankMetric}</b></div>` : `<div class="rec-row"><span>${label}</span><b>—</b></div>`;
  el.innerHTML = `
    <button class="btn ghost" id="backBtn">${fromHome ? '← Home' : '← Saare ' + (platform === 'youtube' ? 'channels' : 'accounts')}</button>
    <div class="grid" style="grid-template-columns:1fr;margin-top:14px">${accountCard(key)}</div>
    <div class="grid two" style="margin-top:16px">
      <div><div class="section-head"><h2>🏆 Top uploads</h2></div>
        ${top.length ? `<div class="vlist">${top.map((v, i) => videoRow(v, { rank: i + 1, metric: rankMetric })).join('')}</div>` : '<div class="empty">No ranked data yet.</div>'}</div>
      <div><div class="section-head"><h2>🕒 Latest uploads</h2></div>
        ${vids.length ? `<div class="vlist">${vids.slice(0, 8).map((v) => videoRow(v, { metric: rankMetric })).join('')}</div>` : '<div class="empty">No uploads tracked yet.</div>'}</div>
    </div>
    <div class="grid two" style="margin-top:16px">
      <div class="card reveal"><h3>🏅 Best — aaj aur is hafte</h3>
        ${bestRow('Best today', bestToday)}
        ${bestRow('Best this week', bestWeek)}
        <h4 class="sub-h" style="margin-top:16px">🎞️ Format breakdown</h4>
        ${Object.entries(kindMap).map(([k, n]) => `<div class="rec-row"><span>${esc(k)}</span><b>${n} uploads</b></div>`).join('') || '<div class="empty">No uploads tracked.</div>'}
      </div>
      <div class="card reveal"><h3>📚 Series breakdown</h3>
        ${seriesRows.length ? seriesRows.map((r) => `<div class="rec-row"><span>${esc(r.s)}</span><b>${r.count} uploads${r.latest ? ` • latest Ep/Part ${r.latest}` : ''}</b></div>`).join('') : '<div class="empty">Series data abhi nahi.</div>'}
        <h4 class="sub-h" style="margin-top:16px">📈 ${platform === 'youtube' ? 'Subscribers' : 'Followers'} trend (recorded)</h4>
        ${trendDays.length >= 2 ? `<div class="chart-box" style="box-shadow:none;padding:10px">${lineChart([{ label: m.name + ' ' + m.handle, color: m.color, points: trendDays.map((d) => ({ x: d, y: trendByDay[d] })) }], 560, 170)}</div>` : `<p class="note">Trend ke liye kam se kam 2 recorded din chahiye — abhi ${trendDays.length} din recorded hai.</p>`}
      </div>
    </div>
    ${platform === 'instagram' ? `<div class="card" style="margin-top:16px"><h3>About this data</h3>
      <p style="color:var(--muted);font-size:14px;line-height:1.65;margin-top:6px">Instagram public data limited hai — per-Reel views platform public nahi deta, isliye ranking likes par hai (recorded asli counts). Jo number kahin recorded nahi, woh “—” dikhta hai. ${a.error ? '<br/>Last check: ' + esc(a.error) : ''}</p></div>` : ''}`;
  $('#backBtn').onclick = () => { if (fromHome) { page = 'home'; location.hash = 'home'; render(); window.scrollTo({ top: 0 }); } else { uiState.platform[platform] = null; render(); } };
  wireTop3(el);
  postRender(el);
}

/* ---------------- DAY-WISE (mirror: Date Navigator, Din ka summary, Din ka graph, Is din ke uploads, multi-day) ---------------- */
function dayVidsAll(day) { return (DATA.videos || []).filter((v) => dayKey(v.publishedAt) === day); }
/* Per-day metric from tracked uploads. Views: summed (uploads without a
 * public view count add 0, as before). Likes/comments: summed ONLY over
 * uploads where the value is actually known (Instagram recorded data) —
 * null when nothing is known, never padded with invented zeros.
 * Score: views+likes+comments over known values (the private dashboard's
 * composite), null when nothing at all is known that day. */
function knownSum(vids, metric) {
  const known = vids.filter((v) => isNum(v[metric]));
  return known.length ? known.reduce((s, v) => s + v[metric], 0) : null;
}
function dayMetric(day, metric) {
  const dv = dayVidsAll(day);
  if (metric === 'uploads') return dv.length;
  if (metric === 'views') return dv.reduce((s, v) => s + (v.views || 0), 0);
  if (metric === 'likes' || metric === 'comments') return knownSum(dv, metric);
  if (metric === 'score') {
    const parts = ['views', 'likes', 'comments'].map((mm) => knownSum(dv, mm)).filter((x) => x != null);
    return parts.length ? parts.reduce((s, x) => s + x, 0) : null;
  }
  return null;
}
function renderDaywise(el) {
  const st = uiState.daywise;
  const selDay = todayKey(st.dayOffset);
  const days14 = []; for (let i = 13; i >= 0; i--) days14.push(todayKey(i));
  const dv = dayVidsAll(selDay);
  const best = byViews(dv)[0] || null;
  const metricOk = metricHasData(st.metric, days14);
  const last7 = []; for (let i = 6; i >= 0; i--) last7.push(todayKey(i));
  const maxBar = Math.max(1, ...last7.map((d) => dayVidsAll(d).length));
  let list = dv.slice();
  if (st.type === 'short') list = list.filter((v) => v.kind === 'short');
  if (st.type === 'video') list = list.filter((v) => v.kind === 'video');
  if (st.type === 'reel') list = list.filter((v) => v.kind === 'reel');
  list.sort((a, b) => st.sort === 'views' ? (b.views || 0) - (a.views || 0) : new Date(b.publishedAt) - new Date(a.publishedAt));
  // multi-day range
  const f = st.from || todayKey(6), t = st.to || todayKey(0);
  const rangeDays = [];
  for (let d = new Date(f + 'T12:00:00+05:30'); dayKey(d.toISOString()) <= t && rangeDays.length < 62; d = new Date(d.getTime() + 864e5)) rangeDays.push(dayKey(d.toISOString()));

  el.innerHTML = `
    <div class="card reveal">
      <h3>🧭 Date Navigator</h3>
      <div class="datenav">
        <button class="btn ghost" id="dwPrev">← Pichla din</button>
        <div class="datenav-mid">
          <div class="datenav-day">${st.dayOffset === 0 ? 'Aaj' : prettyDay(selDay)}</div>
          <div class="datenav-sub">${prettyDay(selDay)} • ${dv.length} uploads</div>
        </div>
        <button class="btn ghost" id="dwNext" ${st.dayOffset === 0 ? 'disabled style="opacity:.4"' : ''}>Agla din →</button>
      </div>
      <div class="daybars">${last7.map((d) => { const n = dayVidsAll(d).length; return `<button class="daybar ${d === selDay ? 'on' : ''}" data-day="${d}"><span class="db-fill" style="height:${Math.round((n / maxBar) * 100)}%"></span><span class="db-lab">${d.slice(8)}/${d.slice(5, 7)}</span><span class="db-n">${n}</span></button>`; }).join('')}</div>
      <div class="controls" style="margin-top:12px;margin-bottom:0">
        <input type="date" id="dwDate" value="${selDay}" max="${todayKey(0)}"/>
        <div class="daychips">${[0, 1, 2, 6, 13].map((o) => `<button class="chip ${st.dayOffset === o ? 'on' : ''}" data-off="${o}">${o === 0 ? 'Aaj' : o === 1 ? 'Kal' : o + ' din pehle'}</button>`).join('')}</div>
      </div>
    </div>

    <div class="section">
      <div class="section-head"><h2>📋 Din ka summary</h2></div>
      <div class="kpis">
        <div class="kpi"><div class="v">${dv.length}</div><div class="l">Uploads is din (kul ginati)</div></div>
        <div class="kpi"><div class="v">${fmt(dayMetric(selDay, 'views'))}</div><div class="l">Views — is din ke uploads par</div></div>
        <div class="kpi"><div class="v">${dayMetric(selDay, 'likes') == null ? '—' : fmt(dayMetric(selDay, 'likes'))}</div><div class="l">Likes — jahan recorded hai</div></div>
        <div class="kpi"><div class="v">${dayMetric(selDay, 'comments') == null ? '—' : fmt(dayMetric(selDay, 'comments'))}</div><div class="l">Comments — jahan recorded hai</div></div>
      </div>
      ${best ? `<div class="card" style="margin-top:14px"><h3>🏆 Din ka best upload</h3><div class="vlist" style="margin-top:10px">${videoRow(best)}</div></div>` : ''}
      <div class="grid accounts" style="margin-top:14px">
        ${ACCOUNT_ORDER.map((k) => { const kv = dv.filter((v) => v.accountKey === k); const fl = dayFollowers(k, selDay); const fd = dayFollowersDelta(k, selDay); return `<div class="stat" style="padding:14px"><div class="v">${kv.length} uploads</div><div class="l">${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)} • ${fmt(kv.reduce((s, v) => s + (v.views || 0), 0))} views${fl != null ? ` • ${fmt(fl)} ${ACCOUNT_META[k].platform === 'youtube' ? 'subscribers' : 'followers'} (recorded)${fd != null && fd !== 0 ? ` • badlav ${fd > 0 ? '+' : ''}${fmt(fd)} pichle record se` : ''}` : ''}</div></div>`; }).join('')}
      </div>
    </div>

    <div class="section">
      <div class="section-head"><h2>📈 Din ka graph</h2>
        <div class="seg" id="dwMetric">
          ${['views', 'likes', 'comments', 'uploads', 'score'].map((mm) => `<button data-m="${mm}" class="${st.metric === mm ? 'on' : ''}">${mm[0].toUpperCase() + mm.slice(1)}</button>`).join('')}
        </div>
      </div>
      ${metricOk ? `<div class="chart-box">${lineChart(ACCOUNT_ORDER.map((k) => ({ label: ACCOUNT_META[k].name + ' ' + ACCOUNT_META[k].handle, color: ACCOUNT_META[k].color, points: days14.map((d) => ({ x: d, y: dv0(k, d, st.metric) })) })), 860, 250)}</div>
      <p class="note">Har line ek hi account ki hai — koi combined total nahi dikhaya gaya.</p>`
      : `<div class="empty">“${st.metric}” ka is range me koi recorded data nahi mila — isliye graph nahi banaya gaya. Jahan data recorded hai (jaise Instagram ke likes/comments), wahan graph asli numbers se banta hai.</div>`}
    </div>

    <div class="section">
      <div class="section-head"><h2>🎞️ Is din ke uploads</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <select id="dwType"><option value="all" ${st.type === 'all' ? 'selected' : ''}>Sab types</option><option value="short" ${st.type === 'short' ? 'selected' : ''}>Shorts</option><option value="video" ${st.type === 'video' ? 'selected' : ''}>Videos</option><option value="reel" ${st.type === 'reel' ? 'selected' : ''}>Reels</option></select>
          <select id="dwSort"><option value="new" ${st.sort === 'new' ? 'selected' : ''}>Newest first</option><option value="views" ${st.sort === 'views' ? 'selected' : ''}>Most views</option></select>
          <button class="btn ghost" id="dwCsv">⬇ CSV export</button>
        </div>
      </div>
      ${list.length ? `<div class="vlist">${list.map((v) => videoRow(v)).join('')}</div>` : '<div class="empty">Is din is filter me koi upload nahi.</div>'}
    </div>

    <div class="section">
      <div class="section-head"><h2>🗓️ Multi-day report</h2>
        <div class="daychips">${[['7', 'Last 7 days'], ['14', 'Last 14 days'], ['30', 'Last 30 days']].map(([p, l]) => `<button class="chip ${st.preset === p ? 'on' : ''}" data-preset="${p}">${l}</button>`).join('')}</div>
      </div>
      <div class="controls">
        <label class="flab">From <input type="date" id="mdFrom" value="${f}" max="${todayKey(0)}"/></label>
        <label class="flab">To <input type="date" id="mdTo" value="${t}" max="${todayKey(0)}"/></label>
        <button class="btn ghost" id="mdCsv">⬇ Summary CSV</button>
      </div>
      ${metricOk ? `<div class="chart-box">${lineChart(ACCOUNT_ORDER.map((k) => ({ label: ACCOUNT_META[k].name + ' ' + ACCOUNT_META[k].handle, color: ACCOUNT_META[k].color, points: rangeDays.map((d) => ({ x: d, y: dv0(k, d, st.metric) })) })), 860, 220)}</div>` : ''}
      <div class="card" style="margin-top:14px">
        <div class="tscroll">
        <table class="cmp"><tr><th>Din</th>${ACCOUNT_ORDER.map((k) => `<th>${esc(ACCOUNT_META[k].handle)} uploads</th><th>${esc(ACCOUNT_META[k].handle)} views</th>`).join('')}</tr>
        ${rangeDays.slice().reverse().map((d) => `<tr><td>${prettyDay(d)}</td>${ACCOUNT_ORDER.map((k) => { const dd = dayVidsAll(d).filter((v) => v.accountKey === k); return `<td>${dd.length}</td><td>${fmt(dd.reduce((s, v) => s + (v.views || 0), 0))}</td>`; }).join('')}</tr>`).join('')}
        </table>
        </div>
      </div>
    </div>`;

  const go = (off) => { uiState.daywise.dayOffset = Math.max(0, off); render(); };
  $('#dwPrev').onclick = () => go(st.dayOffset + 1);
  const nx = $('#dwNext'); if (nx) nx.onclick = () => go(st.dayOffset - 1);
  $$('.daybar', el).forEach((b) => (b.onclick = () => { const diff = Math.round((new Date(todayKey(0) + 'T12:00:00+05:30') - new Date(b.dataset.day + 'T12:00:00+05:30')) / 864e5); go(diff); }));
  $$('.daychips .chip[data-off]', el).forEach((b) => (b.onclick = () => go(parseInt(b.dataset.off, 10))));
  $('#dwDate').onchange = (e) => { if (e.target.value) { const diff = Math.round((new Date(todayKey(0) + 'T12:00:00+05:30') - new Date(e.target.value + 'T12:00:00+05:30')) / 864e5); go(Math.max(0, diff)); } };
  $$('#dwMetric button', el).forEach((b) => (b.onclick = () => { uiState.daywise.metric = b.dataset.m; render(); }));
  $('#dwType').onchange = (e) => { uiState.daywise.type = e.target.value; render(); };
  $('#dwSort').onchange = (e) => { uiState.daywise.sort = e.target.value; render(); };
  $('#dwCsv').onclick = () => downloadCsv('uploads-' + selDay + '.csv', [['Title', 'Account', 'Handle', 'Published (IST day)', 'Views', 'Type', 'Link'], ...list.map((v) => [v.title, ACCOUNT_META[v.accountKey].name, ACCOUNT_META[v.accountKey].handle, dayKey(v.publishedAt), isNum(v.views) ? v.views : '', v.kind || '', v.link])]);
  $$('[data-preset]', el).forEach((b) => (b.onclick = () => { const p = parseInt(b.dataset.preset, 10); uiState.daywise.preset = b.dataset.preset; uiState.daywise.from = todayKey(p - 1); uiState.daywise.to = todayKey(0); render(); }));
  $('#mdFrom').onchange = (e) => { uiState.daywise.from = e.target.value; uiState.daywise.preset = ''; render(); };
  $('#mdTo').onchange = (e) => { uiState.daywise.to = e.target.value; uiState.daywise.preset = ''; render(); };
  $('#mdCsv').onclick = () => downloadCsv('daywise-summary.csv', [['Day', ...ACCOUNT_ORDER.flatMap((k) => [ACCOUNT_META[k].handle + ' uploads', ACCOUNT_META[k].handle + ' views'])], ...rangeDays.map((d) => [d, ...ACCOUNT_ORDER.flatMap((k) => { const dd = dayVidsAll(d).filter((v) => v.accountKey === k); return [dd.length, dd.reduce((s, v) => s + (v.views || 0), 0)]; })])]);
  postRender(el);
}
function dv0(key, day, metric) {
  const kv = videosOf(key).filter((v) => dayKey(v.publishedAt) === day);
  if (metric === 'uploads') return kv.length;
  if (metric === 'views') return kv.reduce((s, v) => s + (v.views || 0), 0);
  if (metric === 'likes' || metric === 'comments') return knownSum(kv, metric);
  if (metric === 'score') {
    const parts = ['views', 'likes', 'comments'].map((mm) => knownSum(kv, mm)).filter((x) => x != null);
    return parts.length ? parts.reduce((s, x) => s + x, 0) : null;
  }
  return null;
}
/* True when at least one account has at least one known point for the metric
 * in the given day range — otherwise the honest no-data note is shown. */
function metricHasData(metric, days) {
  return ACCOUNT_ORDER.some((k) => days.some((d) => dv0(k, d, metric) != null));
}

/* ---------------- POORA DEKHO ---------------- */
const PIPELINES = [
  { name: 'Skibidi Toilet', icon: '🚽', series: 'Skibidi Toilet', accounts: ['yt_hindi'], target: 10, when: 'Hindi YouTube: roz 10 Shorts — 7:00 AM, 8:20 AM, 9:40 AM, 11:00 AM, 12:20 PM, 1:40 PM, 3:00 PM, 4:20 PM, 5:40 PM, 7:00 PM' },
  { name: 'OddBloxx', icon: '🧱', series: null, accounts: ['yt_enjoy', 'yt_hindi'], target: null, when: 'YouTube (dono channels): roz 5 uploads per channel, 7:00 AM – 9:00 PM ke beech slot-wise' },
  { name: 'Main Tenu Phir Milangi', icon: '❤️', series: 'Main Tenu Phir Milangi', accounts: ACCOUNT_ORDER, target: 2, when: 'Chaaron accounts: roz 2 parts — 11:00 AM + 4:00 PM' },
  { name: 'GTA — MasterNGTA', icon: '🚗', series: 'GTA', accounts: ACCOUNT_ORDER, target: 1, when: 'Chaaron accounts: roz 1 video — raat 8:33 PM' },
  { name: 'Panchayat Web Series', icon: '🎬', series: 'Panchayat', accounts: ACCOUNT_ORDER, target: 2, when: 'Chaaron accounts: roz 2 parts — subah 8:00 AM + shaam 6:00 PM (source: Instagram @khush.mod.owner)' },
];
function renderPooraDekho(el) {
  const today = todayKey(0);
  const all = sortedByDate(DATA.videos || []);
  const latest = all[0] || null;
  el.innerHTML = `
    <div class="card reveal">
      <div class="hero-top"><h3>⚡ Abhi latest</h3><span class="pill live"><span class="pulse-dot"></span>LIVE</span></div>
      ${latest ? `<div class="vlist" style="margin-top:10px">${videoRow(latest)}</div>
      <p class="note">Sabse naya upload • ${esc(ACCOUNT_META[latest.accountKey].name)} ${esc(ACCOUNT_META[latest.accountKey].handle)} • ${timeAgo(latest.publishedAt)}</p>`
      : '<div class="empty">Abhi koi upload tracked nahi hai.</div>'}
      <p class="note" style="margin-top:10px">ℹ️ Live upload ka kaam Rajender ke private Muse dashboard me chalta hai. Ye public page sirf public data dikhata hai — isliye “abhi chal raha kaam” yahan imaandari se “koi live kaam public nahi” mana jayega; neeche har pipeline ka schedule aur aaj ka asli status hai.</p>
      <div class="today-per" style="margin-top:10px">${ACCOUNT_ORDER.map((k) => `<span>${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)}: <b>${videosOf(k).filter((v) => dayKey(v.publishedAt) === today).length}</b> uploads aaj</span>`).join('')}</div>
    </div>
    <div class="grid two" style="margin-top:18px">
      ${PIPELINES.map((p) => {
        let statusHtml = '';
        if (p.series && p.target) {
          statusHtml = p.accounts.map((k) => {
            const n = videosOf(k).filter((v) => dayKey(v.publishedAt) === today && seriesOf(v.title) === p.series).length;
            const pct = Math.min(100, Math.round((n / p.target) * 100));
            return `<div class="prog-row"><span class="prog-lab">${esc(ACCOUNT_META[k].handle)}</span><div class="mile-bar prog-bar"><div class="mile-fill anim" style="width:${pct}%"></div></div><span class="prog-val">${n}/${p.target} aaj</span></div>`;
          }).join('');
        } else {
          statusHtml = p.accounts.map((k) => `<div class="prog-row"><span class="prog-lab">${esc(ACCOUNT_META[k].handle)}</span><span class="prog-val">${videosOf(k).filter((v) => dayKey(v.publishedAt) === today).length} uploads aaj (kul)</span></div>`).join('') +
            '<p class="note">Is series ki aaj ki ginati title se pakki taur par alag nahi hoti, isliye channel ke kul aaj ke uploads dikhaye hain.</p>';
        }
        return `<div class="card reveal"><h3>${p.icon} ${esc(p.name)}</h3>
          <p style="color:var(--muted);font-size:13.5px;line-height:1.6">${esc(p.when)}</p>
          <div style="margin-top:10px">${statusHtml}</div></div>`;
      }).join('')}
    </div>`;
  postRender(el);
}

/* ---------------- PANCHAYAT PAGE ---------------- */
function renderPanchayat(el) {
  const prog = panchayatProgress();
  const slots = panchayatTodaySlots();
  const pct = Math.min(100, Math.round((prog.uploadedParts / prog.total) * 100));
  const latest = sortedByDate(panchayatVideos())[0] || null;
  const sections = ACCOUNT_ORDER.map((key) => {
    const m = ACCOUNT_META[key];
    const vids = panchayatVideos(key).slice().sort((a, b) => {
      const pa = panchayatPart(a.title), pb = panchayatPart(b.title);
      if (pa != null && pb != null) return pa - pb;
      if (pa != null) return -1;
      if (pb != null) return 1;
      return new Date(a.publishedAt) - new Date(b.publishedAt);
    });
    const rowsHtml = vids.map((v) => {
      const p = panchayatPart(v.title);
      return `<tr>
        <td>${p != null ? 'Part ' + p : '—'}</td>
        <td><a href="${esc(v.link)}" target="_blank" rel="noopener">${esc(v.title)}</a></td>
        <td>${v.publishedAt ? prettyDay(dayKey(v.publishedAt)) + ' • ' + fmtTimeIST(v.publishedAt) + ' IST' : '—'}</td>
        <td>${fmt(v.views)}</td><td>${fmt(v.likes)}</td><td>${fmt(v.comments)}</td>
      </tr>`;
    }).join('');
    return `<div class="section">
      <div class="section-head"><h2>${m.platform === 'youtube' ? '▶️' : '📸'} ${esc(m.name)} ${esc(m.handle)}</h2><span class="hint">${vids.length} Panchayat uploads</span></div>
      ${vids.length ? `<div class="card reveal"><div class="tscroll"><table class="cmp">
        <tr><th>Part</th><th>Title</th><th>Uploaded (IST)</th><th>Views</th><th>Likes</th><th>Comments</th></tr>
        ${rowsHtml}</table></div>
        ${m.platform === 'instagram' ? '<p class="note">Instagram per-Reel views public nahi deta — isliye Views “—” hai; likes/comments sirf wahi dikhte hain jo recorded hain.</p>' : ''}
      </div>` : '<div class="empty">Abhi is account par koi Panchayat upload nahi hua.</div>'}
    </div>`;
  }).join('');
  el.innerHTML = `
    <div class="card reveal">
      <div class="hero-top"><h3>🎬 Panchayat Web Series — Season 5</h3><span class="pill live"><span class="pulse-dot"></span>LIVE</span></div>
      <p style="color:var(--muted);font-size:13.5px;line-height:1.65;margin-top:6px">Source: Instagram <b style="color:var(--text)">@khush.mod.owner</b> ke clips — best quality me download, bilkul same length, full SEO ke saath chaaron accounts par post. Roz 2 parts: subah <b style="color:var(--text)">8:00 AM</b> + shaam <b style="color:var(--text)">6:00 PM</b> IST. YouTube par dono channels ki apni “Panchayat Season 5” playlist hai; Instagram par normal posts.</p>
      <div class="mile">
        <div class="mile-txt"><span>Parts uploaded: <b style="color:var(--text)">${prog.uploadedParts} / ${prog.total}</b> <span>(kul ${prog.totalUploads} uploads — har account ki ginati neeche alag hai)</span></span><span>${pct}%</span></div>
        <div class="mile-bar"><div class="mile-fill anim" style="width:${pct}%"></div></div>
      </div>
      <div class="kpis" style="margin-top:14px">
        ${ACCOUNT_ORDER.map((k) => `<div class="kpi"><div class="v">${panchayatVideos(k).length}</div><div class="l">${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)} — Panchayat uploads</div></div>`).join('')}
      </div>
      <div class="rec-row" style="margin-top:10px"><span>Aaj ke slots (IST)</span><b>8:00 AM — ${slots.morning} uploads • 6:00 PM — ${slots.evening} uploads</b></div>
      <div class="rec-row"><span>Agla scheduled slot</span><b>${esc(slots.next)}</b></div>
      ${latest ? `<h4 class="sub-h" style="margin-top:16px">🆕 Latest Panchayat upload</h4><div class="vlist">${videoRow(latest)}</div>`
        : '<div class="empty" style="margin-top:14px">Abhi koi Panchayat upload nahi hua — pehla upload aaj hoga (Part 1).</div>'}
    </div>
    ${sections}`;
  postRender(el);
}

/* ---------------- GTA PAGE (mirror of the private dashboard's GTA view) ---------------- */
function renderGta(el) {
  const all = gtaVideos();
  const latest = sortedByDate(all)[0] || null;
  const sections = ACCOUNT_ORDER.map((key) => {
    const m = ACCOUNT_META[key];
    const vids = gtaVideos(key).slice().sort((a, b) => {
      const pa = partOf(a.title), pb = partOf(b.title);
      if (pa != null && pb != null) return pa - pb;
      if (pa != null) return -1;
      if (pb != null) return 1;
      return new Date(a.publishedAt) - new Date(b.publishedAt);
    });
    const rowsHtml = vids.map((v) => {
      const p = partOf(v.title);
      return `<tr>
        <td>${p != null ? 'Part ' + p : '—'}</td>
        <td><a href="${esc(v.link)}" target="_blank" rel="noopener">${esc(v.title)}</a></td>
        <td>${v.publishedAt ? prettyDay(dayKey(v.publishedAt)) + ' • ' + fmtTimeIST(v.publishedAt) + ' IST' : '—'}</td>
        <td>${fmt(v.views)}</td><td>${fmt(v.likes)}</td><td>${fmt(v.comments)}</td>
      </tr>`;
    }).join('');
    return `<div class="section">
      <div class="section-head"><h2>${m.platform === 'youtube' ? '▶️' : '📸'} ${esc(m.name)} ${esc(m.handle)}</h2><span class="hint">${vids.length} GTA uploads</span></div>
      ${vids.length ? `<div class="card reveal"><div class="tscroll"><table class="cmp">
        <tr><th>Part</th><th>Title</th><th>Uploaded (IST)</th><th>Views</th><th>Likes</th><th>Comments</th></tr>
        ${rowsHtml}</table></div>
        ${m.platform === 'instagram' ? '<p class="note">Instagram per-Reel views public nahi deta — isliye Views “—” hai; likes/comments sirf wahi dikhte hain jo recorded hain.</p>' : ''}
      </div>` : '<div class="empty">Abhi is account par koi GTA upload nahi hua.</div>'}
    </div>`;
  }).join('');
  el.innerHTML = `
    <div class="card reveal">
      <div class="hero-top"><h3>🚗 GTA — MasterNGTA</h3><span class="pill live"><span class="pulse-dot"></span>LIVE</span></div>
      <p style="color:var(--muted);font-size:13.5px;line-height:1.65;margin-top:6px">Source: Instagram <b style="color:var(--text)">@masterngta</b> ke GTA 5 / FiveM clips — full transform + full SEO ke saath chaaron accounts par post. Roz 1 video: raat <b style="color:var(--text)">8:33 PM</b> IST. Ye series jaari hai — source par abhi aur clips aate rehte hain, isliye kul parts ka koi fixed total nahi hai; neeche sirf asal uploads ki ginati hai.</p>
      <div class="kpis" style="margin-top:14px">
        ${ACCOUNT_ORDER.map((k) => `<div class="kpi"><div class="v">${gtaVideos(k).length}</div><div class="l">${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)} — GTA uploads</div></div>`).join('')}
      </div>
      <div class="rec-row" style="margin-top:10px"><span>Kul GTA uploads (chaaron accounts, alag-alag ginati upar hai)</span><b>${all.length}</b></div>
      <div class="rec-row"><span>Roz ka slot</span><b>1 video — raat 8:33 PM IST</b></div>
      ${latest ? `<h4 class="sub-h" style="margin-top:16px">🆕 Latest GTA upload</h4><div class="vlist">${videoRow(latest)}</div>`
        : '<div class="empty" style="margin-top:14px">Abhi koi GTA upload tracked nahi hai.</div>'}
    </div>
    ${sections}`;
  postRender(el);
}

/* ---------------- COMMUNITY POSTS PAGE (day-wise) ---------------- */
function communityOptionHtml(option) {
  const voteBits = [];
  if (isNum(option.votes)) voteBits.push(fmt(option.votes) + ' votes');
  if (isNum(option.votePercentage)) voteBits.push(fmt(option.votePercentage) + '%');
  else if (isNum(option.voteRatio)) voteBits.push(Math.round(option.voteRatio * 100) + '%');
  return `<div style="min-width:0">
    ${option.image ? `<img src="${esc(option.image)}" alt="" loading="lazy" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;display:block"/>` : ''}
    <div style="font-weight:700;margin-top:8px;line-height:1.35">${esc(option.text)}</div>
    ${voteBits.length ? `<div class="note">${voteBits.join(' • ')}</div>` : ''}
  </div>`;
}
function communityPostCard(post) {
  const meta = ACCOUNT_META[post.accountKey] || { name: post.accountKey, handle: '' };
  const options = Array.isArray(post.options) ? post.options : [];
  return `<div class="card reveal" style="margin-top:14px">
    <div class="hero-top"><h3>${esc(post.topic || 'Community post')}</h3><span class="pill yt">▶ ${esc(meta.name)}</span></div>
    <p class="note">${esc(meta.handle)} • ${post.publishedAt ? prettyDay(dayKey(post.publishedAt)) + ' • ' + fmtTimeIST(post.publishedAt) + ' IST' : esc(post.publishedText || 'Time recorded nahi')}</p>
    ${post.text ? `<p style="color:var(--muted);font-size:14px;line-height:1.65;margin-top:8px">${esc(post.text).replace(/\n/g, '<br/>')}</p>` : ''}
    ${post.image ? `<img src="${esc(post.image)}" alt="" loading="lazy" style="width:100%;max-height:420px;object-fit:cover;border-radius:14px;margin-top:14px;display:block"/>` : ''}
    ${options.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:14px;margin-top:16px">${options.map(communityOptionHtml).join('')}</div>` : ''}
    <div class="kpis" style="margin-top:16px">
      <div class="kpi"><div class="v">👁️ ${fmt(post.impressions)}</div><div class="l">Impressions</div></div>
      <div class="kpi"><div class="v">❤️ ${fmt(post.likes)}</div><div class="l">Likes</div></div>
      <div class="kpi"><div class="v">💬 ${fmt(post.comments)}</div><div class="l">Comments</div></div>
      <div class="kpi"><div class="v">🗳️ ${fmt(post.totalVotes)}</div><div class="l">Total votes</div></div>
      <div class="kpi"><div class="v">${options.length || '—'}</div><div class="l">Poll options</div></div>
    </div>
    ${post.impressionsRecordedAt ? `<p class="note">Impressions YouTube Studio Analytics se recorded • ${prettyDay(dayKey(post.impressionsRecordedAt))} • ${fmtTimeIST(post.impressionsRecordedAt)} IST</p>` : (post.impressions == null ? '<p class="note">Impressions public page par nahi milta — Studio Analytics se recorded hone par yahan dikhega.</p>' : '')}
    <div style="margin-top:14px"><a class="btn" href="${esc(post.link)}" target="_blank" rel="noopener">YouTube par post kholo →</a></div>
  </div>`;
}
function communityGraphHtml(all, keys, metric, selectedDate) {
  const graphDays = Array.from({ length: 14 }, (_, i) => todayKey(13 - i));
  const valueOf = (key, day) => {
    const posts = all.filter((post) => post.accountKey === key && dayKey(post.publishedAt) === day);
    if (metric === 'posts') return posts.length;
    return communitySum(posts, metric) || 0;
  };
  const maxValue = Math.max(1, ...graphDays.flatMap((day) => keys.map((key) => valueOf(key, day))));
  const metricLabel = { posts: 'Posts', impressions: 'Impressions', likes: 'Likes', comments: 'Comments', totalVotes: 'Votes' }[metric] || 'Posts';
  const columns = graphDays.map((day) => {
    const bars = keys.map((key) => {
      const value = valueOf(key, day);
      const height = Math.max(value ? 8 : 2, Math.round((value / maxValue) * 132));
      return `<div class="community-bar-wrap" title="${esc(ACCOUNT_META[key].name)} • ${prettyDay(day)} • ${fmt(value)} ${metricLabel}">
        <span class="community-bar-value">${fmt(value)}</span>
        <span class="community-bar" style="height:${height}px;background:${ACCOUNT_META[key].color}"></span>
      </div>`;
    }).join('');
    const shortDay = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short' }).format(new Date(day + 'T12:00:00+05:30'));
    return `<button type="button" data-community-date="${day}" class="community-day ${selectedDate === day ? 'selected' : ''}" title="${prettyDay(day)} ke posts dekho">
      <span class="community-bars">${bars}</span>
      <span class="community-day-label">${shortDay}</span>
    </button>`;
  }).join('');
  return `<div class="card reveal" style="margin-top:16px">
    <div class="hero-top"><h3>📊 Date-wise graph — ${metricLabel}</h3><span class="pill">Last 14 days</span></div>
    <p class="note">Har date ke neeche dono channels ke alag bars hain. Kisi date par click karte hi neeche sirf usi date ke posts dikhenge.</p>
    <div class="community-graph-scroll"><div class="community-graph">${columns}</div></div>
    <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:8px">${keys.map((key) => `<span style="font-size:12.5px;color:var(--muted)"><span style="color:${ACCOUNT_META[key].color}">■</span> ${esc(ACCOUNT_META[key].name)} ${esc(ACCOUNT_META[key].handle)}</span>`).join('')}</div>
  </div>`;
}
function renderCommunity(el) {
  const keys = ['yt_enjoy', 'yt_hindi'];
  const st = uiState.community;
  const all = communityPosts();
  const days = [...new Set(all.map((p) => dayKey(p.publishedAt)).filter(Boolean))].sort().reverse();
  if (st.date !== 'all' && !days.includes(st.date)) st.date = 'all';
  if (!keys.includes(st.channel)) st.channel = 'all';
  if (!['posts', 'impressions', 'likes', 'comments', 'totalVotes'].includes(st.metric)) st.metric = 'posts';
  const visibleKeys = st.channel === 'all' ? keys : [st.channel];
  const filtered = all.filter((post) =>
    (st.date === 'all' || dayKey(post.publishedAt) === st.date) &&
    (st.channel === 'all' || post.accountKey === st.channel));
  const visibleDays = st.date === 'all' ? days : [st.date];
  const undated = st.date === 'all' ? filtered.filter((p) => !dayKey(p.publishedAt)) : [];
  const daySections = visibleDays.map((day) => {
    const dayPosts = filtered.filter((p) => dayKey(p.publishedAt) === day);
    if (!dayPosts.length) return '';
    const summaryRows = visibleKeys.map((k) => {
      const posts = dayPosts.filter((p) => p.accountKey === k);
      return `<tr><td>${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)}</td><td>${posts.length}</td><td>${fmt(communitySum(posts, 'impressions'))}</td><td>${fmt(communitySum(posts, 'likes'))}</td><td>${fmt(communitySum(posts, 'comments'))}</td><td>${fmt(communitySum(posts, 'totalVotes'))}</td></tr>`;
    }).join('');
    return `<div class="section">
      <div class="section-head"><h2>📅 ${prettyDay(day)}</h2><span class="hint">${dayPosts.length} community posts upload hue</span></div>
      <div class="card reveal"><div class="tscroll"><table class="cmp">
        <tr><th>Channel</th><th>Posts</th><th>Impressions</th><th>Likes</th><th>Comments</th><th>Votes</th></tr>
        ${summaryRows}
      </table></div></div>
      ${dayPosts.map(communityPostCard).join('')}
    </div>`;
  }).join('');
  const metricButtons = [['posts', 'Posts'], ['impressions', 'Impressions'], ['likes', 'Likes'], ['comments', 'Comments'], ['totalVotes', 'Votes']]
    .map(([metric, label]) => `<button type="button" data-community-metric="${metric}" class="${st.metric === metric ? 'on' : ''}">${label}</button>`).join('');
  el.innerHTML = `
    <div class="card reveal">
      <div class="hero-top"><h3>🗳️ Community Posts</h3><span class="pill live"><span class="pulse-dot"></span>Har 2 ghante</span></div>
      <p style="color:var(--muted);font-size:13.5px;line-height:1.65;margin-top:6px">Enjoy Multi Games aur Hindi Studio dono YouTube channels ke community image polls. Date filter se kisi bhi date ke uploads aur har post ki poori information dekho — topic, options ki pics, impressions, likes, comments aur votes ke saath.</p>
      <div class="controls" style="margin-top:14px">
        <label class="flab">📅 Date filter
          <select id="communityDate">
            <option value="all" ${st.date === 'all' ? 'selected' : ''}>Sab dates (${all.length} posts)</option>
            ${days.map((day) => `<option value="${day}" ${st.date === day ? 'selected' : ''}>${prettyDay(day)} — ${all.filter((p) => dayKey(p.publishedAt) === day).length} posts</option>`).join('')}
          </select>
        </label>
        <label class="flab">▶ Channel
          <select id="communityChannel">
            <option value="all" ${st.channel === 'all' ? 'selected' : ''}>Dono channels</option>
            ${keys.map((k) => `<option value="${k}" ${st.channel === k ? 'selected' : ''}>${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)}</option>`).join('')}
          </select>
        </label>
        <div class="flab">📊 Graph metric<div class="seg" id="communityMetric">${metricButtons}</div></div>
      </div>
      <p class="note" style="margin-top:12px">${st.date === 'all' ? 'Sab dates ke posts dikh rahe hain.' : `<b style="color:var(--text)">${prettyDay(st.date)}</b> par kul <b style="color:var(--text)">${filtered.length} posts</b> upload hue${st.channel === 'all' ? ' (dono channels milakar filter result; channel-wise count neeche alag hai)' : ''}.`}</p>
      <div class="kpis" style="margin-top:14px">
        ${visibleKeys.map((k) => {
          const posts = filtered.filter((p) => p.accountKey === k);
          return `<div class="kpi"><div class="v">${posts.length}</div><div class="l">${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)} — posts • 👁️ ${fmt(communitySum(posts, 'impressions'))} impressions • ❤️ ${fmt(communitySum(posts, 'likes'))} • 💬 ${fmt(communitySum(posts, 'comments'))} • 🗳️ ${fmt(communitySum(posts, 'totalVotes'))}</div></div>`;
        }).join('')}
      </div>
    </div>
    ${all.length ? communityGraphHtml(all, visibleKeys, st.metric, st.date) : ''}
    ${filtered.length ? daySections : '<div class="empty" style="margin-top:16px">Is date/channel filter me koi community post nahi hai.</div>'}
    ${undated.length ? `<div class="section"><div class="section-head"><h2>🕒 Date recorded nahi</h2><span class="hint">${undated.length} posts</span></div>${undated.map(communityPostCard).join('')}</div>` : ''}`;
  const dateSelect = $('#communityDate', el);
  if (dateSelect) dateSelect.onchange = (e) => { uiState.community.date = e.target.value; render(); };
  const channelSelect = $('#communityChannel', el);
  if (channelSelect) channelSelect.onchange = (e) => { uiState.community.channel = e.target.value; render(); };
  $$('[data-community-metric]', el).forEach((b) => (b.onclick = () => { uiState.community.metric = b.dataset.communityMetric; render(); }));
  $$('[data-community-date]', el).forEach((b) => (b.onclick = () => { uiState.community.date = b.dataset.communityDate; render(); }));
  postRender(el);
}

/* ---------------- TOP CHARTS (podium + records + series leaderboard) ---------------- */
function renderCharts(el) {
  const { metric, account: acctFilter } = uiState.charts;
  let pool = (DATA.videos || []).filter((v) => isNum(v[metric]));
  if (acctFilter !== 'all') pool = pool.filter((v) => v.accountKey === acctFilter);
  pool = pool.slice().sort((a, b) => b[metric] - a[metric]);
  const top20 = pool.slice(0, 20);
  const podium = top20.slice(0, 3);
  const rest = top20.slice(3);
  // records (real, from tracked data)
  const allV = DATA.videos || [];
  const mostViewed = byViews(allV)[0] || null;
  const dayCounts = {};
  allV.forEach((v) => { const d = dayKey(v.publishedAt); if (d) dayCounts[d] = (dayCounts[d] || 0) + 1; });
  const busiest = Object.entries(dayCounts).sort((a, b) => b[1] - a[1])[0] || null;
  const seriesMap = {};
  allV.forEach((v) => { const s = seriesOf(v.title); seriesMap[s] = seriesMap[s] || { count: 0, views: 0, best: 0 }; seriesMap[s].count++; seriesMap[s].views += v.views || 0; seriesMap[s].best = Math.max(seriesMap[s].best, v.views || 0); });
  const seriesRows = Object.entries(seriesMap).map(([s, x]) => ({ s, ...x, avg: x.count ? Math.round(x.views / x.count) : 0 })).sort((a, b) => b.avg - a.avg);
  el.innerHTML = `
    <div class="controls">
      <div class="seg">
        <button data-m="views" class="${metric === 'views' ? 'on' : ''}">Views</button>
        <button data-m="likes" class="${metric === 'likes' ? 'on' : ''}">Likes</button>
        <button data-m="comments" class="${metric === 'comments' ? 'on' : ''}">Comments</button>
      </div>
      <select id="chAccount">
        <option value="all" ${acctFilter === 'all' ? 'selected' : ''}>All accounts (ranked list)</option>
        ${ACCOUNT_ORDER.map((k) => `<option value="${k}" ${k === acctFilter ? 'selected' : ''}>${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)}</option>`).join('')}
      </select>
    </div>
    ${metric !== 'views' && !pool.length ? `<div class="empty" style="margin-bottom:14px">Is metric (${metric}) ke liye abhi koi recorded public count nahi hai, isliye ranking nahi banayi gayi. Jahan data recorded hota hai — jaise Instagram uploads ke likes/comments — wahan ranking asli numbers se banti hai.</div>` : ''}
    ${podium.length ? `<div class="podium">${[podium[1], podium[0], podium[2]].filter(Boolean).map((v) => { const r = top20.indexOf(v) + 1; return `<div class="pod pod-${r} reveal"><div class="pod-medal">${['🥇', '🥈', '🥉'][r - 1]}</div><a href="${esc(v.link)}" target="_blank" rel="noopener">${v.thumbnail ? `<img src="${esc(v.thumbnail)}" alt="" loading="lazy"/>` : `<div class="pod-ph">${v.platform === 'instagram' ? '📸' : '▶️'}</div>`}</a><div class="pod-title">${esc(v.title)}</div><div class="pod-acct" style="color:${ACCOUNT_META[v.accountKey].color}">${esc(ACCOUNT_META[v.accountKey].name)} ${esc(ACCOUNT_META[v.accountKey].handle)}</div><div class="pod-views">${fmt(v[metric])} ${metric}</div><div class="pod-base"></div></div>`; }).join('')}</div>` : ''}
    ${rest.length ? `<div class="vlist">${rest.map((v, i) => videoRow(v, { rank: 4 + i, metric })).join('')}</div>` : (metric === 'views' && !top20.length ? '<div class="empty">No uploads with public views data yet.</div>' : '')}
    <div class="grid two" style="margin-top:20px">
      <div class="card reveal"><h3>🏅 Records</h3>
        <div class="rec-row"><span>Sabse zyada views (ek upload)</span><b>${mostViewed ? fmt(mostViewed.views) + ' — ' + esc(mostViewed.title.slice(0, 40)) + '…' : '—'}</b></div>
        <div class="rec-row"><span>Sabse busy din (uploads)</span><b>${busiest ? busiest[1] + ' uploads • ' + prettyDay(busiest[0]) : '—'}</b></div>
        <div class="rec-row"><span>Upload streak</span><b>${uploadStreak()} days</b></div>
        <div class="rec-row"><span>Tracked uploads (kul, ginati ke liye)</span><b>${allV.length}</b></div>
      </div>
      <div class="card reveal"><h3>📚 Series leaderboard</h3>
        ${seriesRows.length ? seriesRows.map((r, i) => `<div class="rec-row"><span>${i + 1}. ${esc(r.s)} <small style="color:var(--muted)">(${r.count} uploads)</small></span><b>avg ${fmt(r.avg)} views</b></div>`).join('') : '<div class="empty">No series data yet.</div>'}
      </div>
    </div>
    <p class="note" style="margin-top:14px">Rankings use only real public counts. A ranked list mixes accounts only as a list — every row shows its own account; no totals are combined.</p>`;
  el.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => { uiState.charts.metric = b.dataset.m; render(); }));
  $('#chAccount').onchange = (e) => { uiState.charts.account = e.target.value; render(); };
  postRender(el);
}

/* ---------------- HAFTA REPORT ---------------- */
function histFollowers(key, fromKey, toKey) {
  const hs = (DATA.history || []).filter((h) => h.accounts && h.accounts[key] && isNum(h.accounts[key].followers));
  if (!hs.length) return null;
  const inWin = hs.filter((h) => { const d = dayKey(h.collectedAt); return d >= fromKey && d <= toKey; });
  if (inWin.length < 2) return null;
  return inWin[inWin.length - 1].accounts[key].followers - inWin[0].accounts[key].followers;
}
/* Gain of any recorded account field between the first and last snapshot in
 * a window, with the actual recorded days (honest labelling). */
function histGain(key, field, fromKey, toKey) {
  const hs = (DATA.history || []).filter((h) => h.accounts && h.accounts[key] && isNum(h.accounts[key][field]))
    .filter((h) => { const d = dayKey(h.collectedAt); return d >= fromKey && d <= toKey; })
    .slice().sort((a, b) => new Date(a.collectedAt) - new Date(b.collectedAt));
  if (hs.length < 2) return null;
  const first = hs[0], last = hs[hs.length - 1];
  if (dayKey(first.collectedAt) === dayKey(last.collectedAt)) return null;
  return { gain: last.accounts[key][field] - first.accounts[key][field], fromDay: dayKey(first.collectedAt), toDay: dayKey(last.collectedAt) };
}
function renderHafta(el) {
  const streak = uploadStreak();
  const actDays = []; for (let i = 6; i >= 0; i--) actDays.push(todayKey(i));
  const maxAct = Math.max(1, ...actDays.map((d) => dayVidsAll(d).length));
  el.innerHTML = `
    <div class="card reveal" style="margin-bottom:16px">
      <div class="hero-top"><h3>📊 Hafta Report — is hafta vs pichla hafta</h3><button class="btn ghost" id="haftaCopy">📋 Summary copy karo</button></div>
      <p class="note">Upload streak: <b style="color:var(--text)">${streak} day${streak === 1 ? '' : 's'}</b> • Activity (pichle 7 din ke uploads, saare accounts ki activity ginati — number har account ke card me alag hai)</p>
      <div class="actbars">${actDays.map((d) => { const n = dayVidsAll(d).length; return `<div class="actbar"><span class="ab-n">${n}</span><div class="ab-track"><div class="ab-fill bar-anim" style="height:${Math.round((n / maxAct) * 100)}%"></div></div><span class="ab-lab">${d.slice(8)}/${d.slice(5, 7)}</span></div>`; }).join('')}</div>
    </div>
    <div class="grid two">${ACCOUNT_ORDER.map((key) => {
      const tw = weekAgg(key, 0), lw = weekAgg(key, 1);
      const m = ACCOUNT_META[key];
      const fGain = histFollowers(key, todayKey(6), todayKey(0));
      const tvGain = ACCOUNT_META[key].platform === 'youtube' ? histGain(key, 'totalViews', todayKey(6), todayKey(0)) : null;
      return `<div class="card reveal">
        <div class="acct-head">${avatarHtml(key)}<div>
          <div class="acct-name">${esc(m.name)}</div><div class="acct-handle">${esc(m.handle)} • ${m.platform}</div>
        </div></div>
        ${barPair('Uploads', tw.uploads, lw.uploads, m.color, '#475069', fmt)}
        ${barPair('Views on uploads', tw.views, lw.views, m.color, '#475069', fmtShort)}
        <div style="display:flex;gap:18px;font-size:13px;margin-top:6px;flex-wrap:wrap">
          <span>Uploads: ${deltaHtml(tw.uploads, lw.uploads)}</span>
          <span>Views: ${deltaHtml(tw.views, lw.views)}</span>
          <span>${m.platform === 'youtube' ? 'Subscribers' : 'Followers'} is hafte: <b>${fGain == null ? '— (snapshot history abhi chhoti hai)' : (fGain >= 0 ? '+' : '') + fmt(fGain)}</b></span>
          ${tvGain ? `<span>Channel total views: <b>${tvGain.gain >= 0 ? '+' : ''}${fmt(tvGain.gain)}</b> <span style="color:var(--muted)">(recorded: ${prettyDay(tvGain.fromDay)} → ${prettyDay(tvGain.toDay)})</span></span>` : ''}
        </div>
      </div>`;
    }).join('')}</div>
    <p class="note" style="margin-top:14px">Weeks run on IST calendar days (last 7 days vs the 7 before), computed from real publish dates and view counts of tracked uploads. Each account is reported separately. Followers/views ke hafte-bhar ke badlav snapshot history se aate hain — history jitni purani hogi, utna pakka data.</p>`;
  $('#haftaCopy').onclick = () => {
    const lines = ACCOUNT_ORDER.map((k) => { const tw = weekAgg(k, 0), lw = weekAgg(k, 1); const m = ACCOUNT_META[k]; return `${m.name} (${m.handle}): is hafte ${tw.uploads} uploads, ${fmt(tw.views)} views | pichla hafta ${lw.uploads} uploads, ${fmt(lw.views)} views`; });
    const txt = 'Hafta Report — ' + prettyDay(todayKey(0)) + '\n' + lines.join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => { $('#haftaCopy').textContent = '✓ Copy ho gaya'; });
    else { $('#haftaCopy').textContent = 'Copy support nahi hai'; }
  };
  postRender(el);
}

/* ---------------- GOALS & MILESTONES ---------------- */
function milestoneDate(key, ms) {
  const hs = (DATA.history || []).filter((h) => h.accounts && h.accounts[key] && isNum(h.accounts[key].followers));
  for (const h of hs) if (h.accounts[key].followers >= ms) return dayKey(h.collectedAt);
  return null;
}
function customGoals() { try { return JSON.parse(localStorage.getItem('pd-goals') || '{}'); } catch (e) { return {}; } }
function renderGoals(el) {
  const goals = customGoals();
  el.innerHTML = `<div class="grid two">${ACCOUNT_ORDER.map((key) => {
    const a = account(key), m = ACCOUNT_META[key];
    const f = a.followers;
    const mi = milestoneInfo(f);
    const rungs = MILESTONES.slice(0, 8).map((ms) => {
      const done = isNum(f) && f >= ms;
      const d = done ? milestoneDate(key, ms) : null;
      return `<div class="rung ${done ? 'done' : ''} reveal"><div class="dot">${done ? '✓' : ''}</div><div style="width:86px;font-weight:700">${fmt(ms)}</div>
        <div class="bar mile-bar"><div class="mile-fill anim" style="width:${isNum(f) ? Math.min(100, Math.round((f / ms) * 100)) : 0}%"></div></div>
        <div style="color:var(--muted);font-size:12px">${done ? 'reached' + (d ? ' • ' + prettyDay(d) : ' • tracking se pehle') : isNum(f) ? fmt(ms - f) + ' to go' : '—'}</div></div>`;
    }).join('');
    const cg = goals[key];
    let cgHtml = '';
    if (cg && isNum(f)) {
      const pct = Math.min(100, Math.round((f / cg) * 100));
      // ETA (andaz) from snapshot growth rate
      const hs = (DATA.history || []).filter((h) => h.accounts && h.accounts[key] && isNum(h.accounts[key].followers));
      let eta = 'ETA ke liye aur snapshot data chahiye';
      if (hs.length >= 2) {
        const first = hs[0], last = hs[hs.length - 1];
        const days = Math.max(0.1, (new Date(last.collectedAt) - new Date(first.collectedAt)) / 864e5);
        const rate = (last.accounts[key].followers - first.accounts[key].followers) / days;
        if (rate > 0 && f < cg) eta = 'Andaz: ~' + Math.ceil((cg - f) / rate) + ' din (pichli growth rate par)';
        else if (f >= cg) eta = 'Goal pura ho gaya 🎉';
        else eta = 'Growth rate abhi 0 hai — ETA nahi ban sakta';
      }
      cgHtml = `<div class="mile" style="margin-top:14px"><div class="mile-txt"><span>🎯 Mera goal: ${fmt(cg)} — ${pct}%</span><span>${esc(eta)}</span></div><div class="mile-bar"><div class="mile-fill anim" style="width:${pct}%"></div></div></div>`;
    }
    const badges = MILESTONES.slice(0, 6).filter((ms) => isNum(f) && f >= ms).map((ms) => `<span class="badge">🏅 ${fmt(ms)} ${a.platform === 'youtube' ? 'subs' : 'followers'}</span>`).join('');
    return `<div class="card reveal">
      <div class="acct-head">${avatarHtml(key)}<div>
        <div class="acct-name">${esc(m.name)}</div>
        <div class="acct-handle">${esc(m.handle)} • ${m.platform === 'youtube' ? 'Subscribers' : 'Followers'}: <b style="color:var(--text)">${fmt(f)}</b></div>
      </div></div>
      ${mi && mi.next ? `<p style="font-size:13.5px;color:var(--muted);margin-bottom:12px">Next milestone <b style="color:var(--text)">${fmt(mi.next)}</b> — ${mi.pct}% there ${mi.prev ? `(last crossed: ${fmt(mi.prev)})` : ''}</p>` : ''}
      <div class="ladder">${rungs}</div>
      ${badges ? `<div style="margin-top:14px;display:flex;gap:7px;flex-wrap:wrap">${badges}</div>` : ''}
      ${cgHtml}
      <div class="controls" style="margin-top:14px;margin-bottom:0">
        <input type="number" min="1" id="goal-${key}" placeholder="Apna target (followers)" value="${cg || ''}"/>
        <button class="btn ghost" data-goal="${key}">Goal set karo</button>
      </div>
    </div>`;
  }).join('')}</div>
  <p class="note" style="margin-top:14px">Milestone ki tareekhein isi dashboard ki snapshot history se aati hain — jo milestone tracking shuru hone se pehle cross ho gaya, us par “tracking se pehle” likha hai. Custom goals sirf is browser me save hote hain.</p>`;
  $$('[data-goal]', el).forEach((b) => (b.onclick = () => {
    const k = b.dataset.goal;
    const val = parseInt(($('#goal-' + k) || {}).value, 10);
    const g = customGoals();
    if (isNum(val) && val > 0) g[k] = val; else delete g[k];
    try { localStorage.setItem('pd-goals', JSON.stringify(g)); } catch (e) { /* ignore */ }
    render();
  }));
  postRender(el);
}

/* ---------------- CONTENT LIBRARY ---------------- */
function libraryPool() {
  const { q, account: acctFilter, sort } = uiState.library;
  let pool = (DATA.videos || []).slice();
  if (acctFilter !== 'all') pool = pool.filter((v) => v.accountKey === acctFilter);
  if (q) pool = pool.filter((v) => v.title.toLowerCase().includes(q.toLowerCase()));
  pool.sort((a, b) => sort === 'views' ? (b.views || 0) - (a.views || 0)
    : sort === 'old' ? new Date(a.publishedAt) - new Date(b.publishedAt)
    : new Date(b.publishedAt) - new Date(a.publishedAt));
  return pool;
}
function renderLibrary(el) {
  const { q, account: acctFilter, sort } = uiState.library;
  const pool = libraryPool();
  el.innerHTML = `
    <div class="controls">
      <input type="search" id="libQ" placeholder="Search titles…" value="${esc(q)}"/>
      <select id="libAccount">
        <option value="all" ${acctFilter === 'all' ? 'selected' : ''}>All accounts</option>
        ${ACCOUNT_ORDER.map((k) => `<option value="${k}" ${k === acctFilter ? 'selected' : ''}>${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)}</option>`).join('')}
      </select>
      <select id="libSort">
        <option value="new" ${sort === 'new' ? 'selected' : ''}>Newest first</option>
        <option value="old" ${sort === 'old' ? 'selected' : ''}>Oldest first</option>
        <option value="views" ${sort === 'views' ? 'selected' : ''}>Most views</option>
      </select>
      <button class="btn ghost" id="libCsv">⬇ CSV export</button>
      <span class="hint">${pool.length} uploads</span>
    </div>
    <div id="libResults">${pool.length ? `<div class="vlist">${pool.slice(0, 200).map((v) => videoRow(v)).join('')}</div>` : '<div class="empty">No uploads match this filter.</div>'}</div>`;
  let deb = null;
  $('#libQ').oninput = (e) => {
    uiState.library.q = e.target.value;
    clearTimeout(deb);
    deb = setTimeout(() => {
      const p2 = libraryPool();
      $('#libResults').innerHTML = p2.length ? `<div class="vlist">${p2.slice(0, 200).map((v) => videoRow(v)).join('')}</div>` : '<div class="empty">No uploads match this filter.</div>';
      postRender($('#libResults'));
    }, 160);
  };
  $('#libAccount').onchange = (e) => { uiState.library.account = e.target.value; render(); };
  $('#libSort').onchange = (e) => { uiState.library.sort = e.target.value; render(); };
  $('#libCsv').onclick = () => downloadCsv('content-library.csv', [['Title', 'Account', 'Handle', 'Platform', 'Published (IST day)', 'Views', 'Type', 'Link'], ...libraryPool().map((v) => [v.title, ACCOUNT_META[v.accountKey].name, ACCOUNT_META[v.accountKey].handle, v.platform, dayKey(v.publishedAt), isNum(v.views) ? v.views : '', v.kind || '', v.link])]);
  postRender(el);
}

/* ---------------- COMPARE ---------------- */
function renderCompare(el) {
  const { a: ka, b: kb } = uiState.compare;
  const A = account(ka), B = account(kb);
  const rows = [
    ['Subscribers / Followers', A.followers, B.followers],
    ['Total views', A.totalViews, B.totalViews],
    ['Uploads (public count)', A.uploadsCount, B.uploadsCount],
    ['Uploads tracked here', videosOf(ka).length, videosOf(kb).length],
    ['Uploads today', videosOf(ka).filter((v) => dayKey(v.publishedAt) === todayKey(0)).length, videosOf(kb).filter((v) => dayKey(v.publishedAt) === todayKey(0)).length],
    ['Avg views / upload (tracked)', trackedAvg(ka, 'views'), trackedAvg(kb, 'views')],
    ['Likes (tracked uploads)', trackedSum(ka, 'likes'), trackedSum(kb, 'likes')],
    ['Followers badlav (pichle record se)', (followersDelta(ka) || {}).delta ?? null, (followersDelta(kb) || {}).delta ?? null],
    ['Uploads — this week', weekAgg(ka, 0).uploads, weekAgg(kb, 0).uploads],
    ['Views — this week uploads', weekAgg(ka, 0).views, weekAgg(kb, 0).views],
    ['Top upload views', A.topUpload ? A.topUpload.views : (byViews(videosOf(ka))[0] || {}).views ?? null, B.topUpload ? B.topUpload.views : (byViews(videosOf(kb))[0] || {}).views ?? null],
  ];
  const sel = (id, val) => `<select id="${id}">${ACCOUNT_ORDER.map((k) => `<option value="${k}" ${k === val ? 'selected' : ''}>${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)} (${ACCOUNT_META[k].platform})</option>`).join('')}</select>`;
  el.innerHTML = `
    <div class="controls">${sel('cmpA', ka)}<span style="font-weight:800;color:var(--muted)">VS</span>${sel('cmpB', kb)}</div>
    <div class="card reveal">
      <div class="tscroll">
      <table class="cmp">
        <tr><th>Metric</th><th>${esc(ACCOUNT_META[ka].name)} ${esc(ACCOUNT_META[ka].handle)}</th><th>${esc(ACCOUNT_META[kb].name)} ${esc(ACCOUNT_META[kb].handle)}</th></tr>
        ${rows.map(([label, va, vb]) => `<tr><td style="color:var(--muted)">${label}</td>
          <td class="${isNum(va) && isNum(vb) && va > vb ? 'win' : ''}">${fmt(va)}</td>
          <td class="${isNum(va) && isNum(vb) && vb > va ? 'win' : ''}">${fmt(vb)}</td></tr>`).join('')}
      </table>
      </div>
      <p class="note" style="margin-top:12px">“—” means the platform does not publish that metric. Green marks the higher value in that row only.</p>
    </div>
    <div class="grid two" style="margin-top:16px">${accountCard(ka)}${accountCard(kb)}</div>`;
  $('#cmpA').onchange = (e) => { uiState.compare.a = e.target.value; render(); };
  $('#cmpB').onchange = (e) => { uiState.compare.b = e.target.value; render(); };
  wireTop3(el);
  postRender(el);
}

/* ---------------- ALERTS ---------------- */
function buildAlerts() {
  const out = [];
  const hs = (DATA.history || []).slice().sort((a, b) => new Date(a.collectedAt) - new Date(b.collectedAt));
  const last = hs[hs.length - 1];
  // Compare the newest snapshot against the newest snapshot of an EARLIER
  // day, so same-day re-collections don't hide real day-over-day growth.
  let prev = null;
  if (last) {
    const lastDay = dayKey(last.collectedAt);
    for (let i = hs.length - 2; i >= 0; i--) { if (dayKey(hs[i].collectedAt) !== lastDay) { prev = hs[i]; break; } }
  }
  // naye uploads — pichle 24 ghante me published
  (DATA.videos || []).filter((v) => Date.now() - new Date(v.publishedAt).getTime() < 864e5)
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt)).slice(0, 12)
    .forEach((v) => out.push({ cat: 'uploads', icon: '🆕', when: v.publishedAt, text: `Naya upload — ${ACCOUNT_META[v.accountKey].name} ${ACCOUNT_META[v.accountKey].handle}: “${v.title}”`, link: v.link }));
  if (last && prev) {
    for (const k of ACCOUNT_ORDER) {
      const a1 = prev.accounts && prev.accounts[k], a2 = last.accounts && last.accounts[k];
      if (a1 && a2 && isNum(a1.followers) && isNum(a2.followers) && a2.followers !== a1.followers) {
        const d = a2.followers - a1.followers;
        out.push({ cat: 'growth', icon: d > 0 ? '📈' : '📉', when: last.collectedAt, text: `${ACCOUNT_META[k].name} ${ACCOUNT_META[k].handle} — ${ACCOUNT_META[k].platform === 'youtube' ? 'subscribers' : 'followers'} ${d > 0 ? '+' : ''}${fmt(d)} (ab ${fmt(a2.followers)})` });
      }
      const mi = milestoneInfo(account(k).followers);
      if (mi && mi.next && mi.remaining != null && mi.remaining <= Math.max(5, mi.next * 0.05)) {
        out.push({ cat: 'milestones', icon: '🎯', when: last.collectedAt, text: `${ACCOUNT_META[k].name} ${ACCOUNT_META[k].handle} — ${fmt(mi.next)} milestone se sirf ${fmt(mi.remaining)} door (${mi.pct}%)` });
      }
    }
  }
  const streak = uploadStreak();
  if (streak >= 3) out.push({ cat: 'growth', icon: '🔥', when: DATA.collectedAt, text: `Upload streak chal raha hai — ${streak} din lagatar uploads` });
  for (const k of ACCOUNT_ORDER) {
    const a = account(k);
    if (a.platform === 'instagram' && !a.ok) out.push({ cat: 'data', icon: '⚠️', when: DATA.collectedAt, text: `${ACCOUNT_META[k].name} ${ACCOUNT_META[k].handle} (Instagram) — fresh counts public nahi mile (login wall); numbers “—” dikh rahe hain` });
  }
  return out.sort((a, b) => new Date(b.when || 0) - new Date(a.when || 0));
}
function renderAlerts(el) {
  const alerts = buildAlerts();
  const cat = uiState.alerts.cat;
  const cats = [['all', 'Sab'], ['uploads', 'Uploads'], ['growth', 'Growth'], ['milestones', 'Milestones'], ['data', 'Data']];
  const shown = cat === 'all' ? alerts : alerts.filter((a) => a.cat === cat);
  const fresh = DATA.collectedAt && Date.now() - new Date(DATA.collectedAt).getTime() < 2 * 3600e3;
  el.innerHTML = `
    <div class="card reveal">
      <div class="hero-top"><h3>🔔 Alerts ${fresh ? '<span class="pill live"><span class="pulse-dot"></span>LIVE</span>' : '<span class="pill stale">stale</span>'}</h3>
      <div class="seg">${cats.map(([c, l]) => `<button data-cat="${c}" class="${cat === c ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <p class="note">Alerts isi public data ke asli badlavon se bante hain — naye uploads, subscribers/followers ke badlav, milestone ke paas pahunchna. Koi banawati alert nahi.</p>
      <div style="margin-top:12px;display:flex;flex-direction:column;gap:9px">
        ${shown.length ? shown.map((a) => `<div class="alert-row"><span class="al-ic">${a.icon}</span><div style="flex:1">${esc(a.text)}${a.link ? ` <a href="${esc(a.link)}" target="_blank" rel="noopener">khollo →</a>` : ''}</div><span class="al-when">${a.when ? timeAgo(a.when) : ''}</span></div>`).join('') : '<div class="empty">Is category me abhi koi alert nahi.</div>'}
      </div>
    </div>`;
  $$('.seg button', el).forEach((b) => (b.onclick = () => { uiState.alerts.cat = b.dataset.cat; render(); }));
  postRender(el);
}

/* ---------------- GROWTH PLANNER ---------------- */
function renderPlanner(el) {
  const vids = (DATA.videos || []).slice();
  const buckets = [['Subah 6 AM – 12 PM', 6, 12], ['Dopahar 12 – 6 PM', 12, 18], ['Shaam 6 PM – 12 AM', 18, 24], ['Raat 12 – 6 AM', 0, 6]];
  const hourStats = buckets.map(([label, h1, h2]) => {
    const bv = vids.filter((v) => { const h = new Date(new Date(v.publishedAt).toLocaleString('en-US', { timeZone: TZ })).getHours(); return h >= h1 && h < h2; });
    return { label, count: bv.length, avg: bv.length ? Math.round(bv.reduce((s, v) => s + (v.views || 0), 0) / bv.length) : null };
  });
  const wdNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const wdStats = wdNames.map((w, i) => {
    const wv = vids.filter((v) => new Date(new Date(v.publishedAt).toLocaleString('en-US', { timeZone: TZ })).getDay() === i);
    return { w, count: wv.length, avg: wv.length ? Math.round(wv.reduce((s, v) => s + (v.views || 0), 0) / wv.length) : null };
  });
  const kindStats = {};
  vids.forEach((v) => { const kk = v.platform + ':' + (v.kind || 'video'); kindStats[kk] = kindStats[kk] || { count: 0, views: 0 }; kindStats[kk].count++; kindStats[kk].views += v.views || 0; });
  const seriesMap = {};
  vids.forEach((v) => { const s = seriesOf(v.title); seriesMap[s] = seriesMap[s] || { count: 0, views: 0, latest: 0 }; seriesMap[s].count++; seriesMap[s].views += v.views || 0; seriesMap[s].latest = Math.max(seriesMap[s].latest, episodeOf(v.title) || 0); });
  const seriesRows = Object.entries(seriesMap).map(([s, x]) => ({ s, ...x, avg: x.count ? Math.round(x.views / x.count) : 0 })).sort((a, b) => b.avg - a.avg);
  const epVids = vids.filter((v) => episodeOf(v.title) != null), noEp = vids.filter((v) => episodeOf(v.title) == null);
  const avgOf = (arr) => arr.length ? Math.round(arr.reduce((s, v) => s + (v.views || 0), 0) / arr.length) : null;
  const bestBucket = hourStats.filter((b) => b.avg != null).sort((a, b) => b.avg - a.avg)[0];
  const bestWd = wdStats.filter((b) => b.avg != null).sort((a, b) => b.avg - a.avg)[0];
  el.innerHTML = `
    <div class="card reveal">
      <h3>🔍 Apne uploads ka analysis</h3>
      <p class="note">Kul ${vids.length} tracked uploads ke asli data se. Har number isi dashboard ke data se bana hai.</p>
      <div class="grid two" style="margin-top:12px">
        <div><h4 class="sub-h">⏰ Time bucket (IST) — avg views</h4>
          ${hourStats.map((b) => `<div class="rec-row"><span>${b.label} <small style="color:var(--muted)">(${b.count} uploads)</small></span><b>${b.avg == null ? '—' : fmt(b.avg) + ' avg views'}</b></div>`).join('')}</div>
        <div><h4 class="sub-h">📅 Weekday — avg views</h4>
          ${wdStats.map((b) => `<div class="rec-row"><span>${b.w} <small style="color:var(--muted)">(${b.count})</small></span><b>${b.avg == null ? '—' : fmt(b.avg)}</b></div>`).join('')}</div>
        <div><h4 class="sub-h">🎞️ Format</h4>
          ${Object.entries(kindStats).map(([kk, x]) => `<div class="rec-row"><span>${esc(kk.replace(':', ' • '))} <small style="color:var(--muted)">(${x.count})</small></span><b>avg ${fmt(Math.round(x.views / Math.max(1, x.count)))} views</b></div>`).join('')}</div>
        <div><h4 class="sub-h">🔢 Title me episode number?</h4>
          <div class="rec-row"><span>Episode/Part wale titles (${epVids.length})</span><b>avg ${fmt(avgOf(epVids))} views</b></div>
          <div class="rec-row"><span>Bina episode wale (${noEp.length})</span><b>avg ${fmt(avgOf(noEp))} views</b></div></div>
      </div>
    </div>

    <div class="grid two" style="margin-top:16px">
      <div class="card reveal"><h3>🕐 Best posting time (apne data se)</h3>
        <p style="font-size:14px;line-height:1.7;color:var(--muted)">Sabse achha bucket: <b style="color:var(--text)">${bestBucket ? esc(bestBucket.label) : '—'}</b>${bestBucket ? ` (avg ${fmt(bestBucket.avg)} views)` : ''}<br/>Sabse achha din: <b style="color:var(--text)">${bestWd ? bestWd.w : '—'}</b>${bestWd ? ` (avg ${fmt(bestWd.avg)} views)` : ''}<br/><span style="font-size:12.5px">Note: ye ginati abhi tracked uploads par hai — data badhne par aur pakki hogi.</span></p></div>
      <div class="card reveal"><h3>📈 Trending Now — apne data ke hisaab se</h3>
        <p class="note">Public page par live trend data nahi aata; ye verdicts tumhare apne uploads ke performance se hain:</p>
        ${seriesRows.slice(0, 4).map((r) => `<div class="rec-row"><span>${esc(r.s)} <small style="color:var(--muted)">(avg ${fmt(r.avg)} views, ${r.count} uploads)</small></span><b class="verdict-ok">Kar sakte ho ✓</b></div>`).join('')}
        <div class="rec-row"><span>Naya format bina data ke</span><b class="verdict-no">Pehle test karo</b></div>
      </div>
    </div>

    <div class="card reveal" style="margin-top:16px">
      <h3>📚 Series performance</h3>
      <p class="note">Har series ke kul uploads, average aur best performance — bilkul private dashboard ke series analysis ki tarah.</p>
      ${seriesRows.length ? seriesRows.map((r) => `<div class="rec-row"><span>${esc(r.s)} <small style="color:var(--muted)">(${r.count} uploads${r.latest ? ` • latest Ep/Part ${r.latest}` : ''})</small></span><b>avg ${fmt(r.avg)} views • best ${fmt(Math.max(0, ...vids.filter((v) => seriesOf(v.title) === r.s).map((v) => v.views || 0)))} views</b></div>`).join('') : '<div class="empty">Series data abhi nahi.</div>'}
    </div>

    <div class="card reveal" style="margin-top:16px">
      <h3>💡 Next video ideas (series ke hisaab se)</h3>
      ${seriesRows.filter((r) => r.latest > 0).map((r) => `<div class="rec-row"><span>${esc(r.s)} — latest Episode/Part ${r.latest}</span><b>Agla: ${r.latest + 1}</b></div>`).join('') || '<div class="empty">Series data abhi nahi.</div>'}
    </div>

    <div class="grid two" style="margin-top:16px">
      <div class="card reveal"><h3>🧠 Algorithm — kaam ki baatein</h3>
        <ul class="tips">
          <li>Pehle 2 second me hook — action ya result se shuru karo, intro se nahi.</li>
          <li>Pehle frame me bada on-screen text rakho.</li>
          <li>Har 3–6 second me kuch naya — retention wahi banata hai.</li>
          <li>Sabse safe length 15–35 second; loop wala ending sabse mazboot.</li>
          <li>Roz 1 quality video, quantity ke peeche mat bhago.</li>
        </ul></div>
      <div class="card reveal"><h3>✅ Pre-upload checklist</h3>
        <ul class="tips check">
          <li>Video 1080×1920 (9:16) hai?</li>
          <li>Hook pehle 2 second me hai?</li>
          <li>Title + description + tags pure bhare?</li>
          <li>Custom thumbnail ready hai?</li>
          <li>Playlist + Related video set hai?</li>
          <li>Location India, audience sahi set hai?</li>
        </ul></div>
    </div>

    <div class="card reveal" style="margin-top:16px">
      <h3>🗓️ 7-day plan (pipeline pattern)</h3>
      <div class="tscroll">
      <table class="cmp"><tr><th>Din</th><th>Plan</th></tr>
      ${['Somvaar', 'Mangalvaar', 'Budhvaar', 'Guruvaar', 'Shukravaar', 'Shanivaar', 'Ravivaar'].map((d, i) => `<tr><td>${d}</td><td>${i === 6 ? 'Hafta report dekho + agle hafte ki planning' : 'Roz ka schedule: Skibidi (Hindi YT 10), OddBloxx (5+5), Main Tenu (11 AM + 4 PM), GTA (8:33 PM)'}</td></tr>`).join('')}
      </table>
      </div>
    </div>`;
  postRender(el);
}

/* ---------------- SETTINGS ---------------- */
function renderSettings(el) {
  const mode = themeMode();
  el.innerHTML = `
    <div class="card reveal">
      <h3>🎨 Theme</h3>
      <p class="note">Default Dark hai — bilkul private dashboard ki tarah. Choice isi browser me yaad rehti hai.</p>
      <div class="seg" style="margin-top:12px" id="themeSeg">
        <button data-t="dark" class="${mode === 'dark' ? 'on' : ''}">🌙 Dark</button>
        <button data-t="light" class="${mode === 'light' ? 'on' : ''}">☀️ Light</button>
        <button data-t="system" class="${mode === 'system' ? 'on' : ''}">🖥️ System</button>
      </div>
    </div>
    <div class="card reveal" style="margin-top:16px">
      <h3>ℹ️ Is dashboard ke baare me</h3>
      <p style="color:var(--muted);font-size:14px;line-height:1.7;margin-top:6px">
        Ye Rajender Mohan Verma ke private Muse Accounts Dashboard ki public copy hai — wahi pages, wahi sections.
        Numbers YouTube / Instagram ke public pages se aate hain; data 20 minute se purana hote hi kisi bhi visit par khud refresh ho jata hai,
        aur page khula rahe to har 5 minute me khud naya data check hota hai.
        Jo metric platform public nahi deta (jaise Instagram per-Reel views) woh “—” dikhta hai — kabhi andaz se nahi bhara jata.
        Instagram ke followers jaise kuch numbers public nahi milte; jahan woh dikhte hain, woh private dashboard ki last recorded value hai aur “stale — last known” label ke saath aati hai.
        Har account alag dikhaya jata hai; combined totals sirf Total page par hain, jahan YouTube dono aur Instagram dono ke total alag-alag dikhte hain.
      </p>
      <p style="color:var(--muted);font-size:14px;margin-top:10px">Last updated: <b style="color:var(--text)">${DATA.collectedAt ? new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(DATA.collectedAt)) + ' IST (' + timeAgo(DATA.collectedAt) + ')' : '—'}</b></p>
    </div>`;
  $$('#themeSeg button', el).forEach((b) => (b.onclick = () => { applyTheme(b.dataset.t); render(); }));
  postRender(el);
}

/* ---------------- shell / router ---------------- */
const RENDERERS = {
  home: renderHome,
  totals: renderTotals,
  nextday: renderNextDay,
  schedule: renderSchedule,
  status: renderStatus,
  'playlists-enjoy': (el) => renderPlaylists(el, 'yt_enjoy'),
  'playlists-hindi': (el) => renderPlaylists(el, 'yt_hindi'),
  'acct-yt_enjoy': (el) => accountDetail(el, 'yt_enjoy', 'youtube', true),
  'acct-yt_hindi': (el) => accountDetail(el, 'yt_hindi', 'youtube', true),
  'acct-ig_enjoy': (el) => accountDetail(el, 'ig_enjoy', 'instagram', true),
  'acct-ig_hindi': (el) => accountDetail(el, 'ig_hindi', 'instagram', true),
  youtube: (el) => platformPage(el, 'youtube'),
  instagram: (el) => platformPage(el, 'instagram'),
  community: renderCommunity,
  daywise: renderDaywise,
  pooradekho: renderPooraDekho,
  charts: renderCharts,
  hafta: renderHafta,
  goals: renderGoals,
  library: renderLibrary,
  compare: renderCompare,
  alerts: renderAlerts,
  planner: renderPlanner,
  settings: renderSettings,
};
function buildNav() {
  $('#sideNav').innerHTML = PAGES.map((p) =>
    `<button class="nav-item ${p.id === page ? 'active' : ''}" data-page="${p.id}"><span class="ic">${p.icon}</span>${p.label}</button>`).join('');
  $('#bottomNav').innerHTML = BOTTOM_TABS.map((id) => { const p = PAGES.find((x) => x.id === id); return `<button class="nav-item ${p.id === page ? 'active' : ''}" data-page="${p.id}"><span class="ic">${p.icon}</span>${p.label}</button>`; }).join('');
  $$('.nav-item').forEach((b) => (b.onclick = () => { page = b.dataset.page; location.hash = page; render(); window.scrollTo({ top: 0 }); }));
}
const navStack = [];
let lastRenderedPage = null;
let goingBack = false;
function render() {
  if (lastRenderedPage && lastRenderedPage !== page && !goingBack) navStack.push(lastRenderedPage);
  goingBack = false;
  lastRenderedPage = page;
  const bb = $('#backBtnTop');
  if (bb) {
    bb.style.display = page === 'home' ? 'none' : '';
    bb.onclick = () => {
      goingBack = true;
      page = navStack.pop() || 'home';
      location.hash = page;
      render();
      window.scrollTo({ top: 0 });
    };
  }
  buildNav();
  const meta = PAGES.find((p) => p.id === page) || EXTRA_PAGES[page] || PAGES[0];
  $('#pageTitle').textContent = meta.title;
  $('#pageSub').textContent = meta.sub;
  const el = $('#view');
  if (!DATA) return;
  if (DATA.error && !Object.keys(DATA.accounts || {}).length) {
    el.innerHTML = `<div class="empty">⚠️ Data could not be loaded right now.<br/><span style="font-size:12.5px">${esc(DATA.error)}</span></div>`;
    return;
  }
  el.classList.remove('page-enter'); void el.offsetWidth; el.classList.add('page-enter');
  (RENDERERS[page] || renderHome)(el);
}
function setStamps() {
  const fresh = DATA && DATA.collectedAt && Date.now() - new Date(DATA.collectedAt).getTime() < 2 * 3600e3;
  const t = DATA && DATA.collectedAt
    ? `<span class="pulse-dot"></span><b>Last updated:</b> ${new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(DATA.collectedAt))} IST (${timeAgo(DATA.collectedAt)})${fresh ? ' • LIVE' : ''}<br/>Data 20 minute se purana ho to visit par khud refresh ho jata hai; page khula rahe to har 5 minute me khud check hota hai.`
    : 'Loading…';
  const s1 = $('#updatedStamp'); if (s1) s1.innerHTML = t;
  const s2 = $('#updatedStampTop'); if (s2) s2.innerHTML = t;
}
let lastLoadAt = 0;
async function load() {
  try {
    const res = await fetch('/api/data', { cache: 'no-store' });
    DATA = await res.json();
  } catch (e) {
    DATA = { error: 'Network error: ' + e.message, accounts: {}, videos: [], history: [] };
  }
  lastLoadAt = Date.now();
  setStamps();
  render();
}
/* Real-time feel (2026-12-04): while the page stays open, quietly re-check
 * every 5 minutes (and when the tab becomes visible again) so new uploads
 * appear without a manual refresh. Skipped while the user is typing in a
 * field, so a background reload never wipes an in-progress search. */
function maybeAutoRefresh() {
  if (document.hidden) return;
  if (Date.now() - lastLoadAt < 5 * 60 * 1000) return;
  const ae = document.activeElement;
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT')) return;
  load();
}
const autoRefreshTimer = setInterval(maybeAutoRefresh, 60 * 1000);
if (autoRefreshTimer && typeof autoRefreshTimer.unref === 'function') autoRefreshTimer.unref();
document.addEventListener('visibilitychange', maybeAutoRefresh);
$('#refreshBtn').onclick = () => {
  $('#view').innerHTML = '<div class="skel-wrap" aria-hidden="true"><div class="skel skel-hero"></div><div class="skel-grid"><div class="skel skel-card"></div><div class="skel skel-card"></div></div></div><p class="loading-note">Refreshing…</p>';
  load();
};
const refreshBtnM = $('#refreshBtnM');
if (refreshBtnM) refreshBtnM.onclick = () => $('#refreshBtn').click();
page = (location.hash || '#home').slice(1);
if (!isKnownPage(page)) page = 'home';
window.addEventListener('hashchange', () => {
  const p = (location.hash || '#home').slice(1);
  if (isKnownPage(p) && p !== page) { page = p; render(); }
});
applyTheme(themeMode());
buildNav();
load();
