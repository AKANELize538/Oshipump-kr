import { NextResponse } from 'next/server';
import { ADMIN_COOKIE } from '../../../../lib/admin-auth';

export const runtime = 'nodejs';

export async function POST() {
  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  res.cookies.delete(ADMIN_COOKIE);
  return res;
}
