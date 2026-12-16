import { NextResponse } from 'next/server';
import { allKnownCreators, registerDiscoveredCreators } from '../../../lib/data';
import { discoverAllPlatforms, resolveCreatorFromInput, type DiscoveryReport } from '../../../lib/discovery';
import { boundedText } from '../../../lib/request';

export const runtime = 'nodejs';
export const maxDuration = 20;

const CACHE_TTL = 3 * 60_000;
let cachedReport: { at: number; report: DiscoveryReport } | null = null;
let inflight: Promise<DiscoveryReport> | null = null;

export async function GET(req: Request) {
  const refresh = new URL(req.url).searchParams.get('refresh') === '1';
  const now = Date.now();
  if (!refresh && cachedReport && now - cachedReport.at < CACHE_TTL) {
    return NextResponse.json(
      { ...cachedReport.report, totalKnown: allKnownCreators().length, cached: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!inflight) {
    inflight = discoverAllPlatforms(allKnownCreators())
      .then((report) => {
        registerDiscoveredCreators(report.created);
        cachedReport = { at: Date.now(), report };
        return report;
      })
      .finally(() => {
        inflight = null;
      });
  }

  const report = await inflight;
  return NextResponse.json(
    { ...report, totalKnown: allKnownCreators().length, cached: false },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  if ((req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() !== 'application/json') {
    return NextResponse.json({ error: 'Send JSON.' }, { status: 415 });
  }
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) {
    return NextResponse.json({ error: 'Same-origin requests only.' }, { status: 403 });
  }

  let body: { input?: unknown };
  try {
    body = JSON.parse(await boundedText(req.body, 2048));
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const rawInput = typeof body?.input === 'string' ? body.input.trim() : '';
  if (!rawInput || rawInput.length > 200) {
    return NextResponse.json({ error: '치지직, SOOP, 씨미 또는 유튜브 채널 주소를 입력해 주세요.' }, { status: 400 });
  }

  try {
    const creator = await resolveCreatorFromInput(rawInput, allKnownCreators());
    if (!creator) {
      return NextResponse.json(
        { error: '지원되는 플랫폼(CHZZK · SOOP · 씨미 · YouTube)의 공개 채널을 확인하지 못했어요.' },
        { status: 400 }
      );
    }
    registerDiscoveredCreators([creator]);
    return NextResponse.json({ creator }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json(
      { error: '플랫폼에서 채널 정보를 불러오는 중 오류가 발생했어요.' },
      { status: 502 }
    );
  }
}
