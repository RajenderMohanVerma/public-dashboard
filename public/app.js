'use strict';
/* Public Accounts Dashboard — SPA.
 * Data: GET /api/data -> { collectedAt, accounts{}, videos[], history[] }
 * HARD RULE: accounts are always shown per-account. No combined totals.
 */
const $ = (sel, el) => (el || document).querySelector(sel);
const TZ = 'Asia/Kolkata';

const PAGES = [
  { id: 'home', label: 'Home', icon: '🏠', title: 'Home', sub: "Today's overview across all four accounts — each shown separately" },
  { id: 'youtube', label: 'YouTube', icon: '▶️', title: 'YouTube', sub: 'Both channels in detail, with per-video lists' },
  { id: 'instagram', label: 'Instagram', icon: '📸', title: 'Instagram', sub: 'Both Instagram accounts in detail' },
  { id: 'daywise', label: 'Day-wise', icon: '📅', title: 'Day-wise Report', sub: 'Uploads and views per day, per account' },
  { id: 'charts', label: 'Top Charts', icon: '🏆', title: 'Top Charts', sub: 'Best uploads ranked — per account, by real public counts' },
  { id: 'hafta', label: 'Hafta Report', icon: '📊', title: 'Hafta Report', sub: 'This week vs last week, per account' },
  { id: 'goals', label: 'Goals', icon: '🎯', title: 'Goals & Milestones', sub: 'Per-account milestone ladders with real progress' },
  { id: 'library', label: 'Library', icon: '🎬', title: 'Content Library', sub: 'Every tracked upload — search, filter, sort' },
  { id: 'compare', label: 'Compare', icon: '⚖️', title: 'Compare Accounts', sub: 'Any two accounts, head-to-head' },
];

const ACCOUNT_ORDER = ['yt_enjoy', 'yt_hindi', 'ig_enjoy', 'ig_hindi'];
const ACCOUNT_META = {
  yt_enjoy: { name: 'Enjoy Multi Games', handle: '@enjoy_multi_games', platform: 'youtube', color: '#ff4e45', initials: 'EM' },
  yt_hindi: { name: 'Hindi Studio', handle: '@Hindi_Studio_00', platform: 'youtube', color: '#f59e0b', initials: 'HS' },
  ig_enjoy: { name: 'Enjoy Multi Games', handle: '@enjoy_multi_games', platform: 'instagram', color: '#ec4899', initials: 'EM' },
  ig_hindi: { name: 'Hindi Studio', handle: '@hindi_studio_0', platform: 'instagram', color: '#8b5cf6', initials: 'HS' },
};
const MILESTONES = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];

let DATA = null;
let page = 'home';
const uiState = {
  daywise: { account: 'yt_enjoy', metric: 'views', dayOffset: 0 },
  charts: { metric: 'views', account: 'all' },
  library: { q: '', account: 'all', sort: 'new' },
  compare: { a: 'yt_enjoy', b: 'yt_hindi' },
};

/* ---------------- helpers ---------------- */
const isNum = (n) => typeof n === 'number' && isFinite(n);
function fmt(n) {
  if (!isNum(n)) return '—';
  return n.toLocaleString('en-IN');
}
function fmtShort(n) {
  if (!isNum(n)) return '—';
  if (n >= 1e7) return (n / 1e7).toFixed(1).replace(/\.0$/, '') + ' Cr';
  if (n >= 1e5) return (n / 1e5).toFixed(1).replace(/\.0$/, '') + ' L';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
}
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function dayKey(iso) {
  if (!iso) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(iso)); // YYYY-MM-DD in IST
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
function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  return Math.floor(s / 86400) + 'd ago';
}
function videosOf(key) {
  return (DATA.videos || []).filter((v) => v.accountKey === key);
}
function account(key) {
  return (DATA.accounts && DATA.accounts[key]) || {};
}
function platPill(a) {
  return a.platform === 'youtube'
    ? '<span class="pill yt">▶ YouTube</span>'
    : '<span class="pill ig">📸 Instagram</span>';
}
function avatarHtml(key, size) {
  const a = account(key), m = ACCOUNT_META[key];
  if (a.avatar) return `<img class="avatar" src="${esc(a.avatar)}" alt="" loading="lazy" onerror="this.outerHTML=avatarFallback('${key}')"/>`;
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
  for (const ms of MILESTONES) {
    if (followers >= ms) prev = ms;
    if (followers < ms) { next = ms; break; }
  }
  if (next == null) return { prev, next: null, pct: 100 };
  const pct = Math.max(0, Math.min(100, Math.round(((followers - prev) / (next - prev)) * 100)));
  return { prev, next, pct };
}

