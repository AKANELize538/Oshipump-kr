import { inferAgencyAffiliation } from './agency-classifier';
import { CHANNEL_ID, COLORS, PLATFORMS, TICKER, computeInitialBaseCents, hash, platformUrl, safeAvatarUrl, tierForBase, type Creator, type CreatorKind, type Platform } from './types';

const INITIALS = ['G', 'KK', 'N', 'D', 'TT', 'R', 'M', 'B', 'PP', 'S', 'SS', '', 'J', 'JJ', 'CH', 'K', 'T', 'P', 'H'];
const MEDIALS = ['A', 'AE', 'YA', 'YAE', 'EO', 'E', 'YEO', 'YE', 'O', 'WA', 'WAE', 'OE', 'YO', 'U', 'WO', 'WE', 'WI', 'YU', 'EU', 'UI', 'I'];
const FINALS = ['', 'K', 'K', 'K', 'N', 'N', 'N', 'T', 'L', 'K', 'M', 'P', 'L', 'L', 'P', 'L', 'M', 'P', 'P', 'T', 'T', 'NG', 'T', 'T', 'K', 'T', 'P', 'H'];

const DEBUT_RE = /(?:^|[\s[\]()·/])(?:데뷔|신입\s*(?:버튜버|버추얼|스트리머)?|신인\s*(?:버튜버|버추얼)?|첫\s*방송|초대면|리데뷔|리뉴얼\s*데뷔|데뷔\s*방송|1st\s*live|debut|new\s*vtuber|오디션\s*합격|데뷔\s*티저)(?:$|[\s[\]()·/!~?.])/i;
const VTUBER_RE = /버튜버|버추얼|vtuber|virtual|v-tuber|버추얼\s*유튜버|버추얼\s*스트리머|2d\s*아바타|3d\s*아바타|이세계|스텔라이브|브이리지|허니즈|미츄|하나비|스코시즘|캐니즈|스타데이즈|아카이브\s*스튜디오|모네퓰레|다락캐스트|오르비웨이|개인세/i;
const NOISE_RE = /키리누키|클립\s*채널|클립퍼|다시보기|번역기|핫클립|매드무비|풀영상|fan\s*clip|highlight\s*channel|하이라이트\s*모음|버튜버\s*소식|버튜버\s*뉴스|정보\s*채널|모음집/i;

export type DiscoveryCandidate = {
  name: string;
  platform: Platform;
  platformId: string;
  extraPlatforms?: Partial<Record<Platform, string>>;
  avatar?: string;
  group?: string;
  kind?: CreatorKind;
  title?: string;
  description?: string;
  tags?: string[];
  discoveredAt?: string;
  followers?: number;
  viewers?: number;
  forceDebut?: boolean;
};

/** Transliterates Hangul syllables into uppercase Revised Romanization ASCII. */
export function romanizeKorean(input: string): string {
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

/** Generates a deterministic, unique 2-10 char meme-coin ticker matching TICKER. */
export function generateTicker(name: string, seedId: string, taken: Set<string>): string {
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
  if (!taken.has(base) && TICKER.test(base)) {
    taken.add(base);
    return base;
  }
  for (let i = 2; i <= 99; i++) {
    const suffix = String(i);
    const candidate = base.slice(0, 10 - suffix.length) + suffix;
    if (!taken.has(candidate) && TICKER.test(candidate)) {
      taken.add(candidate);
      return candidate;
    }
  }
  const fallback = ('V' + hash(seedId).toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '')).slice(0, 10);
  taken.add(fallback);
  return fallback;
}

export function detectDebutSignal(title = '', description = '', tags: string[] = []): { isDebut: boolean; signal: string | null } {
  const haystack = [title, description, ...tags].filter(Boolean).join(' ').trim();
  if (!haystack || NOISE_RE.test(haystack)) return { isDebut: false, signal: null };
  if (DEBUT_RE.test(haystack)) {
    const snippet = (title || description || tags.join(' ')).trim().slice(0, 120);
    return { isDebut: true, signal: snippet || '신규 데뷔 감지' };
  }
  return { isDebut: false, signal: null };
}

export function isLikelyKoreanVtuber(name: string, title = '', description = '', tags: string[] = []): boolean {
  const all = [name, title, description, ...tags].filter(Boolean).join(' ');
  if (!all.trim() || NOISE_RE.test(all)) return false;
  return VTUBER_RE.test(all) || DEBUT_RE.test(all);
}

export function dynamicIdFor(platform: Platform, rawId: string): string {
  if (platform === 'youtube' && CHANNEL_ID.test(rawId)) return rawId;
  return `auto-${platform}-${rawId.toLowerCase()}`;
}

export function parseDynamicId(id: string): { platform: Platform; rawId: string } | null {
  for (const platform of PLATFORMS) {
    const prefix = `auto-${platform}-`;
    if (id.startsWith(prefix)) {
      const rawId = id.slice(prefix.length);
      if (platformUrl(platform, rawId)) return { platform, rawId };
      return null;
    }
  }
  return null;
}

export function buildAutoCreator(candidate: DiscoveryCandidate, takenTickers: Set<string>): Creator | null {
  const cleanName = candidate.name.trim().replace(/\s+/g, ' ').slice(0, 65);
  if (!cleanName) return null;
  if (!platformUrl(candidate.platform, candidate.platformId)) return null;

  const platforms: Partial<Record<Platform, string>> = { [candidate.platform]: candidate.platformId };
  if (candidate.extraPlatforms) {
    for (const p of PLATFORMS) {
      const val = candidate.extraPlatforms[p];
      if (val && platformUrl(p, val)) platforms[p] = val;
    }
  }

  const id = dynamicIdFor(candidate.platform, platforms[candidate.platform]!);
  const ticker = generateTicker(cleanName, id, takenTickers);
  const h = hash(id);
  const debut = candidate.forceDebut
    ? { isDebut: true, signal: (candidate.title || '신규 데뷔 감지').trim().slice(0, 120) }
    : detectDebutSignal(candidate.title, candidate.description, candidate.tags);

  const inferred = !candidate.group || candidate.group === '개인세' ? inferAgencyAffiliation(cleanName) : null;
  const resolvedGroup = inferred?.group || candidate.group?.trim().slice(0, 40) || '개인세';
  const kind: CreatorKind = candidate.kind || inferred?.kind || (resolvedGroup !== '개인세' ? 'small' : 'indie');
  const platWeight = candidate.platform === 'cime' ? 1.8 : candidate.platform === 'soop' ? 1.65 : candidate.platform === 'chzzk' ? 0.9 : 1.0;
  const followers = Math.max(0, Math.round(candidate.followers || 0));
  const viewerReach = Math.max(0, (candidate.viewers || 0) * 35);
  const reach = followers > 0 ? followers * platWeight + viewerReach * 0.25 : viewerReach;
  const base = computeInitialBaseCents(reach, kind, id);
  const tier = tierForBase(base);
  const target = debut.isDebut ? 78 + (h % 12) : 82 + (h % 13);

  const avatar = safeAvatarUrl(candidate.avatar);

  return {
    id,
    ticker,
    name: cleanName,
    group: resolvedGroup,
    color: COLORS[h % COLORS.length],
    base,
    target,
    kind,
    platforms,
    ...(avatar ? { avatar } : {}),
    ...(followers > 0 ? { followers } : {}),
    tier,
    autoListed: true,
    isDebut: debut.isDebut,
    discoveredAt: candidate.discoveredAt || new Date().toISOString(),
    ...(debut.signal ? { debutSignal: debut.signal } : {}),
  };
}
