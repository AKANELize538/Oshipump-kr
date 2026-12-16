import { buildAutoCreator, detectDebutSignal, isLikelyKoreanVtuber, type DiscoveryCandidate } from './auto-listing';
import { boundedText } from './request';
import { CHANNEL_ID, PLATFORMS, platformUrl, safeAvatarUrl, type Creator, type Platform } from './types';

const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const str = (x: unknown): string => (typeof x === 'string' ? x.trim() : '');
const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && /^\d+$/.test(x) ? Number(x) : 0);

const CHZZK_CHANNEL_RE = /^[a-f0-9]{32}$/;
const SOOP_ID_RE = /^[a-z0-9_]{2,28}$/i;
const CIME_SLUG_RE = /^[a-z0-9_]{2,36}$/i;

const unescapeHtml = (s: string) =>
  s.replace(/&(#x[a-f0-9]+|#\d+|quot|apos|amp|lt|gt|nbsp);/gi, (whole, key: string) => {
    if (key[0] === '#') {
      const v = key[1]?.toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
      return v > 0 && v <= 0x10ffff ? String.fromCodePoint(v) : whole;
    }
    return ({ quot: '"', apos: "'", amp: '&', lt: '<', gt: '>', nbsp: ' ' } as Record<string, string>)[key.toLowerCase()] ?? whole;
  });

export function parseChzzkSearchLives(body: unknown): DiscoveryCandidate[] {
  const data = obj(obj(body).content).data;
  if (!Array.isArray(data)) return [];
  const out: DiscoveryCandidate[] = [];
  for (const raw of data.slice(0, 60)) {
    const row = obj(raw);
    const live = obj(row.live ?? row);
    const channel = obj(row.channel ?? live.channel);
    const channelId = str(channel.channelId || live.channelId);
    const name = str(channel.channelName || live.channelName);
    const title = str(live.liveTitle);
    const tags = Array.isArray(live.tags) ? live.tags.map(str).filter(Boolean) : [];
    if (!CHZZK_CHANNEL_RE.test(channelId) || !name || live.adult === true) continue;
    if (!isLikelyKoreanVtuber(name, title, str(channel.channelDescription), tags)) continue;
    out.push({
      name,
      platform: 'chzzk',
      platformId: channelId,
      avatar: safeAvatarUrl(channel.channelImageUrl || live.channelImageUrl) ?? undefined,
      title,
      description: str(channel.channelDescription),
      tags,
      followers: num(channel.followerCount),
      viewers: num(live.concurrentUserCount),
    });
  }
  return out;
}

export function parseChzzkSearchChannels(body: unknown): DiscoveryCandidate[] {
  const data = obj(obj(body).content).data;
  if (!Array.isArray(data)) return [];
  const out: DiscoveryCandidate[] = [];
  for (const raw of data.slice(0, 60)) {
    const row = obj(raw);
    const channel = obj(row.channel ?? row);
    const channelId = str(channel.channelId);
    const name = str(channel.channelName);
    const desc = str(channel.channelDescription);
    const avatar = safeAvatarUrl(channel.channelImageUrl);
    const followers = num(channel.followerCount);
    if (!CHZZK_CHANNEL_RE.test(channelId) || !name || !avatar || followers < 10) continue;
    if (!isLikelyKoreanVtuber(name, '', desc, [])) continue;
    out.push({
      name,
      platform: 'chzzk',
      platformId: channelId,
      avatar,
      description: desc,
      followers,
    });
  }
  return out;
}

export function parseChzzkOpenLivesForVtubers(body: unknown): DiscoveryCandidate[] {
  const env = obj(body);
  const content = obj(env.content ?? env);
  if (!Array.isArray(content.data)) return [];
  const out: DiscoveryCandidate[] = [];
  for (const raw of content.data.slice(0, 40)) {
    const row = obj(raw);
    const channelId = str(row.channelId);
    const name = str(row.channelName);
    const title = str(row.liveTitle);
    const tags = Array.isArray(row.tags) ? row.tags.map(str).filter(Boolean) : [];
    if (!CHZZK_CHANNEL_RE.test(channelId) || !name || row.adult !== false) continue;
    if (!isLikelyKoreanVtuber(name, title, '', tags)) continue;
    out.push({
      name,
      platform: 'chzzk',
      platformId: channelId,
      avatar: safeAvatarUrl(row.channelImageUrl) ?? undefined,
      title,
      tags,
      viewers: num(row.concurrentUserCount),
      discoveredAt: str(row.openDate) ? undefined : new Date().toISOString(),
    });
  }
  return out;
}

