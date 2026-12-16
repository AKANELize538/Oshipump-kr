'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleHelp,
  Clapperboard,
  ExternalLink,
  Heart,
  Link2,
  MessageSquare,
  Minus,
  Moon,
  Plus,
  Radar,
  Radio,
  RefreshCw,
  Search,
  Snowflake,
  Sparkles,
  Sun,
  TreePine,
  TrendingUp,
  Wallet as WalletIcon,
  X,
  Zap,
} from 'lucide-react';
import {
  CREATORS,
  CREATOR_KINDS,
  KOREAN_CATALOG,
  PLATFORMS,
  PLATFORM_LABELS,
  TICKER,
  customCreator,
  demoFeed,
  koreanCreator,
  platformUrl,
  safeAvatarUrl,
  tierForBase,
  type Analysis,
  type Creator,
  type CreatorKind,
  type Feed,
  type Platform,
} from '../lib/data';
import {
  cash,
  curve,
  demoAnalysis,
  marketCap,
  newWallet,
  performance,
  price,
  series,
  signed,
  sizeFor,
  tag,
  trade,
  type Fill,
  type Range,
  type Wallet,
} from '../lib/market';
import { AdSlot } from './ad-slot';
import { Chart, Spark } from './chart';
import type { FormEvent } from 'react';

const STORE = 'oshipump-kr-v4';
const PREV_STORE = 'oshipump-kr-v3';
const LEGACY_STORE = 'oshipump-kr-v2';
const THEME_KEY = 'oshipump-theme';
const SEASON_KEY = 'oshipump-season';
const PAGE_SIZE = 15;