function videoRow(v, opts) {
  opts = opts || {};
  const m = ACCOUNT_META[v.accountKey];
  const metricVal = opts.metric ? v[opts.metric] : v.views;
  return `<div class="vrow">
    ${opts.rank ? `<div class="rank">${opts.rank <= 3 ? ['🥇', '🥈', '🥉'][opts.rank - 1] : '#' + opts.rank}</div>` : ''}
    <a href="${esc(v.link)}" target="_blank" rel="noopener"><img class="vthumb" src="${esc(v.thumbnail || '')}" alt="" loading="lazy"/></a>
    <div class="vmeta">
      <a class="vtitle" href="${esc(v.link)}" target="_blank" rel="noopener" style="color:var(--text)">${esc(v.title)}</a>
      <div class="vsub">
        <span style="color:${m.color};font-weight:700">${esc(m.name)} ${esc(m.handle)}</span>
        <span>${v.publishedAt ? prettyDay(dayKey(v.publishedAt)) + ' • ' + timeAgo(v.publishedAt) : 'date n/a'}</span>
        ${v.kind === 'short' ? '<span>Shorts</span>' : ''}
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
  const top = a.topUpload || (vids.filter((v) => isNum(v.views)).sort((x, y) => y.views - x.views)[0] || null);
  return `<div class="card">
    <div class="acct-head">
      ${avatarHtml(key)}
      <div style="min-width:0">
        <div class="acct-name">${esc(a.name || m.name)}</div>
        <div class="acct-handle">${esc(a.handle || m.handle)}</div>
        <div style="margin-top:5px;display:flex;gap:6px;flex-wrap:wrap">
          ${platPill(m)}
          ${a.stale ? '<span class="pill stale">stale — last known</span>' : '<span class="pill live">● live data</span>'}
        </div>
      </div>
    </div>
    <div class="stat-grid">
      <div class="stat"><div class="v">${fmt(a.followers)}</div><div class="l">${a.platform === 'youtube' ? 'Subscribers' : 'Followers'}</div></div>
      <div class="stat"><div class="v">${fmt(a.totalViews)}</div><div class="l">${a.platform === 'youtube' ? 'Total views' : 'Views (not public)'}</div></div>
      <div class="stat"><div class="v">${isNum(a.uploadsCount) ? fmt(a.uploadsCount) : fmt(vids.length)}</div><div class="l">${isNum(a.uploadsCount) ? 'Uploads' : 'Uploads tracked'}</div></div>
      <div class="stat"><div class="v">${fmt(today)}</div><div class="l">Uploads today</div></div>
    </div>
    ${mi && mi.next ? `<div class="mile">
      <div class="mile-txt"><span>Next milestone: ${fmt(mi.next)} ${a.platform === 'youtube' ? 'subs' : 'followers'}</span><span>${mi.pct}%</span></div>
      <div class="mile-bar"><div class="mile-fill" style="width:${mi.pct}%"></div></div>
    </div>` : ''}
    ${top ? `<div class="top-upload">🏆 Top upload: <a href="${esc(top.link)}" target="_blank" rel="noopener">${esc(top.title)}</a><br/>${fmt(top.views)} views</div>` : ''}
    ${a.platform === 'instagram' && !a.ok ? `<div class="top-upload">ℹ️ Instagram does not publish profile counts to anonymous visitors right now, so fresh numbers are unavailable — shown as “—” rather than guessed.</div>` : ''}
    <div style="margin-top:13px"><a href="${esc(a.url || m.url || '#')}" target="_blank" rel="noopener">Open channel →</a></div>
  </div>`;
}

/* ---------------- charts (SVG) ---------------- */
function lineChart(series, w, h) {
  // series: [{label, color, points:[{x:dayKey, y:number|null}]}]
  const allDays = series[0].points.map((p) => p.x);
  const maxY = Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.y || 0)));
  const px = (i) => 44 + (i * (w - 58)) / Math.max(1, allDays.length - 1);
  const py = (v) => h - 26 - ((v || 0) / maxY) * (h - 44);
  let out = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img">`;
  for (let g = 0; g <= 3; g++) {
    const y = 10 + (g * (h - 44)) / 3;
    out += `<line x1="44" y1="${y}" x2="${w - 14}" y2="${y}" stroke="#1d2542" stroke-width="1"/>`;
    out += `<text x="4" y="${y + 4}">${fmtShort(Math.round(maxY * (1 - g / 3)))}</text>`;
  }
  allDays.forEach((d, i) => {
    if (i % Math.ceil(allDays.length / 7) === 0 || i === allDays.length - 1)
      out += `<text x="${px(i) - 14}" y="${h - 8}">${d.slice(5)}</text>`;
  });
  for (const s of series) {
    const pts = s.points.map((p, i) => (p.y == null ? null : `${px(i)},${py(p.y)}`)).filter(Boolean).join(' ');
    out += `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
    s.points.forEach((p, i) => {
      if (p.y != null) out += `<circle cx="${px(i)}" cy="${py(p.y)}" r="3" fill="${s.color}"><title>${s.label} • ${p.x}: ${fmt(p.y)}</title></circle>`;
    });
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
       <div style="flex:1;height:15px;background:#1a2140;border-radius:6px;overflow:hidden">
         <div style="height:100%;width:${Math.round(((v || 0) / max) * 100)}%;background:${c};border-radius:6px"></div>
       </div><span style="width:64px;text-align:right;font-weight:700;font-size:13px">${fmtFn(v)}</span></div>`;
  return `<div style="margin-bottom:14px"><div style="font-weight:700;font-size:13.5px;margin-bottom:5px">${esc(label)}</div>${row(aVal, colorA, 'This week')}${row(bVal, colorB, 'Last week')}</div>`;
}

/* ---------------- pages ---------------- */
function renderHome(el) {
  const today = todayKey(0);
  const all = DATA.videos || [];
  const newUploads = all.slice().sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt)).slice(0, 10);
  // activity streak: consecutive days (IST) with >=1 upload, ending today or yesterday
  const daysWith = new Set(all.map((v) => dayKey(v.publishedAt)).filter(Boolean));
  let streak = 0;
  for (let i = 0; ; i++) {
    const k = todayKey(i);
    if (daysWith.has(k)) streak++;
    else if (i === 0) continue; // today may have no upload yet; streak can start yesterday
    else break;
    if (i > 365) break;
  }
  if (!daysWith.has(today) && streak > 0) { /* streak counted from yesterday */ }
  const bestToday = all.filter((v) => dayKey(v.publishedAt) === today && isNum(v.views))
    .sort((a, b) => b.views - a.views)[0] || null;
  const todayCounts = ACCOUNT_ORDER.map((k) => ({
    key: k, n: videosOf(k).filter((v) => dayKey(v.publishedAt) === today).length,
  }));

  el.innerHTML = `
    <div class="card" style="margin-bottom:18px">
      <h3>📅 Today — ${prettyDay(today)}</h3>
      <div class="kpis" style="margin-top:10px">
        ${todayCounts.map((t) => `<div class="kpi"><div class="v">${t.n}</div><div class="l">uploads today • ${esc(ACCOUNT_META[t.key].name)} ${esc(ACCOUNT_META[t.key].handle)}</div></div>`).join('')}
        <div class="kpi"><div class="v">🔥 ${streak} day${streak === 1 ? '' : 's'}</div><div class="l">upload streak (any account active)</div></div>
        ${bestToday ? `<div class="kpi"><div class="v" style="font-size:16px;line-height:1.3">${esc(bestToday.title.slice(0, 42))}…</div><div class="l">most-viewed upload today • ${fmt(bestToday.views)} views</div></div>` : ''}
      </div>
    </div>
    <div class="grid accounts">${ACCOUNT_ORDER.map(accountCard).join('')}</div>
    <div class="section">
      <div class="section-head"><h2>🆕 New uploads — all accounts</h2><span class="hint">Latest first • each labelled with its own account</span></div>
      ${newUploads.length ? `<div class="vlist">${newUploads.map((v) => videoRow(v)).join('')}</div>` : '<div class="empty">No uploads tracked yet.</div>'}
    </div>`;
}

