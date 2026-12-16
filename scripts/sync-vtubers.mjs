#!/usr/bin/env node
/**
 * Syncs live & newly debuting Korean VTubers across CHZZK, SOOP, CIME, and YouTube
 * into lib/catalog-auto.json, backfills verified profile images, and prices every
 * VTuber using real subscriber/follower counts calibrated to a 1,000 VP starting wallet.
 * Run: `node scripts/sync-vtubers.mjs` or `node scripts/sync-vtubers.mjs --reprice`.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const STATIC_PATH = path.join(ROOT, 'lib', 'catalog-kr.json');
const AUTO_PATH = path.join(ROOT, 'lib', 'catalog-auto.json');
const FEATURED_AVATARS_PATH = path.join(ROOT, 'lib', 'featured-avatars.json');
const FEATURED_METRICS_PATH = path.join(ROOT, 'lib', 'featured-metrics.json');

const REPRICE_ALL = process.argv.includes('--reprice');

const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
const TICKER_RE = /^[A-Z][A-Z0-9]{1,9}$/;
const CHZZK_RE = /^[a-f0-9]{32}$/;
const SOOP_RE = /^[a-z0-9_]{2,28}$/i;
const CIME_RE = /^[a-z0-9_]{2,36}$/i;
const COLORS = ['#9ce9cc', '#a2b9ff', '#f8a5ce', '#f3c384', '#bc9aff'];

const AVATAR_HOSTS = new Set([
  'yt3.googleusercontent.com',
  'yt3.ggpht.com',
  'nng-phinf.pstatic.net',
  'phinf.pstatic.net',
  'ssl.pstatic.net',
  'video-phinf.pstatic.net',
  'profile.img.sooplive.com',
  'profile.img.sooplive.co.kr',
  'stimg.sooplive.com',
  'stimg.sooplive.co.kr',
  'profile.img.afreecatv.com',
  'streaming.cf.ci.me',
  'ci.me',
  'cdn.ci.me',
  'img.ci.me',
]);

const INITIALS = ['G', 'KK', 'N', 'D', 'TT', 'R', 'M', 'B', 'PP', 'S', 'SS', '', 'J', 'JJ', 'CH', 'K', 'T', 'P', 'H'];
const MEDIALS = ['A', 'AE', 'YA', 'YAE', 'EO', 'E', 'YEO', 'YE', 'O', 'WA', 'WAE', 'OE', 'YO', 'U', 'WO', 'WE', 'WI', 'YU', 'EU', 'UI', 'I'];
const FINALS = ['', 'K', 'K', 'K', 'N', 'N', 'N', 'T', 'L', 'K', 'M', 'P', 'L', 'L', 'P', 'L', 'M', 'P', 'P', 'T', 'T', 'NG', 'T', 'T', 'K', 'T', 'P', 'H'];

const DEBUT_RE = /(?:^|[\s[\]()·/])(?:데뷔|신입\s*(?:버튜버|버추얼|스트리머)?|신인\s*(?:버튜버|버추얼)?|첫\s*방송|초대면|리데뷔|리뉴얼\s*데뷔|데뷔\s*방송|1st\s*live|debut|new\s*vtuber|오디션\s*합격|데뷔\s*티저)(?:$|[\s[\]()·/!~?.])/i;
const VTUBER_RE = /버튜버|버추얼|vtuber|virtual|v-tuber|버추얼\s*유튜버|버추얼\s*스트리머|2d\s*아바타|3d\s*아바타|이세계|스텔라이브|브이리지|허니즈|미츄|하나비|스코시즘|캐니즈|스타데이즈|아카이브\s*스튜디오|모네퓰레|다락캐스트|오르비웨이|개인세/i;
const NOISE_RE = /키리누키|클립\s*채널|클립퍼|다시보기|번역기|핫클립|매드무비|풀영상|fan\s*clip|highlight\s*channel|하이라이트\s*모음|버튜버\s*소식|버튜버\s*뉴스|정보\s*채널|모음집/i;

const FEATURED_CREATORS = [
  { id: 'UCAHVQ44O81aehLWfy9O6Elw', kind: 'team', platforms: { youtube: 'UCAHVQ44O81aehLWfy9O6Elw', chzzk: 'a6c4ddb09cdb160478996007bff35296' } },
  { id: 'UC7-m6jQLinZQWIbwm9W-1iw', kind: 'team', platforms: { youtube: 'UC7-m6jQLinZQWIbwm9W-1iw', chzzk: '4325b1d5bbc321fad3042306646e2e50' } },
  { id: 'UC1afpiIuBDcjYlmruAa0HiA', kind: 'team', platforms: { youtube: 'UC1afpiIuBDcjYlmruAa0HiA', chzzk: 'b044e3a3b9259246bc92e863e7d3f3b8' } },
  { id: 'UC_eeSpMBz8PG4ssdBPnP07g', kind: 'team', platforms: { youtube: 'UC_eeSpMBz8PG4ssdBPnP07g', chzzk: '4515b179f86b67b4981e16190817c580' } },
  { id: 'UCTifMx1ONpElK5x6B4ng8eg', kind: 'team', platforms: { youtube: 'UCTifMx1ONpElK5x6B4ng8eg', soop: 'cotton1217' } },
  { id: 'UCs6EwgxKLY9GG4QNUrP5hoQ', kind: 'team', platforms: { youtube: 'UCs6EwgxKLY9GG4QNUrP5hoQ', soop: 'viichan6' } },
  { id: 'UC1llJl9QOu6SnyYxqGP-iaA', kind: 'small', platforms: { youtube: 'UC1llJl9QOu6SnyYxqGP-iaA', cime: 'ruvihanavi' } },
  { id: 'UCArpmVlxKdiM3PP6MO3RM7Q', kind: 'small', platforms: { youtube: 'UCArpmVlxKdiM3PP6MO3RM7Q', cime: 'skoshism' } },
  { id: 'UC0YQnenKBCu5sGb7H61n6HA', kind: 'team', platforms: { youtube: 'UC0YQnenKBCu5sGb7H61n6HA', chzzk: '36ddb9bb4f17593b60f1b63cec86611d' } },
];

function safeAvatarUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const normalized = trimmed.startsWith('//') ? 'https:' + trimmed : trimmed;
    const u = new URL(normalized);
    return u.protocol === 'https:' && AVATAR_HOSTS.has(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function computeInitialBaseCents(reach, kind, seedId = '') {
  const safeReach = Math.max(0, Number.isFinite(reach) ? reach : 0);
  const mult = kind === 'team' ? 1.12 : kind === 'small' ? 1.05 : 1;
  const rawVp = (1.2 + 0.038 * Math.pow(safeReach, 0.64)) * mult;
  const jitter = seedId ? ((hash(seedId) % 11) - 5) * 0.008 : 0;
  return Math.max(100, Math.min(35_000, Math.round(rawVp * (1 + jitter) * 100)));
}

function tierForBase(baseCents) {
  if (baseCents >= 18_000) return 'S';
  if (baseCents >= 8_000) return 'A';
  if (baseCents >= 2_500) return 'B';
  if (baseCents >= 700) return 'C';
  return 'D';
}

function combinedReach({
  ytSubs = 0,
  chzzkFollowers = 0,
  soopFans = 0,
  cimeFollowers = 0,
  soopTotalViews = 0,
  chzzkAvgVodViews = 0,
  cimeAvgVodViews = 0,
}) {
  const scores = [ytSubs, chzzkFollowers * 0.9, soopFans * 1.65, cimeFollowers * 1.8]
    .filter((n) => n > 0)
    .sort((a, b) => b - a);
  const audienceReach = (scores[0] || 0) + 0.25 * (scores[1] || 0) + 0.15 * (scores[2] || 0);
  const viewershipReach =
    (soopTotalViews > 0 ? Math.pow(soopTotalViews, 0.72) * 0.88 : 0) +
    (chzzkAvgVodViews > 0 ? chzzkAvgVodViews * 6 : 0) +
    (cimeAvgVodViews > 0 ? cimeAvgVodViews * 12 : 0);
  const reach = audienceReach + viewershipReach;
  const followers = Math.round(Math.max(ytSubs, chzzkFollowers, soopFans, cimeFollowers));
  return { reach, followers };
}

function fallbackReachForKind(kind) {
  if (kind === 'team') return 95_000;
  if (kind === 'small') return 17_000;
  return 800;
}

function romanizeKorean(input) {
  let out = '';
  for (const ch of input.normalize('NFC')) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const offset = code - 0xac00;
      const initial = Math.floor(offset / 588);
      const medial = Math.floor((offset % 588) / 28);
      const final = offset % 28;
      out += INITIALS[initial] + MEDIALS[medial] + FINALS[final];
    } else if (/[A-Za-z0-9]/.test(ch)) {
      out += ch.toUpperCase();
    } else if (/\s/.test(ch)) {
      out += ' ';
    }
  }
  return out.trim();
}

function generateTicker(name, seedId, taken) {
  const hasHangul = /[\uac00-\ud7a3]/.test(name);
  const asciiMatches = name.match(/[A-Za-z][A-Za-z0-9]{2,12}/g);
  let stem = '';
  if (asciiMatches && asciiMatches.length > 0 && (!hasHangul || asciiMatches.some((w) => w.length >= 4))) {
    const picked = asciiMatches.find((w) => !/^(OF|THE|CH|TV|KR|OFFICIAL|VTUBER)$/i.test(w)) || asciiMatches[asciiMatches.length - 1];
    stem = picked.toUpperCase().replace(/[^A-Z0-9]/g, '');
  }
  if (stem.length < 2) {
    const rom = romanizeKorean(name);
    const words = rom.split(/\s+/).filter(Boolean);
    const primary = words.length > 1 ? words[words.length - 1] : words[0] || '';
    stem = (primary.length >= 3 ? primary : words.join('')).replace(/[^A-Z0-9]/g, '');
  }
  if (!/^[A-Z]/.test(stem)) stem = 'V' + stem;
  if (stem.length < 2) {
    const h = hash(seedId).toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '');
    stem = ('V' + h).slice(0, 6);
  }
  const base = stem.slice(0, 10);
  if (!taken.has(base) && TICKER_RE.test(base)) {
    taken.add(base);
    return base;
  }
  for (let i = 2; i <= 99; i++) {
    const suffix = String(i);
    const cand = base.slice(0, 10 - suffix.length) + suffix;
    if (!taken.has(cand) && TICKER_RE.test(cand)) {
      taken.add(cand);
      return cand;
    }
  }
  const fb = ('V' + hash(seedId).toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '')).slice(0, 10);
  taken.add(fb);
  return fb;
}

function isValidPlatformId(platform, id) {
  if (platform === 'youtube') return CHANNEL_ID.test(id);
  if (platform === 'chzzk') return CHZZK_RE.test(id);
  if (platform === 'soop') return SOOP_RE.test(id);
  if (platform === 'cime') return CIME_RE.test(id);
  return false;
}

function isLikelyVtuber(name, title = '', desc = '', tags = []) {
  const all = [name, title, desc, ...tags].filter(Boolean).join(' ');
  if (!all.trim() || NOISE_RE.test(all)) return false;
  return VTUBER_RE.test(all) || DEBUT_RE.test(all);
}

function detectDebut(title = '', desc = '', tags = []) {
  const all = [title, desc, ...tags].filter(Boolean).join(' ').trim();
  if (!all || NOISE_RE.test(all)) return { isDebut: false, signal: null };
  if (DEBUT_RE.test(all)) {
    return { isDebut: true, signal: (title || desc || tags.join(' ')).trim().slice(0, 120) };
  }
  return { isDebut: false, signal: null };
}

function parseYoutubeSubs(html) {
  const headerKo =
    html.match(/"content":"(구독자\s*[\d.,]+\s*(?:만|천)?\s*명)"/)?.[1] ||
    html.match(/"subscriberCountText":\{"(?:accessibility":\{[^}]*\},")?simpleText":"(구독자\s*[\d.,]+\s*(?:만|천)?\s*명)"/)?.[1];
  if (headerKo) {
    const ko = headerKo.match(/구독자\s*([\d.,]+)\s*(만|천)?\s*명/);
    if (ko) {
      const val = parseFloat(ko[1].replace(/,/g, ''));
      if (Number.isFinite(val)) {
        return Math.round(val * (ko[2] === '만' ? 10_000 : ko[2] === '천' ? 1_000 : 1));
      }
    }
  }
  const headerEn =
    html.match(/"content":"([\d.,]+\s*[KMB]?\s*subscribers)"/i)?.[1] ||
    html.match(/"subscriberCountText":\{"(?:accessibility":\{[^}]*\},")?simpleText":"([\d.,]+\s*[KMB]?\s*subscribers)"/i)?.[1];
  if (headerEn) {
    const en = headerEn.match(/([\d.,]+)\s*([KMB])?\s*subscribers/i);
    if (en) {
      const val = parseFloat(en[1].replace(/,/g, ''));
      if (Number.isFinite(val)) {
        const unit = (en[2] || '').toUpperCase();
        return Math.round(val * (unit === 'M' ? 1_000_000 : unit === 'K' ? 1_000 : unit === 'B' ? 1_000_000_000 : 1));
      }
    }
  }
  return 0;
}

async function fetchText(url, headers = {}, timeout = 7000) {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout),
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Accept-Language': 'ko-KR,ko;q=0.9',
      ...headers,
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function resolveMetricsForPlatforms(platforms, needAvatar = false) {
  let ytSubs = 0;
  let chzzkFollowers = 0;
  let soopFans = 0;
  let cimeFollowers = 0;
  let soopTotalViews = 0;
  let chzzkAvgVodViews = 0;
  let cimeAvgVodViews = 0;
  let avatar = null;

  if (!platforms) return { ytSubs, chzzkFollowers, soopFans, cimeFollowers, soopTotalViews, chzzkAvgVodViews, cimeAvgVodViews, avatar };

  const tasks = [];

  if (platforms.chzzk && CHZZK_RE.test(platforms.chzzk)) {
    tasks.push(
      fetchText(`https://api.chzzk.naver.com/service/v1/channels/${platforms.chzzk}`, { Accept: 'application/json' }, 5500)
        .then((txt) => {
          const json = JSON.parse(txt);
          chzzkFollowers = Number(json?.content?.followerCount || 0) || 0;
          if (needAvatar && !avatar) avatar = safeAvatarUrl(json?.content?.channelImageUrl);
        })
        .catch(() => {})
    );
    tasks.push(
      fetchText(`https://api.chzzk.naver.com/service/v1/channels/${platforms.chzzk}/videos?sortType=LATEST&pagingType=PAGE&page=0&size=5`, { Accept: 'application/json' }, 5500)
        .then((txt) => {
          const list = JSON.parse(txt)?.content?.data;
          if (Array.isArray(list) && list.length > 0) {
            const reads = list.map((x) => Number(x?.readCount || 0)).filter((n) => Number.isFinite(n) && n >= 0);
            if (reads.length > 0) chzzkAvgVodViews = Math.round(reads.reduce((a, b) => a + b, 0) / reads.length);
          }
        })
        .catch(() => {})
    );
  }

  if (platforms.soop && SOOP_RE.test(platforms.soop)) {
    tasks.push(
      fetchText(`https://chapi.sooplive.com/api/${platforms.soop}/station`, { Accept: 'application/json' }, 5500)
        .then((txt) => {
          const json = JSON.parse(txt);
          soopFans = Number(json?.station?.upd?.fan_cnt || 0) || 0;
          soopTotalViews = Number(json?.station?.upd?.total_view_cnt || 0) || 0;
          if (needAvatar && !avatar) avatar = safeAvatarUrl(json?.profile_image);
        })
        .catch(() => {})
    );
  }

  if (platforms.cime && CIME_RE.test(platforms.cime)) {
    tasks.push(
      fetchText(`https://ci.me/@${platforms.cime}`, { Accept: 'text/html' }, 5500)
        .then((html) => {
          const unescaped = html.replace(/\\"/g, '"');
          const m = unescaped.match(/"followerCount":(\d+)/);
          if (m) cimeFollowers = Number(m[1]) || 0;
          const vMatches = [...unescaped.matchAll(/"viewCount":(\d+)/g)].slice(0, 6).map((x) => Number(x[1]) || 0);
          if (vMatches.length > 0) cimeAvgVodViews = Math.round(vMatches.reduce((a, b) => a + b, 0) / vMatches.length);
          if (needAvatar && !avatar) {
            const og =
              html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1] ||
              html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i)?.[1];
            avatar = safeAvatarUrl(og);
          }
        })
        .catch(() => {})
    );
  }

  if (platforms.youtube && CHANNEL_ID.test(platforms.youtube)) {
    tasks.push(
      fetchText(`https://www.youtube.com/channel/${platforms.youtube}`, { Accept: 'text/html' }, 6500)
        .then((html) => {
          ytSubs = parseYoutubeSubs(html);
          if (needAvatar && !avatar) {
            const og = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
            avatar = safeAvatarUrl(og);
          }
        })
        .catch(() => {})
    );
  }

  await Promise.all(tasks);
  return { ytSubs, chzzkFollowers, soopFans, cimeFollowers, soopTotalViews, chzzkAvgVodViews, cimeAvgVodViews, avatar };
}

async function mapPool(items, concurrency, fn) {
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor++;
      await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
}

async function fetchChzzk() {
  const candidates = [];
  const keywords = ['버튜버', '버추얼', '신입 버튜버', '데뷔', '개인세', '스텔라이브', '브이리지', '허니즈', '미츄'];

  for (const kw of keywords) {
    for (const offset of [0, 30]) {
      try {
        const u = new URL('https://api.chzzk.naver.com/service/v1/search/lives');
        u.searchParams.set('keyword', kw);
        u.searchParams.set('size', '30');
        u.searchParams.set('offset', String(offset));
        const json = JSON.parse(await fetchText(u, { Accept: 'application/json' }));
        for (const row of json?.content?.data || []) {
          const live = row.live || row;
          const ch = row.channel || live.channel || {};
          const id = String(ch.channelId || live.channelId || '');
          const name = String(ch.channelName || live.channelName || '').trim();
          const title = String(live.liveTitle || '').trim();
          const tags = Array.isArray(live.tags) ? live.tags.map(String) : [];
          if (!CHZZK_RE.test(id) || !name || live.adult === true) continue;
          if (!isLikelyVtuber(name, title, ch.channelDescription || '', tags)) continue;
          candidates.push({
            name,
            platform: 'chzzk',
            platformId: id,
            avatar: safeAvatarUrl(ch.channelImageUrl || live.channelImageUrl) || undefined,
            title,
            description: String(ch.channelDescription || ''),
            tags,
            followers: Number(ch.followerCount || 0),
            viewers: Number(live.concurrentUserCount || 0),
          });
        }
      } catch {}

      try {
        const u = new URL('https://api.chzzk.naver.com/service/v1/search/channels');
        u.searchParams.set('keyword', kw);
        u.searchParams.set('size', '30');
        u.searchParams.set('offset', String(offset));
        const json = JSON.parse(await fetchText(u, { Accept: 'application/json' }));
        for (const row of json?.content?.data || []) {
          const ch = row.channel || row;
          const id = String(ch.channelId || '');
          const name = String(ch.channelName || '').trim();
          const desc = String(ch.channelDescription || '').trim();
          const avatar = safeAvatarUrl(ch.channelImageUrl);
          const followers = Number(ch.followerCount || 0);
          if (!CHZZK_RE.test(id) || !name || !avatar || followers < 10) continue;
          if (!isLikelyVtuber(name, '', desc, [])) continue;
          candidates.push({
            name,
            platform: 'chzzk',
            platformId: id,
            avatar,
            description: desc,
            followers,
          });
        }
      } catch {}
    }
  }

  try {
    let nextCursor = '';
    for (let page = 0; page < 3; page++) {
      const u = new URL('https://api.chzzk.naver.com/service/v1/lives');
      u.searchParams.set('size', '50');
      u.searchParams.set('sortType', 'POPULAR');
      if (nextCursor) u.searchParams.set('next', nextCursor);
      const json = JSON.parse(await fetchText(u, { Accept: 'application/json' }));
      for (const live of json?.content?.data || []) {
        const ch = live.channel || {};
        const id = String(ch.channelId || '');
        const name = String(ch.channelName || '').trim();
        const title = String(live.liveTitle || '').trim();
        const tags = Array.isArray(live.tags) ? live.tags.map(String) : [];
        if (!CHZZK_RE.test(id) || !name || live.adult === true) continue;
        if (!isLikelyVtuber(name, title, '', tags)) continue;
        candidates.push({
          name,
          platform: 'chzzk',
          platformId: id,
          avatar: safeAvatarUrl(ch.channelImageUrl) || undefined,
          title,
          tags,
          followers: Number(ch.followerCount || 0),
          viewers: Number(live.concurrentUserCount || 0),
        });
      }
      const next = json?.content?.page?.next;
      if (!next || typeof next !== 'object') break;
      nextCursor = JSON.stringify(next);
    }
  } catch {}

  return candidates;
}

function parseJsonOrJsonp(raw) {
  const t = raw.trim();
  if (t.startsWith('{') || t.startsWith('[')) return JSON.parse(t);
  const m = t.match(/^[a-zA-Z0-9_$.]+\(([\s\S]*)\);?$/);
  if (m) return JSON.parse(m[1]);
  throw new Error('Invalid SOOP payload');
}

async function fetchSoop() {
  const candidates = [];
  const virtualUrls = [
    'https://live.sooplive.co.kr/api/main_broad_list_api.php?selectType=cate&selectValue=00810000&orderType=view_cnt&pageNo=1',
    'https://live.sooplive.co.kr/api/main_broad_list_api.php?selectType=cate&selectValue=00810000&orderType=view_cnt&pageNo=2',
    'https://live.sooplive.co.kr/api/main_broad_list_api.php?selectType=cate&selectValue=00810000&orderType=view_cnt&pageNo=3',
    'https://sch.sooplive.co.kr/api.php?m=categoryContentsList&szType=live&nPageNo=1&nListCnt=60&szCateNo=00810000',
    'https://sch.sooplive.co.kr/api.php?m=categoryContentsList&szType=live&nPageNo=2&nListCnt=60&szCateNo=00810000',
  ];
  const searchUrls = [
    'https://sch.sooplive.co.kr/api.php?m=broadSearch&szKeyword=%EB%B2%84%EC%B6%94%EC%96%BC&nPageNo=1&nListCnt=50',
    'https://sch.sooplive.co.kr/api.php?m=broadSearch&szKeyword=%EB%B2%84%ED%8A%9C%EB%B2%84&nPageNo=1&nListCnt=50',
    'https://sch.sooplive.co.kr/api.php?m=broadSearch&szKeyword=%EC%8B%A0%EC%9E%85&nPageNo=1&nListCnt=40',
  ];
  for (const [url, trusted] of [
    ...virtualUrls.map((u) => [u, true]),
    ...searchUrls.map((u) => [u, false]),
  ]) {
    try {
      const body = parseJsonOrJsonp(await fetchText(url, { Accept: 'application/json, text/plain' }));
      const list = body?.broad || body?.data?.list || body?.data?.broad || body?.data || body?.REAL_BROAD || body?.list || [];
      if (!Array.isArray(list)) continue;
      for (const row of list) {
        const userId = String(row?.user_id || '').trim();
        const name = String(row?.user_nick || row?.station_name || userId).trim();
        const title = String(row?.broad_title || row?.title_name || '').trim();
        const cate = String(row?.broad_cate_no || row?.cate_name || '');
        const isVirtualCate = trusted || cate === '00810000' || cate === '810000';
        if (!SOOP_RE.test(userId) || !name || String(row?.broad_grade ?? '0') === '19') continue;
        if (!isVirtualCate && !isLikelyVtuber(name, title, cate, [])) continue;
        candidates.push({
          name,
          platform: 'soop',
          platformId: userId,
          avatar: safeAvatarUrl(row?.profile_image) || `https://profile.img.sooplive.com/LOGO/${userId.slice(0, 2).toLowerCase()}/${userId}/${userId}.jpg`,
          title,
          viewers: Number(row?.total_view_cnt || row?.current_sum_viewer || 0),
        });
      }
    } catch {}
  }
  return candidates;
}

function extractBalancedArray(html, cursor) {
  let depth = 0,
    quoted = false,
    escape = false;
  for (let i = cursor; i < html.length && i < cursor + 350_000; i++) {
    const c = html[i];
    if (quoted) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') {
      quoted = true;
      continue;
    }
    if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') {
      depth--;
      if (depth === 0) {
        const parsed = JSON.parse(html.slice(cursor, i + 1));
        return Array.isArray(parsed) ? parsed : [];
      }
    }
  }
  return [];
}

async function fetchCime() {
  const candidates = [];
  const pages = [
    'https://ci.me/about',
    'https://ci.me',
    'https://ci.me/hashtag/%EB%B2%84%ED%8A%9C%EB%B2%84/vods',
    'https://ci.me/hashtag/%EB%B2%84%EC%B6%94%EC%96%BC/vods',
    'https://ci.me/hashtag/%EC%8B%A0%EC%9E%85/vods',
    'https://ci.me/hashtag/%EB%8D%B0%EB%B7%94/vods',
  ];
  for (const url of pages) {
    try {
      const html = await fetchText(url, { Accept: 'text/html' });
      const unescaped = html.replace(/\\"/g, '"');
      for (const key of ['"videos":[', '"lives":[', '"channels":[', '"partners":[']) {
        let idx = 0;
        while ((idx = unescaped.indexOf(key, idx)) >= 0) {
          const arr = extractBalancedArray(unescaped, idx + key.length - 1);
          for (const row of arr) {
            const ch = row?.channel || row || {};
            const slug = String(ch?.slug || row?.slug || '').trim();
            const name = String(ch?.name || ch?.nickname || row?.name || row?.nickname || slug).trim();
            const title = String(row?.title || row?.liveTitle || '').trim();
            if (!CIME_RE.test(slug) || !name || row?.isAdult === true || ch?.isAdult === true) continue;
            if (row?.state && row.state !== 'ACTIVE') continue;
            candidates.push({
              name,
              platform: 'cime',
              platformId: slug,
              avatar: safeAvatarUrl(ch?.imageUrl || ch?.profileImageUrl || row?.profileImageUrl) || undefined,
              followers: Number(ch?.followerCount || row?.followerCount || 0) || 0,
              title,
              group: String(ch?.groupName || '').trim() || undefined,
            });
          }
          idx += key.length;
        }
      }
      for (const m of html.matchAll(/href="\/@([a-z0-9_]{2,36})(?:\/[^"]*)?"[^>]*>([^<]{1,80})</gi)) {
        const slug = m[1];
        const label = m[2].replace(/\s+/g, ' ').trim();
        if (!CIME_RE.test(slug) || !label || /^(?:VOD|클립|홈|팔로우|더보기|\d+)$/i.test(label)) continue;
        candidates.push({ name: label, platform: 'cime', platformId: slug });
      }
    } catch {}
  }
  return candidates;
}

async function fetchYouTube() {
  const candidates = [];
  const queries = [
    '한국 버튜버 데뷔 첫방송',
    '신입 버튜버 데뷔 티저',
    '버추얼 유튜버 커버곡 오리지널',
    '한국 버튜버 신인',
    '이세계아이돌 스텔라이브 브이리지 허니즈',
  ];
  for (const q of queries) {
    try {
      const u = new URL('https://www.youtube.com/results');
      u.searchParams.set('search_query', q);
      const html = await fetchText(u, { Accept: 'text/html' });
      const m = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
      if (!m) continue;
      const root = JSON.parse(m[1]);
      const sections = root?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
      for (const sec of sections) {
        for (const item of sec?.itemSectionRenderer?.contents || []) {
          const vid = item?.videoRenderer;
          if (vid) {
            const title = vid?.title?.runs?.[0]?.text || '';
            const owner = vid?.ownerText?.runs?.[0];
            const name = String(owner?.text || '').trim();
            const id = String(owner?.navigationEndpoint?.browseEndpoint?.browseId || '');
            const thumb = vid?.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails?.[0]?.url;
            if (CHANNEL_ID.test(id) && name && isLikelyVtuber(name, title, '', [])) {
              candidates.push({ name, platform: 'youtube', platformId: id, avatar: safeAvatarUrl(thumb) || undefined, title });
            }
          }
          const ch = item?.channelRenderer;
          if (ch) {
            const id = String(ch.channelId || '');
            const name = String(ch?.title?.simpleText || '').trim();
            const desc = (ch?.descriptionSnippet?.runs || []).map((r) => r.text || '').join('');
            const thumbs = ch?.thumbnail?.thumbnails || [];
            const thumb = thumbs.length ? thumbs[thumbs.length - 1]?.url : '';
            if (CHANNEL_ID.test(id) && name && isLikelyVtuber(name, '', desc, [])) {
              candidates.push({ name, platform: 'youtube', platformId: id, avatar: safeAvatarUrl(thumb) || undefined, description: desc });
            }
          }
        }
      }
    } catch {}
  }

  const holodexKey = process.env.HOLODEX_API_KEY;
  if (holodexKey) {
    const headers = { Accept: 'application/json', 'X-APIKEY': holodexKey };
    for (const offset of [0, 50, 100]) {
      try {
        const list = JSON.parse(await fetchText(`https://holodex.net/api/v2/channels?lang=ko&type=vtuber&limit=50&offset=${offset}&sort=suborg`, headers));
        if (!Array.isArray(list)) break;
        for (const ch of list) {
          const id = String(ch?.id || '');
          const name = String(ch?.name || ch?.english_name || '').trim();
          const org = String(ch?.org || '').trim();
          if (!CHANNEL_ID.test(id) || !name) continue;
          candidates.push({
            name,
            platform: 'youtube',
            platformId: id,
            avatar: safeAvatarUrl(ch?.photo) || undefined,
            group: org && org !== 'Independents' ? org : '개인세',
            kind: org && org !== 'Independents' ? 'team' : 'indie',
            followers: Number(ch?.subscriber_count || 0),
          });
        }
        if (list.length < 50) break;
      } catch {
        break;
      }
    }
  }
  return candidates;
}

async function main() {
  const staticList = JSON.parse(await fs.readFile(STATIC_PATH, 'utf8'));
  let existingAuto = [];
  try {
    existingAuto = JSON.parse(await fs.readFile(AUTO_PATH, 'utf8'));
  } catch {}
  let featuredAvatars = {};
  try {
    featuredAvatars = JSON.parse(await fs.readFile(FEATURED_AVATARS_PATH, 'utf8'));
  } catch {}
  let featuredMetrics = {};
  try {
    featuredMetrics = JSON.parse(await fs.readFile(FEATURED_METRICS_PATH, 'utf8'));
  } catch {}

  const allExisting = [...staticList, ...existingAuto];
  const takenTickers = new Set(['TABI', 'LIZE', 'HINA', 'SHIRO', 'RURU', 'VIICHAN', 'RUVI', 'SKO', 'FUYA']);
  const knownPlatformKeys = new Set();

  for (const c of allExisting) {
    if (c.ticker) takenTickers.add(c.ticker);
    if (c.platforms) {
      for (const [p, pid] of Object.entries(c.platforms)) {
        if (pid) knownPlatformKeys.add(`${p}:${String(pid).toLowerCase()}`);
      }
    }
  }
  for (const fc of FEATURED_CREATORS) {
    for (const [p, pid] of Object.entries(fc.platforms)) {
      knownPlatformKeys.add(`${p}:${pid}`);
    }
  }

  const [chzzk, soop, cime, youtube] = await Promise.all([
    fetchChzzk(),
    fetchSoop(),
    fetchCime(),
    fetchYouTube(),
  ]);

  const raw = [...chzzk, ...soop, ...cime, ...youtube];
  const avatarByPlatformKey = new Map();
  const inlineFollowersByKey = new Map();
  const deduped = new Map();
  for (const cand of raw) {
    if (!isValidPlatformId(cand.platform, cand.platformId)) continue;
    const pKey = `${cand.platform}:${cand.platformId.toLowerCase()}`;
    if (cand.avatar && !avatarByPlatformKey.has(pKey)) avatarByPlatformKey.set(pKey, cand.avatar);
    if (cand.followers > 0) inlineFollowersByKey.set(pKey, Math.max(inlineFollowersByKey.get(pKey) || 0, cand.followers));
    if (knownPlatformKeys.has(pKey)) continue;
    const prev = deduped.get(pKey);
    if (!prev) deduped.set(pKey, cand);
    else {
      deduped.set(pKey, {
        ...prev,
        avatar: prev.avatar || cand.avatar,
        title: prev.title || cand.title,
        description: prev.description || cand.description,
        viewers: Math.max(prev.viewers || 0, cand.viewers || 0),
        followers: Math.max(prev.followers || 0, cand.followers || 0),
      });
    }
  }

  const newlyAdded = [];
  for (const [pKey, cand] of deduped) {
    const cleanName = cand.name.replace(/\s+/g, ' ').trim().slice(0, 65);
    if (!cleanName) continue;
    const id = cand.platform === 'youtube' ? cand.platformId : `auto-${cand.platform}-${cand.platformId.toLowerCase()}`;
    const ticker = generateTicker(cleanName, id, takenTickers);
    const h = hash(id);
    const debut = detectDebut(cand.title, cand.description, cand.tags);
    const kind = cand.kind || (cand.group && cand.group !== '개인세' ? 'small' : 'indie');
    const platWeight = cand.platform === 'cime' ? 1.8 : cand.platform === 'soop' ? 1.65 : cand.platform === 'chzzk' ? 0.9 : 1.0;
    const followers = Math.max(0, Math.round(cand.followers || 0));
    const reach = followers > 0 ? followers * platWeight + (cand.viewers || 0) * 8.75 : (cand.viewers || 0) * 35;
    const base = computeInitialBaseCents(reach || fallbackReachForKind(kind), kind, id);
    const tier = tierForBase(base);
    const entry = {
      id,
      ticker,
      name: cleanName,
      group: cand.group || '개인세',
      kind,
      color: COLORS[h % COLORS.length],
      base,
      target: debut.isDebut ? 78 + (h % 12) : 82 + (h % 13),
      platforms: { [cand.platform]: cand.platformId },
      ...(cand.avatar ? { avatar: cand.avatar } : {}),
      ...(followers > 0 ? { followers } : {}),
      tier,
      autoListed: true,
      isDebut: debut.isDebut,
      discoveredAt: new Date().toISOString(),
      ...(debut.signal ? { debutSignal: debut.signal } : {}),
    };
    knownPlatformKeys.add(pKey);
    newlyAdded.push(entry);
  }

  const combined = [...existingAuto, ...newlyAdded].slice(0, 800);

  // Sync featured metrics & avatars
  let metricHitsFeatured = 0;
  await mapPool(FEATURED_CREATORS, 6, async (fc) => {
    const needAvatar = !safeAvatarUrl(featuredAvatars[fc.id]);
    const needMetric = REPRICE_ALL || !featuredMetrics[fc.id]?.tier;
    if (!needAvatar && !needMetric) return;
    const m = await resolveMetricsForPlatforms(fc.platforms, needAvatar);
    if (needAvatar && m.avatar) featuredAvatars[fc.id] = m.avatar;
    const { reach, followers } = combinedReach(m);
    const finalReach = reach > 0 ? reach : fallbackReachForKind(fc.kind);
    const base = computeInitialBaseCents(finalReach, fc.kind, fc.id);
    const tier = tierForBase(base);
    featuredMetrics[fc.id] = {
      base,
      tier,
      ...(followers > 0 ? { followers } : featuredMetrics[fc.id]?.followers ? { followers: featuredMetrics[fc.id].followers } : {}),
    };
    if (followers > 0) metricHitsFeatured++;
  });

  const enrichList = async (list) => {
    let metricHits = 0;
    const toProcess = [];
    for (const item of list) {
      const needAvatar = !safeAvatarUrl(item.avatar);
      if (needAvatar) {
        for (const [p, pid] of Object.entries(item.platforms || {})) {
          const hit = avatarByPlatformKey.get(`${p}:${String(pid).toLowerCase()}`);
          if (hit) {
            item.avatar = hit;
            break;
          }
        }
      }
      const needMetric = REPRICE_ALL || !item.tier || !item.followers;
      if (!safeAvatarUrl(item.avatar) || needMetric) {
        toProcess.push(item);
      }
    }

    await mapPool(toProcess, 12, async (item) => {
      const needAvatar = !safeAvatarUrl(item.avatar);
      const m = await resolveMetricsForPlatforms(item.platforms, needAvatar);
      if (needAvatar && m.avatar) item.avatar = m.avatar;
      const { reach, followers } = combinedReach(m);
      const kind = item.kind || (item.group && item.group !== '개인세' ? 'small' : 'indie');
      let finalFollowers = followers;
      let finalReach = reach;
      if (finalFollowers === 0) {
        for (const [p, pid] of Object.entries(item.platforms || {})) {
          const inlineF = inlineFollowersByKey.get(`${p}:${String(pid).toLowerCase()}`);
          if (inlineF && inlineF > finalFollowers) {
            finalFollowers = inlineF;
            const w = p === 'cime' ? 1.8 : p === 'soop' ? 1.65 : p === 'chzzk' ? 0.9 : 1.0;
            finalReach = Math.max(finalReach, inlineF * w);
          }
        }
      }
      if (finalFollowers > 0) {
        item.followers = finalFollowers;
        metricHits++;
      } else if (item.followers && item.followers > 0) {
        finalReach = item.followers;
      }
      item.base = computeInitialBaseCents(finalReach > 0 ? finalReach : fallbackReachForKind(kind), kind, item.id);
      item.tier = tierForBase(item.base);
    });
    return metricHits;
  };

  const staticHits = await enrichList(staticList);
  const autoHits = await enrichList(combined);

  await fs.writeFile(FEATURED_AVATARS_PATH, JSON.stringify(featuredAvatars, null, 2) + '\n', 'utf8');
  await fs.writeFile(FEATURED_METRICS_PATH, JSON.stringify(featuredMetrics, null, 2) + '\n', 'utf8');
  await fs.writeFile(STATIC_PATH, JSON.stringify(staticList, null, 2) + '\n', 'utf8');
  await fs.writeFile(AUTO_PATH, JSON.stringify(combined, null, 2) + '\n', 'utf8');

  console.log(
    JSON.stringify({
      repriceAll: REPRICE_ALL,
      scanned: { chzzk: chzzk.length, soop: soop.length, cime: cime.length, youtube: youtube.length },
      added: newlyAdded.length,
      totalAuto: combined.length,
      metricsResolved: {
        featured: `${metricHitsFeatured}/${FEATURED_CREATORS.length}`,
        staticKr: `${staticHits}/${staticList.length}`,
        auto: `${autoHits}/${combined.length}`,
      },
    })
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
