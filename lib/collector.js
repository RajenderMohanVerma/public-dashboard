'use strict';
/*
 * Collector for the public dashboard.
 * Honest-data rules:
 *  - Every number comes from a real public fetch. Anything not publicly
 *    available stays null and the UI renders "—".
 *  - YouTube per-video views come from the official RSS media:statistics
 *    (exact). RSS does not expose per-video likes/comments -> null.
 *  - Instagram per-Reel views/likes/comments are NOT publicly available
 *    without login -> always null for IG videos.
 *  - Channel subscriber/view totals come from the public /about page text
 *    YouTube itself renders (may be rounded by YouTube for large channels;
 *    stored verbatim as reported).
 */

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const ACCOUNTS = [
  {
    key: 'yt_enjoy',
    platform: 'youtube',
    name: 'Enjoy Multi Games',
    handle: '@enjoy_multi_games',
    channelId: 'UCwlRWpxHfFtrSh2OzWy21fA',
    url: 'https://www.youtube.com/@enjoy_multi_games',
  },
  {
    key: 'yt_hindi',
    platform: 'youtube',
    name: 'Hindi Studio',
    handle: '@Hindi_Studio_00',
    channelId: 'UCIaHnUs2VsijgzQgbv9s4ww',
    url: 'https://www.youtube.com/@Hindi_Studio_00',
  },
  {
    key: 'ig_enjoy',
    platform: 'instagram',
    name: 'Enjoy Multi Games',
    handle: '@enjoy_multi_games',
    username: 'enjoy_multi_games',
    url: 'https://www.instagram.com/enjoy_multi_games',
  },
  {
    key: 'ig_hindi',
    platform: 'instagram',
    name: 'Hindi Studio',
    handle: '@hindi_studio_0',
    username: 'hindi_studio_0',
    url: 'https://www.instagram.com/hindi_studio_0',
  },
];

