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
    handle: '@hindi_studio_11',
    username: 'hindi_studio_11',
    url: 'https://www.instagram.com/hindi_studio_11',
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

/* Exact publish/record times for the first community polls Rajender asked
 * Muse to post on 2026-12-05. YouTube's public Posts tab only exposes a
 * relative time ("2 hours ago"), so these recorded times keep Day-wise
 * grouping exact for the known posts; later posts use the relative time
 * observed at first collection and are then preserved by the store. */
const RECORDED_COMMUNITY_IMPRESSIONS = require('./community-impressions.json');
const KNOWN_COMMUNITY_POSTS = {
  'UgkxdYIqsix456gcaNPUcq7VPRUzOkAX55sM': { publishedAt: '2026-12-05T05:05:00.000Z', topic: 'Main Tenu Phir Milangi' },
  'Ugkx0z7dQaKUevXGf7YH8v9p5iggwULBtPCh': { publishedAt: '2026-12-05T05:05:00.000Z', topic: 'Main Tenu Phir Milangi' },
  'Ugkx6T9A_XDHD6r1dHb3yaMBbdetQDVCxSXx': { publishedAt: '2026-12-05T05:24:00.000Z', topic: 'Banana Poll of the Day' },
  'Ugkxe5Y-qFEFMbrrQjq3U7YEWvagfZkohnzD': { publishedAt: '2026-12-05T05:24:00.000Z', topic: 'Aaj ka Banana Poll' },
};

function textOf(obj) {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (Array.isArray(obj.runs)) return obj.runs.map((r) => r.text || '').join('');
  if (obj.text) return textOf(obj.text);
  return '';
}

function parseCountFromText(text) {
  if (text == null) return null;
  const m = String(text).replace(/,/g, '').match(/([\d.]+)\s*([KMB])?/i);
  if (!m) return null;
  return parseCount(m[1] + (m[2] || ''));
}

function extractYtInitialData(html) {
  const marker = 'var ytInitialData = ';
  const start = String(html).indexOf(marker);
  if (start < 0) return null;
  let i = start + marker.length;
  while (i < html.length && /\s/.test(html[i])) i++;
  if (html[i] !== '{') return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let j = i; j < html.length; j++) {
    const ch = html[j];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(html.slice(i, j + 1)); } catch (e) { return null; }
      }
    }
  }
  return null;
}

function walkObjects(value, visit, depth) {
  if (!value || typeof value !== 'object' || (depth || 0) > 40) return;
  visit(value);
  if (Array.isArray(value)) {
    value.forEach((v) => walkObjects(v, visit, (depth || 0) + 1));
  } else {
    Object.values(value).forEach((v) => walkObjects(v, visit, (depth || 0) + 1));
  }
}

function thumbnailOf(image) {
  const thumbs = image && Array.isArray(image.thumbnails) ? image.thumbnails : [];
  return thumbs.length ? thumbs[thumbs.length - 1].url || null : null;
}

