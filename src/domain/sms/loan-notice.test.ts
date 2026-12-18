import { matchLoanByBalance, parseLoanNotice } from './loan-notice';

// 가짜 값으로 바꾼 알림톡(형식만 실제와 같음)
const SAMPLE = `[우리은행] 대출 이자(원리금) 납부 안내
홍*동 고객님, 항상 저희 우리은행을 이용해 주셔서 감사드립니다.
고객님의 대출 이자(원리금) 납입이 아래와 같이 예정되어 있음을 알려드립니다.

[이자(원리금) 납입 예정 내역]
- 대출명 : (테스트) 가계일반대출
(비대면)
- 대출 계좌번호 : 0000-00*-******
- 대출잔액 : 100,000,000원
- 납입예정일 : 2026.12.28
- 납입금액 : 400,000원
(분할상환원금 0원, 납입이자 400,000원)

[유의사항]
- 안내드린 납입금액은 12월 16일 05시 기준 납입 예정 금액으로 ...`;

describe('대출 이자 알림톡 붙여넣기', () => {
  it('이자·잔액·납입예정일·대출명을 읽는다', () => {
    expect(parseLoanNotice(SAMPLE)).toEqual({
      interest: 400_000, principal: 0, total: 400_000, balance: 100_000_000, dueDate: '2026-12-28', loanName: '(테스트) 가계일반대출 (비대면)',
    });
  });
  it('이자가 없는 글은 null', () => {
    expect(parseLoanNotice('[우리은행] 이벤트 안내 감사합니다')).toBeNull();
  });
  it('잔액으로 대출을 고른다(같으면 그것, 1% 안쪽이면 가장 가까운 것, 아니면 없음)', () => {
    const loans = [{ id: 'a', b: 100_000_000 }, { id: 'b', b: 50_000_000 }];
    const bal = (l: { b: number }) => l.b;
    expect(matchLoanByBalance(loans, bal, 100_000_000)?.id).toBe('a');
    expect(matchLoanByBalance(loans, bal, 50_300_000)?.id).toBe('b');
    expect(matchLoanByBalance(loans, bal, 70_000_000)).toBeUndefined();
    expect(matchLoanByBalance(loans, bal, undefined)).toBeUndefined();
  });
});