function platformDetail(el, platform) {
  const keys = ACCOUNT_ORDER.filter((k) => ACCOUNT_META[k].platform === platform);
  el.innerHTML = keys.map((key) => {
    const a = account(key);
    const vids = videosOf(key).slice().sort((x, y) => new Date(y.publishedAt) - new Date(x.publishedAt));
    const byViews = vids.filter((v) => isNum(v.views)).sort((x, y) => y.views - x.views).slice(0, 5);
    return `<div class="section" style="margin-top:0">
      <div class="grid" style="grid-template-columns:1fr">${accountCard(key)}</div>
      ${platform === 'youtube' ? `
      <div class="grid two" style="margin-top:16px">
        <div>
          <div class="section-head"><h2>🏆 Top uploads</h2></div>
          ${byViews.length ? `<div class="vlist">${byViews.map((v, i) => videoRow(v, { rank: i + 1 })).join('')}</div>` : '<div class="empty">No view data yet.</div>'}
        </div>
        <div>
          <div class="section-head"><h2>🕒 Latest uploads</h2></div>
          ${vids.length ? `<div class="vlist">${vids.slice(0, 8).map((v) => videoRow(v)).join('')}</div>` : '<div class="empty">No uploads tracked yet.</div>'}
        </div>
      </div>` : `
      <div class="card" style="margin-top:16px">
        <h3>About this data</h3>
        <p style="color:var(--muted);font-size:14px;line-height:1.65;margin-top:6px">
          Instagram does not publish per-Reel views, likes or comments publicly, and profile counts are
          only shown when Instagram serves them to anonymous visitors. Anything unavailable is shown
          as “—” — never estimated or invented. ${a.error ? '<br/>Last check: ' + esc(a.error) : ''}
        </p>
      </div>`}
    </div>`;
  }).join('<div style="height:10px"></div>');
}