function parseJsonOrJsonp(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return JSON.parse(trimmed);
  const match = trimmed.match(/^[a-zA-Z0-9_$.]+\(([\s\S]*)\);?$/);
  if (match) return JSON.parse(match[1]);
  throw new Error('Unsupported SOOP response');
}

export function parseSoopDiscovery(body: unknown, trustedVirtualCategory = false): DiscoveryCandidate[] {
  const root = obj(body);
  const dataObj = obj(root.data);
  const list =
    (Array.isArray(root.broad) && root.broad) ||
    (Array.isArray(dataObj.list) && dataObj.list) ||
    (Array.isArray(dataObj.broad) && dataObj.broad) ||
    (Array.isArray(root.data) && root.data) ||
    (Array.isArray(root.REAL_BROAD) && root.REAL_BROAD) ||
    (Array.isArray(root.list) && root.list) ||
    [];
  const out: DiscoveryCandidate[] = [];
  for (const raw of list.slice(0, 100)) {
    const row = obj(raw);
    const userId = str(row.user_id);
    const name = str(row.user_nick || row.station_name || userId);
    const title = str(row.broad_title || row.title_name);
    const grade = String(row.broad_grade ?? '0');
    const cate = str(row.broad_cate_no || row.cate_name || row.category_name);
    const isVirtualCate = trustedVirtualCategory || cate === '00810000' || cate === '810000';
    if (!SOOP_ID_RE.test(userId) || !name || grade === '19') continue;
    if (!isVirtualCate && !isLikelyKoreanVtuber(name, title, cate, [])) continue;
    const soopAvatar =
      safeAvatarUrl(row.profile_image) ??
      `https://profile.img.sooplive.com/LOGO/${userId.slice(0, 2).toLowerCase()}/${userId}/${userId}.jpg`;
    out.push({
      name,
      platform: 'soop',
      platformId: userId,
      avatar: soopAvatar,
      title,
      viewers: num(row.total_view_cnt || row.current_sum_viewer || row.visit_broad_type),
    });
  }
  return out;
}

