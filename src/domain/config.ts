/** 개인 설정. 실제 값은 기기 DB(또는 personal.local.json)에서 주입 — 코드에 넣지 않는다. */
export type DomainConfig = {
  salaryDay: number;
  utilityAccountTail: string;
  childName: string;
  allocation: { to: 'utility' | 'child' | 'living'; amount: number }[];
  childSupport?: { amount: number; startMonth: string };
  localMerchants?: Partial<Record<string, string[]>>;
  loans: { id: string; interestMatch?: string[] }[];
  /** 본인 이름(내 계좌끼리 옮긴 돈은 지출이 아니므로 무시). 개인 설정. */
  selfNames?: string[];
  smsSenders: { wooriCard: string; samsungCard: string; wooriBank: string };
};
