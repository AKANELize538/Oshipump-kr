import { NextResponse } from 'next/server';
import { safeAvatarUrl } from '../../../lib/types';

export const runtime = 'nodejs';
export const maxDuration = 10;

export async function GET(req: Request) {
  const rawUrl = new URL(req.url).searchParams.get('url');
  const safe = safeAvatarUrl(rawUrl);
  if (!safe) {
    return NextResponse.json({ error: 'Invalid avatar URL.' }, { status: 400 });
  }

  try {
    const res = await fetch(safe, {
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
    });
    if (!res.ok || !res.body) {
      return NextResponse.json({ error: 'Avatar unavailable.' }, { status: 502 });
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      return NextResponse.json({ error: 'Invalid image content type.' }, { status: 502 });
    }
    const len = Number(res.headers.get('content-length') || 0);
    if (len > 2_000_000) {
      return NextResponse.json({ error: 'Image too large.' }, { status: 502 });
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength > 2_000_000) {
      return NextResponse.json({ error: 'Image too large.' }, { status: 502 });
    }
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Avatar fetch failed.' }, { status: 502 });
  }
}
