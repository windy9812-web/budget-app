/**
 * 데모(가짜) 데이터 — GitHub Pages 공개용. 실제 금액·이름·계좌 없음.
 * 가짜 문자 원문을 만들어 실제 파서(processSms)에 통과시킨다 → 데모가 곧 파이프라인 시연.
 */
import type { DomainConfig } from '../domain/config';
import type { BudgetCap } from '../domain/summary';
import { budgetMonthOf } from '../domain/period';
import { processSms } from '../domain/sms/route';
import type { ProcessedSms } from '../domain/sms/types';
import { kstEpoch } from '../domain/time';

/** 앱 거래: 문자에서 온 것(source=sms) + 직접 입력(급여·상여금·이자·세금, source=manual). */
export type AppTx = Omit<ProcessedSms, 'kind'> & {
  kind: ProcessedSms['kind'] | 'manual';
  id: string;
  source: 'sms' | 'manual';
  raw?: string;
  cancel?: boolean;
  inCategory?: string;
  memo?: string;
};

export const demoConfig: DomainConfig = {
  salaryDay: 21,
  utilityAccountTail: '000000',
  childName: '홍길동',
  allocation: [
    { to: 'utility', amount: 1_000_000 },
    { to: 'child', amount: 100_000 },
    { to: 'living', amount: 2_000_000 },
  ],
  childSupport: { amount: 500_000, startMonth: '2027-03' },
  localMerchants: { 마트: ['동네마트'], '카페&외식': ['단골식당'], 차량: ['동네주유소'] },
  loans: [{ id: 'me-insurance', interestMatch: ['약대'] }, { id: 'me-bank' }, { id: 'spouse-bank' }],
  smsSenders: { wooriCard: '15889955', samsungCard: '15888900', wooriBank: '15885000' },
};

export const demoCaps: BudgetCap[] = [
  { l1: '변동비', l2: '마트', cap: 500_000 },
  { l1: '변동비', l2: '카페&외식', cap: 300_000 },
  { l1: '변동비', l2: '배달', cap: 150_000 },
  { l1: '변동비', l2: '쇼핑', cap: 250_000 },
  { l1: '변동비', l2: '편의점', cap: 80_000 },
  { l1: '변동비', l2: '차량', cap: 200_000 },
  { l1: '변동비', l2: '교통', cap: 100_000 },
  { l1: '변동비', l2: '의료', cap: 80_000 },
  { l1: '변동비', l2: '문화', cap: 50_000 },
  { l1: '변동비', l2: '기타', cap: 90_000 },
  { l1: '고정비', l2: '공과금', cap: 1_000_000 },
  { l1: '고정비', l2: '관리비', cap: 450_000 },
  { l1: '고정비', l2: '대출이자', cap: 0 },
  { l1: '아이생활비', l2: '용돈', cap: 100_000 },
  { l1: '세금', l2: '재산세', cap: 0 },
  { l1: '세금', l2: '자동차세', cap: 0 },
  { l1: '세금', l2: '토지세', cap: 0 },
  { l1: '세금', l2: '주민세', cap: 0 },
  { l1: '세금', l2: '종합소득세', cap: 0 },
  { l1: '세금', l2: '범칙금·과태료', cap: 0 },
  { l1: '세금', l2: '기타 세금', cap: 0 },
];


// [가맹점, 목표 사용률(%)] — 상태가 골고루 보이도록 설계한 가짜 분포
const PLAN: [string, string[], number][] = [
  ['배달', ['우아한형제들', '우아한형제들', '쿠팡이츠'], 108],
  ['카페&외식', ['스타벅스OO점', '단골식당', '김밥천국OO', '이디야커피'], 86],
  ['마트', ['이마트 OO점', '동네마트', 'GS더프레시OO', 'SSG닷컴'], 68],
  ['쇼핑', ['네이버파이낸', '다이소OO점', '씨제이올리브영주식회'], 55],
  ['편의점', ['씨유(CU)OO점', 'GS25 OO점', '이마트24 OO점'], 72],
  ['차량', ['동네주유소', '현대오일뱅크OO'], 60],
  ['교통', ['티머니개인택', '코레일KTX'], 35],
  ['의료', ['OO약국', 'OO내과의원'], 25],
  ['문화', ['교보문고OO'], 20],
];

/** 결정적 의사난수(시드 고정) — 데모가 매번 같게 보이도록. */
function rng(seed: number) {
  return () => { seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648; return seed / 2_147_483_648; };
}
const pad = (n: number) => String(n).padStart(2, '0');
const won = (n: number) => n.toLocaleString('ko-KR');

