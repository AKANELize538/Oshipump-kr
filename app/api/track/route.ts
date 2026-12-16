import { NextResponse } from 'next/server';
import { recordStockView, recordVisit } from '../../../lib/analytics';
import { boundedText } from '../../../lib/request';

export const runtime = 'nodejs';
export const maxDuration = 10;

export async function POST(req: Request) {
  if ((req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() !== 'application/json') {
    return NextResponse.json({ ok: false }, { status: 415 });
  }
  const reqOrigin = new URL(req.url).origin;
  const origin = req.headers.get('origin');
  if (origin && origin !== reqOrigin) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }

  let body: { type?: unknown; ticker?: unknown; referrer?: unknown };
  try {
    body = JSON.parse(await boundedText(req.body, 1024));
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  if (body?.type === 'visit') {
    await recordVisit({
      referrer: typeof body.referrer === 'string' ? body.referrer.slice(0, 300) : '',
      currentOrigin: reqOrigin,
      userAgent: req.headers.get('user-agent') || '',
    });
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  }

  if (body?.type === 'stock' && typeof body.ticker === 'string') {
    await recordStockView(body.ticker);
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  }

  return NextResponse.json({ ok: false }, { status: 400 });
}
