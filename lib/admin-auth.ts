import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const ADMIN_COOKIE = 'oshi_admin_session';
export const OAUTH_STATE_COOKIE = 'oshi_oauth_state';

export type AdminSession = {
  email: string;
  name: string;
  picture?: string;
  exp: number;
};

export function allowedAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email?: string): boolean {
  if (!email) return false;
  const list = allowedAdminEmails();
  return list.includes(email.trim().toLowerCase());
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && allowedAdminEmails().length > 0);
}

function secretKey(): string {
  return process.env.AUTH_SECRET || process.env.GOOGLE_CLIENT_SECRET || 'oshipump-local-dev-secret-change-me';
}

function sign(data: string): string {
  return crypto.createHmac('sha256', secretKey()).update(data).digest('base64url');
}

export function createSessionToken(session: Omit<AdminSession, 'exp'>, ttlSeconds = 7 * 86_400): string {
  const payload: AdminSession = { ...session, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${encoded}.${sign(encoded)}`;
}

export function verifySessionToken(token?: string): AdminSession | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expected = sign(encoded);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminSession;
    if (!parsed || typeof parsed.email !== 'string' || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!isAdminEmail(parsed.email)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const store = await cookies();
  return verifySessionToken(store.get(ADMIN_COOKIE)?.value);
}