export function buildDemoTxs(today: string): AppTx[] {
  const period = budgetMonthOf(today, demoConfig.salaryDay);
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  const [sy, sm, sd] = period.start.split('-').map(Number) as [number, number, number];
  const startT = kstEpoch(sy, sm, sd, 9);
  const nowT = kstEpoch(ty, tm, td, 21);
  const rand = rng(20261221);
  const at = (t: number) => {
    const d = new Date(t + 9 * 3_600_000);
    return { mmdd: `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}`, hm: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` };
  };
  const out: AppTx[] = [];
  let seq = 0;
  let acc = 1_000_000;
  const push = (sender: string, text: string, receivedAt: number) => {
    const p = processSms({ sender, text, receivedAt }, demoConfig);
    out.push({ ...p, id: `demo-${seq++}`, source: 'sms', raw: text, cancel: p.kind === 'card_cancel' });
  };
  const card = (merchant: string, amount: number, t: number) => {
    acc += amount;
    const { mmdd, hm } = at(t);
    push('15889955', `[Web발신]\n우리(5678)승인\n홍*동님\n${won(amount)}원 일시불\n${mmdd} ${hm}\n${merchant}\n누적${won(acc)}원`, t);
  };
  const span = Math.max(1, nowT - startT);

  for (const [l2, merchants, pct] of PLAN) {
    const cap = demoCaps.find((c) => c.l2 === l2)!.cap;
    let left = Math.round((cap * pct) / 100 / 100) * 100;
    let i = 0;
    while (left > 0) {
      const amt = Math.min(left, Math.max(3_000, Math.round((cap * (0.08 + rand() * 0.22)) / 100) * 100));
      card(merchants[i++ % merchants.length]!, amt, startT + Math.floor(rand() * span));
      left -= amt;
    }
  }
  // 고정비·아이: 관리비(날짜 없는 형식), 통신비(기준일 형식), 공과금통장 출금, 용돈
  const day = (n: number, h = 9) => Math.min(nowT, startT + n * 86_400_000 + h * 3_600_000);
  push('15889955', '[Web발신]\n우리카드(1111)승인\n홍*동님\n312,400원\n아파트관리비-2611월-0000호', day(4));
  const kt = at(day(3));
  push('15889955', `[Web발신]\n우리카드(2222)승인\n홍*동님\n55,000원 일시불\n(${Number(kt.mmdd.slice(0, 2))}월${Number(kt.mmdd.slice(3))}일기준)\n누적1,000,000원\nKT-000001`, day(3, 10));
  let bal = 1_000_000;
  const bank = (amount: number, who: string, t: number, tail = '000000') => {
    bal -= amount;
    const { mmdd, hm } = at(t);
    push('15885000', `[Web발신]\n우리 ${mmdd} ${hm}\n*${tail}\n출금 ${won(amount)}원\n${who}\n잔액 ${won(Math.max(bal, 0))}원`, t);
  };
  bank(100_000, '홍길동', day(0, 10), '123456');
  bank(98_000, '한화손해보험', day(4));
  bank(52_000, 'B생명약대', day(4, 16));
  bank(320_000, '삼성생명보험', day(4, 17));
  bank(185_000, 'OO도시가스', day(6));
  bank(260_000, '기업-OO간병', day(3));
  // 분류 대기: 사전에 없는 가맹점 + 다른 계좌 출금
  card('주식회사오늘', 23_900, day(9, 14));
  card('(주)한빛상사', 41_000, day(12, 11));
  card('모두의가게', 8_800, day(15, 19));
  card('주식회사오늘', 15_500, day(17, 20));
  bank(77_000, '홍*수', day(14), '999999');
  // 취소 1건
  const t = day(8, 13); const { mmdd, hm } = at(t);
  push('15889955', `[Web발신]\n우리(5678)승인\n홍*동님\n12,000원 일시불\n${mmdd} ${hm}\n다이소OO점\n누적1원`, t);
  push('15889955', `[Web발신]\n우리(5678)취소\n홍*동님\n12,000원 일시불\n${mmdd} ${hm}\n다이소OO점\n누적1원`, t + 600_000);

  return out.filter((x) => x.occurredAt <= nowT).sort((a, b) => b.occurredAt - a.occurredAt);
}

/** 목표·대출·부동산(데모 가짜 값). */
export const demoAssets = {
  retireMonth: '2035-12',
  resumeMonth: '2027-03',
  savingsTarget: 100_000_000,
  actualMonthly: 1_650_000,
  minus: { limit: 10_000_000, balance: 2_600_000, goal: 5_000_000, goalDate: '2027-02-28', nextInflow: { date: '2027-01-24', label: '성과급 예정' } },
  loans: [
    { id: 'me-bank', name: 'A은행 신용대출', owner: '본인', balance: 47_500_000, monthlyInterest: 190_000, interestSource: 'manual' as const },
    { id: 'me-insurance', name: 'B생명 약관대출', owner: '본인', balance: 8_000_000, monthlyInterest: 52_000, interestSource: 'sms' as const },
    { id: 'spouse-bank', name: 'A은행 신용대출', owner: '배우자', balance: 39_000_000, monthlyInterest: 150_000, interestSource: 'manual' as const },
  ],
  openingDebt: 100_000_000,
  properties: [
    { name: 'A아파트', marketValue: 300_000_000, deposit: 20_000_000 },
    { name: 'B오피스텔', marketValue: 120_000_000, deposit: 10_000_000 },
  ],
};

/** 세금 항목(현황만 보는 항목). */
export { TAX_TYPES } from '../domain/classify/tax-rules';

// 과거 기록 생성용 월평균(가짜). 관리비는 겨울에 가스요금으로 오른다.
const HISTORY_BASE: [BudgetCap['l1'], string, number, string][] = [
  ['변동비', '마트', 470_000, '이마트 OO점'], ['변동비', '카페&외식', 280_000, '스타벅스OO점'], ['변동비', '배달', 130_000, '우아한형제들'],
  ['변동비', '쇼핑', 230_000, '네이버파이낸'], ['변동비', '편의점', 65_000, '씨유(CU)OO점'], ['변동비', '차량', 185_000, '현대오일뱅크OO'],
  ['변동비', '교통', 60_000, '티머니개인택'], ['변동비', '의료', 45_000, 'OO약국'], ['변동비', '문화', 25_000, '교보문고OO'],
  ['고정비', '공과금', 940_000, '공과금통장 출금'], ['고정비', '관리비', 330_000, '아파트관리비'], ['아이생활비', '용돈', 100_000, '홍길동'],
];

/**
 * 과거 5년(+2개월, 보관 기간 밖 기록 포함 → 정리 규칙 시연)의 가짜 기록.
 * 예산 월마다 항목별 합계 1건 + 급여·상여금·세금 직접 입력분.
 */
export function buildDemoHistory(today: string): AppTx[] {
  const cur = budgetMonthOf(today, demoConfig.salaryDay);
  const [cy, cm] = cur.key.split('-').map(Number) as [number, number];
  const rand = rng(5_2026);
  const out: AppTx[] = [];
  let seq = 0;
  const add = (y: number, m: number, d: number, amount: number, extra: Partial<AppTx>) => {
    out.push({
      id: `hist-${seq++}`, kind: 'manual', source: 'manual', amount, direction: 'out', status: 'confirmed',
      occurredAt: kstEpoch(y, m, d, 12), timeSource: 'received', ...extra,
    });
  };
  for (let back = 61; back >= 1; back--) {
    const t = cy * 12 + (cm - 1) - back;
    const y = Math.floor(t / 12), m = (t % 12) + 1; // 예산 월 시작월(21일~)
    const yearsAgo = back / 12;
    const growth = 1 - yearsAgo * 0.025; // 물가: 과거일수록 조금 적게
    const winter = m === 12 || m === 1 || m === 2;
    for (const [l1, l2, base, merchant] of HISTORY_BASE) {
      let v = base * growth * (0.75 + rand() * 0.5);
      if (l2 === '관리비' && winter) v *= 1.45;
      if (l2 === '배달' && back < 18) v *= 1.25; // 최근 1년 반 배달 증가(변화 시연)
      if (l2 === '용돈') v = base;
      const amount = Math.round(v / 100) * 100;
      add(y, m, 21 + Math.floor(rand() * 7), amount, {
        l1, l2, l3: l2 === '관리비' ? (winter ? '가스요금' : '아파트관리비') : undefined,
        merchant: l1 === '변동비' ? merchant : undefined, counterparty: l1 !== '변동비' ? merchant : undefined,
      });
    }
    const raise = Math.floor((61 - back) / 12) * 0.03;
    add(y, m, 21, Math.round(6_800_000 * (1 + raise) / 1000) * 1000, { direction: 'in', inCategory: '월급-나' });
    add(y, m, 21, Math.round(6_200_000 * (1 + raise) / 1000) * 1000, { direction: 'in', inCategory: '월급-남편' });
    if (m === 12 || m === 6) add(y, m, 24, Math.round(9_000_000 * (1 + raise) / 10_000) * 10_000, { direction: 'in', inCategory: '성과급' });
    if (m === 6 || m === 12) add(y, m, 30 - 2, 230_000, { l1: '세금', l2: '자동차세' });
    if (m === 6 || m === 8) add(y, m, 30 - 1, 410_000, { l1: '세금', l2: '재산세' });
    if (m === 4) add(y, m, 30 - 3, 280_000, { l1: '세금', l2: '종합소득세' });
  }
  return out;
}

/** 데모 프로필(가짜 값) — '데모 둘러보기'와 저장본 v1 이전에 쓴다. */
export const demoProfile: import('../domain/profile').Profile = {
  mode: 'demo',
  retireMonth: demoAssets.retireMonth,
  resumeMonth: demoAssets.resumeMonth,
  savingsTarget: demoAssets.savingsTarget,
  actualMonthly: demoAssets.actualMonthly,
  allocation: { utility: 1_000_000, living: 2_000_000, child: 100_000 },
  childSupport: { amount: 500_000, startMonth: '2027-03' },
  minus: { limit: demoAssets.minus.limit, goal: demoAssets.minus.goal, goalDate: demoAssets.minus.goalDate },
  loans: demoAssets.loans.map((l) => ({ id: l.id, name: l.name, owner: l.owner as '본인' | '배우자', balance: l.balance, monthlyInterest: l.monthlyInterest, interestSource: l.interestSource })),
  properties: demoAssets.properties,
  openingDebt: demoAssets.openingDebt,
};

/** 실제 모드 시작 시 상한 틀(변동비·아이생활비는 설정 탭에서 조정, 고정비·세금은 현황만). */
export const defaultCaps: BudgetCap[] = demoCaps.map((c) => ({ ...c }));