function renderDaywise(el) {
  const { account: acctKey, metric, dayOffset } = uiState.daywise;
  const days = [];
  for (let i = 13; i >= 0; i--) days.push(todayKey(i));
  const vids = videosOf(acctKey);
  const points = days.map((d) => {
    const dv = vids.filter((v) => dayKey(v.publishedAt) === d);
    return { x: d, y: metric === 'uploads' ? dv.length : dv.reduce((s, v) => s + (v.views || 0), 0) };
  });
  const selDay = todayKey(dayOffset);
  const dayVids = vids.filter((v) => dayKey(v.publishedAt) === selDay)
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  el.innerHTML = `
    <div class="controls">
      <select id="dwAccount">${ACCOUNT_ORDER.map((k) => `<option value="${k}" ${k === acctKey ? 'selected' : ''}>${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)} (${ACCOUNT_META[k].platform})</option>`).join('')}</select>
      <div class="seg">
        <button data-m="views" class="${metric === 'views' ? 'on' : ''}">Views</button>
        <button data-m="uploads" class="${metric === 'uploads' ? 'on' : ''}">Uploads</button>
      </div>
    </div>
    <div class="chart-box">${lineChart([{ label: ACCOUNT_META[acctKey].name + ' — ' + metric, color: ACCOUNT_META[acctKey].color, points }], 860, 240)}</div>
    <div class="section">
      <div class="section-head">
        <h2>${dayOffset === 0 ? 'Today' : prettyDay(selDay)}</h2>
        <div>
          <button class="btn ghost" id="dwPrev">← Pichla din</button>
          <button class="btn ghost" id="dwNext" ${dayOffset === 0 ? 'disabled style="opacity:.4"' : ''}>Agla din →</button>
        </div>
      </div>
      <p style="color:var(--muted);font-size:13px;margin-bottom:12px">${prettyDay(selDay)} • ${dayVids.length} upload(s) on this account • ${fmt(dayVids.reduce((s, v) => s + (v.views || 0), 0))} views on those uploads</p>
      ${dayVids.length ? `<div class="vlist">${dayVids.map((v) => videoRow(v)).join('')}</div>` : '<div class="empty">No uploads on this day for this account.</div>'}
    </div>`;
  $('#dwAccount').onchange = (e) => { uiState.daywise.account = e.target.value; render(); };
  el.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => { uiState.daywise.metric = b.dataset.m; render(); }));
  $('#dwPrev').onclick = () => { uiState.daywise.dayOffset++; render(); };
  const nx = $('#dwNext'); if (nx) nx.onclick = () => { if (uiState.daywise.dayOffset > 0) { uiState.daywise.dayOffset--; render(); } };
}

