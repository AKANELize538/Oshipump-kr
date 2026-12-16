import { TICKER, allKnownCreators } from './data';

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';

export const isUpstashConfigured = (): boolean => Boolean(REDIS_URL && REDIS_TOKEN);

type MemoryStore = {
  totalVisits: number;
  daily: Record<string, number>;
  devices: { pc: number; mobile: number };
  stocks: Record<string, number>;
  referrers: Record<string, number>;
};

const g = globalThis as typeof globalThis & { __oshiAnalytics?: MemoryStore };
function mem(): MemoryStore {
  if (!g.__oshiAnalytics) {
    g.__oshiAnalytics = {
      totalVisits: 0,
      daily: {},
      devices: { pc: 0, mobile: 0 },
      stocks: {},
      referrers: {},
    };
  }
  return g.__oshiAnalytics;
}

export function kstDateKey(now = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function lastNDaysKst(n = 7, now = Date.now()): string[] {
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    days.push(kstDateKey(now - i * 86_400_000));
  }
  return days;
}

export function parseDeviceType(userAgent = ''): 'mobile' | 'pc' {
  return /Mobile|Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent) ? 'mobile' : 'pc';
}

export function parseReferrerLabel(rawReferrer = '', currentOrigin = ''): string {
  const trimmed = rawReferrer.trim();
  if (!trimmed) return '직접 접속';
  try {
    const u = new URL(trimmed);
    if (currentOrigin && u.origin === currentOrigin) return '직접 접속';
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    return host ? host.slice(0, 80) : '직접 접속';
  } catch {
    return '직접 접속';
  }
}

async function redisPipeline(commands: Array<Array<string | number>>): Promise<Array<{ result: unknown }>> {
  const res = await fetch(`${REDIS_URL.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${REDIS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
    cache: 'no-store',
    signal: AbortSignal.timeout(4500),
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  return (await res.json()) as Array<{ result: unknown }>;
}

export async function recordVisit({
  referrer = '',
  currentOrigin = '',
  userAgent = '',
}: {
  referrer?: string;
  currentOrigin?: string;
  userAgent?: string;
}): Promise<void> {
  const day = kstDateKey();
  const device = parseDeviceType(userAgent);
  const refLabel = parseReferrerLabel(referrer, currentOrigin);

  if (isUpstashConfigured()) {
    try {
      await redisPipeline([
        ['INCR', 'oshi:visits:total'],
        ['INCR', `oshi:visits:day:${day}`],
        ['EXPIRE', `oshi:visits:day:${day}`, 90 * 86_400],
        ['INCR', `oshi:device:${device}`],
        ['ZINCRBY', 'oshi:referrers', 1, refLabel],
      ]);
      return;
    } catch {}
  }

  const m = mem();
  m.totalVisits += 1;
  m.daily[day] = (m.daily[day] || 0) + 1;
  m.devices[device] += 1;
  m.referrers[refLabel] = (m.referrers[refLabel] || 0) + 1;
}

export async function recordStockView(ticker: string): Promise<void> {
  const clean = ticker.trim().toUpperCase();
  if (!TICKER.test(clean)) return;

  if (isUpstashConfigured()) {
    try {
      await redisPipeline([['ZINCRBY', 'oshi:stocks:views', 1, clean]]);
      return;
    } catch {}
  }

  const m = mem();
  m.stocks[clean] = (m.stocks[clean] || 0) + 1;
}

function parseZrangeWithScores(raw: unknown): Array<{ key: string; count: number }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ key: string; count: number }> = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const key = String(raw[i] ?? '');
    const count = Number(raw[i + 1] ?? 0);
    if (key && Number.isFinite(count)) out.push({ key, count });
  }
  return out;
}

export type AdminStats = {
  storageMode: 'upstash' | 'memory';
  totalVisits: number;
  todayVisits: number;
  todayDate: string;
  daily7d: Array<{ date: string; visits: number }>;
  devices: { pc: number; mobile: number };
  topStocks: Array<{ ticker: string; name: string; group: string; avatar?: string; views: number }>;
  referrers: Array<{ source: string; count: number }>;
};

export async function getAdminStats(): Promise<AdminStats> {
  const days = lastNDaysKst(7);
  const todayDate = days[days.length - 1];
  const creatorByTicker = new Map(allKnownCreators().map((c) => [c.ticker, c]));

  let storageMode: 'upstash' | 'memory' = 'memory';
  let totalVisits = 0;
  let dailyCounts: number[] = days.map(() => 0);
  let pc = 0;
  let mobile = 0;
  let rawStocks: Array<{ key: string; count: number }> = [];
  let rawRefs: Array<{ key: string; count: number }> = [];

  if (isUpstashConfigured()) {
    try {
      const cmds: Array<Array<string | number>> = [
        ['GET', 'oshi:visits:total'],
        ['GET', 'oshi:device:pc'],
        ['GET', 'oshi:device:mobile'],
        ...days.map((d) => ['GET', `oshi:visits:day:${d}`]),
        ['ZREVRANGE', 'oshi:stocks:views', 0, 9, 'WITHSCORES'],
        ['ZREVRANGE', 'oshi:referrers', 0, 9, 'WITHSCORES'],
      ];
      const res = await redisPipeline(cmds);
      storageMode = 'upstash';
      totalVisits = Number(res[0]?.result || 0) || 0;
      pc = Number(res[1]?.result || 0) || 0;
      mobile = Number(res[2]?.result || 0) || 0;
      dailyCounts = days.map((_, idx) => Number(res[3 + idx]?.result || 0) || 0);
      rawStocks = parseZrangeWithScores(res[3 + days.length]?.result);
      rawRefs = parseZrangeWithScores(res[4 + days.length]?.result);
    } catch {}
  }

  if (storageMode === 'memory') {
    const m = mem();
    totalVisits = m.totalVisits;
    pc = m.devices.pc;
    mobile = m.devices.mobile;
    dailyCounts = days.map((d) => m.daily[d] || 0);
    rawStocks = Object.entries(m.stocks)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([key, count]) => ({ key, count }));
    rawRefs = Object.entries(m.referrers)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([key, count]) => ({ key, count }));
  }

  return {
    storageMode,
    totalVisits,
    todayVisits: dailyCounts[dailyCounts.length - 1] || 0,
    todayDate,
    daily7d: days.map((date, i) => ({ date, visits: dailyCounts[i] || 0 })),
    devices: { pc, mobile },
    topStocks: rawStocks.map(({ key, count }) => {
      const c = creatorByTicker.get(key);
      return {
        ticker: key,
        name: c?.name || key,
        group: c?.group || '-',
        ...(c?.avatar ? { avatar: c.avatar } : {}),
        views: count,
      };
    }),
    referrers: rawRefs.map(({ key, count }) => ({ source: key, count })),
  };
}
