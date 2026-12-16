import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { OAUTH_STATE_COOKIE, isGoogleAuthConfigured } from '../../../../../lib/admin-auth';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!isGoogleAuthConfigured()) {
    return NextResponse.redirect(new URL('/admin?error=not_configured', url.origin));
  }

  const state = crypto.randomBytes(24).toString('base64url');
  const redirectUri = `${url.origin}/api/auth/google/callback`;

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID!);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('prompt', 'select_account');
  authUrl.searchParams.set('state', state);

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  });
  return res;
}