function extractBalancedArray(html: string, cursor: number): unknown[] {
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

export function parseCimeDiscovery(html: string): DiscoveryCandidate[] {
  const found = new Map<string, DiscoveryCandidate>();
  const unescaped = html.replace(/\\"/g, '"');
  for (const key of ['"videos":[', '"lives":[', '"channels":[', '"partners":[']) {
    let idx = 0;
    while ((idx = unescaped.indexOf(key, idx)) >= 0) {
      const arr = extractBalancedArray(unescaped, idx + key.length - 1);
      for (const raw of arr.slice(0, 80)) {
        const row = obj(raw);
        const channel = obj(row.channel ?? row);
        const slug = str(channel.slug || row.slug);
        const name = str(channel.name || channel.nickname || row.name || row.nickname || slug);
        const title = str(row.title || row.liveTitle);
        if (!CIME_SLUG_RE.test(slug) || !name || row.isAdult === true || channel.isAdult === true) continue;
        if (row.state && row.state !== 'ACTIVE') continue;
        const avatar = safeAvatarUrl(channel.imageUrl || channel.profileImageUrl || row.profileImageUrl) ?? undefined;
        const prev = found.get(slug);
        if (!prev || (!prev.title && title) || (!prev.avatar && avatar)) {
          found.set(slug, {
            name,
            platform: 'cime',
            platformId: slug,
            avatar: avatar || prev?.avatar,
            title: title || prev?.title,
            description: str(channel.description) || prev?.description,
            group: str(channel.groupName) || prev?.group,
          });
        }
      }
      idx += key.length;
    }
  }

  for (const m of html.matchAll(/href="\/@([a-z0-9_]{2,36})"[^>]*>([^<]{1,80})</gi)) {
    const slug = m[1];
    const label = unescapeHtml(m[2]).replace(/\s+/g, ' ').trim();
    if (!CIME_SLUG_RE.test(slug) || found.has(slug)) continue;
    if (!label || /^(?:VOD|클립|홈|팔로우|더보기|\d+)$/i.test(label)) continue;
    found.set(slug, { name: label, platform: 'cime', platformId: slug });
  }

  return [...found.values()];
}

export function parseHolodexChannels(body: unknown): DiscoveryCandidate[] {
  const list = Array.isArray(body) ? body : Array.isArray(obj(body).items) ? (obj(body).items as unknown[]) : [];
  const out: DiscoveryCandidate[] = [];
  for (const raw of list.slice(0, 100)) {
    const row = obj(raw);
    const channel = obj(row.channel ?? row);
    const id = str(channel.id || row.id);
    const name = str(channel.name || channel.english_name || row.name);
    const org = str(channel.org || row.org);
    const lang = str(channel.lang || row.lang);
    const title = str(row.title);
    if (!CHANNEL_ID.test(id) || !name) continue;
    if (lang && lang !== 'ko') continue;
    out.push({
      name,
      platform: 'youtube',
      platformId: id,
      avatar: safeAvatarUrl(channel.photo || row.photo) ?? undefined,
      group: org && org !== 'Independents' ? org : '개인세',
      kind: org && org !== 'Independents' ? 'team' : 'indie',
      title,
      followers: num(channel.subscriber_count),
      viewers: num(row.live_viewers),
    });
  }
  return out;
}

export function parseYouTubeSearch(body: unknown): DiscoveryCandidate[] {
  const items = obj(body).items;
  if (!Array.isArray(items)) return [];
  const out: DiscoveryCandidate[] = [];
  for (const raw of items.slice(0, 50)) {
    const row = obj(raw);
    const snip = obj(row.snippet);
    const channelId = str(snip.channelId || obj(row.id).channelId);
    const name = str(snip.channelTitle || snip.title);
    const title = str(snip.title);
    const description = str(snip.description);
    if (!CHANNEL_ID.test(channelId) || !name) continue;
    if (!isLikelyKoreanVtuber(name, title, description, [])) continue;
    out.push({
      name,
      platform: 'youtube',
      platformId: channelId,
      title,
      description,
      discoveredAt: str(snip.publishedAt) || undefined,
    });
  }
  return out;
}

async function fetchText(url: string | URL, fetcher: typeof fetch, headers: Record<string, string> = {}, timeout = 5000): Promise<string> {
  const res = await fetcher(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout),
    headers: {
      'User-Agent': 'OshiPump-Discovery/1.0 (+https://github.com)',
      ...headers,
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return boundedText(res.body, 1_500_000);
}

export async function discoverChzzk(fetcher: typeof fetch = fetch): Promise<DiscoveryCandidate[]> {
  const keywords = ['버튜버', '버추얼', '신입 버튜버', '데뷔'];
  const tasks: Promise<DiscoveryCandidate[]>[] = [];

  for (const kw of keywords) {
    const liveUrl = new URL('https://api.chzzk.naver.com/service/v1/search/lives');
    liveUrl.searchParams.set('keyword', kw);
    liveUrl.searchParams.set('size', '25');
    liveUrl.searchParams.set('offset', '0');
    tasks.push(
      fetchText(liveUrl, fetcher, { Accept: 'application/json' })
        .then((txt) => parseChzzkSearchLives(JSON.parse(txt)))
        .catch(() => [])
    );

    const chUrl = new URL('https://api.chzzk.naver.com/service/v1/search/channels');
    chUrl.searchParams.set('keyword', kw);
    chUrl.searchParams.set('size', '25');
    chUrl.searchParams.set('offset', '0');
    tasks.push(
      fetchText(chUrl, fetcher, { Accept: 'application/json' })
        .then((txt) => parseChzzkSearchChannels(JSON.parse(txt)))
        .catch(() => [])
    );
  }

  const cid = process.env.CHZZK_CLIENT_ID;
  const secret = process.env.CHZZK_CLIENT_SECRET;
  if (cid && secret) {
    tasks.push(
      fetchText('https://openapi.chzzk.naver.com/open/v1/lives?size=20', fetcher, {
        'Client-Id': cid,
        'Client-Secret': secret,
        Accept: 'application/json',
      })
        .then((txt) => parseChzzkOpenLivesForVtubers(JSON.parse(txt)))
        .catch(() => [])
    );
  }

  const batches = await Promise.all(tasks);
  return batches.flat();
}

export function parseYouTubeSearchHtml(html: string): DiscoveryCandidate[] {
  const match = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
  if (!match) return [];
  let root: Record<string, unknown>;
  try {
    root = obj(JSON.parse(match[1]));
  } catch {
    return [];
  }
  const sections = obj(obj(obj(root.contents).twoColumnSearchResultsRenderer).primaryContents).sectionListRenderer;
  const secList = Array.isArray(obj(sections).contents) ? (obj(sections).contents as unknown[]) : [];
  const out: DiscoveryCandidate[] = [];
  for (const sec of secList) {
    const items = obj(obj(sec).itemSectionRenderer).contents;
    if (!Array.isArray(items)) continue;
    for (const raw of items.slice(0, 60)) {
      const item = obj(raw);
      const vid = obj(item.videoRenderer);
      if (Object.keys(vid).length > 0) {
        const titleRuns = Array.isArray(obj(vid.title).runs) ? (obj(vid.title).runs as unknown[]) : [];
        const ownerRuns = Array.isArray(obj(vid.ownerText).runs) ? (obj(vid.ownerText).runs as unknown[]) : [];
        const title = str(obj(titleRuns[0]).text);
        const owner = obj(ownerRuns[0]);
        const name = str(owner.text);
        const channelId = str(obj(obj(owner.navigationEndpoint).browseEndpoint).browseId);
        if (!CHANNEL_ID.test(channelId) || !name || !title) continue;
        if (!isLikelyKoreanVtuber(name, title, '', [])) continue;
        const thumbList = obj(obj(obj(vid.channelThumbnailSupportedRenderers).channelThumbnailWithLinkRenderer).thumbnail).thumbnails;
        const avatar = Array.isArray(thumbList) && thumbList.length ? safeAvatarUrl(obj(thumbList[0]).url) ?? undefined : undefined;
        out.push({ name, platform: 'youtube', platformId: channelId, avatar, title });
        continue;
      }
      const ch = obj(item.channelRenderer);
      if (Object.keys(ch).length > 0) {
        const channelId = str(ch.channelId);
        const name = str(obj(ch.title).simpleText);
        const descRuns = Array.isArray(obj(ch.descriptionSnippet).runs) ? (obj(ch.descriptionSnippet).runs as unknown[]) : [];
        const desc = descRuns.map((r) => str(obj(r).text)).join('');
        const chThumbs = obj(ch.thumbnail).thumbnails;
        const avatar = Array.isArray(chThumbs) && chThumbs.length ? safeAvatarUrl(obj(chThumbs[chThumbs.length - 1]).url) ?? undefined : undefined;
        if (!CHANNEL_ID.test(channelId) || !name) continue;
        if (!isLikelyKoreanVtuber(name, '', desc, [])) continue;
        out.push({ name, platform: 'youtube', platformId: channelId, avatar, description: desc });
      }
    }
  }
  return out;
}

export async function discoverSoop(fetcher: typeof fetch = fetch): Promise<DiscoveryCandidate[]> {
  const virtualEndpoints = [
    'https://live.sooplive.co.kr/api/main_broad_list_api.php?selectType=cate&selectValue=00810000&orderType=view_cnt&pageNo=1',
    'https://live.sooplive.co.kr/api/main_broad_list_api.php?selectType=cate&selectValue=00810000&orderType=view_cnt&pageNo=2',
    'https://sch.sooplive.co.kr/api.php?m=categoryContentsList&szType=live&nPageNo=1&nListCnt=60&szCateNo=00810000',
  ];
  const searchEndpoints = [
    'https://sch.sooplive.co.kr/api.php?m=broadSearch&szKeyword=%EB%B2%84%EC%B6%94%EC%96%BC&nPageNo=1&nListCnt=40',
    'https://sch.sooplive.co.kr/api.php?m=broadSearch&szKeyword=%EB%B2%84%ED%8A%9C%EB%B2%84&nPageNo=1&nListCnt=40',
    'https://sch.sooplive.co.kr/api.php?m=broadSearch&szKeyword=%EC%8B%A0%EC%9E%85&nPageNo=1&nListCnt=30',
  ];
  const batches = await Promise.all([
    ...virtualEndpoints.map((u) =>
      fetchText(u, fetcher, { Accept: 'application/json, text/plain' })
        .then((txt) => parseSoopDiscovery(parseJsonOrJsonp(txt), true))
        .catch(() => [])
    ),
    ...searchEndpoints.map((u) =>
      fetchText(u, fetcher, { Accept: 'application/json, text/plain' })
        .then((txt) => parseSoopDiscovery(parseJsonOrJsonp(txt), false))
        .catch(() => [])
    ),
  ]);
  return batches.flat();
}

export async function discoverCime(fetcher: typeof fetch = fetch): Promise<DiscoveryCandidate[]> {
  const pages = [
    'https://ci.me/about',
    'https://ci.me',
    'https://ci.me/hashtag/%EB%B2%84%ED%8A%9C%EB%B2%84/vods',
    'https://ci.me/hashtag/%EC%8B%A0%EC%9E%85/vods',
    'https://ci.me/hashtag/%EB%8D%B0%EB%B7%94/vods',
  ];
  const batches = await Promise.all(
    pages.map((u) =>
      fetchText(u, fetcher, { Accept: 'text/html' })
        .then((html) => parseCimeDiscovery(html))
        .catch(() => [])
    )
  );
  return batches.flat();
}

export async function discoverYouTube(fetcher: typeof fetch = fetch): Promise<DiscoveryCandidate[]> {
  const tasks: Promise<DiscoveryCandidate[]>[] = [];
  const queries = [
    '한국 버튜버 데뷔 첫방송',
    '신입 버튜버 데뷔 티저',
    '버추얼 유튜버 커버곡 오리지널',
  ];
  for (const q of queries) {
    const url = new URL('https://www.youtube.com/results');
    url.searchParams.set('search_query', q);
    tasks.push(
      fetchText(url, fetcher, { Accept: 'text/html', 'Accept-Language': 'ko-KR,ko;q=0.9' })
        .then((html) => parseYouTubeSearchHtml(html))
        .catch(() => [])
    );
  }

  const holodexKey = process.env.HOLODEX_API_KEY;
  if (holodexKey) {
    const holodexHeaders = { Accept: 'application/json', 'X-APIKEY': holodexKey };
    tasks.push(
      fetchText('https://holodex.net/api/v2/channels?lang=ko&type=vtuber&limit=50&sort=suborg', fetcher, holodexHeaders)
        .then((txt) => parseHolodexChannels(JSON.parse(txt)))
        .catch(() => [])
    );
    tasks.push(
      fetchText('https://holodex.net/api/v2/live?type=stream&lang=ko&limit=50', fetcher, holodexHeaders)
        .then((txt) => parseHolodexChannels(JSON.parse(txt)))
        .catch(() => [])
    );
  }

  const ytKey = process.env.YOUTUBE_API_KEY;
  if (ytKey) {
    const u = new URL('https://www.googleapis.com/youtube/v3/search');
    u.searchParams.set('part', 'snippet');
    u.searchParams.set('type', 'video');
    u.searchParams.set('q', '버튜버 데뷔 OR 신입 버튜버 첫방송');
    u.searchParams.set('order', 'date');
    u.searchParams.set('maxResults', '25');
    u.searchParams.set('regionCode', 'KR');
    u.searchParams.set('key', ytKey);
    tasks.push(
      fetchText(u, fetcher, { Accept: 'application/json' })
        .then((txt) => parseYouTubeSearch(JSON.parse(txt)))
        .catch(() => [])
    );
  }

  const batches = await Promise.all(tasks);
  return batches.flat();
}

function parseYoutubeSubs(html: string): number {
  const headerKo = html.match(/"content":"(구독자\s*[\d.,]+\s*(?:만|천)?\s*명)"/)?.[1]
    || html.match(/"subscriberCountText":\{"(?:accessibility":\{[^}]*\},")?simpleText":"(구독자\s*[\d.,]+\s*(?:만|천)?\s*명)"/)?.[1];
  if (headerKo) {
    const ko = headerKo.match(/구독자\s*([\d.,]+)\s*(만|천)?\s*명/);
    if (ko) {
      const val = parseFloat(ko[1].replace(/,/g, ''));
      if (Number.isFinite(val)) {
        return Math.round(val * (ko[2] === '만' ? 10_000 : ko[2] === '천' ? 1_000 : 1));
      }
    }
  }
  const headerEn = html.match(/"content":"([\d.,]+\s*[KMB]?\s*subscribers)"/i)?.[1]
    || html.match(/"subscriberCountText":\{"(?:accessibility":\{[^}]*\},")?simpleText":"([\d.,]+\s*[KMB]?\s*subscribers)"/i)?.[1];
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

export async function resolveCreatorFromInput(input: string, existing: Creator[], fetcher: typeof fetch = fetch): Promise<Creator | null> {
  const raw = input.trim();
  if (!raw) return null;

  const takenTickers = new Set(existing.map((c) => c.ticker));
  const findExisting = (platform: Platform, platformId: string) => existing.find((c) => c.platforms?.[platform] === platformId);

  // 1. CHZZK URL or 32-hex ID
  const chzzkMatch = raw.match(/^(?:https?:\/\/(?:m\.)?chzzk\.naver\.com\/(?:live\/)?)?([a-f0-9]{32})\/?(?:\?.*)?$/i);
  if (chzzkMatch) {
    const id = chzzkMatch[1].toLowerCase();
    const hit = findExisting('chzzk', id);
    if (hit) return hit;
    const body = JSON.parse(await fetchText(`https://api.chzzk.naver.com/service/v1/channels/${id}`, fetcher, { Accept: 'application/json' }));
    const ch = obj(obj(body).content);
    const name = str(ch.channelName);
    if (!name) return null;
    return buildAutoCreator({ name, platform: 'chzzk', platformId: id, avatar: safeAvatarUrl(ch.channelImageUrl) ?? undefined, description: str(ch.channelDescription), followers: num(ch.followerCount), forceDebut: detectDebutSignal('', str(ch.channelDescription)).isDebut }, takenTickers);
  }

  // 2. SOOP URL
  const soopMatch = raw.match(/^https?:\/\/(?:www\.|ch\.)?sooplive\.(?:com|co\.kr)\/(?:station\/)?([a-z0-9_]{2,28})(?:\/.*)?$/i);
  if (soopMatch) {
    const id = soopMatch[1];
    const hit = findExisting('soop', id);
    if (hit) return hit;
    const body = JSON.parse(await fetchText(`https://chapi.sooplive.com/api/${id}/station`, fetcher, { Accept: 'application/json' }));
    const station = obj(obj(body).station ?? body);
    const upd = obj(station.upd);
    const name = str(station.user_nick || obj(body).user_nick || id);
    const avatar = safeAvatarUrl(obj(body).profile_image) ?? `https://profile.img.sooplive.com/LOGO/${id.slice(0, 2).toLowerCase()}/${id}/${id}.jpg`;
    const followers = num(upd.fan_cnt);
    return buildAutoCreator({ name, platform: 'soop', platformId: id, avatar, followers }, takenTickers);
  }

  // 3. CIME URL
  const cimeMatch = raw.match(/^https?:\/\/ci\.me\/@([a-z0-9_]{2,36})(?:\/.*)?$/i);
  if (cimeMatch) {
    const slug = cimeMatch[1];
    const hit = findExisting('cime', slug);
    if (hit) return hit;
    const html = await fetchText(`https://ci.me/@${slug}`, fetcher, { Accept: 'text/html' });
    const parsed = parseCimeDiscovery(html).find((c) => c.platformId.toLowerCase() === slug.toLowerCase());
    const titleMatch = html.match(/<title>([^<]{1,80})<\/title>/i);
    const ogImg = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1] || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i)?.[1];
    const fcMatch = html.replace(/\\"/g, '"').match(/"followerCount":(\d+)/);
    const followers = fcMatch ? Number(fcMatch[1]) : 0;
    const name = parsed?.name || (titleMatch ? unescapeHtml(titleMatch[1]).replace(/\s*[-|·].*$/, '').trim() : slug);
    return buildAutoCreator({ name: name || slug, platform: 'cime', platformId: slug, avatar: parsed?.avatar || safeAvatarUrl(ogImg) || undefined, followers, title: parsed?.title }, takenTickers);
  }

  // 4. YouTube channel ID or @handle URL
  const ytIdMatch = raw.match(/^(?:https?:\/\/(?:www\.)?youtube\.com\/channel\/)?(UC[A-Za-z0-9_-]{22})\/?(?:\?.*)?$/);
  const ytHandleMatch = raw.match(/^https?:\/\/(?:www\.)?youtube\.com\/(@[A-Za-z0-9_.-]{2,40})\/?(?:\?.*)?$/);
  if (ytIdMatch || ytHandleMatch) {
    let channelId = ytIdMatch ? ytIdMatch[1] : '';
    let name = '';
    let avatar: string | undefined;
    let followers = 0;
    if (!channelId && ytHandleMatch) {
      const html = await fetchText(`https://www.youtube.com/${ytHandleMatch[1]}`, fetcher, { Accept: 'text/html', 'Accept-Language': 'ko-KR,ko;q=0.9' });
      const cidMatch = html.match(/"externalId":"(UC[A-Za-z0-9_-]{22})"/) || html.match(/channel_id=(UC[A-Za-z0-9_-]{22})/);
      if (!cidMatch) return null;
      channelId = cidMatch[1];
      const titleMatch = html.match(/<meta property="og:title" content="([^"]{1,80})"/);
      if (titleMatch) name = unescapeHtml(titleMatch[1]);
      const ogImg = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
      avatar = safeAvatarUrl(ogImg) ?? undefined;
      followers = parseYoutubeSubs(html);
    }
    const hit = findExisting('youtube', channelId);
    if (hit) return hit;
    if (!avatar || !name || !followers) {
      try {
        const html = await fetchText(`https://www.youtube.com/channel/${channelId}`, fetcher, { Accept: 'text/html', 'Accept-Language': 'ko-KR,ko;q=0.9' });
        if (!name) {
          const t = html.match(/<meta property="og:title" content="([^"]{1,80})"/);
          if (t) name = unescapeHtml(t[1]);
        }
        if (!avatar) {
          const ogImg = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
          avatar = safeAvatarUrl(ogImg) ?? undefined;
        }
        if (!followers) followers = parseYoutubeSubs(html);
      } catch {}
    }
    if (!name) {
      const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, fetcher, { Accept: 'application/atom+xml, application/xml' });
      const nameMatch = xml.match(/<author>\s*<name>([^<]{1,80})<\/name>/);
      name = nameMatch ? unescapeHtml(nameMatch[1]) : channelId;
    }
    return buildAutoCreator({ name, platform: 'youtube', platformId: channelId, avatar, followers }, takenTickers);
  }

  return null;
}

