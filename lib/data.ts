import catalog from './catalog-kr.json';
import autoCatalog from './catalog-auto.json';
import featuredAvatars from './featured-avatars.json';
import featuredMetrics from './featured-metrics.json';
import { parseDynamicId } from './auto-listing';
import {
  CHANNEL_ID,
  COLORS,
  CREATOR_KINDS,
  DISCLAIMER,
  PLATFORMS,
  PLATFORM_LABELS,
  SUPPLY,
  TICKER,
  VIDEO_ID,
  computeInitialBaseCents,
  hash,
  platformUrl,
  safeAvatarUrl,
  tierForBase,
  type Analysis,
  type Creator,
  type CreatorKind,
  type EventSignal,
  type Feed,
  type Platform,
  type PriceTier,
  type Video,
} from './types';

export {
  CHANNEL_ID,
  COLORS,
  CREATOR_KINDS,
  DISCLAIMER,
  PLATFORMS,
  PLATFORM_LABELS,
  SUPPLY,
  TICKER,
  VIDEO_ID,
  computeInitialBaseCents,
  hash,
  platformUrl,
  safeAvatarUrl,
  tierForBase,
  type Analysis,
  type Creator,
  type CreatorKind,
  type EventSignal,
  type Feed,
  type Platform,
  type PriceTier,
  type Video,
};

const avatarMap = featuredAvatars as Record<string, string>;
const metricMap = featuredMetrics as Record<string, { base?: number; followers?: number; tier?: PriceTier }>;

const make = (
  id: string,
  ticker: string,
  name: string,
  group: string,
  color: string,
  base: number,
  target: number,
  platforms: Creator['platforms'] = {}
): Creator => {
  const avatar = safeAvatarUrl(avatarMap[id]) ?? undefined;
  const m = metricMap[id];
  const resolvedBase = m?.base ?? base;
  const tier = m?.tier ?? tierForBase(resolvedBase);
  return {
    id,
    ticker,
    name,
    group,
    color,
    base: resolvedBase,
    target,
    kind: group === '하나비' || group === '스코시즘' ? 'small' : 'team',
    platforms: { youtube: id, ...platforms },
    ...(avatar ? { avatar } : {}),
    ...(typeof m?.followers === 'number' && m.followers > 0 ? { followers: m.followers } : {}),
    tier,
  };
};

export const CREATORS: Creator[] = [
  make('UCAHVQ44O81aehLWfy9O6Elw', 'TABI', '아라하시 타비', '스텔라이브', '#428ef2', 3240, 94, { chzzk: 'a6c4ddb09cdb160478996007bff35296' }),
  make('UC7-m6jQLinZQWIbwm9W-1iw', 'LIZE', '아카네 리제', '스텔라이브', '#e76087', 2920, 92, { chzzk: '4325b1d5bbc321fad3042306646e2e50' }),
  make('UC1afpiIuBDcjYlmruAa0HiA', 'HINA', '시라유키 히나', '스텔라이브', '#ab72e5', 2490, 89, { chzzk: 'b044e3a3b9259246bc92e863e7d3f3b8' }),
  make('UC_eeSpMBz8PG4ssdBPnP07g', 'SHIRO', '네네코 마시로', '스텔라이브', '#c3804a', 2210, 88, { chzzk: '4515b179f86b67b4981e16190817c580' }),
  make('UCTifMx1ONpElK5x6B4ng8eg', 'RURU', '주르르', '이세계아이돌', '#e26398', 3140, 94, { soop: 'cotton1217' }),
  make('UCs6EwgxKLY9GG4QNUrP5hoQ', 'VIICHAN', '비챤', '이세계아이돌', '#409579', 2960, 93, { soop: 'viichan6' }),
  make('UC1llJl9QOu6SnyYxqGP-iaA', 'RUVI', '루비 of HANAVI', '하나비', '#e07953', 1770, 85, { cime: 'ruvihanavi' }),
  make('UCArpmVlxKdiM3PP6MO3RM7Q', 'SKO', '스코시즘', '스코시즘', '#5775df', 2390, 91, { cime: 'skoshism' }),
];

export const KOREAN_EXTRA: Creator[] = [
  make('UC0YQnenKBCu5sGb7H61n6HA', 'FUYA', '사키하네 후야', '스텔라이브', '#8163d5', 1870, 85, { chzzk: '36ddb9bb4f17593b60f1b63cec86611d' }),
];

