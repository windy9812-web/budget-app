/**
 * 개인 데이터 → 앱 가져오기 파일(백업 형식) 만들기. 결과·입력 파일은 모두 *.local.* (커밋 금지).
 *
 *   npx vite-node --root . scripts/make-import.ts -- \
 *     --config config/personal.local.json --sms <SMS Backup&Restore .xml> \
 *     --income config/income.local.tsv --today YYYY-MM-DD --out config/import.local.json \
 *     [--sms-settings-out config/sms-settings.local.json]
 *
 * - 문자: 앱과 같은 processSms로 분류. 지난 달 이전의 '분류 대기'는 정리(카드는 변동비/기타로 확정,
 *   분류 제안이 있는 은행 건은 확정, 나머지 개인 이체·입금은 제외) → 분류 탭이 넘치지 않게.
 * - 수입: TSV(첫 줄 = month + 'inCategory[:메모]' 열 이름), 각 달 21일 입금으로 기록.
 * - 상한: 카드 문자가 온전히 있는 끝난 예산 월들의 변동비 평균(만원 반올림), 아이 용돈 = 분배액.
 * - 내 정보: config의 profile 블록 그대로(검사 통과해야 함), 마통 잔액 = config.minusBalance.
 * - 문자 설정(폰 문자 자동 읽기용): 공과금통장 끝자리·아이·본인 이름·지역 가맹점·대출 이자 낱말.
 *   --sms-settings-out 을 주면 문자 설정만 든 파일도 만든다(폰 기록을 바꾸지 않고 설정만 넣을 때).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { BACKUP_APP } from '../src/data/backup';
import type { AppTx } from '../src/data/demo';
import { defaultCaps } from '../src/data/demo';
import { monthlySeries, monthKeys } from '../src/domain/analysis';
import type { DomainConfig } from '../src/domain/config';
import { roundTo10k } from '../src/domain/money';
import { budgetMonthOf } from '../src/domain/period';
import { validateProfile, type Profile } from '../src/domain/profile';
import { processSms } from '../src/domain/sms/route';
import { kstDate, kstEpoch } from '../src/domain/time';
import { readSmsBackup } from './sms-backup';
import { isSmsSettings, type SmsSettings } from '../src/domain/sms-settings';

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const P = JSON.parse(readFileSync(arg('config')!, 'utf8'));
const today = arg('today')!;
const cfg: DomainConfig = {
  salaryDay: 21, utilityAccountTail: P.utilityAccountTail, childName: P.childName, allocation: P.allocation,
  childSupport: P.childSupport, localMerchants: P.localMerchants, selfNames: P.selfNames, smsSenders: P.smsSenders,
  loans: P.loans.map((l: { id: string; interestMatch?: string[] }) => ({ id: l.id, interestMatch: l.interestMatch })),
};

// 1) 문자
const current = budgetMonthOf(today);
const keepReviewFrom = budgetMonthOf(monthKeys(current.key, 2)[0]! + '-21').start; // 지난 예산 월 시작
const txs: AppTx[] = [];
let dropped = 0;
readSmsBackup(arg('sms')!, Object.values(cfg.smsSenders)).forEach((s, i) => {
  const p = processSms(s, cfg);
  if (p.status === 'ignored') return; // 안내·본인 이체·법인카드 등은 넣지 않는다
  let status = p.status;
  if (status === 'needs_review' && kstDate(p.occurredAt) < keepReviewFrom) {
    if (p.kind === 'card_approval' || p.kind === 'card_cancel' || p.l1) status = 'confirmed';
    else { dropped++; return; }
  }
  txs.push({ ...p, status, id: `sms-${s.receivedAt}-${i}`, source: 'sms', raw: s.text, cancel: p.kind === 'card_cancel' });
});
const smsCount = txs.length;

// 2) 수입
const income = arg('income');
if (income) {
  const [head, ...rows] = readFileSync(income, 'utf8').trim().split('\n').map((l) => l.split('\t'));
  rows.forEach((r) => {
    const [y, m] = r[0]!.split('-').map(Number) as [number, number];
    head!.slice(1).forEach((col, j) => {
      const amount = Number(r[j + 1] ?? 0);
      if (!amount) return;
      const [cat, memo] = col.split(':');
      txs.push({ id: `inc-${r[0]}-${j}`, kind: 'manual', source: 'manual', direction: 'in', status: 'confirmed', amount, timeSource: 'received', occurredAt: kstEpoch(y, m, 21, 12), inCategory: cat!, memo });
    });
  });
}
txs.sort((a, b) => b.occurredAt - a.occurredAt);

// 3) 상한: 최근 12개 끝난 예산 월 중 카드 문자가 빠짐없이 있는 달만(백업에 빈 기간이 있을 수 있음)
const DAY = 86_400_000;
const cardTimes = txs.filter((t) => t.source === 'sms' && t.kind === 'card_approval').map((t) => t.occurredAt).sort((a, b) => a - b);
const covered = (k: string) => {
  const bm = budgetMonthOf(k + '-21');
  const from = kstEpoch(...(bm.start.split('-').map(Number) as [number, number, number]), 0);
  const to = kstEpoch(...(bm.end.split('-').map(Number) as [number, number, number]), 23);
  const near = cardTimes.filter((t) => t >= from - 10 * DAY && t <= to + 10 * DAY);
  if (!near.length || near[0]! > from + 5 * DAY || near[near.length - 1]! < to - 5 * DAY) return false;
  return near.every((t, i) => i === 0 || t - near[i - 1]! <= 15 * DAY);
};
const fullMonths = monthKeys(current.key, 13).slice(0, -1).filter(covered);
const series = monthlySeries(txs, fullMonths);
const caps = defaultCaps.map((c) => {
  if (c.l1 === '아이생활비' && c.l2 === '용돈') return { ...c, cap: P.profile.allocation.child };
  if (c.l1 !== '변동비' || !series.length) return { ...c };
  const avg = Math.round(series.reduce((s, m) => s + (m.byL2[c.l2] ?? 0), 0) / series.length);
  return { ...c, cap: Math.max(10_000, roundTo10k(avg)) };
});

// 4) 내 정보
const profile: Profile = P.profile;
const errs = validateProfile(profile, today);
if (Object.keys(errs).length) throw new Error('profile 검사 실패: ' + JSON.stringify(errs));

// 5) 문자 설정
const smsSettings: SmsSettings = {
  utilityAccountTail: String(P.utilityAccountTail), childName: P.childName, selfNames: P.selfNames ?? [],
  localMerchants: P.localMerchants,
  loanMatches: P.loans.filter((l: { interestMatch?: string[] }) => l.interestMatch?.length).map((l: { id: string; interestMatch: string[] }) => ({ id: l.id, interestMatch: l.interestMatch })),
};
if (!isSmsSettings(smsSettings)) throw new Error('문자 설정 모양이 틀렸어요');

writeFileSync(arg('out')!, JSON.stringify({ app: BACKUP_APP, v: 2, savedAt: Date.now(), data: { txs, caps, profile, minusBalance: P.minusBalance, smsSettings } }));
const smsOut = arg('sms-settings-out');
if (smsOut) writeFileSync(smsOut, JSON.stringify({ app: BACKUP_APP, v: 2, savedAt: Date.now(), data: { smsSettings } }));
const review = txs.filter((t) => t.status === 'needs_review').length;
console.log(JSON.stringify({ sms: smsCount, income: txs.length - smsCount, review, dropped, capMonths: fullMonths, caps: caps.filter((c) => c.l1 === '변동비').map((c) => `${c.l2} ${c.cap}`), varCapSum: caps.filter((c) => c.l1 === '변동비').reduce((s, c) => s + c.cap, 0) }, null, 1));
