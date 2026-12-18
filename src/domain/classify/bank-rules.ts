import type { DomainConfig } from '../config';
import { kstParts, ym } from '../time';
import type { ParsedSms, ProcessedSms } from '../sms/types';
import { TELECOM } from './merchant-rules';
import { taxCategory } from './tax-rules';

/** 도시가스 회사(상대방 이름). 실제 문자 상대방이 다르면 여기에 추가. */
const GAS = /가스|삼천리|예스코|코원에너지|대륜이엔에스|귀뚜라미에너지/;
const INSURANCE = /생명|생\d|생ㅇ|손해|손보|손ㅇ|손\d|화재|해상|라이프|보험/;

type BankResult = Omit<ProcessedSms, keyof ParsedSms>;

/** 우리은행 문자 분류(CLAUDE.md §3.1). 아이 이름 → 아이생활비, 가스 → 관리비/가스요금, 공과금통장 출금 → 고정비/공과금. */
export function classifyBank(p: ParsedSms, cfg: DomainConfig): BankResult {
  const cp = p.counterparty ?? '';
  const account = p.accountTail === cfg.utilityAccountTail ? 'utility' : 'other';
  // 내 계좌끼리 옮긴 돈(입금·출금) → 지출·수입 아님
  if (cp && cfg.selfNames?.some((n) => n && cp === n)) return { status: 'ignored', account };
  if (p.kind !== 'bank_withdrawal') return { status: 'needs_review' };

  // 세금&범칙금(재산세 자동이체, 구청·시청 납부, 경찰청 범칙금, 국고) — 어느 계좌든
  const tax = taxCategory(cp, 'bank');
  if (tax) return { status: 'confirmed', account, l1: '세금', l2: tax };

  if (cfg.childName && cp.includes(cfg.childName)) {
    const allowance = cfg.allocation.find((a) => a.to === 'child')?.amount;
    const t = kstParts(p.occurredAt);
    const support = cfg.childSupport;
    if (p.amount === allowance) return { status: 'confirmed', account, l1: '아이생활비', l2: '용돈' };
    if (support && ym(t.y, t.m) >= support.startMonth && p.amount === support.amount) {
      return { status: 'confirmed', account, l1: '아이생활비', l2: '생활비 지원' };
    }
    return { status: 'needs_review', account, l1: '아이생활비', l2: '용돈' };
  }

  // 가스요금은 어느 계좌에서 나가든 관리비(아파트관리비와 함께 본다)
  if (GAS.test(cp)) return { status: 'confirmed', account, l1: '고정비', l2: '관리비', l3: '가스요금' };

  if (account === 'utility') {
    const loan = cfg.loans.find((l) => l.interestMatch?.some((k) => cp.includes(k)));
    if (loan) return { status: 'confirmed', account, l1: '고정비', l2: '공과금', l3: '대출이자', loanId: loan.id };
    const l3 = TELECOM.test(cp) ? '통신비' : INSURANCE.test(cp) ? '보험료' : '기타';
    return { status: 'confirmed', account, l1: '고정비', l2: '공과금', l3 };
  }
  return { status: 'needs_review', account };
}
