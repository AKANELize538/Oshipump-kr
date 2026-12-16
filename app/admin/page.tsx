'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Globe,
  LogOut,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';

type AdminUser = {
  email: string;
  name: string;
  picture?: string;
};

type AdminStats = {
  storageMode: 'upstash' | 'memory';
  totalVisits: number;
  todayVisits: number;
  todayDate: string;
  daily7d: Array<{ date: string; visits: number }>;
  devices: { pc: number; mobile: number };
  topStocks: Array<{
    ticker: string;
    name: string;
    group: string;
    avatar?: string;
    views: number;
  }>;
  referrers: Array<{ source: string; count: number }>;
};

type LoadState =
  | { status: 'loading' }
  | { status: 'unauthenticated'; errorCode: string | null }
  | { status: 'unconfigured'; message: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; admin: AdminUser; stats: AdminStats };

const ERROR_MESSAGES: Record<string, string> = {
  forbidden: '허용된 관리자 이메일(ADMIN_EMAILS)에 등록되지 않은 Google 계정입니다.',
  oauth_cancelled: 'Google 로그인이 취소되었습니다.',
  invalid_state: '보안 검증(state)에 실패했습니다. 다시 로그인해 주세요.',
  token_exchange_failed: 'Google 인증 토큰 교환에 실패했습니다. Client ID/Secret 및 리디렉션 URI를 확인해 주세요.',
  userinfo_failed: 'Google 사용자 정보를 불러오지 못했습니다.',
  unverified_email: '이메일 인증이 완료되지 않은 Google 계정입니다.',
  oauth_not_configured: 'Google OAuth 환경 변수가 설정되지 않았습니다.',
  missing_code: 'Google 인증 코드가 전달되지 않았습니다.',
  unexpected_error: '로그인 처리 중 오류가 발생했습니다.',
};

function shortDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

