/** 대출·마이너스통장·순자산(CLAUDE.md §2.3, §2.3.1). 금리는 bp(0.01%) 정수. */

export function loanBalance(openingBalance: number, repayments: number[]): number {
  return openingBalance - repayments.reduce((a, b) => a + b, 0);
}

/** 월이자 × 12 ÷ 잔액, bp 반올림. */
export function estimatedRateBp(monthlyInterest: number, balance: number): number {
  if (balance <= 0) return 0;
  return Math.round((monthlyInterest * 12 * 10_000) / balance);
}

export type LoanRateInput = { id: string; balance: number; monthlyInterest: number; rateBp?: number };

/** 금리 높은 순(입력 금리 우선, 없으면 추정). 잔액 0인 대출은 뺀다. */
export function repaymentPriority(loans: LoanRateInput[]) {
  return loans
    .filter((l) => l.balance > 0)
    .map((l) => ({
      id: l.id,
      balance: l.balance,
      rateBp: l.rateBp ?? estimatedRateBp(l.monthlyInterest, l.balance),
      estimated: l.rateBp === undefined,
    }))
    .sort((a, b) => b.rateBp - a.rateBp);
}

/** 마이너스통장: 플러스면 모으기, 음수면 상환(음수 잔액 = 부채). */
export function minusAccountView(a: { limit: number; balance: number; goal: number }) {
  return {
    phase: a.balance >= 0 ? ('saving' as const) : ('repaying' as const),
    usable: a.balance + a.limit,
    debt: Math.max(0, -a.balance),
    savings: Math.max(0, a.balance),
    toGoal: Math.max(0, a.goal - a.balance),
  };
}

/** 순자산 = Σ매매가 − Σ보증금 − Σ대출 잔액 + 마통 잔액(음수면 부채로 빠짐). */
export function netWorth(a: { properties: { marketValue: number; deposit: number }[]; loanBalances: number[]; minusBalance: number }): number {
  const prop = a.properties.reduce((s, p) => s + p.marketValue - p.deposit, 0);
  const loans = a.loanBalances.reduce((s, b) => s + b, 0);
  return prop - loans + a.minusBalance;
}
