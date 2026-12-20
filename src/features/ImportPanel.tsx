import { FileUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { parseBackup, summarizeBackup, type Backup, type ImportParts } from '../data/backup';
import { useApp } from '../state/store';
import { StatusText } from '../ui/kit';

const ymText = (ym: string) => (ym ? `${ym.slice(0, 4)}.${ym.slice(5)}` : '');

/** 설정 → 데이터: 백업 파일 가져오기(거래 기록·상한·내 정보 중 고른 것만). */
export function ImportPanel() {
  const importBackup = useApp((s) => s.importBackup);
  const mode = useApp((s) => s.profile.mode);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; b: Backup } | null>(null);
  const [parts, setParts] = useState<ImportParts>({ txs: true, caps: true, profile: true });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pick = async (f: File | undefined) => {
    setMsg(null);
    if (!f) return;
    let raw: unknown;
    try { raw = JSON.parse(await f.text()); } catch { raw = null; }
    const b = parseBackup(raw);
    if (!b) { setFile(null); setMsg({ ok: false, text: '이 앱의 백업 파일이 아니거나 손상됐어요' }); return; }
    setParts({ txs: !!b.txs, caps: !!b.caps, profile: !!b.profile, sms: !!b.smsSettings });
    setFile({ name: f.name, b });
  };
  const apply = () => {
    if (!file) return;
    importBackup(file.b, parts);
    const s = summarizeBackup(file.b);
    setMsg({ ok: true, text: `가져왔어요${parts.txs && s.txs ? ` · 거래 ${s.txs.count.toLocaleString('ko-KR')}건` : ''}${parts.caps && s.caps ? ` · 상한 ${s.caps}개` : ''}${parts.profile && s.profile ? ' · 내 정보' : ''}${parts.sms && s.sms ? ' · 문자 설정' : ''}` });
    setFile(null);
    if (input.current) input.current.value = '';
  };

  const s = file ? summarizeBackup(file.b) : null;
  const Check = ({ k, label, sub }: { k: keyof ImportParts; label: string; sub: string }) => (
    <label className="field check">
      <input type="checkbox" checked={!!parts[k]} onChange={(e) => setParts({ ...parts, [k]: e.target.checked })} aria-label={label} />
      <span className="n">{label}<small>{sub}</small></span>
    </label>
  );

  return (
    <>
      <div className="field"><span className="n">파일에서 가져오기<small>백업 파일(.json)의 거래 기록·상한·내 정보·문자 설정을 이 기기에 넣어요</small></span>
        <button className="btn sub" onClick={() => input.current?.click()}><FileUp className="i" aria-hidden /> 파일 선택</button>
        <input ref={input} type="file" accept=".json,application/json" hidden onChange={(e) => void pick(e.target.files?.[0])} aria-label="백업 파일 선택" />
      </div>
      {file && s && (
        <div data-testid="import-preview">
          <div className="field"><span className="n">{file.name}</span></div>
          {s.txs && <Check k="txs" label={`거래 기록 ${s.txs.count.toLocaleString('ko-KR')}건`} sub={`${ymText(s.txs.from)} ~ ${ymText(s.txs.to)} · 지금 기록을 이 파일로 바꿔요`} />}
          {s.caps !== undefined && <Check k="caps" label={`항목별 상한 ${s.caps}개`} sub="지금 상한을 이 파일 값으로 바꿔요" />}
          {s.profile && <Check k="profile" label="내 정보" sub={`은퇴 ${ymText(s.profile.retireMonth)} · 대출 ${s.profile.loans}건 · 부동산 ${s.profile.properties}건 · 마통 잔액${mode === 'real' ? ' (지금 입력한 값을 바꿔요)' : ''}`} />}
          {s.sms && <Check k="sms" label="문자 설정" sub="공과금통장 끝자리·아이·본인 이름·대출 이자 낱말 · 기록은 그대로" />}
          <div className="row2"><button className="btn sub" onClick={() => setFile(null)}>취소</button>
            <button className="btn" disabled={!parts.txs && !parts.caps && !parts.profile && !parts.sms} onClick={apply}>가져오기</button></div>
        </div>
      )}
      {msg && <div className="field"><StatusText status={msg.ok ? 'ok' : 'alarm'} text={msg.text} /></div>}
    </>
  );
}
