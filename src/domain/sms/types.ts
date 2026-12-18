export type SmsInput = { sender: string; text: string; receivedAt: number };

export type SmsKind =
  | 'card_approval' | 'card_cancel' | 'card_declined' | 'corporate_card' | 'notice'
  | 'bank_withdrawal' | 'bank_deposit' | 'unknown' | 'not_tracked';

export type TxStatus = 'confirmed' | 'needs_review' | 'ignored';
/** 생활비 대분류 + 세금(출금 분류 '세금'을 같은 방식으로 집계). */
export type L1 = '고정비' | '변동비' | '아이생활비' | '세금';

export type Category = { l1: L1; l2: string; l3?: string };

/** 형식 해석 결과(분류 전). */
export type ParsedSms = {
  kind: SmsKind;
  issuer?: 'woori-card' | 'samsung-card' | 'woori-bank';
  cardTail?: string;
  cardKind?: 'credit' | 'check';
  amount: number;
  direction: 'in' | 'out';
  occurredAt: number;
  /** sms: 문자 안 날짜·시각 / received: 수신 시각 / mixed: 날짜는 문자, 시각은 수신 */
  timeSource: 'sms' | 'received' | 'mixed';
  merchant?: string;
  counterparty?: string;
  accountTail?: string;
  balance?: number;
};

/** 분류까지 끝난 결과. */
export type ProcessedSms = ParsedSms & {
  status: TxStatus;
  l1?: L1;
  l2?: string;
  l3?: string;
  account?: 'utility' | 'other';
  loanId?: string;
};