async function fetchText(url, extraHeaders) {
  // Bounded wait: a hung upstream must never stall a collection (Vercel
  // function time is limited), so every fetch aborts after 12s.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, {
      headers: Object.assign(
        { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
        extraHeaders || {}
      ),
      redirect: 'follow',
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/** Parse "59,360" / "1.2K" / "3.4M" style counts into integers (or null). */
function parseCount(text) {
  if (text == null) return null;
  const t = String(text).replace(/,/g, '').trim();
  const m = t.match(/^([\d.]+)\s*([KMB])?$/i);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (isNaN(n)) return null;
  const suf = (m[2] || '').toUpperCase();
  if (suf === 'K') n *= 1e3;
  if (suf === 'M') n *= 1e6;
  if (suf === 'B') n *= 1e9;
  return Math.round(n);
}

function xmlUnescape(s) {
  return String(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Parse one YouTube RSS feed into video records. */
function parseRss(xml, accountKey) {
  const videos = [];
  const entries = xml.split('<entry>').slice(1);
  for (const entry of entries) {
    const idM = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    if (!idM) continue;
    const videoId = idM[1];
    const titleM = entry.match(/<title>([^<]*)<\/title>/);
    const pubM = entry.match(/<published>([^<]+)<\/published>/);
    const viewsM = entry.match(/<media:statistics views="(\d+)"/);
    const thumbM = entry.match(/<media:thumbnail url="([^"]+)"/);
    const isShort = /<link rel="alternate" href="[^"]*\/shorts\//.test(entry);
    videos.push({
      id: 'youtube:' + videoId,
      accountKey,
      platform: 'youtube',
      videoId,
      title: titleM ? xmlUnescape(titleM[1]) : '',
      link: isShort
        ? 'https://www.youtube.com/shorts/' + videoId
        : 'https://www.youtube.com/watch?v=' + videoId,
      publishedAt: pubM ? pubM[1] : null,
      views: viewsM ? parseInt(viewsM[1], 10) : null,
      likes: null, // RSS does not publish like counts
      comments: null, // RSS does not publish comment counts
      thumbnail:
        (thumbM && thumbM[1]) ||
        'https://i.ytimg.com/vi/' + videoId + '/hqdefault.jpg',
      kind: isShort ? 'short' : 'video',
    });
  }
  return videos;
}

/** Scrape the public /about page for subscriber + total view counts. */
function parseAbout(rawHtml) {
  // The page embeds the same stats in several blobs, some double-escaped
  // (\"), some plain. Normalise \" -> " once, then use plain patterns.
  const html = String(rawHtml).replace(/\\"/g, '"');
  const out = { subscribers: null, totalViews: null, avatar: null, videosCount: null };
  let m =
    html.match(/"subscriberCountText":"([\d.,KMB]+) subscribers/) ||
    html.match(/"subscriberCountText":\{"simpleText":"([\d.,KMB]+) subscribers/) ||
    html.match(/([\d.,]+[KMB]?)\s+subscribers/);
  if (m) out.subscribers = parseCount(m[1]);
  m =
    html.match(/"viewCountText":"([\d,]+) views/) ||
    html.match(/"viewCountText":\{"simpleText":"([\d,]+) views/);
  if (m) out.totalViews = parseCount(m[1]);
  m = html.match(/<meta property="og:image" content="([^"]+)"/);
  if (m) out.avatar = m[1];
  m = html.match(/"videosCountText":\{"simpleText":"([\d,]+)/);
  if (m) out.videosCount = parseCount(m[1]);
  return out;
}

async function collectYouTube(acct) {
  const result = {
    key: acct.key,
    platform: 'youtube',
    name: acct.name,
    handle: acct.handle,
    url: acct.url,
    followers: null, // subscribers
    totalViews: null,
    uploadsCount: null,
    avatar: null,
    ok: false,
    error: null,
  };
  let videos = [];
  try {
    const rss = await fetchText(
      'https://www.youtube.com/feeds/videos.xml?channel_id=' + acct.channelId
    );
    videos = parseRss(rss, acct.key);
    result.ok = true;
  } catch (e) {
    result.error = 'RSS: ' + e.message;
  }
  try {
    const about = await fetchText(
      'https://www.youtube.com/channel/' + acct.channelId + '/about',
      { Cookie: 'CONSENT=YES+cb' }
    );
    const stats = parseAbout(about);
    result.followers = stats.subscribers;
    result.totalViews = stats.totalViews;
    result.avatar = stats.avatar;
    result.uploadsCount = stats.videosCount;
    if (stats.subscribers != null || stats.totalViews != null) result.ok = true;
  } catch (e) {
    result.error = (result.error ? result.error + ' ' : '') + 'About: ' + e.message;
  }
  // Top upload by views among fetched videos (real data only).
  const withViews = videos.filter((v) => typeof v.views === 'number');
  result.topUpload = withViews.length
    ? withViews.slice().sort((a, b) => b.views - a.views)[0]
    : null;
  return { account: result, videos };
}

/**
 * Best-effort public Instagram read. Instagram usually serves a login wall
 * to anonymous scrapers; on any failure we return ok:false and the caller
 * keeps last-known values marked stale. Per-Reel views are never public.
 */
async function collectInstagram(acct) {
  const result = {
    key: acct.key,
    platform: 'instagram',
    name: acct.name,
    handle: acct.handle,
    url: acct.url,
    followers: null,
    totalViews: null, // not public for IG profiles
    uploadsCount: null,
    avatar: null,
    ok: false,
    error: null,
  };
  // Attempt 1: profile page meta description ("X Followers, Y Following, Z Posts").
  try {
    const html = await fetchText('https://www.instagram.com/' + acct.username + '/');
    const m =
      html.match(/([\d.,KMB]+)\s+Followers,\s+[\d.,KMB]+\s+Following,\s+([\d.,KMB]+)\s+Posts/) ||
      html.match(/"edge_followed_by":\{"count":(\d+)\}/);
    if (m) {
      result.followers = parseCount(m[1]);
      if (m[2]) result.uploadsCount = parseCount(m[2]);
      result.ok = true;
      return { account: result, videos: [] };
    }
    result.error = 'IG profile page returned no public counts (login wall).';
  } catch (e) {
    result.error = 'IG: ' + e.message;
  }
  // Attempt 2: web_profile_info endpoint (usually 401/403 logged-out, but try).
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    let res;
    try {
      res = await fetch(
        'https://www.instagram.com/api/v1/users/web_profile_info/?username=' +
          encodeURIComponent(acct.username),
        { headers: { 'User-Agent': UA, 'x-ig-app-id': '936619743392459' }, signal: ctrl.signal }
      );
    } finally {
      clearTimeout(timer);
    }
    if (res.ok) {
      const json = await res.json();
      const user = json && json.data && json.data.user;
      if (user) {
        result.followers =
          user.edge_followed_by && typeof user.edge_followed_by.count === 'number'
            ? user.edge_followed_by.count
            : null;
        result.uploadsCount =
          user.edge_owner_to_timeline_media &&
          typeof user.edge_owner_to_timeline_media.count === 'number'
            ? user.edge_owner_to_timeline_media.count
            : null;
        result.avatar = user.profile_pic_url_hd || user.profile_pic_url || null;
        result.ok = result.followers != null;
        if (result.ok) result.error = null;
      }
    } else {
      result.error = (result.error || '') + ' profile_info HTTP ' + res.status + '.';
    }
  } catch (e) {
    result.error = (result.error || '') + ' ' + e.message;
  }
  return { account: result, videos: [] };
}

/**
 * Run a full collection. `previous` is the last stored snapshot (or null);
 * failed accounts fall back to their previous values with stale:true.
 */
async function collect(previous) {
  const prevAccounts = (previous && previous.accounts) || {};
  // All four accounts are independent public reads — run them in parallel
  // so one slow source cannot delay the others (freshness fix, 2026-12-04:
  // sequential collection could take most of the function's time budget).
  const results = await Promise.all(
    ACCOUNTS.map((acct) =>
      acct.platform === 'youtube' ? collectYouTube(acct) : collectInstagram(acct)
    )
  );
  const accounts = {};
  let videos = [];
  results.forEach(({ account, videos: vids }, i) => {
    const acct = ACCOUNTS[i];
    if (!account.ok && prevAccounts[acct.key]) {
      const prev = prevAccounts[acct.key];
      accounts[acct.key] = Object.assign({}, prev, {
        ok: false,
        stale: true,
        error: account.error,
        topUpload: prev.topUpload || account.topUpload || null,
      });
    } else {
      accounts[acct.key] = Object.assign({}, account, { stale: !account.ok });
    }
    videos = videos.concat(vids);
  });
  return {
    collectedAt: new Date().toISOString(),
    accounts,
    videos,
  };
}

module.exports = { ACCOUNTS, collect, collectYouTube, collectInstagram, parseRss, parseAbout, parseCount };