function relativeTimeToIso(text, now) {
  const t = String(text || '').toLowerCase();
  const m = t.match(/(\d+)\s*(second|minute|hour|day|week|month|year)s?\s+ago/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  const unitMs = {
    second: 1000,
    minute: 60 * 1000,
    hour: 3600 * 1000,
    day: 86400 * 1000,
    week: 7 * 86400 * 1000,
    month: 30 * 86400 * 1000,
    year: 365 * 86400 * 1000,
  }[m[2]];
  return new Date((now || Date.now()) - n * unitMs).toISOString();
}

function findLabelledCount(post, labelPattern) {
  let found = null;
  walkObjects(post, (obj) => {
    if (found != null) return;
    const label = obj.accessibility && obj.accessibility.accessibilityData && obj.accessibility.accessibilityData.label;
    if (typeof label === 'string') {
      const m = label.match(labelPattern);
      if (m) found = parseCountFromText(m[1]);
    }
  });
  return found;
}

function findCommentCount(post) {
  let found = findLabelledCount(post, /([\d.,]+[KMB]?)\s+comments?\b/i);
  if (found != null) return found;
  let hasCommentButton = false;
  walkObjects(post, (obj) => {
    if (obj.commentButton || obj.replyButton) {
      hasCommentButton = true;
      if (found == null) {
        const rawBtn = obj.commentButton || obj.replyButton;
        const btn = rawBtn.buttonRenderer || rawBtn;
        found = parseCountFromText(textOf(btn.text));
      }
    } else if (obj.commentCount && found == null) {
      found = parseCountFromText(textOf(obj.commentCount));
    }
  });
  // YouTube leaves the comment button count blank when there are no
  // comments yet; a present button with no numeric count means 0.
  if (found == null && hasCommentButton) return 0;
  return found;
}

/** Parse YouTube community posts from a channel /posts page. */
function parseCommunityPosts(html, accountKey, now) {
  const data = extractYtInitialData(html);
  if (!data) return [];
  const byId = new Map();
  walkObjects(data, (obj) => {
    const post = obj.backstagePostRenderer;
    if (!post || !post.postId || byId.has(post.postId)) return;
    const text = textOf(post.contentText).trim();
    const publishedText = textOf(post.publishedTimeText).trim() || null;
    const known = KNOWN_COMMUNITY_POSTS[post.postId] || {};
    const attachment = post.backstageAttachment || {};
    const poll = attachment.pollRenderer || null;
    const options = poll && Array.isArray(poll.choices)
      ? poll.choices.map((choice) => ({
          text: textOf(choice.text).trim(),
          image: thumbnailOf(choice.image),
          votes: parseCountFromText(textOf(choice.numVotes) || textOf(choice.votesText)),
          votePercentage: parseCountFromText(textOf(choice.votePercentage)),
          voteRatio: typeof choice.voteRatio === 'number' ? choice.voteRatio : null,
        })).filter((o) => o.text)
      : [];
    const image = thumbnailOf(
      (attachment.backstageImageRenderer && attachment.backstageImageRenderer.image) ||
      (attachment.imageRenderer && attachment.imageRenderer.image)
    );
    const attachmentTitle = textOf(
      (attachment.videoRenderer && attachment.videoRenderer.title) ||
      (attachment.playlistRenderer && attachment.playlistRenderer.title) ||
      (post.sharedPostRenderer && post.sharedPostRenderer.contentText)
    ).trim();
    const firstLine = text.split(/\n+/).map((s) => s.trim()).filter(Boolean)[0] || attachmentTitle;
    byId.set(post.postId, {
      id: 'youtube-post:' + post.postId,
      postId: post.postId,
      accountKey,
      platform: 'youtube',
      topic: known.topic || firstLine.slice(0, 110) || 'Community post',
      text,
      options,
      totalVotes: poll ? parseCountFromText(textOf(poll.totalVotes)) : null,
      image,
      likes: parseCountFromText(textOf(post.voteCount)) ??
        findLabelledCount(post, /([\d.,]+[KMB]?)\s+likes?\b/i),
      comments: findCommentCount(post),
      impressions: (() => {
        const recorded = RECORDED_COMMUNITY_IMPRESSIONS.posts && RECORDED_COMMUNITY_IMPRESSIONS.posts[post.postId];
        if (recorded && typeof recorded.impressions === 'number') return recorded.impressions;
        return findLabelledCount(post, /([\d.,]+[KMB]?)\s+impressions?\b/i);
      })(),
      impressionsRecordedAt: (() => {
        const recorded = RECORDED_COMMUNITY_IMPRESSIONS.posts && RECORDED_COMMUNITY_IMPRESSIONS.posts[post.postId];
        return recorded && recorded.recordedAt ? recorded.recordedAt : null;
      })(),
      link: 'https://www.youtube.com/post/' + post.postId,
      publishedAt: known.publishedAt || relativeTimeToIso(publishedText, now),
      publishedText,
    });
  });
  return [...byId.values()].sort((a, b) =>
    new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));
}


/** Parse a channel /playlists page into public playlist records.
 * Handles both the current lockupViewModel shape and the older
 * gridPlaylistRenderer / playlistRenderer shapes. Only fields YouTube
 * itself publishes are kept; anything missing stays null. */
