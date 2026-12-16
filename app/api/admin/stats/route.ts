import { NextResponse } from 'next/server';
import { getAdminSession, isGoogleAuthConfigured } from '../../../../lib/admin-auth';
import { getAdminStats } from '../../../../lib/analytics';

export const runtime = 'nodejs';
export const maxDuration = 10;

export async function GET() {
  if (!isGoogleAuthConfigured()) {
    return NextResponse.json({ error: 'Google OAuth is not configured.' }, { status: 503 });
  }
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const stats = await getAdminStats();
  return NextResponse.json(
    {
      admin: { email: session.email, name: session.name, picture: session.picture },
      stats,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