function dedupeCatalog(items: Creator[]): Creator[] {
  const byId = new Map<string, Creator>();
  const usedTickers = new Set<string>();
  const usedPlatforms = new Set<string>();
  for (const raw of items) {
    if (!raw || !raw.id || !raw.ticker || !TICKER.test(raw.ticker)) continue;
    if (byId.has(raw.id) || usedTickers.has(raw.ticker)) continue;
    const entries = raw.platforms ? Object.entries(raw.platforms) : [];
    if (!entries.length || !entries.every(([p, pid]) => typeof pid === 'string' && platformUrl(p as Platform, pid))) continue;
    const pKeys = entries.map(([p, pid]) => `${p}:${pid}`);
    if (pKeys.some((k) => usedPlatforms.has(k))) continue;
    byId.set(raw.id, raw);
    usedTickers.add(raw.ticker);
    for (const k of pKeys) usedPlatforms.add(k);
  }
  return [...byId.values()];
}

export const KOREAN_CATALOG: Creator[] = dedupeCatalog([
  ...CREATORS,
  ...KOREAN_EXTRA,
  ...(catalog as Creator[]),
  ...(autoCatalog as Creator[]),
]);

const staticRegistry = new Map(KOREAN_CATALOG.map((c) => [c.id, c]));
const runtimeRegistry = new Map<string, Creator>();
const RUNTIME_LIMIT = 2000;

export function registerDiscoveredCreators(items: Creator[]): void {
  for (const c of items) {
    if (!c || staticRegistry.has(c.id)) continue;
    runtimeRegistry.delete(c.id);
    runtimeRegistry.set(c.id, c);
    if (runtimeRegistry.size > RUNTIME_LIMIT) {
      const oldest = runtimeRegistry.keys().next().value;
      if (oldest) runtimeRegistry.delete(oldest);
    }
  }
}

export const koreanCreator = (id: string): Creator | undefined => staticRegistry.get(id) ?? runtimeRegistry.get(id);

export function allKnownCreators(): Creator[] {
  return [...KOREAN_CATALOG, ...runtimeRegistry.values()];
}

export function resolveCreatorById(id: string): Creator | undefined {
  const known = koreanCreator(id);
  if (known) return known;
  const parsed = parseDynamicId(id);
  if (!parsed) return undefined;
  const h = hash(id);
  const base = computeInitialBaseCents(0, 'indie', id);
  return {
    id,
    ticker: ('V' + h.toString(36).toUpperCase()).slice(0, 8),
    name: parsed.rawId,
    group: '자동 상장',
    color: COLORS[h % COLORS.length],
    base,
    target: 85,
    kind: 'indie',
    tier: tierForBase(base),
    platforms: { [parsed.platform]: parsed.rawId },
    autoListed: true,
  };
}

export function customCreator(id: string, ticker: string, name?: string): Creator {
  const known = koreanCreator(id);
  if (known) return { ...known, ticker };
  const n = hash(id);
  return {
    id,
    ticker,
    name: name?.trim().slice(0, 65) || ticker,
    group: 'Custom watchlist',
    color: COLORS[n % COLORS.length],
    base: 800 + (n % 2400),
    target: 85,
  };
}

const SAMPLES = [
  ['Demo: new original song premiere', 'Demo: weekend collab highlights', 'Demo: stream schedule update'],
  ['Demo: challenge stream highlights', 'Demo: community Q&A', 'Demo: weekly schedule update'],
  ['Demo: new cover song preview', 'Demo: behind the scenes', 'Demo: short clip collection'],
  ['Demo: live collab announcement', 'Demo: archive highlight', 'Demo: creator update'],
  ['Demo: stream highlight reel', 'Demo: weekly schedule update', 'Demo: archive clip'],
  ['Demo: new music release teaser', 'Demo: collab recap', 'Demo: weekly schedule update'],
  ['Demo: drawing stream recap', 'Demo: community Q&A', 'Demo: short clip collection'],
];

export function demoFeed(id: string, now = Date.now()): Feed {
  const i = CREATORS.findIndex((x) => x.id === id);
  const titles = SAMPLES[i] || SAMPLES[4];
  const anchor = Math.floor(now / 3600000) * 3600000;
  const offset = i < 0 ? 6 : i;
  return {
    id,
    status: 'demo',
    items: titles.map((title, j) => ({
      id: id + '-' + j,
      title,
      published: new Date(anchor - (offset * 3 + 2 + j * 14) * 3600000).toISOString(),
      thumbnail: null,
      url: null,
    })),
    fetchedAt: null,
  };
}