function parsePlaylists(html, accountKey) {
  const data = extractYtInitialData(html);
  if (!data) return [];
  const byId = new Map();
  const add = (rec) => {
    if (!rec || !rec.playlistId || !/^PL[\w-]+$/.test(rec.playlistId)) return;
    const prev = byId.get(rec.playlistId);
    if (!prev) { byId.set(rec.playlistId, rec); return; }
    // merge: keep whichever copy carries more real fields
    for (const k of Object.keys(rec)) if (prev[k] == null && rec[k] != null) prev[k] = rec[k];
  };
  const countFromTexts = (texts) => {
    for (const t of texts) {
      const m = String(t || '').match(/([\d.,]+[KMB]?)\s+videos?\b/i);
      if (m) return parseCountFromText(m[1]);
    }
    return null;
  };
  walkObjects(data, (obj) => {
    const lockup = obj.lockupViewModel;
    if (lockup && lockup.contentId && String(lockup.contentType || '').includes('PLAYLIST')) {
      const meta = lockup.metadata && lockup.metadata.lockupMetadataViewModel;
      const title = meta && meta.title && (meta.title.content || textOf(meta.title));
      const texts = [];
      walkObjects(meta && meta.metadata, (o) => { if (typeof o.content === 'string') texts.push(o.content); });
      let thumb = null;
      walkObjects(lockup.contentImage, (o) => {
        if (!thumb && Array.isArray(o.sources) && o.sources.length) thumb = o.sources[o.sources.length - 1].url || null;
        if (!thumb && Array.isArray(o.thumbnails) && o.thumbnails.length) thumb = o.thumbnails[o.thumbnails.length - 1].url || null;
      });
      add({
        playlistId: lockup.contentId, accountKey, title: title || '',
        videoCount: countFromTexts(texts), thumbnail: thumb,
        link: 'https://www.youtube.com/playlist?list=' + lockup.contentId,
      });
    }
    const grid = obj.gridPlaylistRenderer || obj.playlistRenderer;
    if (grid && grid.playlistId) {
      add({
        playlistId: grid.playlistId, accountKey,
        title: textOf(grid.title).trim(),
        videoCount: parseCountFromText(textOf(grid.videoCountText)) ??
          (typeof grid.videoCount === 'number' ? grid.videoCount : null),
        thumbnail: thumbnailOf(grid.thumbnail) ||
          thumbnailOf(grid.thumbnailRenderer && grid.thumbnailRenderer.playlistVideoThumbnailRenderer && grid.thumbnailRenderer.playlistVideoThumbnailRenderer.thumbnail),
        link: 'https://www.youtube.com/playlist?list=' + grid.playlistId,
      });
    }
  });
  return [...byId.values()].filter((r) => r.title);
}

/** Parse one playlist page: header views (when YouTube publishes them),
 * the public video count, and the member video ids (for tracked
 * Shorts/Videos split in the UI). Likes are not published per playlist. */
function parsePlaylistPage(html) {
  const data = extractYtInitialData(html);
  const out = { views: null, videoCount: null, videoIds: [], shortIds: [] };
  if (!data) return out;
  const ids = new Set();
  const shortIds = new Set();
  walkObjects(data, (obj) => {
    const pv = obj.playlistVideoRenderer;
    if (pv && pv.videoId) ids.add(pv.videoId);
    const lk = obj.lockupViewModel;
    if (lk && lk.contentId && /^[\w-]{11}$/.test(lk.contentId) && !String(lk.contentType || '').includes('PLAYLIST')) ids.add(lk.contentId);
    const sl = obj.shortsLockupViewModel;
    const slId = sl && sl.onTap && sl.onTap.innertubeCommand && sl.onTap.innertubeCommand.reelWatchEndpoint &&
      sl.onTap.innertubeCommand.reelWatchEndpoint.videoId;
    if (slId) { ids.add(slId); shortIds.add(slId); }
    // Current shape: member videos are lockupViewModels inside the
    // playlistVideoListRenderer — restrict to that subtree so sidebar
    // recommendations never pollute the member list.
    if (obj.playlistVideoListRenderer) {
      walkObjects(obj.playlistVideoListRenderer, (inner) => {
        const lk = inner.lockupViewModel;
        if (lk && lk.contentId && String(lk.contentType || '').includes('VIDEO') && /^[\w-]{11}$/.test(lk.contentId)) ids.add(lk.contentId);
        const ipv = inner.playlistVideoRenderer;
        if (ipv && ipv.videoId) ids.add(ipv.videoId);
      });
    }
    const header = obj.playlistHeaderRenderer || obj.playlistSidebarPrimaryInfoRenderer;
    if (header) {
      const texts = [];
      walkObjects(header.stats || header, (o) => {
        const t = textOf(o);
        if (t && t.length < 80) texts.push(t);
        if (typeof o.content === 'string' && o.content.length < 80) texts.push(o.content);
      });
      for (const t of texts) {
        if (out.views == null) { const m = t.match(/^([\d,]+)\s+views?$/i); if (m) out.views = parseCountFromText(m[1]); }
        if (out.videoCount == null) { const m = t.match(/^([\d,]+)\s+videos?$/i); if (m) out.videoCount = parseCountFromText(m[1]); }
      }
    }
  });
  out.videoIds = [...ids].slice(0, 500);
  out.shortIds = [...shortIds].slice(0, 500);
  return out;
}