export default function AdminPage() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('oshi-theme');
      if (savedTheme === 'dark' || savedTheme === 'light') {
        document.documentElement.setAttribute('data-theme', savedTheme);
      }
      const savedSeason = localStorage.getItem('oshi-season');
      if (savedSeason === 'christmas' || savedSeason === 'default') {
        document.documentElement.setAttribute('data-season', savedSeason);
      } else {
        document.documentElement.setAttribute('data-season', 'christmas');
      }
    } catch {}
  }, []);

  const loadStats = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const params = new URLSearchParams(window.location.search);
      const errorCode = params.get('error');
      const res = await fetch('/api/admin/stats', { cache: 'no-store' });
      if (res.status === 401) {
        setState({ status: 'unauthenticated', errorCode });
        return;
      }
      if (res.status === 503) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setState({
          status: 'unconfigured',
          message: data.error || 'Google OAuth가 아직 설정되지 않았습니다.',
        });
        return;
      }
      if (!res.ok) {
        setState({ status: 'error', message: `통계를 불러오지 못했습니다 (HTTP ${res.status})` });
        return;
      }
      const data = (await res.json()) as { admin: AdminUser; stats: AdminStats };
      setState({ status: 'ready', admin: data.admin, stats: data.stats });
    } catch {
      setState({ status: 'error', message: '네트워크 오류로 통계를 불러오지 못했습니다.' });
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadStats(false);
  }, [loadStats]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    window.history.replaceState(null, '', '/admin');
    setState({ status: 'unauthenticated', errorCode: null });
  };

  if (state.status === 'loading') {
    return (
      <main className="admin-shell">
        <div className="admin-center-card">
          <div className="admin-badge">OshiPump Admin</div>
          <h1>관리자 통계를 불러오는 중...</h1>
          <p className="admin-muted">잠시만 기다려 주세요.</p>
        </div>
      </main>
    );
  }

  if (state.status === 'unconfigured') {
    return (
      <main className="admin-shell">
        <div className="admin-center-card admin-setup-card">
          <div className="admin-topbar-mini">
            <Link href="/" className="admin-back-link">
              <ArrowLeft size={15} />
              거래소로 돌아가기
            </Link>
            <span className="admin-badge admin-badge-warn">설정 필요</span>
          </div>
          <h1>Google OAuth 관리자 인증 설정이 필요합니다</h1>
          <p className="admin-muted">
            Vercel 또는 로컬 <code>.env.local</code>에 아래 환경 변수를 설정하면 관리자 계정으로 로그인하여 방문자 통계를 확인할 수 있습니다.
          </p>
          <ul className="admin-env-list">
            <li><code>GOOGLE_CLIENT_ID</code> — Google Cloud Console OAuth 클라이언트 ID</li>
            <li><code>GOOGLE_CLIENT_SECRET</code> — Google Cloud Console OAuth 시크릿</li>
            <li><code>ADMIN_EMAILS</code> — 허용할 관리자 Gmail (예: <code>myname@gmail.com</code>)</li>
            <li><code>AUTH_SECRET</code> — 세션 서명용 랜덤 문자열 (32자 이상 권장)</li>
            <li><code>UPSTASH_REDIS_REST_URL</code> &amp; <code>UPSTASH_REDIS_REST_TOKEN</code> — 영구 통계 저장용 Upstash Redis (선택 시 Vercel에서도 누적 유지)</li>
          </ul>
          <p className="admin-muted">
            현재 상태: <code>{state.message}</code>
          </p>
        </div>
      </main>
    );
  }

  if (state.status === 'unauthenticated') {
    const errMsg = state.errorCode
      ? ERROR_MESSAGES[state.errorCode] || `로그인 오류 (${state.errorCode})`
      : null;

    return (
      <main className="admin-shell">
        <div className="admin-center-card">
          <div className="admin-topbar-mini">
            <Link href="/" className="admin-back-link">
              <ArrowLeft size={15} />
              거래소로 돌아가기
            </Link>
            <span className="admin-badge">
              <ShieldCheck size={13} />
              관리자 전용
            </span>
          </div>
          <h1>OshiPump 관리자 로그인</h1>
          <p className="admin-muted">
            허용된 관리자 Google 계정으로 로그인하면 총 방문수, 일일 방문 추이, 인기 버튜버 종목, 유입 경로 및 기기 비율을 확인할 수 있습니다.
          </p>
          {errMsg ? <div className="admin-alert">{errMsg}</div> : null}
          <a href="/api/auth/google/login" className="admin-google-btn">
            Google 계정으로 로그인
          </a>
        </div>
      </main>
    );
  }

  if (state.status === 'error') {
    return (
      <main className="admin-shell">
        <div className="admin-center-card">
          <div className="admin-topbar-mini">
            <Link href="/" className="admin-back-link">
              <ArrowLeft size={15} />
              거래소로 돌아가기
            </Link>
          </div>
          <h1>오류가 발생했습니다</h1>
          <div className="admin-alert">{state.message}</div>
          <button type="button" className="admin-btn-primary" onClick={() => void loadStats(true)}>
            다시 시도
          </button>
        </div>
      </main>
    );
  }

  const { admin, stats } = state;
  const totalDevice = stats.devices.pc + stats.devices.mobile;
  const pcPct = totalDevice > 0 ? Math.round((stats.devices.pc / totalDevice) * 100) : 0;
  const mobilePct = totalDevice > 0 ? 100 - pcPct : 0;
  const maxDaily = Math.max(1, ...stats.daily7d.map((d) => d.visits));
  const maxStockViews = Math.max(1, ...stats.topStocks.map((s) => s.views));
  const maxRefCount = Math.max(1, ...stats.referrers.map((r) => r.count));

  return (
    <main className="admin-shell">
      <div className="admin-container">
        <header className="admin-header">
          <div className="admin-header-left">
            <Link href="/" className="admin-back-link">
              <ArrowLeft size={15} />
              거래소로 돌아가기
            </Link>
            <div className="admin-title-row">
              <h1>OshiPump 관리자 통계</h1>
              <span
                className={`admin-badge ${
                  stats.storageMode === 'upstash' ? 'admin-badge-ok' : 'admin-badge-warn'
                }`}
              >
                {stats.storageMode === 'upstash' ? 'Upstash Redis 연결됨' : '로컬 메모리 모드'}
              </span>
            </div>
          </div>

          <div className="admin-header-right">
            <div className="admin-user-pill">
              {admin.picture ? (
                <img src={admin.picture} alt={admin.name} className="admin-user-avatar" />
              ) : null}
              <div>
                <div className="admin-user-name">{admin.name}</div>
                <div className="admin-user-email">{admin.email}</div>
              </div>
            </div>
            <button
              type="button"
              className="admin-icon-btn"
              onClick={() => void loadStats(true)}
              disabled={refreshing}
              title="새로고침"
            >
              <RefreshCw size={15} className={refreshing ? 'admin-spin' : ''} />
              새로고침
            </button>
            <button type="button" className="admin-icon-btn" onClick={() => void handleLogout()}>
              <LogOut size={15} />
              로그아웃
            </button>
          </div>
        </header>

        {stats.storageMode === 'memory' ? (
          <div className="admin-notice">
            현재 <code>UPSTASH_REDIS_REST_URL</code>이 설정되지 않아 임시 메모리 저장소를 사용 중입니다. Vercel 배포 환경에서 방문 데이터를 영구 누적하려면 Upstash Redis 환경 변수를 연결해 주세요.
          </div>
        ) : null}

        <section className="admin-kpi-grid">
          <article className="admin-card">
            <div className="admin-kpi-head">
              <span>총 방문수</span>
              <Users size={16} />
            </div>
            <div className="admin-kpi-value">{stats.totalVisits.toLocaleString('ko-KR')}</div>
            <div className="admin-kpi-sub">누적 세션 방문</div>
          </article>

          <article className="admin-card">
            <div className="admin-kpi-head">
              <span>오늘 방문수</span>
              <Sparkles size={16} />
            </div>
            <div className="admin-kpi-value">{stats.todayVisits.toLocaleString('ko-KR')}</div>
            <div className="admin-kpi-sub">KST 기준 ({stats.todayDate})</div>
          </article>

          <article className="admin-card">
            <div className="admin-kpi-head">
              <span>PC 비율</span>
              <Monitor size={16} />
            </div>
            <div className="admin-kpi-value">{pcPct}%</div>
            <div className="admin-kpi-sub">{stats.devices.pc.toLocaleString('ko-KR')}회 접속</div>
          </article>

          <article className="admin-card">
            <div className="admin-kpi-head">
              <span>모바일 비율</span>
              <Smartphone size={16} />
            </div>
            <div className="admin-kpi-value">{mobilePct}%</div>
            <div className="admin-kpi-sub">{stats.devices.mobile.toLocaleString('ko-KR')}회 접속</div>
          </article>
        </section>

        <section className="admin-card admin-chart-card">
          <div className="admin-section-head">
            <div>
              <h2>최근 7일 방문 추이</h2>
              <p className="admin-muted">한국 표준시(KST) 일자별 세션 방문수</p>
            </div>
            <BarChart3 size={18} className="admin-muted-icon" />
          </div>
          <div className="admin-bar-chart">
            {stats.daily7d.map((day) => {
              const heightPct = Math.max(6, Math.round((day.visits / maxDaily) * 100));
              return (
                <div key={day.date} className="admin-bar-col">
                  <span className="admin-bar-num">{day.visits.toLocaleString('ko-KR')}</span>
                  <div className="admin-bar-track">
                    <div
                      className="admin-bar-fill"
                      style={{ height: `${day.visits === 0 ? 4 : heightPct}%` }}
                    />
                  </div>
                  <span className="admin-bar-label">{shortDate(day.date)}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="admin-two-col">
          <article className="admin-card">
            <div className="admin-section-head">
              <div>
                <h2>가장 많이 조회된 버튜버 종목 TOP 10</h2>
                <p className="admin-muted">종목 클릭 및 차트 선택 기준</p>
              </div>
            </div>
            {stats.topStocks.length === 0 ? (
              <p className="admin-empty">아직 집계된 종목 조회 기록이 없습니다.</p>
            ) : (
              <div className="admin-rank-list">
                {stats.topStocks.map((stock, idx) => (
                  <div key={stock.ticker} className="admin-rank-row">
                    <span className={`admin-rank-num ${idx < 3 ? 'is-top' : ''}`}>{idx + 1}</span>
                    {stock.avatar ? (
                      <img src={stock.avatar} alt={stock.name} className="admin-stock-avatar" />
                    ) : (
                      <div className="admin-stock-fallback">{stock.ticker.slice(0, 2)}</div>
                    )}
                    <div className="admin-rank-meta">
                      <div className="admin-rank-title">
                        <strong>{stock.name}</strong>
                        <span>{stock.ticker}</span>
                      </div>
                      <div className="admin-progress-track">
                        <div
                          className="admin-progress-fill"
                          style={{ width: `${Math.round((stock.views / maxStockViews) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <span className="admin-rank-count">{stock.views.toLocaleString('ko-KR')}</span>
                  </div>
                ))}
              </div>
            )}
          </article>

          <article className="admin-card">
            <div className="admin-section-head">
              <div>
                <h2>유입 경로 &amp; 기기 분포</h2>
                <p className="admin-muted">방문자 Referrer 및 접속 기기 비율</p>
              </div>
              <Globe size={17} className="admin-muted-icon" />
            </div>

            <div className="admin-device-split">
              <div className="admin-device-labels">
                <span>PC {pcPct}%</span>
                <span>모바일 {mobilePct}%</span>
              </div>
              <div className="admin-split-track">
                <div className="admin-split-pc" style={{ width: `${pcPct}%` }} />
                <div className="admin-split-mobile" style={{ width: `${mobilePct}%` }} />
              </div>
            </div>

            {stats.referrers.length === 0 ? (
              <p className="admin-empty">아직 집계된 유입 경로 기록이 없습니다.</p>
            ) : (
              <div className="admin-ref-list">
                {stats.referrers.map((ref) => (
                  <div key={ref.source} className="admin-ref-row">
                    <div className="admin-ref-head">
                      <span>{ref.source}</span>
                      <strong>{ref.count.toLocaleString('ko-KR')}</strong>
                    </div>
                    <div className="admin-progress-track">
                      <div
                        className="admin-progress-fill is-secondary"
                        style={{ width: `${Math.round((ref.count / maxRefCount) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>
      </div>
    </main>
  );
}