function renderCharts(el) {
  const { metric, account: acctFilter } = uiState.charts;
  let pool = (DATA.videos || []).filter((v) => isNum(v[metric]));
  if (acctFilter !== 'all') pool = pool.filter((v) => v.accountKey === acctFilter);
  pool = pool.slice().sort((a, b) => b[metric] - a[metric]).slice(0, 20);
  const noDataNote = metric !== 'views'
    ? `<div class="empty" style="margin-bottom:14px">YouTube's public RSS and Instagram do not publish per-video ${metric} counts, so no honest ranking exists for ${metric} yet. Views ranking below is real public data.</div>`
    : '';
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
    ${metric !== 'views' ? noDataNote : ''}
    ${pool.length ? `<div class="vlist">${pool.map((v, i) => videoRow(v, { rank: i + 1, metric })).join('')}</div>` : '<div class="empty">No uploads with public ' + metric + ' data yet.</div>'}
    <p style="color:var(--muted);font-size:12.5px;margin-top:14px">Rankings use only real public counts. A ranked list mixes accounts only as a list — every row shows its own account; no totals are combined.</p>`;
  el.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => { uiState.charts.metric = b.dataset.m; render(); }));
  $('#chAccount').onchange = (e) => { uiState.charts.account = e.target.value; render(); };
}

function weekAgg(key, weeksAgo) {
  const vids = videosOf(key);
  const inWeek = (v) => {
    const dk = dayKey(v.publishedAt); if (!dk) return false;
    const start = todayKey(weeksAgo * 7 + 6), end = todayKey(weeksAgo * 7);
    return dk >= start && dk <= end;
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
function renderHafta(el) {
  el.innerHTML = `<div class="grid two">${ACCOUNT_ORDER.map((key) => {
    const tw = weekAgg(key, 0), lw = weekAgg(key, 1);
    const m = ACCOUNT_META[key];
    return `<div class="card">
      <div class="acct-head">${avatarHtml(key)}<div>
        <div class="acct-name">${esc(m.name)}</div><div class="acct-handle">${esc(m.handle)} • ${m.platform}</div>
      </div></div>
      ${barPair('Uploads', tw.uploads, lw.uploads, m.color, '#475069', fmt)}
      ${barPair('Views on uploads', tw.views, lw.views, m.color, '#475069', fmtShort)}
      <div style="display:flex;gap:18px;font-size:13px;margin-top:6px">
        <span>Uploads: ${deltaHtml(tw.uploads, lw.uploads)}</span>
        <span>Views: ${deltaHtml(tw.views, lw.views)}</span>
      </div>
    </div>`;
  }).join('')}</div>
  <p style="color:var(--muted);font-size:12.5px;margin-top:14px">Weeks run on IST calendar days (last 7 days vs the 7 before), computed from real publish dates and view counts of tracked uploads. Each account is reported separately.</p>`;
}

function renderGoals(el) {
  el.innerHTML = `<div class="grid two">${ACCOUNT_ORDER.map((key) => {
    const a = account(key), m = ACCOUNT_META[key];
    const f = a.followers;
    const mi = milestoneInfo(f);
    const rungs = MILESTONES.slice(0, 8).map((ms) => {
      const done = isNum(f) && f >= ms;
      return `<div class="rung ${done ? 'done' : ''}"><div class="dot">${done ? '✓' : ''}</div><div style="width:86px;font-weight:700">${fmt(ms)}</div>
        <div class="bar mile-bar"><div class="mile-fill" style="width:${isNum(f) ? Math.min(100, Math.round((f / ms) * 100)) : 0}%"></div></div>
        <div style="color:var(--muted);font-size:12px">${done ? 'reached' : isNum(f) ? fmt(ms - f) + ' to go' : '—'}</div></div>`;
    }).join('');
    return `<div class="card">
      <div class="acct-head">${avatarHtml(key)}<div>
        <div class="acct-name">${esc(m.name)}</div>
        <div class="acct-handle">${esc(m.handle)} • ${m.platform === 'youtube' ? 'Subscribers' : 'Followers'}: <b style="color:var(--text)">${fmt(f)}</b></div>
      </div></div>
      ${mi && mi.next ? `<p style="font-size:13.5px;color:var(--muted);margin-bottom:12px">Next milestone <b style="color:var(--text)">${fmt(mi.next)}</b> — ${mi.pct}% there ${mi.prev ? `(last crossed: ${fmt(mi.prev)})` : ''}</p>` : ''}
      <div class="ladder">${rungs}</div>
    </div>`;
  }).join('')}</div>`;
}

function renderLibrary(el) {
  const { q, account: acctFilter, sort } = uiState.library;
  let pool = (DATA.videos || []).slice();
  if (acctFilter !== 'all') pool = pool.filter((v) => v.accountKey === acctFilter);
  if (q) pool = pool.filter((v) => v.title.toLowerCase().includes(q.toLowerCase()));
  pool.sort((a, b) =>
    sort === 'views' ? (b.views || 0) - (a.views || 0)
    : sort === 'old' ? new Date(a.publishedAt) - new Date(b.publishedAt)
    : new Date(b.publishedAt) - new Date(a.publishedAt));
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
    </div>
    ${pool.length ? `<div class="vlist">${pool.slice(0, 200).map((v) => videoRow(v)).join('')}</div>` : '<div class="empty">No uploads match this filter.</div>'}`;
  $('#libQ').oninput = (e) => { uiState.library.q = e.target.value; renderLibrary($('#view')); $('#libQ').focus(); const q2 = $('#libQ'); q2.setSelectionRange(q2.value.length, q2.value.length); };
  $('#libAccount').onchange = (e) => { uiState.library.account = e.target.value; render(); };
  $('#libSort').onchange = (e) => { uiState.library.sort = e.target.value; render(); };
}

