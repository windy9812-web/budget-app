import { parseWon } from '../money';
import { AMOUNT_LINE, CARD_ACTION, DATETIME_LINE, KO_DATE_LINE, isCancelAction, noticeSms, smsLines, smsTime, unknownSms } from './common';
import type { ParsedSms, SmsInput } from './types';

const HEADER = new RegExp(`^우리(?:카드)?\\((\\d{4})\\)\\s*(체크)?(${CARD_ACTION})`);
/** 취소 변형: '취소완료 우리(1234)' / '승인취소 우리(1234)' */
const CANCEL_HEADER = /^(체크)?(?:취소완료|승인취소)\s*우리(?:카드)?\((\d{4})\)/;
/** 결제 예정 금액·결제일·인증번호·승인거절·즉시결제·명세서 안내 */
const NOTICE = /결제금액|결제일|인증번호|승인거절|즉시결제|스마트명세서/;

/** 우리카드(1588-9955): 기본형 / 관리비형(날짜 없음) / 기준일형(가맹점이 누적 뒤) / 체크승인. */
export function parseWooriCard(input: SmsInput): ParsedSms {
  const lines = smsLines(input.text);
  if (lines.length === 0 || NOTICE.test(input.text)) return noticeSms(input, 'woori-card');
  const [head, ...rest] = lines;
  const c = head?.match(CANCEL_HEADER);
  // 매출접수(후불 교통·나중에 접수된 결제)는 승인과 같게 본다
  const h = c ? ([head, c[2], c[1], '취소'] as const) : head?.match(HEADER);
  if (!h) return unknownSms(input, 'woori-card');

  let amount: number | undefined;
  let merchant: string | undefined;
  let date: number[] | undefined;
  for (const line of rest) {
    if (/님$/.test(line) || /^(누적|잔여한도)/.test(line)) continue;
    const a = line.match(AMOUNT_LINE);
    if (a && amount === undefined) { amount = parseWon(a[1]!); continue; }
    const dt = line.match(DATETIME_LINE);
    if (dt) { date = dt.slice(1).map(Number); continue; }
    const d = line.match(KO_DATE_LINE);
    if (d) { date = d.slice(1).map(Number); continue; }
    merchant ??= line;
  }
  if (amount === undefined) return unknownSms(input, 'woori-card');

  const action = isCancelAction(h[3]) ? '취소' : h[3] === '매출접수' ? '승인' : h[3];
  return {
    kind: action === '승인' ? 'card_approval' : action === '취소' ? 'card_cancel' : 'card_declined',
    issuer: 'woori-card',
    cardTail: h[1],
    cardKind: h[2] ? 'check' : 'credit',
    amount,
    direction: action === '취소' ? 'in' : 'out',
    ...smsTime(input.receivedAt, date?.[0], date?.[1], date?.[2], date?.[3]),
    merchant,
  };
}