function formatAudience(n?: number): string {
  if (!n || n <= 0) return '-';
  if (n >= 10_000) {
    const val = n / 10_000;
    return `${val.toFixed(val >= 100 ? 0 : val >= 10 ? 1 : 2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}만`;
  }
  if (n >= 1_000) {
    return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}천`;
  }
  return n.toLocaleString('ko-KR');
}
const SNOWFLAKES = [
  { left: '4%', delay: '0s', dur: '11s', size: 11, opacity: 0.55 },
  { left: '11%', delay: '-3.2s', dur: '14s', size: 8, opacity: 0.4 },
  { left: '19%', delay: '-6.5s', dur: '12.5s', size: 13, opacity: 0.45 },
  { left: '27%', delay: '-1.8s', dur: '15.5s', size: 9, opacity: 0.35 },
  { left: '35%', delay: '-8.1s', dur: '13s', size: 10, opacity: 0.4 },
  { left: '44%', delay: '-4.4s', dur: '16s', size: 8, opacity: 0.35 },
  { left: '53%', delay: '-2.6s', dur: '12s', size: 12, opacity: 0.45 },
  { left: '62%', delay: '-9.3s', dur: '14.5s', size: 9, opacity: 0.35 },
  { left: '71%', delay: '-5.1s', dur: '11.5s', size: 11, opacity: 0.5 },
  { left: '79%', delay: '-0.9s', dur: '15s', size: 8, opacity: 0.38 },
  { left: '87%', delay: '-7.2s', dur: '13.5s', size: 12, opacity: 0.48 },
  { left: '94%', delay: '-3.8s', dur: '12s', size: 10, opacity: 0.42 },
];
const RANGES: Range[] = ['1H', '24H', '7D', '30D'];
const RANGE_LABELS: Record<Range, string> = { '1H': '1시간', '24H': '1일', '7D': '1주', '30D': '1달' };
const abbreviated = new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumFractionDigits: 2 });

const dayOnly = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' });
const humanTime = (d: string, now: number) => {
  const h = Math.max(0, Math.floor((now - Date.parse(d)) / 3600000));
  return h === 0 ? '방금 전' : h < 24 ? h + '시간 전' : Math.floor(h / 24) + '일 전';
};

function Logo({ christmas = false }: { christmas?: boolean }) {
  return (
    <a className="toss-logo" href="#market" aria-label="OshiPump 증권 홈">
      <span className={'toss-logo-mark' + (christmas ? ' xmas' : '')}>
        {christmas ? <TreePine size={17} strokeWidth={2.4} /> : <TrendingUp size={17} strokeWidth={2.6} />}
      </span>
      <span className="toss-logo-text">
        OshiPump <b>증권</b>
        {christmas && <span className="xmas-logo-tag">WINTER</span>}
      </span>
    </a>
  );
}

function Avatar({ c, size = 'sm' }: { c: Creator; size?: 'sm' | 'md' | 'lg' }) {
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  useEffect(() => {
    setStage(0);
  }, [c.avatar]);

  const src =
    stage === 0 ? c.avatar : stage === 1 && c.avatar ? '/api/avatar?url=' + encodeURIComponent(c.avatar) : null;

  return (
    <span className={'toss-avatar ' + size + (src ? ' has-img' : '')} style={{ '--avatar': c.color } as React.CSSProperties}>
      {src ? (
        <img
          src={src}
          alt={c.name}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setStage((s) => (s === 0 ? 1 : 2))}
        />
      ) : (
        c.ticker.slice(0, 2)
      )}
    </span>
  );
}

function isValidDynamicCreator(raw: unknown): raw is Creator {
  if (!raw || typeof raw !== 'object') return false;
  const c = raw as Creator;
  if (typeof c.id !== 'string' || !c.id || typeof c.ticker !== 'string' || !TICKER.test(c.ticker) || typeof c.name !== 'string' || !c.name.trim()) {
    return false;
  }
  if (!safeAvatarUrl(c.avatar)) return false;
  if (!c.platforms || typeof c.platforms !== 'object') return false;
  const entries = Object.entries(c.platforms);
  return entries.length > 0 && entries.every(([p, pid]) => typeof pid === 'string' && Boolean(platformUrl(p as Platform, pid)));
}

function safeStored(x: unknown): { custom: Creator[]; autoListed: Creator[]; wallet: Wallet } {
  const out = { custom: [] as Creator[], autoListed: [] as Creator[], wallet: newWallet() };
  if (!x || typeof x !== 'object') return out;
  const state = x as { custom?: unknown[]; autoListed?: unknown[]; wallet?: Wallet };

  const staticIds = new Set(KOREAN_CATALOG.map((c) => c.id));
  const usedTickers = new Set(KOREAN_CATALOG.map((c) => c.ticker));

  if (Array.isArray(state.autoListed)) {
    for (const raw of state.autoListed.slice(0, 200)) {
      if (!isValidDynamicCreator(raw) || staticIds.has(raw.id) || usedTickers.has(raw.ticker)) continue;
      staticIds.add(raw.id);
      usedTickers.add(raw.ticker);
      out.autoListed.push({ ...raw, autoListed: true });
    }
  }

  if (Array.isArray(state.custom)) {
    const ids = new Set<string>(),
      tickers = new Set<string>();
    for (const raw of state.custom.slice(0, 12)) {
      if (!raw || typeof raw !== 'object') continue;
      const c = raw as Creator;
      if (
        typeof c.id !== 'string' ||
        !koreanCreator(c.id) ||
        typeof c.ticker !== 'string' ||
        !TICKER.test(c.ticker) ||
        ids.has(c.id) ||
        tickers.has(c.ticker) ||
        KOREAN_CATALOG.some((v) => v.id !== c.id && v.ticker === c.ticker)
      ) {
        continue;
      }
      ids.add(c.id);
      tickers.add(c.ticker);
      out.custom.push(customCreator(c.id, c.ticker));
    }
  }

  const w = state.wallet;
  if (w && Number.isSafeInteger(w.cash) && w.cash >= 0 && w.positions && typeof w.positions === 'object') {
    const allowed = new Set([...KOREAN_CATALOG, ...out.autoListed, ...out.custom].map((c) => c.ticker));
    out.wallet.cash = w.cash;
    for (const [t, p] of Object.entries(w.positions)) {
      if (allowed.has(t) && p && Number.isSafeInteger(p.qty) && p.qty > 0 && Number.isSafeInteger(p.basis) && p.basis > 0) {
        out.wallet.positions[t] = p;
      }
    }
    if (Array.isArray(w.fills)) {
      out.wallet.fills = w.fills
        .slice(0, 25)
        .filter(
          (f) =>
            f &&
            allowed.has(f.ticker) &&
            (f.side === 'buy' || f.side === 'sell') &&
            Number.isSafeInteger(f.price) &&
            f.price > 0 &&
            Number.isSafeInteger(f.qty) &&
            f.qty > 0 &&
            Number.isFinite(f.at)
        );
    }
  }
  return out;
}

export function Dashboard() {
  const [ready, setReady] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [season, setSeason] = useState<'christmas' | 'default'>('christmas');
  const [now, setNow] = useState<number | null>(null);
  const [selected, setSelected] = useState(CREATORS[0].ticker);
  const [custom, setCustom] = useState<Creator[]>([]);
  const [autoListed, setAutoListed] = useState<Creator[]>([]);
  const [feeds, setFeeds] = useState<Record<string, Feed>>({});
  const [wallet, setWallet] = useState<Wallet>(newWallet);

  const [detailTab, setDetailTab] = useState<'feed' | 'signal' | 'portfolio' | 'community'>('feed');
  const [feedFilter, setFeedFilter] = useState<Platform | 'all'>('all');
  const [platformFilter, setPlatformFilter] = useState<Platform | 'all'>('all');
  const [kindFilter, setKindFilter] = useState<CreatorKind | 'auto' | 'all'>('all');
  const [page, setPage] = useState(1);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [scope, setScope] = useState<'All' | 'Debut' | 'Gainers' | 'Losers' | 'Favorites'>('All');
  const [search, setSearch] = useState('');
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [range, setRange] = useState<Range>('24H');
  const [mode, setMode] = useState<'price' | 'cap'>('price');

  const [side, setSide] = useState<Fill['side']>('buy');
  const [qty, setQty] = useState('');
  const [tradeText, setTradeText] = useState('');
  const [tradeError, setTradeError] = useState(false);

  const [dialog, setDialog] = useState<'channel' | null>(null);
  const [dialogTab, setDialogTab] = useState<'catalog' | 'url'>('url');
  const [channel, setChannel] = useState('');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [ticker, setTicker] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [urlBusy, setUrlBusy] = useState(false);
  const [modalError, setModalError] = useState('');

  const [refresh, setRefresh] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [discoveryNote, setDiscoveryNote] = useState('');
  const [activity, setActivity] = useState<'holdings' | 'fills'>('holdings');

  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_KEY);
      if (savedTheme === 'dark' || savedTheme === 'light') {
        setTheme(savedTheme);
        document.documentElement.setAttribute('data-theme', savedTheme);
      }
      const savedSeason = localStorage.getItem(SEASON_KEY);
      if (savedSeason === 'christmas' || savedSeason === 'default') {
        setSeason(savedSeason);
        document.documentElement.setAttribute('data-season', savedSeason);
      } else {
        document.documentElement.setAttribute('data-season', 'christmas');
      }
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const data = JSON.parse(raw);
        const s = safeStored(data);
        setCustom(s.custom);
        setAutoListed(s.autoListed);
        setWallet(s.wallet);
        const validSet = new Set([...KOREAN_CATALOG, ...s.autoListed].map((c) => c.id));
        if (Array.isArray(data.favorites)) {
          setFavorites([...new Set<string>(data.favorites.filter((x: unknown) => typeof x === 'string' && validSet.has(x)))]);
        }
      } else {
        const oldRaw = localStorage.getItem(PREV_STORE) || localStorage.getItem(LEGACY_STORE);
        if (oldRaw) {
          const oldData = JSON.parse(oldRaw);
          const validSet = new Set(KOREAN_CATALOG.map((c) => c.id));
          if (Array.isArray(oldData.favorites)) {
            setFavorites([...new Set<string>(oldData.favorites.filter((x: unknown) => typeof x === 'string' && validSet.has(x)))]);
          }
        }
      }
    } catch {}
    setNow(Date.now());
    setReady(true);
    try {
      if (!sessionStorage.getItem('oshi-visit-tracked')) {
        sessionStorage.setItem('oshi-visit-tracked', '1');
        fetch('/api/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'visit', referrer: document.referrer || '' }),
          keepalive: true,
        }).catch(() => {});
      }
    } catch {}
    const time = setInterval(() => setNow(Date.now()), 60_000);
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearInterval(time);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
  };

  const toggleSeason = () => {
    const next = season === 'christmas' ? 'default' : 'christmas';
    setSeason(next);
    document.documentElement.setAttribute('data-season', next);
    try {
      localStorage.setItem(SEASON_KEY, next);
    } catch {}
  };

  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem(STORE, JSON.stringify({ custom, autoListed, wallet, favorites }));
      } catch {}
    }
  }, [ready, custom, autoListed, wallet, favorites]);

  const creators = useMemo(() => {
    const merged = [...KOREAN_CATALOG];
    const seenIds = new Set(merged.map((c) => c.id));
    const seenTickers = new Set(merged.map((c) => c.ticker));
    for (const a of autoListed) {
      if (seenIds.has(a.id) || seenTickers.has(a.ticker)) continue;
      seenIds.add(a.id);
      seenTickers.add(a.ticker);
      merged.push(a);
    }
    return merged.map((c) => custom.find((v) => v.id === c.id) || c);
  }, [custom, autoListed]);

  const runDiscovery = async (manual = false, signal?: AbortSignal) => {
    if (discovering && manual) return;
    setDiscovering(true);
    if (manual) setDiscoveryNote('CHZZK · SOOP · 씨미 · YouTube 실시간 버튜버 스캔 중…');
    try {
      const res = await fetch('/api/discover' + (manual ? '?refresh=1' : ''), { signal, cache: 'no-store' });
      if (!res.ok) throw new Error('Discovery unavailable');
      const data = (await res.json()) as {
        created?: Creator[];
        platformCounts?: Record<Platform, number>;
      };
      const found = Array.isArray(data.created) ? data.created.filter(isValidDynamicCreator) : [];
      if (found.length > 0) {
        setAutoListed((prev) => {
          const catalogIds = new Set(KOREAN_CATALOG.map((c) => c.id));
          const byId = new Map<string, Creator>();
          for (const item of prev) {
            if (!catalogIds.has(item.id)) byId.set(item.id, item);
          }
          const tickers = new Set([...KOREAN_CATALOG, ...byId.values()].map((c) => c.ticker));
          const additions: Creator[] = [];
          let updated = false;
          for (const item of found) {
            if (catalogIds.has(item.id)) continue;
            const existing = byId.get(item.id);
            if (existing) {
              if (!existing.avatar && item.avatar) {
                byId.set(item.id, { ...existing, avatar: item.avatar });
                updated = true;
              }
              continue;
            }
            if (tickers.has(item.ticker)) continue;
            tickers.add(item.ticker);
            additions.push(item);
          }
          if (!additions.length && !updated) return prev;
          return [...additions, ...byId.values()].slice(0, 200);
        });
        const debuts = found.filter((f) => f.isDebut).length;
        setDiscoveryNote(`신규 ${found.length}개 자동 상장${debuts ? ` (데뷔 ${debuts}명)` : ''}`);
      } else if (manual) {
        const counts = data.platformCounts;
        const summary = counts ? `치지직 ${counts.chzzk} · SOOP ${counts.soop} · 씨미 ${counts.cime} · YT ${counts.youtube}` : '';
        setDiscoveryNote(`최신 상태 (${summary})`);
      }
    } catch {
      if (manual) setDiscoveryNote('실시간 스캔 연결 실패 · 기존 카탈로그 유지 중');
    } finally {
      setDiscovering(false);
    }
  };

  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    void runDiscovery(false, ctrl.signal);
    const timer = setInterval(() => void runDiscovery(false), 300_000);
    return () => {
      ctrl.abort();
      clearInterval(timer);
    };
  }, [ready]);

  const feedFocus = creators.find((c) => c.ticker === selected)?.id || CREATORS[0].id;
  const platformSample = feedFilter === 'all' ? [] : creators.filter((c) => c.platforms?.[feedFilter]).slice(0, 5).map((c) => c.id);
  const ids = [...new Set([feedFocus, ...CREATORS.map((c) => c.id), ...platformSample])].slice(0, 15).join(',');

  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    const load = async () => {
      setSyncing(true);
      try {
        const r = await fetch('/api/sources?ids=' + encodeURIComponent(ids), { signal: ctrl.signal, cache: 'no-store' });
        if (!r.ok) throw Error('Feed request failed');
        const body = await r.json();
        if (!ctrl.signal.aborted && Array.isArray(body.feeds)) {
          setFeeds((prior) => ({
            ...prior,
            ...Object.fromEntries(
              (body.feeds as Feed[]).map((f) => {
                const old = prior[f.id];
                return [f.id, f.status === 'demo' && old && old.status !== 'demo' ? { ...old, status: 'cached' } : f];
              })
            ),
          }));
        }
      } catch {
        if (!ctrl.signal.aborted) {
          setFeeds((prior) => Object.fromEntries(Object.entries(prior).map(([id, f]) => [id, { ...f, status: f.status === 'live' ? 'cached' : f.status }])));
        }
      } finally {
        if (!ctrl.signal.aborted) setSyncing(false);
      }
    };
    void load();
    const timer = setInterval(load, 300_000);
    return () => {
      ctrl.abort();
      clearInterval(timer);
    };
  }, [ready, ids, refresh]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (dialog && !el.open) el.showModal();
    else if (!dialog && el.open) el.close();
  }, [dialog]);

  const time = now ?? 0;
  const quotes = useMemo(
    () =>
      creators.map((c) => {
        const feed = feeds[c.id] || demoFeed(c.id, time),
          a: Analysis = demoAnalysis(c, feed, time);
        return { c, feed, a, p: price(c, a.change) };
      }),
    [creators, feeds, time]
  );

  const current = quotes.find((x) => x.c.ticker === selected) || quotes[0];
  const { c, a, p, feed } = current;
  const deltaCents = p - c.base;
  const prices = Object.fromEntries(quotes.map((q) => [q.c.ticker, q.p]));
  const totals = performance(wallet, prices);
  const leaders = useMemo(() => [...quotes].sort((l, r) => r.a.change - l.a.change), [quotes]);
  const byPopularity = useMemo(() => [...quotes].sort((l, r) => r.c.base - l.c.base || r.p - l.p), [quotes]);
  const debutCoins = useMemo(() => quotes.filter((q) => q.c.isDebut), [quotes]);

  // Simulated Market Indices (Toss Securities PC top index bar)
  const indices = useMemo(() => {
    const avg = (list: typeof quotes) => (list.length ? list.reduce((s, x) => s + x.a.change, 0) / list.length : 0);
    const totalAvg = avg(quotes);
    return [
      { label: '버튜버 종합', value: 1000 * (1 + totalAvg / 100), change: totalAvg, filter: 'all' as const },
      ...PLATFORMS.map((plat) => {
        const sub = quotes.filter((q) => Boolean(q.c.platforms?.[plat]));
        const ch = avg(sub);
        return { label: PLATFORM_LABELS[plat] + ' 지수', value: 1000 * (1 + ch / 100), change: ch, filter: plat };
      }),
    ];
  }, [quotes]);

  const compositeSummary = useMemo(() => {
    const rising = quotes.filter((q) => q.a.change > 0).length;
    const flat = quotes.filter((q) => q.a.change === 0).length;
    const falling = quotes.filter((q) => q.a.change < 0).length;

    const sample = quotes.slice(0, 40);
    const points = 24;
    const curve = Array.from({ length: points }, (_, idx) => {
      if (!sample.length) return 1000;
      let sum = 0;
      for (const q of sample) {
        const s = series(q.c, q.a, '24H', 24);
        const pt = s[Math.min(s.length - 1, Math.round((idx / (points - 1)) * (s.length - 1)))];
        sum += pt ? ((pt - q.c.base) / Math.max(1, q.c.base)) * 100 : q.a.change;
      }
      return 1000 * (1 + sum / sample.length / 100);
    });
    const minVal = Math.min(...curve);
    const maxVal = Math.max(...curve);
    const span = Math.max(0.5, maxVal - minVal);
    const sparkPoints = curve
      .map((v, i) => `${((i / (points - 1)) * 220).toFixed(1)},${(54 - ((v - minVal) / span) * 44).toFixed(1)}`)
      .join(' ');

    const agencyDefs = [
      { label: '스텔라이브', match: (g: string) => g === '스텔라이브' },
      { label: '이세계아이돌', match: (g: string) => g === '이세계아이돌' },
      { label: '프로젝트아이', match: (g: string) => g.startsWith('프로젝트아이') },
      { label: '블루점프·미츄', match: (g: string) => g === '블루점프' || g === '미츄' },
      { label: '개인세', match: (g: string) => g === '개인세' },
    ];
    const agencyIndices = agencyDefs.map((def) => {
      const groupQuotes = quotes.filter((q) => def.match(q.c.group));
      const ch = groupQuotes.length ? groupQuotes.reduce((s, x) => s + x.a.change, 0) / groupQuotes.length : 0;
      return { label: def.label, count: groupQuotes.length, value: 1000 * (1 + ch / 100), change: ch };
    });

    return {
      rising,
      flat,
      falling,
      sparkPoints,
      topGainers: leaders.slice(0, 3),
      agencyIndices,
    };
  }, [quotes, leaders, time]);

  // Global quick search results
  const globalMatches = useMemo(() => {
    const q = globalSearch.trim().replace(/^\$/, '').normalize('NFKC').toLowerCase().replace(/\s/g, '');
    if (!q) return byPopularity.slice(0, 8);
    return byPopularity
      .filter((item) =>
        [item.c.name, item.c.ticker, item.c.group].some((v) => v.normalize('NFKC').toLowerCase().replace(/\s/g, '').includes(q))
      )
      .slice(0, 10);
  }, [globalSearch, byPopularity]);

  const term = search.trim().replace(/^\$/, '').normalize('NFKC').toLowerCase().replace(/\s/g, '');
  const sourceList = scope === 'Gainers' ? leaders : scope === 'Losers' ? [...leaders].reverse() : byPopularity;
  const matches = sourceList.filter(
    (q) =>
      (scope === 'All' ||
        (scope === 'Debut'
          ? Boolean(q.c.isDebut)
          : scope === 'Gainers'
            ? q.a.change > 0
            : scope === 'Losers'
              ? q.a.change < 0
              : favorites.includes(q.c.id))) &&
      (platformFilter === 'all' || Boolean(q.c.platforms?.[platformFilter])) &&
      (kindFilter === 'all' || (kindFilter === 'auto' ? Boolean(q.c.autoListed) : q.c.kind === kindFilter)) &&
      [q.c.name, q.c.ticker, q.c.group].some((v) => v.normalize('NFKC').toLowerCase().replace(/\s/g, '').includes(term))
  );

  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const activePage = Math.min(page, pages);
  const shown = matches.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE);
  const favorite = favorites.includes(c.id);
  const toggleFavorite = () => setFavorites((v) => (v.includes(c.id) ? v.filter((id) => id !== c.id) : [...v, c.id]));

  const orderedKinds = (['team', 'small', 'indie'] as const).map((kind) => ({
    kind,
    count: creators.filter((cr) => cr.kind === kind).length,
  }));

  const data = series(c, a, range);
  const curvePct = curve(a.hype, c.target);
  const platformLinks = PLATFORMS.flatMap((plat) => {
    const addr = c.platforms?.[plat];
    const url = addr && platformUrl(plat, addr);
    return url ? [{ plat, url }] : [];
  });
  const latest =
    feedFilter === 'all'
      ? feed.items.slice(0, 6).map((v) => ({ v, entry: current }))
      : quotes
          .flatMap((entry) => entry.feed.items.filter((v) => v.platform === feedFilter).map((v) => ({ v, entry })))
          .sort((l, r) => Date.parse(r.v.published) - Date.parse(l.v.published))
          .slice(0, 6);
  const platformStates = PLATFORMS.map((plat) => {
    const statuses = quotes.map((q) => q.feed.sources?.[plat]);
    return { plat, connected: statuses.some((x) => x === 'live' || x === 'cached'), fresh: statuses.includes('live') };
  });
  const liveCount = platformStates.filter((x) => x.connected).length;

  const currentHolding = wallet.positions[c.ticker];
  const holdingVal = currentHolding ? currentHolding.qty * p : 0;
  const holdingPnl = currentHolding ? holdingVal - currentHolding.basis : 0;
  const holdingRoi = currentHolding && currentHolding.basis > 0 ? (holdingPnl / currentHolding.basis) * 100 : 0;

  const quantity = Number(qty);
  const maxQty = sizeFor(wallet, c.ticker, p, side, 1);

  const select = (t: string) => {
    setSelected(t);
    setQty('');
    setTradeText('');
    setSearchOpen(false);
    setGlobalSearch('');
    fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'stock', ticker: t }),
      keepalive: true,
    }).catch(() => {});
  };
  const switchSide = (s: Fill['side']) => {
    setSide(s);
    setQty('');
    setTradeText('');
  };
  const stepQty = (delta: number) => {
    const cur = Number.isFinite(quantity) && quantity > 0 ? Math.floor(quantity) : 0;
    const next = Math.max(0, Math.min(maxQty || 999999, cur + delta));
    setQty(next === 0 ? '' : String(next));
    setTradeText('');
  };
  const dismiss = () => {
    setDialog(null);
    setModalError('');
  };
  const open = (d: 'channel') => {
    setModalError('');
    setDialog(d);
  };

  function add(e: FormEvent) {
    e.preventDefault();
    const id = channel.trim(),
      t = ticker.trim().replace(/^\$/, '').toUpperCase();
    if (!koreanCreator(id) || !TICKER.test(t)) return setModalError('확인된 한국 버튜버를 선택하고 2~10자 영문/숫자 티커를 입력해 주세요.');
    if (creators.some((v) => v.id !== id && v.ticker === t)) return setModalError('이미 사용 중인 티커예요.');
    const previous = creators.find((v) => v.id === id);
    if (previous && previous.ticker !== t && (wallet.positions[previous.ticker] || wallet.fills.some((f) => f.ticker === previous.ticker))) {
      return setModalError('거래 내역이 있는 종목은 티커를 변경할 수 없어요.');
    }
    if (previous?.ticker === t) {
      select(t);
      setFavorites((v) => (v.includes(id) ? v : [...v, id]));
      dismiss();
      return;
    }
    if (custom.length >= 12) return setModalError('커스텀 티커는 최대 12개까지 저장할 수 있어요.');
    setCustom((v) => [...v.filter((q) => q.id !== id), customCreator(id, t)]);
    setFavorites((v) => (v.includes(id) ? v : [...v, id]));
    setChannel('');
    setTicker('');
    select(t);
    dismiss();
  }

  async function addByUrl(e: FormEvent) {
    e.preventDefault();
    if (urlBusy) return;
    const raw = urlInput.trim();
    if (!raw) return setModalError('플랫폼 채널 URL 또는 ID를 입력해 주세요.');
    setUrlBusy(true);
    setModalError('');
    try {
      const res = await fetch('/api/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: raw }),
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !isValidDynamicCreator(data.creator)) {
        setModalError(data.error || '채널을 확인하지 못했어요.');
        return;
      }
      const added: Creator = data.creator;
      const existing = creators.find((cr) => cr.id === added.id);
      if (!existing) {
        setAutoListed((prev) => [added, ...prev.filter((x) => x.id !== added.id)].slice(0, 200));
      }
      const targetTicker = existing ? existing.ticker : added.ticker;
      setFavorites((v) => (v.includes(added.id) ? v : [...v, added.id]));
      setUrlInput('');
      select(targetTicker);
      setDiscoveryNote(`$${targetTicker} (${added.name}) 즉시 상장 완료`);
      dismiss();
    } catch {
      setModalError('채널을 조회하는 중 네트워크 오류가 발생했어요.');
    } finally {
      setUrlBusy(false);
    }
  }

  function execute(e: FormEvent) {
    e.preventDefault();
    const r = trade(wallet, c.ticker, p, side, quantity);
    if (r.error) {
      setTradeError(true);
      setTradeText(r.error);
      return;
    }
    setWallet(r.wallet);
    setQty('');
    setTradeError(false);
    setTradeText(`${c.name} ($${c.ticker}) ${quantity}주 ${side === 'buy' ? '구매' : '판매'} 체결 · ${cash(quantity * p)} VP`);
  }

  const catalogChoices = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return creators.slice(0, 80);
    return creators.filter((v) => [v.name, v.ticker, v.group].some((s) => s.toLowerCase().includes(q))).slice(0, 80);
  }, [creators, catalogQuery]);

  const isChristmas = season === 'christmas';

  return (
    <div className="toss-shell">
      {isChristmas && (
        <div className="xmas-snow" aria-hidden="true">
          {SNOWFLAKES.map((f, idx) => (
            <span
              key={idx}
              className="xmas-flake"
              style={
                {
                  left: f.left,
                  animationDelay: f.delay,
                  animationDuration: f.dur,
                  fontSize: f.size + 'px',
                  opacity: f.opacity,
                } as React.CSSProperties
              }
            >
              ❄
            </span>
          ))}
        </div>
      )}
      {/* Toss Securities PC Global Top Bar */}
      <header className="toss-header">
        {isChristmas && <div className="xmas-ribbon" aria-hidden="true" />}
        <div className="toss-header-inner">
          <div className="toss-header-left">
            <Logo christmas={isChristmas} />
            <nav className="toss-nav" aria-label="메인 메뉴">
              <button type="button" className={detailTab === 'feed' ? 'active' : ''} onClick={() => setDetailTab('feed')}>
                홈
              </button>
              <button type="button" className={detailTab === 'signal' ? 'active' : ''} onClick={() => setDetailTab('signal')}>
                팬덤 신호
              </button>
              <button type="button" className={detailTab === 'portfolio' ? 'active' : ''} onClick={() => setDetailTab('portfolio')}>
                내 투자
              </button>
              <button type="button" className={detailTab === 'community' ? 'active' : ''} onClick={() => setDetailTab('community')}>
                커뮤니티
              </button>
            </nav>
          </div>

          <div className="toss-global-search">
            <div className="toss-search-box">
              <Search size={15} />
              <input
                ref={searchInputRef}
                value={globalSearch}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 160)}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="버튜버 이름, $티커, 그룹 검색 (Ctrl+K)"
                aria-label="전체 종목 검색"
              />
              {globalSearch ? (
                <button type="button" className="toss-search-clear" onClick={() => setGlobalSearch('')} aria-label="검색어 지우기">
                  <X size={13} />
                </button>
              ) : (
                <kbd className="toss-kbd">⌘K</kbd>
              )}
            </div>
            {searchOpen && (
              <div className="toss-search-dropdown" role="listbox" aria-label="종목 검색 결과">
                <div className="toss-search-head">
                  <span>{globalSearch ? '검색 결과' : '인기 시총 TOP 버튜버'}</span>
                  <small>총 {creators.length}개 상장</small>
                </div>
                {globalMatches.length ? (
                  globalMatches.map((q) => (
                    <button key={q.c.id} type="button" className="toss-search-item" onMouseDown={() => select(q.c.ticker)}>
                      <Avatar c={q.c} size="sm" />
                      <div className="toss-search-meta">
                        <b>
                          {q.c.name}
                          {q.c.isDebut && <span className="toss-pill-tag debut">데뷔</span>}
                        </b>
                        <small>
                          ${q.c.ticker} · {q.c.group}
                        </small>
                      </div>
                      <div className="toss-search-price">
                        <b>{cash(q.p)} VP</b>
                        <span className={q.a.change >= 0 ? 'rise' : 'fall'}>{signed(q.a.change)}</span>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="toss-search-empty">일치하는 버튜버가 없어요. 우측 ‘종목 상장’에서 URL로 바로 등록해 보세요.</div>
                )}
              </div>
            )}
          </div>

          <div className="toss-header-right">
            <button className="toss-btn ghost" type="button" disabled={discovering} onClick={() => void runDiscovery(true)}>
              <Radar size={15} className={discovering ? 'spin' : ''} />
              <span>{discovering ? '스캔 중' : '데뷔 스캔'}</span>
            </button>
            <button className="toss-btn primary-soft" type="button" onClick={() => open('channel')}>
              <Plus size={15} />
              <span>종목 상장</span>
            </button>
            <button
              className={'toss-icon-btn' + (isChristmas ? ' xmas-active' : '')}
              type="button"
              onClick={toggleSeason}
              aria-pressed={isChristmas}
              aria-label={isChristmas ? '크리스마스 테마 끄기' : '크리스마스 테마 켜기'}
              title={isChristmas ? '크리스마스 테마 켜짐' : '크리스마스 테마 켜기'}
            >
              <Snowflake size={16} />
            </button>
            <button
              className="toss-icon-btn"
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'}
              title={theme === 'light' ? '다크 모드' : '라이트 모드'}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>
        </div>
      </header>

      {/* Toss Securities PC Slim Index & Debut Strip */}
      <section className="toss-index-bar" aria-label="버튜버 플랫폼 지수">
        <div className="toss-index-inner">
          <div className="toss-indices">
            {indices.map((idx) => (
              <button
                key={idx.label}
                type="button"
                className={'toss-index-item' + (platformFilter === idx.filter ? ' active' : '')}
                onClick={() => {
                  setPlatformFilter(platformFilter === idx.filter ? 'all' : idx.filter);
                  setPage(1);
                }}
              >
                <span className="idx-name">{idx.label}</span>
                <strong className="idx-val">{idx.value.toFixed(1)}</strong>
                <span className={'idx-chg ' + (idx.change >= 0 ? 'rise' : 'fall')}>{signed(idx.change)}</span>
              </button>
            ))}
          </div>
          <div className="toss-index-status">
            {isChristmas && (
              <span className="xmas-season-pill">
                <TreePine size={12} /> Merry Oshi-mas 2026
              </span>
            )}
            <span className="toss-live-dot" />
            <span>
              {discoveryNote || `총 ${creators.length}개 상장 · 신규 데뷔 ${debutCoins.length}개`}
            </span>
          </div>
        </div>
      </section>

      {/* Toss Securities PC Composite Index Board (Main Page) */}
      <section className="toss-composite-board" id="market" aria-label="한국 버튜버 종합지수">
        <div className="toss-composite-inner">
          <div className="toss-composite-hero">
            <div className="toss-composite-main">
              <div className="toss-composite-title-row">
                <span className="toss-composite-tag">OSHI-KR 종합지수</span>
                <span className="toss-composite-meta">전체 {quotes.length}개 상장 버튜버 평균 지수</span>
              </div>
              <div className="toss-composite-value-row">
                <strong className="toss-composite-value">
                  {indices[0] ? indices[0].value.toFixed(2) : '1000.00'}
                </strong>
                <span className={'toss-composite-delta ' + ((indices[0]?.change ?? 0) >= 0 ? 'rise' : 'fall')}>
                  {signed(indices[0]?.change ?? 0)}
                </span>
              </div>
              <div className="toss-composite-breadth">
                <span className="rise">상승 {compositeSummary.rising}</span>
                <span>보합 {compositeSummary.flat}</span>
                <span className="fall">하락 {compositeSummary.falling}</span>
              </div>
            </div>
            <svg
              className={'toss-composite-spark ' + ((indices[0]?.change ?? 0) >= 0 ? 'rise' : 'fall')}
              viewBox="0 0 220 60"
              aria-hidden="true"
            >
              <polyline fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" points={compositeSummary.sparkPoints} />
            </svg>
          </div>

          <div className="toss-composite-platforms">
            {indices.slice(1).map((idx) => (
              <button
                key={idx.label}
                type="button"
                className={'toss-plat-index-card' + (platformFilter === idx.filter ? ' active' : '')}
                onClick={() => {
                  setPlatformFilter(platformFilter === idx.filter ? 'all' : idx.filter);
                  setPage(1);
                }}
              >
                <span className="idx-card-name">{idx.label}</span>
                <strong className="idx-card-val">{idx.value.toFixed(2)}</strong>
                <span className={'idx-card-chg ' + (idx.change >= 0 ? 'rise' : 'fall')}>{signed(idx.change)}</span>
              </button>
            ))}
          </div>

          <div className="toss-composite-side">
            <div className="toss-composite-subblock">
              <span className="toss-composite-sublabel">그룹별 지수</span>
              <div className="toss-agency-pills">
                {compositeSummary.agencyIndices.map((ag) => (
                  <div key={ag.label} className="toss-agency-pill">
                    <span>{ag.label}</span>
                    <b className={ag.change >= 0 ? 'rise' : 'fall'}>{signed(ag.change)}</b>
                  </div>
                ))}
              </div>
            </div>
            <div className="toss-composite-subblock">
              <span className="toss-composite-sublabel">오늘의 상승 TOP 3</span>
              <div className="toss-gainer-chips">
                {compositeSummary.topGainers.map((q) => (
                  <button
                    key={q.c.id}
                    type="button"
                    className={'toss-gainer-chip' + (q.c.ticker === c.ticker ? ' active' : '')}
                    onClick={() => select(q.c.ticker)}
                  >
                    <Avatar c={q.c} size="sm" />
                    <span className="chip-name">{q.c.name}</span>
                    <b className={q.a.change >= 0 ? 'rise' : 'fall'}>{signed(q.a.change)}</b>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Toss Securities PC 3-Column WTS Workspace */}
      <main className="toss-workspace">
        {/* Column 1: Main Stock Stage (Header + Chart + Detail Sub-tabs) */}
        <div className="toss-main-col">
          <section className="toss-card toss-stock-card" aria-label="종목 시세 및 차트">
            <div className="toss-stock-top">
              <div className="toss-stock-identity">
                <Avatar c={c} size="lg" />
                <div>
                  <div className="toss-stock-title-row">
                    <h1>{c.name}</h1>
                    <span className="toss-stock-ticker">${c.ticker}</span>
                    <span className="toss-stock-group">{c.group}</span>
                    <span className={'toss-tier-badge tier-' + (c.tier || tierForBase(c.base)).toLowerCase()}>
                      {c.tier || tierForBase(c.base)}티어
                    </span>
                    {c.isDebut && <span className="toss-pill-tag debut">NEW DEBUT</span>}
                    {c.autoListed && !c.isDebut && <span className="toss-pill-tag auto">자동 상장</span>}
                  </div>
                  <div className="toss-stock-links">
                    {platformLinks.map(({ plat, url }) => (
                      <a key={plat} className={'toss-plat-chip ' + plat} href={url} target="_blank" rel="noreferrer">
                        <span className="plat-dot" />
                        {PLATFORM_LABELS[plat]}
                        <ExternalLink size={11} />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
              <div className="toss-stock-actions">
                <button
                  type="button"
                  className={'toss-fav-btn' + (favorite ? ' active' : '')}
                  aria-pressed={favorite}
                  onClick={toggleFavorite}
                >
                  <Heart size={15} fill={favorite ? 'currentColor' : 'none'} />
                  <span>{favorite ? '관심중' : '관심'}</span>
                </button>
              </div>
            </div>

            <div className="toss-price-hero">
              <div className="toss-price-main">
                <div className="toss-price-num">
                  <strong>{cash(p)}</strong>
                  <span>VP</span>
                </div>
                <div className={'toss-price-delta ' + (a.change >= 0 ? 'rise' : 'fall')}>
                  <span>어제보다</span>
                  <b>
                    {deltaCents >= 0 ? '+' : ''}
                    {cash(deltaCents)} VP ({signed(a.change)})
                  </b>
                </div>
              </div>
              <div className="toss-mini-metrics">
                <div>
                  <span>구독·팔로워</span>
                  <b>{formatAudience(c.followers)}</b>
                </div>
                <div>
                  <span>시가총액</span>
                  <b>{abbreviated.format(marketCap(p))} VP</b>
                </div>
                <div>
                  <span>팬덤 하입</span>
                  <b>{a.hype} / 100</b>
                </div>
                <div>
                  <span>목표 달성률</span>
                  <b className="rise">{curvePct}%</b>
                </div>
              </div>
            </div>

            {c.debutSignal && (
              <div className="toss-debut-notice">
                <Sparkles size={14} />
                <span>
                  <b>신규 데뷔 감지:</b> {c.debutSignal}
                </span>
              </div>
            )}

            <div className="toss-chart-toolbar">
              <div className="toss-range-pills" aria-label="차트 구간">
                {RANGES.map((r) => (
                  <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
                    {RANGE_LABELS[r]}
                  </button>
                ))}
              </div>
              <div className="toss-mode-switch" aria-label="차트 지표">
                <button type="button" aria-pressed={mode === 'price'} onClick={() => setMode('price')}>
                  가격
                </button>
                <button type="button" aria-pressed={mode === 'cap'} onClick={() => setMode('cap')}>
                  시가총액
                </button>
              </div>
            </div>

            <Chart data={data} cap={mode === 'cap'} range={range} positive={a.change >= 0} now={now} baseline={c.base} />

            <div className="toss-curve-row">
              <div className="toss-curve-meta">
                <span>
                  <Zap size={14} /> 팬덤 목표 달성률 ({a.hype} / {c.target})
                </span>
                <b>{curvePct === 100 ? '목표 달성 🎉' : `${curvePct}%`}</b>
              </div>
              <div className="toss-progress-track">
                <div className={'toss-progress-fill ' + (a.change >= 0 ? 'rise' : 'fall')} style={{ width: curvePct + '%' }} />
              </div>
            </div>
          </section>

          {/* Toss-style Detail Tabs Panel */}
          <section className="toss-card toss-detail-card" id="vworld">
            <div className="toss-underline-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={detailTab === 'feed'} onClick={() => setDetailTab('feed')}>
                <Radio size={15} /> 활동 피드
              </button>
              <button type="button" role="tab" aria-selected={detailTab === 'signal'} onClick={() => setDetailTab('signal')}>
                <Sparkles size={15} /> 팬덤 신호
              </button>
              <button type="button" role="tab" aria-selected={detailTab === 'portfolio'} onClick={() => setDetailTab('portfolio')}>
                <WalletIcon size={15} /> 내 투자 ({Object.keys(wallet.positions).length})
              </button>
              <button type="button" role="tab" aria-selected={detailTab === 'community'} onClick={() => setDetailTab('community')}>
                <MessageSquare size={15} /> 커뮤니티
              </button>
            </div>

            {detailTab === 'feed' && (
              <div className="toss-tab-body">
                <div className="toss-feed-bar">
                  <div className="toss-pill-group">
                    <button type="button" aria-pressed={feedFilter === 'all'} onClick={() => setFeedFilter('all')}>
                      {c.name}
                    </button>
                    {platformStates.map(({ plat, connected, fresh }) => (
                      <button
                        key={plat}
                        type="button"
                        aria-pressed={feedFilter === plat}
                        onClick={() => setFeedFilter(plat)}
                        title={fresh ? '실시간 공개 데이터' : connected ? '캐시 데이터' : '연결 대기'}
                      >
                        <span className={'plat-dot ' + plat} />
                        {PLATFORM_LABELS[plat]}
                      </button>
                    ))}
                  </div>
                  <div className="toss-feed-right">
                    <span className="toss-muted-xs">{liveCount}/4 플랫폼 연동</span>
                    <button className="toss-btn ghost sm" type="button" disabled={syncing} onClick={() => setRefresh((r) => r + 1)}>
                      <RefreshCw size={13} className={syncing ? 'spin' : ''} />
                      <span>{syncing ? '갱신 중' : '새로고침'}</span>
                    </button>
                  </div>
                </div>

                {latest.length ? (
                  <div className="toss-video-grid">
                    {latest.map(({ v, entry }) => {
                      const s = tag(v.title),
                        plat = v.platform;
                      const status = plat ? entry.feed.sources?.[plat] : 'demo';
                      const labelKo = s === 'Bullish' ? '호재' : s === 'Bearish' ? '주의' : '중립';
                      const card = (
                        <>
                          <div className="toss-thumb" style={{ '--avatar': entry.c.color } as React.CSSProperties}>
                            {v.thumbnail ? (
                              <img
                                src={v.thumbnail}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            ) : null}
                            <Clapperboard size={22} />
                            {v.url && <ExternalLink className="toss-thumb-out" size={14} />}
                          </div>
                          <div className="toss-video-info">
                            <div className="toss-video-badges">
                              {plat && (
                                <span className={'toss-plat-mini ' + plat}>
                                  <span className="plat-dot" />
                                  {PLATFORM_LABELS[plat]}
                                </span>
                              )}
                              <span className={'toss-sig-badge ' + s.toLowerCase()}>{labelKo}</span>
                            </div>
                            <h3>{v.title}</h3>
                            <small>
                              {entry.c.name} ·{' '}
                              <time dateTime={v.published}>
                                {v.dateApproximate ? dayOnly.format(Date.parse(v.published)) : now ? humanTime(v.published, now) : '공개 활동'}
                              </time>
                              {status === 'demo' ? ' · 예시' : status === 'cached' ? ' · 캐시' : ''}
                            </small>
                          </div>
                        </>
                      );
                      return v.url ? (
                        <a key={entry.c.id + v.id} className="toss-video-card" href={v.url} target="_blank" rel="noreferrer">
                          {card}
                        </a>
                      ) : (
                        <article key={entry.c.id + v.id} className="toss-video-card">
                          {card}
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="toss-empty-box">
                    <p>공개 활동 피드를 불러오지 못했어요. 상단 플랫폼 링크에서 원본 채널을 바로 확인할 수 있어요.</p>
                  </div>
                )}
              </div>
            )}

            {detailTab === 'signal' && (
              <div className="toss-tab-body toss-signal-view">
                <div className="toss-signal-hero">
                  <div className="toss-signal-score">
                    <span className="toss-muted-xs">실시간 활동 시그널</span>
                    <div>
                      <strong>{a.hype}</strong>
                      <span> / 100</span>
                    </div>
                  </div>
                  <div className="toss-signal-copy">
                    <p>“{a.comment}”</p>
                    <small>공개 활동 빈도와 제목 키워드를 기반으로 계산한 팬덤 지표예요.</small>
                  </div>
                </div>
              </div>
            )}

            {detailTab === 'portfolio' && (
              <div className="toss-tab-body" id="portfolio">
                <div className="toss-portfolio-grid">
                  <div>
                    <span>총 자산</span>
                    <strong>{cash(totals.equity)} VP</strong>
                  </div>
                  <div>
                    <span>주문 가능 금액</span>
                    <strong>{cash(wallet.cash)} VP</strong>
                  </div>
                  <div>
                    <span>보유 종목 평가금</span>
                    <strong>{cash(totals.invested)} VP</strong>
                  </div>
                  <div>
                    <span>총 수익률</span>
                    <strong className={totals.roi >= 0 ? 'rise' : 'fall'}>{signed(totals.roi)}</strong>
                  </div>
                </div>

                <div className="toss-pill-group" style={{ marginBottom: 12 }}>
                  <button type="button" aria-pressed={activity === 'holdings'} onClick={() => setActivity('holdings')}>
                    보유 종목 ({Object.keys(wallet.positions).length})
                  </button>
                  <button type="button" aria-pressed={activity === 'fills'} onClick={() => setActivity('fills')}>
                    체결 내역 ({wallet.fills.length})
                  </button>
                </div>

                {activity === 'holdings' ? (
                  Object.entries(wallet.positions).length ? (
                    <div className="toss-table-wrap">
                      <table className="toss-table">
                        <thead>
                          <tr>
                            <th>종목</th>
                            <th>보유 수량</th>
                            <th>평균 단가</th>
                            <th>평가 금액</th>
                            <th>수익률</th>
                          </tr>
                        </thead>
                        <tbody>
                          {Object.entries(wallet.positions).map(([t, b]) => {
                            const val = b.qty * (prices[t] ?? Math.round(b.basis / b.qty));
                            const ret = ((val - b.basis) / b.basis) * 100;
                            const found = creators.find((x) => x.ticker === t);
                            return (
                              <tr key={t} onClick={() => select(t)}>
                                <td>
                                  <b>{found ? found.name : '$' + t}</b>
                                  <small className="toss-td-sub">${t}</small>
                                </td>
                                <td>{b.qty}주</td>
                                <td>{cash(b.basis / b.qty)} VP</td>
                                <td>{cash(val)} VP</td>
                                <td className={ret >= 0 ? 'rise' : 'fall'}>
                                  <b>{signed(ret)}</b>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="toss-empty-box">아직 보유한 종목이 없어요. 우측 주문창에서 첫 주문을 해보세요.</div>
                  )
                ) : wallet.fills.length ? (
                  <div className="toss-table-wrap">
                    <table className="toss-table">
                      <thead>
                        <tr>
                          <th>종목</th>
                          <th>구분</th>
                          <th>수량</th>
                          <th>체결가</th>
                          <th>시각</th>
                        </tr>
                      </thead>
                      <tbody>
                        {wallet.fills.map((f, i) => (
                          <tr key={f.at + '-' + i}>
                            <td>
                              <b>${f.ticker}</b>
                            </td>
                            <td className={f.side === 'buy' ? 'rise' : 'fall'}>
                              <b>{f.side === 'buy' ? '구매' : '판매'}</b>
                            </td>
                            <td>{f.qty}주</td>
                            <td>{cash(f.price)} VP</td>
                            <td className="toss-muted-xs">{new Date(f.at).toLocaleTimeString('ko-KR')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="toss-empty-box">아직 체결된 주문 내역이 없어요.</div>
                )}
              </div>
            )}

            {detailTab === 'community' && (
              <div className="toss-tab-body">
                <div className="toss-community-head">
                  <span>{c.name} 종목 커뮤니티</span>
                  <span className="toss-muted-xs">실제 팬덤 피드</span>
                </div>
                <div className="toss-community-empty">
                  <MessageSquare size={22} />
                  <strong>아직 등록된 커뮤니티 글이 없습니다</strong>
                  <p>실제 유저 게시글 연동 전까지 샘플 또는 가상 게시글은 표시되지 않습니다.</p>
                </div>
              </div>
            )}
          </section>

          <AdSlot slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_BANNER} format="horizontal" label="스폰서" />
        </div>

        {/* Column 2: Toss Securities PC Order Ticket */}
        <aside className="toss-order-col" aria-label="주문하기">
          <section className="toss-card toss-order-card">
            <div className="toss-card-head">
              <h2>주문하기</h2>
              <span className="toss-muted-xs">VP 전용</span>
            </div>

            <div className="toss-order-tabs" role="tablist">
              <button
                type="button"
                className={'buy' + (side === 'buy' ? ' active' : '')}
                aria-pressed={side === 'buy'}
                onClick={() => switchSide('buy')}
              >
                구매
              </button>
              <button
                type="button"
                className={'sell' + (side === 'sell' ? ' active' : '')}
                aria-pressed={side === 'sell'}
                onClick={() => switchSide('sell')}
              >
                판매
              </button>
            </div>

            <form onSubmit={execute} className="toss-order-form">
              <div className="toss-order-row">
                <span>주문 유형</span>
                <b>시장가</b>
              </div>
              <div className="toss-order-row">
                <span>현재가</span>
                <b>{cash(p)} VP</b>
              </div>

              <div className="toss-qty-field">
                <label htmlFor="order-qty">수량</label>
                <div className="toss-qty-box">
                  <input
                    id="order-qty"
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    placeholder="수량 입력"
                    value={qty}
                    onChange={(e) => {
                      setQty(e.target.value);
                      setTradeText('');
                    }}
                  />
                  <span className="toss-qty-unit">주</span>
                  <div className="toss-stepper">
                    <button type="button" onClick={() => stepQty(-1)} aria-label="수량 감소">
                      <Minus size={14} />
                    </button>
                    <button type="button" onClick={() => stepQty(1)} aria-label="수량 증가">
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="toss-pct-grid">
                {[0.1, 0.25, 0.5, 1].map((f, i) => (
                  <button
                    type="button"
                    key={f}
                    onClick={() => {
                      const v = sizeFor(wallet, c.ticker, p, side, f);
                      setQty(v > 0 ? String(v) : '');
                      setTradeText('');
                    }}
                  >
                    {['10%', '25%', '50%', '최대'][i]}
                  </button>
                ))}
              </div>

              <div className="toss-order-divider" />

              <div className="toss-order-row">
                <span>{side === 'buy' ? '구매 가능 금액' : '판매 가능 수량'}</span>
                <b>{side === 'buy' ? `${cash(wallet.cash)} VP` : `${currentHolding?.qty || 0}주`}</b>
              </div>
              <div className="toss-order-row total">
                <span>총 주문 금액</span>
                <strong>{cash(Number.isSafeInteger(quantity) && quantity > 0 ? quantity * p : 0)} VP</strong>
              </div>

              <button className={'toss-order-cta ' + side} type="submit" disabled={maxQty < 1}>
                {side === 'buy' ? `${c.ticker} 구매하기` : `${c.ticker} 판매하기`}
              </button>

              {tradeText && (
                <p className={'toss-order-feedback ' + (tradeError ? 'rise' : 'fall')} role="status">
                  {tradeText}
                </p>
              )}
            </form>
          </section>

          {/* Compact Selected Holding Summary */}
          <section className="toss-card toss-my-pos-card">
            <div className="toss-card-head">
              <h3>내 보유 · {c.ticker}</h3>
              <button type="button" className="toss-text-link" onClick={() => setDetailTab('portfolio')}>
                전체 보기
              </button>
            </div>
            {currentHolding ? (
              <div className="toss-pos-stats">
                <div className="toss-order-row">
                  <span>보유 수량</span>
                  <b>{currentHolding.qty}주</b>
                </div>
                <div className="toss-order-row">
                  <span>평가 금액</span>
                  <b>{cash(holdingVal)} VP</b>
                </div>
                <div className="toss-order-row">
                  <span>평가 손익</span>
                  <b className={holdingPnl >= 0 ? 'rise' : 'fall'}>
                    {holdingPnl >= 0 ? '+' : ''}
                    {cash(holdingPnl)} VP ({signed(holdingRoi)})
                  </b>
                </div>
              </div>
            ) : (
              <div className="toss-pos-empty">
                <span>보유 잔고</span>
                <b>{cash(wallet.cash)} VP</b>
                <small>아직 {c.name} 종목을 보유하고 있지 않아요.</small>
              </div>
            )}
          </section>

          {/* Compact New Debut Radar Card */}
          {debutCoins.length > 0 && (
            <section className="toss-card toss-debut-card">
              <div className="toss-card-head">
                <h3>
                  <Sparkles size={14} className="rise" /> 신규 데뷔 자동 상장
                </h3>
                <button
                  type="button"
                  className="toss-text-link"
                  onClick={() => {
                    setScope('Debut');
                    setPage(1);
                  }}
                >
                  {debutCoins.length}명
                </button>
              </div>
              <div className="toss-debut-list">
                {debutCoins.slice(0, 4).map((q) => (
                  <button key={q.c.id} type="button" className="toss-debut-row" onClick={() => select(q.c.ticker)}>
                    <Avatar c={q.c} size="sm" />
                    <div className="toss-debut-info">
                      <b>{q.c.name}</b>
                      <small>{q.c.debutSignal || `$${q.c.ticker}`}</small>
                    </div>
                    <span className={q.a.change >= 0 ? 'rise' : 'fall'}>{signed(q.a.change)}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <AdSlot slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_SIDEBAR} format="card" label="스폰서" />
        </aside>

        {/* Column 3: Toss Securities PC Far-Right Live Ranking & Watchlist Rail */}
        <aside className="toss-rail-col" aria-label="실시간 종목 목록">
          <section className="toss-card toss-rail-card">
            <div className="toss-rail-tabs" aria-label="랭킹 필터">
              {(['All', 'Debut', 'Gainers', 'Losers', 'Favorites'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={scope === s}
                  onClick={() => {
                    setScope(s);
                    setPage(1);
                  }}
                >
                  {{ All: '인기', Debut: '데뷔', Gainers: '상승', Losers: '하락', Favorites: '관심' }[s]}
                </button>
              ))}
            </div>

            <div className="toss-rail-controls">
              <div className="toss-rail-search">
                <Search size={14} />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="종목·그룹 필터"
                  aria-label="우측 목록 필터"
                />
              </div>
              <div className="toss-rail-filters">
                <select
                  aria-label="소속 구분"
                  value={kindFilter}
                  onChange={(e) => {
                    setKindFilter(e.target.value as CreatorKind | 'auto' | 'all');
                    setPage(1);
                  }}
                >
                  <option value="all">전체 ({creators.length})</option>
                  <option value="auto">자동 상장 ({creators.filter((cr) => cr.autoListed).length})</option>
                  {orderedKinds.map(({ kind, count }) => (
                    <option key={kind} value={kind}>
                      {CREATOR_KINDS[kind]} ({count})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="플랫폼 구분"
                  value={platformFilter}
                  onChange={(e) => {
                    setPlatformFilter(e.target.value as Platform | 'all');
                    setPage(1);
                  }}
                >
                  <option value="all">전체 플랫폼</option>
                  {PLATFORMS.map((plat) => (
                    <option key={plat} value={plat}>
                      {PLATFORM_LABELS[plat]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="toss-rail-list">
              {shown.map((q, idx) => {
                const rank = (activePage - 1) * PAGE_SIZE + idx + 1;
                return (
                  <button
                    key={q.c.ticker}
                    type="button"
                    className="toss-stock-row"
                    aria-pressed={q.c.ticker === c.ticker}
                    onClick={() => select(q.c.ticker)}
                  >
                    <span className={'toss-rank' + (rank <= 3 ? ' top' : '')}>{rank}</span>
                    <Avatar c={q.c} size="sm" />
                    <div className="toss-row-name">
                      <b>
                        <span className="toss-name-text">{q.c.name}</span>
                        {q.c.isDebut ? <span className="toss-pill-tag debut">데뷔</span> : null}
                      </b>
                      <small>
                        ${q.c.ticker} · {q.c.group}
                      </small>
                    </div>
                    <Spark data={series(q.c, q.a, '24H', 18)} positive={q.a.change >= 0} />
                    <div className="toss-row-price">
                      <b>{cash(q.p)}</b>
                      <span className={q.a.change >= 0 ? 'rise' : 'fall'}>{signed(q.a.change)}</span>
                    </div>
                  </button>
                );
              })}
              {!matches.length && <div className="toss-empty-box">조건에 맞는 버튜버 종목이 없어요.</div>}
            </div>

            <div className="toss-rail-footer">
              <span>{matches.length}개 종목</span>
              <div className="toss-pager">
                <button type="button" disabled={activePage === 1} onClick={() => setPage(activePage - 1)} aria-label="이전 페이지">
                  ‹
                </button>
                <b>
                  {activePage} / {pages}
                </b>
                <button type="button" disabled={activePage === pages} onClick={() => setPage(activePage + 1)} aria-label="다음 페이지">
                  ›
                </button>
              </div>
            </div>
          </section>
        </aside>
      </main>

      <footer className="toss-footer">
        <div className="toss-footer-inner">
          <div className="toss-footer-left">
            <Logo christmas={isChristmas} />
            <p>
              독립 팬 프로젝트 · 크리에이터 및 방송 플랫폼과 공식 제휴하지 않습니다.
            </p>
          </div>
          <div className="toss-footer-right">
            <small className="toss-footer-sim-note">이 투자는 모의투자입니다.</small>
            <a className="toss-admin-link" href="/admin">
              관리자
            </a>
          </div>
        </div>
      </footer>

      {/* Modal Dialog */}
      <dialog ref={dialogRef} className="toss-dialog" onClose={dismiss} onCancel={dismiss} aria-labelledby="dialog-title">
        <div className="toss-dialog-head">
          <h2 id="dialog-title">버튜버 종목 상장 · 추가</h2>
          <button className="toss-icon-btn" type="button" onClick={dismiss} aria-label="닫기">
            <X size={18} />
          </button>
        </div>
        <p className="toss-dialog-desc">치지직 · SOOP · 씨미 · 유튜브 채널 주소를 입력하면 실제 공개 채널을 확인해 즉시 밈 코인으로 상장해요.</p>
        <div className="toss-dialog-tabs">
          <button
            type="button"
            aria-pressed={dialogTab === 'url'}
            onClick={() => {
              setDialogTab('url');
              setModalError('');
            }}
          >
            <Link2 size={14} /> URL로 즉시 상장
          </button>
          <button
            type="button"
            aria-pressed={dialogTab === 'catalog'}
            onClick={() => {
              setDialogTab('catalog');
              setModalError('');
            }}
          >
            카탈로그 커스텀 ({creators.length})
          </button>
        </div>
        {dialogTab === 'url' ? (
          <form onSubmit={addByUrl} className="toss-dialog-form">
            <label>
              플랫폼 채널 주소 또는 ID
              <input
                autoFocus
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://chzzk.naver.com/... · ci.me/@... · youtube.com/@..."
                maxLength={200}
                required
              />
            </label>
            <div className="toss-dialog-info">
              <CircleHelp size={16} /> 공개 채널을 확인한 뒤 자동으로 티커를 생성해 거래소에 상장합니다.
            </div>
            {modalError && (
              <p className="toss-dialog-error" role="alert">
                {modalError}
              </p>
            )}
            <button className="toss-order-cta buy" disabled={urlBusy}>
              {urlBusy ? '채널 확인 중…' : '확인 후 즉시 상장하기'}
            </button>
          </form>
        ) : (
          <form onSubmit={add} className="toss-dialog-form">
            <label>
              목록 필터
              <input value={catalogQuery} onChange={(e) => setCatalogQuery(e.target.value)} placeholder="이름·그룹 필터 (예: 스텔라이브, 개인세)" />
            </label>
            <label>
              크리에이터 선택
              <select
                value={channel}
                onChange={(e) => {
                  setChannel(e.target.value);
                  const choice = creators.find((v) => v.id === e.target.value);
                  if (choice) setTicker(choice.ticker);
                }}
                required
              >
                <option value="">크리에이터 선택 ({catalogChoices.length}개 표시)</option>
                {catalogChoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} · {v.group} (${v.ticker})
                  </option>
                ))}
              </select>
            </label>
            <label>
              티커
              <input value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} placeholder="OSHI" maxLength={11} required />
            </label>
            {modalError && (
              <p className="toss-dialog-error" role="alert">
                {modalError}
              </p>
            )}
            <button className="toss-order-cta buy">관심 종목 추가</button>
          </form>
        )}
      </dialog>
    </div>
  );
}
