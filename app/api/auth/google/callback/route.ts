import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE,
  OAUTH_STATE_COOKIE,
  createSessionToken,
  isAdminEmail,
  isGoogleAuthConfigured,
} from '../../../../../lib/admin-auth';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const adminUrl = new URL('/admin', url.origin);

  if (!isGoogleAuthConfigured()) {
    adminUrl.searchParams.set('error', 'not_configured');
    return NextResponse.redirect(adminUrl);
  }

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const err = url.searchParams.get('error');

  if (err || !code || !state) {
    adminUrl.searchParams.set('error', 'oauth_cancelled');
    return NextResponse.redirect(adminUrl);
  }

  const cookieStore = await cookies();
  const savedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  if (!savedState || savedState !== state) {
    adminUrl.searchParams.set('error', 'invalid_state');
    return NextResponse.redirect(adminUrl);
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(7000),
    });

    if (!tokenRes.ok) {
      adminUrl.searchParams.set('error', 'token_failed');
      return NextResponse.redirect(adminUrl);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      adminUrl.searchParams.set('error', 'token_failed');
      return NextResponse.redirect(adminUrl);
    }

    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(7000),
    });

    if (!userRes.ok) {
      adminUrl.searchParams.set('error', 'userinfo_failed');
      return NextResponse.redirect(adminUrl);
    }

    const user = (await userRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!user.email || user.email_verified !== true || !isAdminEmail(user.email)) {
      adminUrl.searchParams.set('error', 'forbidden');
      const denied = NextResponse.redirect(adminUrl);
      denied.cookies.delete(OAUTH_STATE_COOKIE);
      return denied;
    }

    const sessionToken = createSessionToken({
      email: user.email,
      name: user.name || user.email,
      picture: user.picture,
    });

    const res = NextResponse.redirect(adminUrl);
    res.cookies.delete(OAUTH_STATE_COOKIE);
    res.cookies.set(ADMIN_COOKIE, sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 7 * 86_400,
    });
    return res;
  } catch {
    adminUrl.searchParams.set('error', 'oauth_error');
    return NextResponse.redirect(adminUrl);
  }
}
