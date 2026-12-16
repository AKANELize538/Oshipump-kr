import { describe, expect, it, vi } from 'vitest';
import { buildAutoCreator, detectDebutSignal, generateTicker, parseDynamicId, romanizeKorean } from '../lib/auto-listing';
import { KOREAN_CATALOG, resolveCreatorById, safeAvatarUrl } from '../lib/data';
import {
  discoverAllPlatforms,
  parseChzzkSearchLives,
  parseCimeDiscovery,
  parseSoopDiscovery,
  parseYouTubeSearchHtml,
} from '../lib/discovery';
import { GET as getSources } from '../app/api/sources/route';
import { GET as getAvatar } from '../app/api/avatar/route';

describe('auto-listing and multi-platform discovery', () => {
  it('romanizes Korean names and generates unique valid tickers', () => {
    expect(romanizeKorean('강지')).toBe('GANGJI');
    const taken = new Set(['HARU']);
    const t1 = generateTicker('하루', 'seed-1', taken);
    expect(t1).toBe('HARU2');
    const t2 = generateTicker('미리내ES', 'seed-2', taken);
    expect(t2).toMatch(/^[A-Z][A-Z0-9]{1,9}$/);
    expect(t2.length).toBeGreaterThanOrEqual(4);
  });

  it('detects debut announcements while ignoring clip/reupload noise', () => {
    expect(detectDebutSignal('[신입 버튜버] 오늘 데뷔 첫방송!').isDebut).toBe(true);
    expect(detectDebutSignal('강지 다시보기 풀영상 모음').isDebut).toBe(false);
    expect(detectDebutSignal('일상 소통 방송').isDebut).toBe(false);
  });

  it('parses CHZZK, SOOP, CIME, and YouTube discovery payloads safely', () => {
    const chzzkId = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const chzzk = parseChzzkSearchLives({
      content: {
        data: [
          {
            live: { liveTitle: '신입 버튜버 첫방송!', adult: false, concurrentUserCount: 45, tags: ['버튜버', '데뷔'] },
            channel: { channelId: chzzkId, channelName: '새별', followerCount: 300 },
          },
          {
            live: { liveTitle: '성인 방송', adult: true, tags: ['버튜버'] },
            channel: { channelId: 'ffffffffffffffffffffffffffffffff', channelName: '제외대상' },
          },
        ],
      },
    });
    expect(chzzk).toHaveLength(1);
    expect(chzzk[0]).toMatchObject({ platform: 'chzzk', platformId: chzzkId, name: '새별' });

    const soop = parseSoopDiscovery(
      {
        broad: [
          { user_id: 'newvtuber1', user_nick: '별하', broad_title: '데뷔 1일차 소통', broad_grade: '0', total_view_cnt: 80 },
          { user_id: 'adult19', user_nick: '제외', broad_title: '테스트', broad_grade: '19' },
        ],
      },
      true
    );
    expect(soop).toHaveLength(1);
    expect(soop[0]).toMatchObject({ platform: 'soop', platformId: 'newvtuber1', name: '별하' });

    const cime = parseCimeDiscovery(
      '<a href="/@newcime/vods/999">잠 안와서 출근 전까지 뱅온</a><a href="/@newcime">새씨미</a>{"videos":[{"title":"신입 데뷔 티저","isAdult":false,"state":"ACTIVE","channel":{"slug":"newcime","name":"새씨미"}}]}'
    );
    expect(cime).toHaveLength(1);
    expect(cime[0]).toMatchObject({ platform: 'cime', platformId: 'newcime', name: '새씨미' });
    expect(parseCimeDiscovery('<a href="/@vodonly/vods/123">방송 제목</a>')).toEqual([]);

    const ytHtml = `<html><script>var ytInitialData = ${JSON.stringify({
      contents: {
        twoColumnSearchResultsRenderer: {
          primaryContents: {
            sectionListRenderer: {
              contents: [
                {
                  itemSectionRenderer: {
                    contents: [
                      {
                        videoRenderer: {
                          title: { runs: [{ text: '신입 버튜버 데뷔 첫방송!' }] },
                          ownerText: {
                            runs: [
                              {
                                text: '달빛유나',
                                navigationEndpoint: { browseEndpoint: { browseId: 'UCAbCdEfGhIjKlMnOpQrStUv' } },
                              },
                            ],
                          },
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        },
      },
    })};</script></html>`;
    const yt = parseYouTubeSearchHtml(ytHtml);
    expect(yt).toHaveLength(1);
    expect(yt[0]).toMatchObject({ platform: 'youtube', platformId: 'UCAbCdEfGhIjKlMnOpQrStUv', name: '달빛유나' });
  });

  it('builds auto-listed creators, resolves dynamic IDs, and keeps invalid IDs rejected', async () => {
    const taken = new Set(KOREAN_CATALOG.map((c) => c.ticker));
    const created = buildAutoCreator(
      {
        name: '신규루나',
        platform: 'chzzk',
        platformId: '11111111222222223333333344444444',
        title: '오늘 데뷔 첫방송!',
      },
      taken
    );
    expect(created).not.toBeNull();
    expect(created!.id).toBe('auto-chzzk-11111111222222223333333344444444');
    expect(created!.isDebut).toBe(true);
    expect(created!.autoListed).toBe(true);

    expect(parseDynamicId(created!.id)).toEqual({ platform: 'chzzk', rawId: '11111111222222223333333344444444' });
    expect(resolveCreatorById(created!.id)).toBeDefined();
    expect(resolveCreatorById('UC5CwaMl1eIgY8h02uZw7u8A')).toBeUndefined();
    expect((await getSources(new Request('http://localhost/api/sources?ids=UC5CwaMl1eIgY8h02uZw7u8A'))).status).toBe(400);
  });

  it('has broad verified coverage across all four platforms, avatars, and 1,000 VP pricing in KOREAN_CATALOG', () => {
    expect(KOREAN_CATALOG.length).toBeGreaterThan(400);
    for (const plat of ['youtube', 'chzzk', 'soop', 'cime'] as const) {
      expect(KOREAN_CATALOG.some((c) => Boolean(c.platforms?.[plat]))).toBe(true);
    }
    expect(KOREAN_CATALOG.every((c) => Boolean(safeAvatarUrl(c.avatar)))).toBe(true);
    expect(KOREAN_CATALOG.every((c) => c.base >= 100 && c.base <= 35_000)).toBe(true);
    expect(KOREAN_CATALOG.every((c) => ['S', 'A', 'B', 'C', 'D'].includes(c.tier || ''))).toBe(true);
  });

  it('gracefully aggregates discovery errors when upstream fails', async () => {
    const failingFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
    const report = await discoverAllPlatforms(KOREAN_CATALOG, failingFetch);
    expect(report.created).toEqual([]);
    expect(report.totalScanned).toBe(0);
  });

  it('rejects untrusted avatar proxy hosts', async () => {
    const res = await getAvatar(new Request('http://localhost/api/avatar?url=' + encodeURIComponent('https://evil.example/a.png')));
    expect(res.status).toBe(400);
  });
});
