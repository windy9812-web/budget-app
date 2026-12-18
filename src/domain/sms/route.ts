import type { DomainConfig } from '../config';
import { classifyBank } from '../classify/bank-rules';
import { classifyMerchant, type LearnedRule } from '../classify/merchant-rules';
import { parseSamsungCard } from './parse-samsung-card';
import { parseWooriBank } from './parse-woori-bank';
import { parseWooriCard } from './parse-woori-card';
import { normalizeSmsText } from './common';
import type { ParsedSms, ProcessedSms, SmsInput } from './types';

const digits = (s: string) => s.replace(/\D/g, '');

/** 발신번호로 어댑터를 고른다. 화이트리스트 밖이면 not_tracked. */
export function parseSms(raw: SmsInput, cfg: DomainConfig): ParsedSms {
  const input = { ...raw, text: normalizeSmsText(raw.text) };
  const s = digits(input.sender);
  const { wooriCard, samsungCard, wooriBank } = cfg.smsSenders;
  if (s === digits(wooriCard)) return parseWooriCard(input);
  if (s === digits(samsungCard)) return parseSamsungCard(input);
  if (s === digits(wooriBank)) return parseWooriBank(input);
  return { kind: 'not_tracked', amount: 0, direction: 'out', occurredAt: input.receivedAt, timeSource: 'received' };
}

/** 해석 + 분류. 예외를 던지지 않는다(모르는 형식은 needs_review). */
export function processSms(input: SmsInput, cfg: DomainConfig, opts: { learned?: LearnedRule[] } = {}): ProcessedSms {
  const p = parseSms(input, cfg);
  switch (p.kind) {
    case 'not_tracked':
    case 'notice':
    case 'corporate_card':
    case 'card_declined':
      return { ...p, status: 'ignored' };
    case 'unknown':
      return { ...p, status: 'needs_review' };
    case 'bank_withdrawal':
    case 'bank_deposit':
      return { ...p, ...classifyBank(p, cfg) };
    case 'card_approval':
    case 'card_cancel': {
      const c = classifyMerchant(p.merchant ?? '', { learned: opts.learned, localMerchants: cfg.localMerchants });
      return { ...p, l1: c.l1, l2: c.l2, l3: c.l3, status: c.source === 'fallback' ? 'needs_review' : 'confirmed' };
    }
  }
}