function renderCompare(el) {
  const { a: ka, b: kb } = uiState.compare;
  const A = account(ka), B = account(kb);
  const rows = [
    ['Subscribers / Followers', A.followers, B.followers],
    ['Total views', A.totalViews, B.totalViews],
    ['Uploads (public count)', A.uploadsCount, B.uploadsCount],
    ['Uploads tracked here', videosOf(ka).length, videosOf(kb).length],
    ['Uploads today', videosOf(ka).filter((v) => dayKey(v.publishedAt) === todayKey(0)).length, videosOf(kb).filter((v) => dayKey(v.publishedAt) === todayKey(0)).length],
    ['Uploads — this week', weekAgg(ka, 0).uploads, weekAgg(kb, 0).uploads],
    ['Views — this week uploads', weekAgg(ka, 0).views, weekAgg(kb, 0).views],
    ['Top upload views', A.topUpload ? A.topUpload.views : null, B.topUpload ? B.topUpload.views : null],
  ];
  const sel = (id, val) => `<select id="${id}">${ACCOUNT_ORDER.map((k) => `<option value="${k}" ${k === val ? 'selected' : ''}>${esc(ACCOUNT_META[k].name)} ${esc(ACCOUNT_META[k].handle)} (${ACCOUNT_META[k].platform})</option>`).join('')}</select>`;
  el.innerHTML = `
    <div class="controls">${sel('cmpA', ka)}<span style="font-weight:800;color:var(--muted)">VS</span>${sel('cmpB', kb)}</div>
    <div class="card">
      <table class="cmp">
        <tr><th>Metric</th><th>${esc(ACCOUNT_META[ka].name)} ${esc(ACCOUNT_META[ka].handle)}</th><th>${esc(ACCOUNT_META[kb].name)} ${esc(ACCOUNT_META[kb].handle)}</th></tr>
        ${rows.map(([label, va, vb]) => `<tr><td style="color:var(--muted)">${label}</td>
          <td class="${isNum(va) && isNum(vb) && va > vb ? 'win' : ''}">${fmt(va)}</td>
          <td class="${isNum(va) && isNum(vb) && vb > va ? 'win' : ''}">${fmt(vb)}</td></tr>`).join('')}
      </table>
      <p style="color:var(--muted);font-size:12.5px;margin-top:12px">“—” means the platform does not publish that metric. Green marks the higher value in that row only.</p>
    </div>
    <div class="grid two" style="margin-top:16px">${accountCard(ka)}${accountCard(kb)}</div>`;
  $('#cmpA').onchange = (e) => { uiState.compare.a = e.target.value; render(); };
  $('#cmpB').onchange = (e) => { uiState.compare.b = e.target.value; render(); };
}

