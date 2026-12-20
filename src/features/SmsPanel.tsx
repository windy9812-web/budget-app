import { MessageSquareText, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { emptySmsSettings, smsSettingsReady } from '../domain/sms-settings';
import { useApp } from '../state/store';
import { requestSmsPermission, syncSmsNow, useSmsSync } from '../state/sms-device';
import { Section, StatusText } from '../ui/kit';

const hhmm = (t: number) => new Date(t + 9 * 3_600_000).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ');

/**
 * 설정 → 문자 자동 읽기: 권한·마지막 읽기 결과·분류에 필요한 내 문자 설정(공과금통장 끝자리·아이 이름·본인 이름).
 * 대출 이자 낱말·지역 가맹점은 가져오기 파일로 넣은 값을 그대로 쓴다.
 */
/** 저장된 문자 설정이 바뀌면(가져오기 등) 입력칸을 새로 채운다. */
export function SmsPanel() {
  const saved = useApp((s) => s.smsSettings);
  return <SmsPanelInner key={saved ? `${saved.utilityAccountTail}|${saved.childName}|${saved.selfNames.join(',')}` : '-'} />;
}

function SmsPanelInner() {
  const mode = useApp((s) => s.profile.mode);
  const saved = useApp((s) => s.smsSettings);
  const setSmsSettings = useApp((s) => s.setSmsSettings);
  const st = useSmsSync();
  const cur = saved ?? emptySmsSettings();
  const [draft, setDraft] = useState({ tail: cur.utilityAccountTail, child: cur.childName, self: cur.selfNames.join(', ') });
  const dirty = draft.tail !== cur.utilityAccountTail || draft.child !== cur.childName || draft.self !== cur.selfNames.join(', ');
  const tailOk = /^\d{4,}$/.test(draft.tail);
  const ready = smsSettingsReady(saved);

  const save = () => setSmsSettings({
    ...cur,
    utilityAccountTail: draft.tail.trim(),
    childName: draft.child.trim(),
    selfNames: draft.self.split(/[,，]/).map((x) => x.trim()).filter(Boolean),
  });

  const state = !st.available
    ? { s: 'inactive' as const, t: '안드로이드 앱에서만 읽을 수 있어요' }
    : mode !== 'real' ? { s: 'inactive' as const, t: '내 정보로 시작한 뒤 켜져요' }
    : !ready ? { s: 'info' as const, t: '아래 문자 설정을 넣어 주세요' }
    : st.permission !== 'granted' ? { s: 'warn' as const, t: st.permission === 'denied' ? '권한이 꺼져 있어요 — 폰 설정 → 앱 → 은퇴 가계부 → 권한 → SMS' : '문자 읽기 권한이 필요해요' }
    : st.error ? { s: 'alarm' as const, t: st.error }
    : { s: 'ok' as const, t: st.running ? '읽는 중…' : '켜짐 · 앱을 열 때마다 새 문자를 읽어요' };

  return (
    <Section title="문자 자동 읽기" aside="카드사·은행 번호만">
      <div className="field" data-testid="sms-status"><span className="n">상태<small><StatusText status={state.s} text={state.t} /></small></span>
        {st.available && ready && mode === 'real' && (st.permission === 'granted'
          ? <button className="btn sub" disabled={st.running} onClick={() => void syncSmsNow()}><RefreshCw className="i" aria-hidden /> 지금 읽기</button>
          : <button className="btn" onClick={() => void requestSmsPermission()}><MessageSquareText className="i" aria-hidden /> 권한 허용</button>)}
      </div>
      {st.lastRunAt && st.last && (
        <div className="field num"><span className="n">마지막 읽기 {hhmm(st.lastRunAt)}
          <small>문자 {st.last.read}건(일반 {st.last.sms} · 긴 문자 {st.last.mms}) → 새 거래 {st.last.added}건{st.last.review ? ` (분류 대기 ${st.last.review})` : ''} · 이미 있음 {st.last.duplicate} · 안내 등 {st.last.ignored}</small></span></div>
      )}
      <div className="field"><span className="n">공과금통장 끝자리<small>은행 문자의 '*000000 출금' 숫자</small></span>
        <input inputMode="numeric" value={draft.tail} onChange={(e) => setDraft({ ...draft, tail: e.target.value.replace(/\D/g, '') })} aria-label="공과금통장 끝자리" aria-invalid={draft.tail !== '' && !tailOk} /></div>
      <div className="field"><span className="n">아이 이름<small>용돈·생활비 송금 문자에 나오는 이름</small></span>
        <input value={draft.child} onChange={(e) => setDraft({ ...draft, child: e.target.value })} aria-label="아이 이름" /></div>
      <div className="field"><span className="n">본인 이름<small>내 계좌끼리 옮긴 돈은 빼요 · 여러 개면 쉼표</small></span>
        <input value={draft.self} onChange={(e) => setDraft({ ...draft, self: e.target.value })} aria-label="본인 이름" className="wide" /></div>
      {dirty && (
        <div className="row2"><button className="btn sub" onClick={() => setDraft({ tail: cur.utilityAccountTail, child: cur.childName, self: cur.selfNames.join(', ') })}>되돌리기</button>
          <button className="btn" disabled={!tailOk || !draft.child.trim()} onClick={save}>문자 설정 저장</button></div>
      )}
      <p className="demo-note" style={{ margin: '8px 16px 12px' }}>문자는 이 폰 안에서만 읽고 어디로도 보내지 않아요. 채팅+(RCS)로 온 문자는 못 읽을 수 있어요.</p>
    </Section>
  );
}
