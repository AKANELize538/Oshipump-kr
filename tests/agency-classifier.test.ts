import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { inferAgencyAffiliation } from '../lib/agency-classifier';
import { buildAutoCreator } from '../lib/auto-listing';
import { KOREAN_CATALOG } from '../lib/data';

describe('agency classifier & catalog reclassification', () => {
  it('classifies corporate/agency VTubers accurately', () => {
    assert.deepEqual(inferAgencyAffiliation('유즈하 리코'), { group: '스텔라이브', kind: 'team' });
    assert.deepEqual(inferAgencyAffiliation('토키노 메리'), { group: '스텔라이브', kind: 'team' });
    assert.deepEqual(inferAgencyAffiliation('블레어 로즈'), { group: '프로젝트아이 · 아카시아', kind: 'team' });
    assert.deepEqual(inferAgencyAffiliation('허니츄러스'), { group: '프로젝트아이 · 허니즈', kind: 'team' });
    assert.deepEqual(inferAgencyAffiliation('제갈금자'), { group: '블루점프', kind: 'team' });
    assert.deepEqual(inferAgencyAffiliation('솜주먹'), { group: '하데스', kind: 'team' });
    assert.deepEqual(inferAgencyAffiliation('앵보'), { group: '미츄', kind: 'team' });
    assert.deepEqual(inferAgencyAffiliation('로제타 Rosetta'), { group: '라이브루리', kind: 'team' });
    assert.equal(inferAgencyAffiliation('완전무명개인세버튜버'), null);
  });

  it('auto-classifies newly discovered corporate VTubers in buildAutoCreator', () => {
    const taken = new Set<string>();
    const riko = buildAutoCreator(
      {
        name: '유즈하 리코',
        platform: 'chzzk',
        platformId: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4',
        followers: 240000,
      },
      taken,
    );
    assert.ok(riko);
    assert.equal(riko.group, '스텔라이브');
    assert.equal(riko.kind, 'team');

    const indie = buildAutoCreator(
      {
        name: '신규개인세테스트',
        platform: 'chzzk',
        platformId: 'b1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4',
        followers: 1200,
      },
      taken,
    );
    assert.ok(indie);
    assert.equal(indie.group, '개인세');
    assert.equal(indie.kind, 'indie');
  });

  it('ensures KOREAN_CATALOG has no corporate examples left under 개인세', () => {
    const byName = new Map(KOREAN_CATALOG.map((c) => [c.name, c]));
    assert.equal(byName.get('유즈하 리코')?.group, '스텔라이브');
    assert.equal(byName.get('유즈하 리코')?.kind, 'team');
    assert.equal(byName.get('블레어 로즈')?.group, '프로젝트아이 · 아카시아');
    assert.equal(byName.get('블레어 로즈')?.kind, 'team');
    assert.equal(byName.get('허니츄러스')?.group, '프로젝트아이 · 허니즈');
    assert.equal(byName.get('허니츄러스')?.kind, 'team');
  });
});