/* ---------------- shell / router ---------------- */
const RENDERERS = {
  home: renderHome,
  youtube: (el) => platformDetail(el, 'youtube'),
  instagram: (el) => platformDetail(el, 'instagram'),
  daywise: renderDaywise,
  charts: renderCharts,
  hafta: renderHafta,
  goals: renderGoals,
  library: renderLibrary,
  compare: renderCompare,
};

function buildNav() {
  const html = PAGES.map((p) =>
    `<button class="nav-item ${p.id === page ? 'active' : ''}" data-page="${p.id}"><span class="ic">${p.icon}</span>${p.label}</button>`).join('');
  $('#sideNav').innerHTML = html;
  $('#bottomNav').innerHTML = html;
  document.querySelectorAll('.nav-item').forEach((b) =>
    (b.onclick = () => { page = b.dataset.page; location.hash = page; render(); window.scrollTo({ top: 0 }); }));
}

function render() {
  buildNav();
  const meta = PAGES.find((p) => p.id === page) || PAGES[0];
  $('#pageTitle').textContent = meta.title;
  $('#pageSub').textContent = meta.sub;
  const el = $('#view');
  if (!DATA) return;
  if (DATA.error && !Object.keys(DATA.accounts || {}).length) {
    el.innerHTML = `<div class="empty">⚠️ Data could not be loaded right now.<br/><span style="font-size:12.5px">${esc(DATA.error)}</span></div>`;
    return;
  }
  RENDERERS[page](el);
}

function setStamps() {
  const t = DATA && DATA.collectedAt
    ? `<b>Last updated:</b> ${new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(DATA.collectedAt))} IST (${timeAgo(DATA.collectedAt)})<br/>Auto-refreshes when data is over 2 hours old.`
    : 'Loading…';
  const s1 = $('#updatedStamp'); if (s1) s1.innerHTML = t;
  const s2 = $('#updatedStampTop'); if (s2) s2.innerHTML = t;
}

async function load() {
  try {
    const res = await fetch('/api/data', { cache: 'no-store' });
    DATA = await res.json();
  } catch (e) {
    DATA = { error: 'Network error: ' + e.message, accounts: {}, videos: [], history: [] };
  }
  setStamps();
  render();
}

$('#refreshBtn').onclick = () => {
  $('#view').innerHTML = '<div class="loading-wrap"><div class="spinner"></div><p>Refreshing…</p></div>';
  load();
};
page = (location.hash || '#home').slice(1);
if (!PAGES.some((p) => p.id === page)) page = 'home';
window.addEventListener('hashchange', () => {
  const p = (location.hash || '#home').slice(1);
  if (PAGES.some((x) => x.id === p) && p !== page) { page = p; render(); }
});
buildNav();
load();