export type DiscoveryReport = {
  created: Creator[];
  matchedExisting: string[];
  totalScanned: number;
  platformCounts: Record<Platform, number>;
  errors: Partial<Record<Platform, string>>;
  scannedAt: string;
};

async function resolveAvatarForCandidate(cand: DiscoveryCandidate, fetcher: typeof fetch): Promise<string | undefined> {
  if (cand.avatar && safeAvatarUrl(cand.avatar)) return cand.avatar;
  try {
    if (cand.platform === 'chzzk') {
      const json = JSON.parse(await fetchText(`https://api.chzzk.naver.com/service/v1/channels/${cand.platformId}`, fetcher, { Accept: 'application/json' }, 4000));
      return safeAvatarUrl(obj(obj(json).content).channelImageUrl) ?? undefined;
    }
    if (cand.platform === 'cime') {
      const html = await fetchText(`https://ci.me/@${cand.platformId}`, fetcher, { Accept: 'text/html' }, 4000);
      const og =
        html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1] ||
        html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i)?.[1];
      return safeAvatarUrl(og) ?? undefined;
    }
    if (cand.platform === 'youtube') {
      const html = await fetchText(`https://www.youtube.com/channel/${cand.platformId}`, fetcher, { Accept: 'text/html' }, 4500);
      const og = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
      return safeAvatarUrl(og) ?? undefined;
    }
    if (cand.platform === 'soop') {
      const json = JSON.parse(await fetchText(`https://chapi.sooplive.com/api/${cand.platformId}/station`, fetcher, { Accept: 'application/json' }, 4000));
      return safeAvatarUrl(obj(json).profile_image) ?? undefined;
    }
  } catch {}
  return undefined;
}

