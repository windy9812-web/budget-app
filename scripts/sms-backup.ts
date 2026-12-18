/**
 * 'SMS Backup & Restore' XML → SmsInput[] (발신번호 화이트리스트만).
 * 실제 문자 파일·결과는 저장소에 넣지 않는다(*.local.* 로만).
 */
import { readFileSync } from 'node:fs';
import type { SmsInput } from '../src/domain/sms/types';

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? m);

export function readSmsBackup(path: string, senders: string[]): SmsInput[] {
  const xml = readFileSync(path, 'utf8');
  const out: SmsInput[] = [];
  // 속성 값은 "…" 또는 '…'(RCS 본문 JSON은 작은따옴표로 저장됨)
  for (const m of xml.matchAll(/<sms\s((?:[^>"']|"[^"]*"|'[^']*')*?)\/>/g)) {
    const attrs: Record<string, string> = {};
    for (const a of m[1]!.matchAll(/(\w+)=(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]!] = decode(a[2] ?? a[3] ?? '');
    const sender = (attrs.address ?? '').replace(/\D/g, '');
    if (attrs.type !== '1' || !senders.includes(sender)) continue; // 받은 문자 + 화이트리스트만
    out.push({ sender, text: attrs.body ?? '', receivedAt: Number(attrs.date) });
  }
  return out.sort((a, b) => a.receivedAt - b.receivedAt);
}
