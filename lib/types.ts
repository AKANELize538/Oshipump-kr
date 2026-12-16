export const DISCLAIMER = '100% Virtual Paper-Trading Simulation · No real crypto, tokens, or real money';
export const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
export const TICKER = /^[A-Z][A-Z0-9]{1,9}$/;
export const PLATFORMS = ['youtube', 'chzzk', 'soop', 'cime'] as const;
export type Platform = typeof PLATFORMS[number];
export const PLATFORM_LABELS: Record<Platform, string> = {
  youtube: 'YouTube',
  chzzk: '치지직',
  soop: 'SOOP',
  cime: '씨미',
};
export type CreatorKind = 'team' | 'small' | 'indie';
export const CREATOR_KINDS: Record<CreatorKind, string> = {
  team: '주요 팀',
  small: '소규모 팀',
  indie: '개인세',
};

export type PriceTier = 'S' | 'A' | 'B' | 'C' | 'D';

export type Creator = {
  id: string;
  ticker: string;
  name: string;
  group: string;
  color: string;
  base: number;
  target: number;
  kind?: CreatorKind;
  platforms?: Partial<Record<Platform, string>>;
  avatar?: string;
  followers?: number;
  tier?: PriceTier;
  autoListed?: boolean;
  isDebut?: boolean;
  discoveredAt?: string;
  debutSignal?: string;
};

export type Video = {
  id: string;
  title: string;
  published: string;
  thumbnail: string | null;
  url: string | null;
  platform?: Platform;
  dateApproximate?: boolean;
};

export type Feed = {
  id: string;
  name?: string;
  status: 'live' | 'cached' | 'demo';
  items: Video[];
  fetchedAt: string | null;
  sources?: Partial<Record<Platform, 'live' | 'cached' | 'unavailable' | 'demo'>>;
};

export type EventSignal = 'Bullish' | 'Bearish' | 'Neutral';
export type Analysis = {
  hype: number;
  change: number;
  comment: string;
  tags?: (EventSignal | null)[];
};

export const SUPPLY = 1_000_000;
export const COLORS = ['#9ce9cc', '#a2b9ff', '#f8a5ce', '#f3c384', '#bc9aff'];

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function computeInitialBaseCents(reach: number, kind?: CreatorKind, seedId = ''): number {
  const safeReach = Math.max(0, Number.isFinite(reach) ? reach : 0);
  const mult = kind === 'team' ? 1.12 : kind === 'small' ? 1.05 : 1;
  const rawVp = (1.2 + 0.038 * Math.pow(safeReach, 0.64)) * mult;
  const jitter = seedId ? ((hash(seedId) % 11) - 5) * 0.008 : 0;
  return Math.max(100, Math.min(35_000, Math.round(rawVp * (1 + jitter) * 100)));
}

export function tierForBase(baseCents: number): PriceTier {
  if (baseCents >= 18_000) return 'S';
  if (baseCents >= 8_000) return 'A';
  if (baseCents >= 2_500) return 'B';
  if (baseCents >= 700) return 'C';
  return 'D';
}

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

export function safeAvatarUrl(raw: unknown): string | null {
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

export function platformUrl(platform: Platform, id: string) {
  if (platform === 'youtube' && CHANNEL_ID.test(id)) return 'https://www.youtube.com/channel/' + id;
  if (platform === 'chzzk' && /^[a-f0-9]{32}$/.test(id)) return 'https://chzzk.naver.com/' + id;
  if (platform === 'soop' && /^[a-z0-9_]{2,28}$/i.test(id)) return 'https://ch.sooplive.com/' + id;
  if (platform === 'cime' && /^[a-z0-9_]{2,36}$/i.test(id)) return 'https://ci.me/@' + id;
  return null;
}