export async function discoverAllPlatforms(existing: Creator[], fetcher: typeof fetch = fetch): Promise<DiscoveryReport> {
  const errors: Partial<Record<Platform, string>> = {};
  const [chzzk, soop, cime, youtube] = await Promise.all([
    discoverChzzk(fetcher).catch((e: Error) => { errors.chzzk = e.message; return [] as DiscoveryCandidate[]; }),
    discoverSoop(fetcher).catch((e: Error) => { errors.soop = e.message; return [] as DiscoveryCandidate[]; }),
    discoverCime(fetcher).catch((e: Error) => { errors.cime = e.message; return [] as DiscoveryCandidate[]; }),
    discoverYouTube(fetcher).catch((e: Error) => { errors.youtube = e.message; return [] as DiscoveryCandidate[]; }),
  ]);

  const byPlatform: Record<Platform, DiscoveryCandidate[]> = { chzzk, soop, cime, youtube };
  const platformCounts: Record<Platform, number> = {
    chzzk: chzzk.length,
    soop: soop.length,
    cime: cime.length,
    youtube: youtube.length,
  };

  const existingByPlatform = new Set<string>();
  const existingByName = new Map<string, string>();
  const takenTickers = new Set<string>();
  for (const c of existing) {
    takenTickers.add(c.ticker);
    existingByName.set(c.name.normalize('NFKC').toLowerCase().replace(/\s+/g, ''), c.id);
    if (c.platforms) {
      for (const p of PLATFORMS) {
        const pid = c.platforms[p];
        if (pid) existingByPlatform.add(`${p}:${pid.toLowerCase()}`);
      }
    }
  }

  const dedupedCandidates = new Map<string, DiscoveryCandidate>();
  for (const p of PLATFORMS) {
    for (const cand of byPlatform[p]) {
      if (!platformUrl(cand.platform, cand.platformId)) continue;
      const key = `${cand.platform}:${cand.platformId.toLowerCase()}`;
      const prev = dedupedCandidates.get(key);
      if (!prev) {
        dedupedCandidates.set(key, cand);
      } else {
        dedupedCandidates.set(key, {
          ...prev,
          avatar: prev.avatar || cand.avatar,
          title: prev.title || cand.title,
          description: prev.description || cand.description,
          tags: [...new Set([...(prev.tags || []), ...(cand.tags || [])])],
          viewers: Math.max(prev.viewers || 0, cand.viewers || 0),
          followers: Math.max(prev.followers || 0, cand.followers || 0),
        });
      }
    }
  }

  const pendingNew: Array<{ key: string; cand: DiscoveryCandidate }> = [];
  const matchedExisting = new Set<string>();
  for (const [key, cand] of dedupedCandidates) {
    if (existingByPlatform.has(key)) {
      const norm = cand.name.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
      const existingId = existingByName.get(norm);
      if (existingId) matchedExisting.add(existingId);
      continue;
    }
    pendingNew.push({ key, cand });
  }

  // Ensure newly discovered creators have a verified avatar URL
  const toResolve = pendingNew.filter((x) => !x.cand.avatar).slice(0, 18);
  await Promise.all(
    toResolve.map(async (item) => {
      item.cand.avatar = await resolveAvatarForCandidate(item.cand, fetcher);
    })
  );

  const created: Creator[] = [];
  for (const { key, cand } of pendingNew) {
    if (!cand.avatar || !safeAvatarUrl(cand.avatar)) continue;
    const creator = buildAutoCreator(cand, takenTickers);
    if (!creator) continue;
    existingByPlatform.add(key);
    created.push(creator);
  }

  // Sort newly detected debuts first, then by base popularity
  created.sort((a, b) => Number(Boolean(b.isDebut)) - Number(Boolean(a.isDebut)) || b.base - a.base);

  return {
    created,
    matchedExisting: [...matchedExisting],
    totalScanned: dedupedCandidates.size,
    platformCounts,
    errors,
    scannedAt: new Date().toISOString(),
  };
}