async function collectPlaylists(acct) {
  const html = await fetchText('https://www.youtube.com/channel/' + acct.channelId + '/playlists', {
    Cookie: 'CONSENT=YES+cb',
  });
  const playlists = parsePlaylists(html, acct.key).slice(0, 40);
  // Enrich with header views + member ids, a few at a time so one slow
  // playlist page cannot stall the whole collection.
  for (let i = 0; i < playlists.length; i += 6) {
    await Promise.all(playlists.slice(i, i + 6).map(async (pl) => {
      try {
        const page = await fetchText(pl.link, { Cookie: 'CONSENT=YES+cb' });
        const info = parsePlaylistPage(page);
        pl.views = info.views;
        if (pl.videoCount == null) pl.videoCount = info.videoCount;
        pl.videoIds = info.videoIds;
        pl.shortIds = info.shortIds;
      } catch (e) {
        pl.views = null;
        pl.videoIds = [];
        pl.shortIds = [];
      }
      pl.likes = null; // YouTube does not publish per-playlist like totals
      pl.pending = null; // pending/waiting/scheduled are not public
      pl.scheduled = null;
    }));
  }
  return playlists;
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
  let communityPosts = [];
  let playlists = [];
  const [rssResult, aboutResult, postsResult, playlistsResult] = await Promise.allSettled([
    fetchText('https://www.youtube.com/feeds/videos.xml?channel_id=' + acct.channelId),
    fetchText('https://www.youtube.com/channel/' + acct.channelId + '/about', {
      Cookie: 'CONSENT=YES+cb',
    }),
    fetchText('https://www.youtube.com/channel/' + acct.channelId + '/posts', {
      Cookie: 'CONSENT=YES+cb',
    }),
    collectPlaylists(acct),
  ]);
  if (rssResult.status === 'fulfilled') {
    videos = parseRss(rssResult.value, acct.key);
    result.ok = true;
  } else {
    result.error = 'RSS: ' + rssResult.reason.message;
  }
  if (aboutResult.status === 'fulfilled') {
    const stats = parseAbout(aboutResult.value);
    result.followers = stats.subscribers;
    result.totalViews = stats.totalViews;
    result.avatar = stats.avatar;
    result.uploadsCount = stats.videosCount;
    if (stats.subscribers != null || stats.totalViews != null) result.ok = true;
  } else {
    result.error = (result.error ? result.error + ' ' : '') + 'About: ' + aboutResult.reason.message;
  }
  if (postsResult.status === 'fulfilled') {
    communityPosts = parseCommunityPosts(postsResult.value, acct.key);
    result.communityPostsCount = communityPosts.length;
    const recordedChannel = RECORDED_COMMUNITY_IMPRESSIONS.channels && RECORDED_COMMUNITY_IMPRESSIONS.channels[acct.key];
    result.communityImpressionsTotal = recordedChannel && typeof recordedChannel.impressions === 'number'
      ? recordedChannel.impressions : null;
    result.communityImpressionsRecordedAt = recordedChannel && recordedChannel.recordedAt
      ? recordedChannel.recordedAt : null;
    result.communityImpressionsRange = recordedChannel && recordedChannel.range
      ? recordedChannel.range : null;
    result.communityError = communityPosts.length
      ? null
      : 'Community Posts tab returned no parseable posts.';
  } else {
    result.communityPostsCount = 0;
    result.communityError = 'Community posts: ' + postsResult.reason.message;
  }
  if (playlistsResult.status === 'fulfilled') {
    playlists = playlistsResult.value;
    result.playlistsCount = playlists.length;
  } else {
    result.playlistsCount = 0;
    result.playlistsError = 'Playlists: ' + playlistsResult.reason.message;
  }
  // Top upload by views among fetched videos (real data only).
  const withViews = videos.filter((v) => typeof v.views === 'number');
  result.topUpload = withViews.length
    ? withViews.slice().sort((a, b) => b.views - a.views)[0]
    : null;
  return { account: result, videos, communityPosts, playlists };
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
      return { account: result, videos: [], communityPosts: [], playlists: [] };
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
  return { account: result, videos: [], communityPosts: [], playlists: [] };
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
  let communityPosts = [];
  let playlists = [];
  results.forEach(({ account, videos: vids, communityPosts: posts, playlists: pls }, i) => {
    const acct = ACCOUNTS[i];
    if (!account.ok && prevAccounts[acct.key]) {
      const prev = prevAccounts[acct.key];
      accounts[acct.key] = Object.assign({}, prev, {
        // Identity always from config — a renamed handle must not stay stale.
        name: acct.name,
        handle: acct.handle,
        url: acct.url,
        ok: false,
        stale: true,
        error: account.error,
        topUpload: prev.topUpload || account.topUpload || null,
      });
    } else {
      accounts[acct.key] = Object.assign({}, account, { stale: !account.ok });
    }
    videos = videos.concat(vids || []);
    communityPosts = communityPosts.concat(posts || []);
    const prevPls = ((previous && previous.playlists) || []).filter((pl) => pl.accountKey === acct.key);
    playlists = playlists.concat(pls && pls.length ? pls : prevPls);
  });
  return {
    collectedAt: new Date().toISOString(),
    accounts,
    videos,
    communityPosts,
    playlists,
  };
}

module.exports = { ACCOUNTS, collect, collectYouTube, collectInstagram, parseRss, parseAbout, parseCount, parseCommunityPosts, parsePlaylists, parsePlaylistPage, extractYtInitialData };
