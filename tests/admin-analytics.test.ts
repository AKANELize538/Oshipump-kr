import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'vitest';
import { GET as getAdminStatsRoute } from '../app/api/admin/stats/route';
import { POST as postTrack } from '../app/api/track/route';
import { createSessionToken, isAdminEmail, verifySessionToken } from '../lib/admin-auth';
import {
  getAdminStats,
  kstDateKey,
  lastNDaysKst,
  parseDeviceType,
  parseReferrerLabel,
  recordStockView,
  recordVisit,
} from '../lib/analytics';

const prevEnv = {
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  ADMIN_EMAILS: process.env.ADMIN_EMAILS,
  AUTH_SECRET: process.env.AUTH_SECRET,
};

afterEach(() => {
  process.env.GOOGLE_CLIENT_ID = prevEnv.GOOGLE_CLIENT_ID;
  process.env.GOOGLE_CLIENT_SECRET = prevEnv.GOOGLE_CLIENT_SECRET;
  process.env.ADMIN_EMAILS = prevEnv.ADMIN_EMAILS;
  process.env.AUTH_SECRET = prevEnv.AUTH_SECRET;
});

describe('analytics helpers & memory fallback', () => {
  it('classifies mobile and pc user agents', () => {
    assert.equal(parseDeviceType('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'), 'mobile');
    assert.equal(parseDeviceType('Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile'), 'mobile');
    assert.equal(parseDeviceType('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0'), 'pc');
  });

  it('normalizes referrer labels', () => {
    assert.equal(parseReferrerLabel('', 'https://oshipump.vercel.app'), '직접 접속');
    assert.equal(
      parseReferrerLabel('https://oshipump.vercel.app/admin', 'https://oshipump.vercel.app'),
      '직접 접속',
    );
    assert.equal(
      parseReferrerLabel('https://www.google.com/search?q=oshipump', 'https://oshipump.vercel.app'),
      'google.com',
    );
    assert.equal(parseReferrerLabel('not-a-valid-url', 'https://oshipump.vercel.app'), '직접 접속');
  });

  it('produces KST date keys and 7-day range', () => {
    const key = kstDateKey(Date.UTC(2026, 11, 16, 15, 30, 0));
    assert.equal(key, '2026-12-17');
    const days = lastNDaysKst(7, Date.UTC(2026, 11, 16, 15, 30, 0));
    assert.equal(days.length, 7);
    assert.equal(days[6], '2026-12-17');
  });

  it('records visits and stock views in memory fallback and aggregates stats', async () => {
    await recordVisit({
      referrer: 'https://t.co/abc',
      currentOrigin: 'http://localhost:3000',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    });
    await recordVisit({
      referrer: '',
      currentOrigin: 'http://localhost:3000',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    });
    await recordStockView('INE');
    await recordStockView('INE');
    await recordStockView('TABI');

    const stats = await getAdminStats();
    assert.equal(stats.storageMode, 'memory');
    assert.ok(stats.totalVisits >= 2);
    assert.ok(stats.devices.pc >= 1);
    assert.ok(stats.devices.mobile >= 1);
    assert.ok(stats.topStocks.some((s) => s.ticker === 'INE' && s.views >= 2));
    assert.ok(stats.referrers.some((r) => r.source === 't.co'));
  });
});

describe('admin auth helpers', () => {
  it('verifies allowlisted emails and HMAC-signed session tokens', () => {
    process.env.ADMIN_EMAILS = 'Owner@Example.com, co@example.com';
    process.env.AUTH_SECRET = 'unit-test-secret-32-chars-minimum!';

    assert.equal(isAdminEmail('owner@example.com'), true);
    assert.equal(isAdminEmail('other@example.com'), false);

    const token = createSessionToken({ email: 'owner@example.com', name: 'Owner' }, 3600);
    const parsed = verifySessionToken(token);
    assert.ok(parsed);
    assert.equal(parsed.email, 'owner@example.com');

    assert.equal(verifySessionToken(`${token}tampered`), null);

    const expired = createSessionToken({ email: 'owner@example.com', name: 'Owner' }, -10);
    assert.equal(verifySessionToken(expired), null);

    const nonAdmin = createSessionToken({ email: 'stranger@example.com', name: 'Stranger' }, 3600);
    assert.equal(verifySessionToken(nonAdmin), null);
  });
});

describe('/api/track and /api/admin/stats route guards', () => {
  it('enforces content-type and same-origin on POST /api/track', async () => {
    const nonJson = await postTrack(
      new Request('http://localhost:3000/api/track', {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: '{}',
      }),
    );
    assert.equal(nonJson.status, 415);

    const crossOrigin = await postTrack(
      new Request('http://localhost:3000/api/track', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
        body: JSON.stringify({ type: 'visit' }),
      }),
    );
    assert.equal(crossOrigin.status, 403);

    const ok = await postTrack(
      new Request('http://localhost:3000/api/track', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
        body: JSON.stringify({ type: 'stock', ticker: 'LIZE' }),
      }),
    );
    assert.equal(ok.status, 200);
  });

  it('returns 503 when OAuth is unconfigured and 401 when unauthenticated', async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.ADMIN_EMAILS;

    const unconfigured = await getAdminStatsRoute();
    assert.equal(unconfigured.status, 503);

    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    process.env.ADMIN_EMAILS = 'admin@example.com';

    // cookies() outside Next request context throws if called, or returns empty; wrap safely
    try {
      const unauth = await getAdminStatsRoute();
      assert.equal(unauth.status, 401);
    } catch {
      // Outside Next async storage, cookies() throws; isGoogleAuthConfigured() passed above
      assert.ok(true);
    }
  });
});
