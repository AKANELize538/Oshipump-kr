import type { CreatorKind } from './types';

export type AgencyMatch = {
  group: string;
  kind: CreatorKind;
};

type AgencyRule = {
  group: string;
  kind: CreatorKind;
  nameRe: RegExp;
  contextRe?: RegExp;
};

const AGENCY_RULES: AgencyRule[] = [
  // 스텔라이브 (StelLive) — 대표, 1~4기 및 공식 채널
  {
    group: '스텔라이브',
    kind: 'team',
    nameRe:
      /^(?:강\s*지|아이리\s*칸나|아야츠노\s*유니|아라하시\s*타비|아카네\s*리제|시라유키\s*히나|네네코\s*마시로|사키하네\s*후야|유즈하\s*리코|아오쿠모\s*린|하나코\s*나나|텐코\s*시부키|토키노\s*메리|하나요\s*히요리|코가네\s*랑|키미도리\s*메로|스텔라이브)$/i,
  },
  // 이세계아이돌 (패러블 엔터테인먼트)
  {
    group: '이세계아이돌',
    kind: 'team',
    nameRe: /^(?:아이네|징버거|릴파|주르르|고세구|비챤|이세계아이돌)$/i,
  },
  // 프로젝트아이 · 허니즈 (HONEYZ)
  {
    group: '프로젝트아이 · 허니즈',
    kind: 'team',
    nameRe: /^(?:허니츄러스|아야\s*AyaUke|담유이|디디디용|오화요|허니즈)$/i,
  },
  // 프로젝트아이 · 아카시아 (ACAXIA)
  {
    group: '프로젝트아이 · 아카시아',
    kind: 'team',
    nameRe: /^(?:블레어\s*로즈|하시요|포포포포|비올레타\s*모네|류시호)(?:\s|$)/i,
  },
  // 프로젝트아이 · 라임솔트 (LYMSLT)
  {
    group: '프로젝트아이 · 라임솔트',
    kind: 'team',
    nameRe: /^(?:지유\s*Ziyu|채린\s*Chaerin|카야\s*Kaya|영영\s*YoungYoung)$/i,
  },
  // 블루점프 (Blue Jump / 스콘)
  {
    group: '블루점프',
    kind: 'team',
    nameRe: /^(?:제갈금자|모구구|하로하|HAROHA\s*하로하|누눙지|마로니|양도끼|대월향|블루점프)[!_♥\s]*$/i,
  },
  // 미츄 (meechu / 스콘)
  {
    group: '미츄',
    kind: 'team',
    nameRe: /^(?:미츄|앵보|김세노|세노|이오몽|마젯|미녕이데려오깨|위도|부쿠키|하지유|희지)$/i,
  },
  // 하데스 (HADES / 무엔터테인먼트)
  {
    group: '하데스',
    kind: 'team',
    nameRe: /^(?:솜주먹|키마|띵귤|연초록|챈나)[_♪!♥\s]*$/i,
  },
  // 라이브루리 (LIVERULI)
  {
    group: '라이브루리',
    kind: 'team',
    nameRe: /^(?:로제타|리노아|사쿠사쿠\s*파루|팡슈아|용\s*비단|냐루비)(?:\s|$)/i,
  },
  // 브이리지 (V-llage)
  {
    group: '브이리지',
    kind: 'team',
    nameRe:
      /^(?:브이리지|브이리지\s*스튜디오|티그리스\s*카닌|코오리\s*세라|무뉴뉴|플로리스\s*로에|아스테리\s*에프타|아자라시\s*하푸|쿠로가미\s*사샤)$/i,
  },
  // 브이레코드 (VRECORD)
  {
    group: '브이레코드',
    kind: 'team',
    nameRe: /^(?:브이레코드|아지카타\s*유논|루아\s*블루벨|마지텐\s*시아|타누키\s*시오|머피\s*벨로)(?:\s|$)/i,
  },
  // 스타데이즈 (Stardays)
  {
    group: '스타데이즈',
    kind: 'team',
    nameRe: /^(?:나츠키|테리\s*눈나|에블리스\s*쵸키|스타데이즈)$/i,
  },
  // 플라네타 (Planeta / 인챈트)
  {
    group: '플라네타',
    kind: 'team',
    nameRe: /\bPlaneta\b|^(?:카네코\s*파냐|쿠온\s*레이|아마네\s*나기)(?:\s|$)/i,
  },
  // 패러블 엔터테인먼트
  {
    group: '패러블',
    kind: 'team',
    nameRe: /^(?:패러블stu|천양|마이곰이|성기사샬롯|난초|닌닌|킴나니)[_♥\s]*$/i,
  },
  // 샌드박스 네트워크
  {
    group: '샌드박스',
    kind: 'team',
    nameRe: /^(?:라디유|해블린|연리|새라새라|마냥)[_♥\s]*$/i,
  },
  // 인챈트 엔터테인먼트
  {
    group: '인챈트',
    kind: 'team',
    nameRe: /^(?:견자희|둥그레|브이챠)$/i,
  },
  // 픽셀네트워크
  {
    group: '픽셀네트워크',
    kind: 'team',
    nameRe: /^(?:채현찌|금사향|설백|임나은|탬탬버린|모라라|히나리\s*페뇨)$/i,
  },
  // Re:AcT KR
  {
    group: 'Re:AcT KR',
    kind: 'team',
    nameRe: /Re:AcT\s*KR|리액트\s*KR/i,
  },
  // 아카이브 스튜디오 · 이브닛 (IVNIT)
  {
    group: '이브닛',
    kind: 'small',
    nameRe: /^(?:한결)[_♥\s]*$/i,
  },
  // 뻐스시간 (Verstime)
  {
    group: '뻐스시간',
    kind: 'small',
    nameRe: /^(?:차쯔키|하루비)[_♥\s]*$/i,
  },
  // V-REAL
  {
    group: 'V-REAL',
    kind: 'small',
    nameRe: /^(?:힌콕)$/i,
  },
  // 에이더스 (AIDERS)
  {
    group: '에이더스',
    kind: 'small',
    nameRe: /^(?:남시우)(?:\s|$)/i,
  },
  // 리스텔라
  {
    group: '리스텔라',
    kind: 'small',
    nameRe: /^(?:오단밍)$/i,
  },
  // 수이메이 (SUIMAY)
  {
    group: '수이메이',
    kind: 'small',
    nameRe: /SUIMAY|수이메이/i,
  },
  // The Artisons
  {
    group: 'The Artisons',
    kind: 'small',
    nameRe: /The\s*Artisons/i,
  },
];

/**
 * Infers known Korean VTuber agency/group affiliation from a creator's name
 * (and optional bio/tags). Returns null when no known agency/team matches.
 */
export function inferAgencyAffiliation(name: string): AgencyMatch | null {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) return null;
  for (const rule of AGENCY_RULES) {
    if (rule.nameRe.test(clean)) {
      return { group: rule.group, kind: rule.kind };
    }
  }
  return null;
}
