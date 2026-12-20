/**
 * 문자 자동 분류에 필요한 개인 설정(기기에만 저장). 코드·테스트엔 가짜 값만.
 * 내 정보(Profile)와 합쳐 문자 해석 설정(DomainConfig)을 만든다.
 */
import type { DomainConfig } from './config';
import type { Profile } from './profile';

export type SmsSettings = {
  /** 공과금통장 끝자리(문자의 `*000000 출금`). */
  utilityAccountTail: string;
  /** 아이 이름(용돈·생활비 송금 문자). */
  childName: string;
  /** 본인 이름 — 내 계좌끼리 옮긴 돈은 무시. */
  selfNames: string[];
  /** 지역 가맹점(중분류 → 가맹점 낱말). */
  localMerchants?: Partial<Record<string, string[]>>;
  /** 대출 이자 출금 문자의 상대방 낱말(대출 id별). */
  loanMatches?: { id: string; interestMatch: string[] }[];
};

/** 카드사·은행 발신번호(공개된 대표번호). */
export const SMS_SENDERS: DomainConfig['smsSenders'] = { wooriCard: '15889955', samsungCard: '15888900', wooriBank: '15885000' };

export const emptySmsSettings = (): SmsSettings => ({ utilityAccountTail: '', childName: '', selfNames: [] });

const strArr = (x: unknown): x is string[] => Array.isArray(x) && x.every((s) => typeof s === 'string');

/** 저장본·가져오기 파일 검사. */
export function isSmsSettings(x: unknown): x is SmsSettings {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
  const o = x as Record<string, unknown>;
  if (typeof o.utilityAccountTail !== 'string' || typeof o.childName !== 'string' || !strArr(o.selfNames)) return false;
  if (o.localMerchants !== undefined) {
    if (typeof o.localMerchants !== 'object' || o.localMerchants === null) return false;
    if (!Object.values(o.localMerchants).every(strArr)) return false;
  }
  if (o.loanMatches !== undefined) {
    if (!Array.isArray(o.loanMatches)) return false;
    if (!o.loanMatches.every((l) => typeof l === 'object' && l !== null && typeof (l as { id?: unknown }).id === 'string' && strArr((l as { interestMatch?: unknown }).interestMatch))) return false;
  }
  return true;
}

/** 분류에 꼭 필요한 값이 들어 있는지(없으면 자동 읽기를 시작하지 않는다). */
export const smsSettingsReady = (s: SmsSettings | null): s is SmsSettings => !!s && /^\d{4,}$/.test(s.utilityAccountTail) && s.childName.trim() !== '';

/** 내 정보 + 문자 설정 → 문자 해석 설정. */
export function domainConfigOf(p: Profile, s: SmsSettings): DomainConfig {
  return {
    salaryDay: 21,
    utilityAccountTail: s.utilityAccountTail,
    childName: s.childName,
    allocation: [
      { to: 'utility', amount: p.allocation.utility },
      { to: 'child', amount: p.allocation.child },
      { to: 'living', amount: p.allocation.living },
    ],
    childSupport: p.childSupport,
    localMerchants: s.localMerchants,
    loans: p.loans.map((l) => ({ id: l.id, interestMatch: s.loanMatches?.find((m) => m.id === l.id)?.interestMatch })),
    selfNames: s.selfNames,
    smsSenders: SMS_SENDERS,
  };
}
