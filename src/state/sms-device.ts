/**
 * 폰 문자 자동 읽기(안드로이드 앱에서만). 앱을 열 때·다시 볼 때마다 마지막으로 읽은 뒤 온 문자를 가져와 분류한다.
 * 카드사·은행 발신번호 3개만 읽는다(플러그인이 다른 문자는 버림). 문자는 기기 밖으로 나가지 않는다.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useSyncExternalStore } from 'react';
import { ingestSms, syncSince } from '../data/sms-ingest';
import { domainConfigOf, SMS_SENDERS, smsSettingsReady } from '../domain/sms-settings';
import type { SmsInput } from '../domain/sms/types';
import { appStore } from './store';

type PermState = 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';
type SmsReaderPlugin = {
  checkPermissions(): Promise<{ sms: PermState }>;
  requestPermissions(): Promise<{ sms: PermState }>;
  read(o: { since: number; senders: string[] }): Promise<{ messages: (SmsInput & { box: string })[]; sms: number; mms: number }>;
};
const SmsReader = registerPlugin<SmsReaderPlugin>('SmsReader');

export type SmsSyncStatus = {
  /** 안드로이드 앱인지(브라우저·데모 주소에서는 읽을 수 없음). */
  available: boolean;
  permission: PermState | 'unknown';
  running: boolean;
  lastRunAt: number | null;
  /** 마지막 읽기 결과. */
  last?: { read: number; added: number; review: number; ignored: number; duplicate: number; sms: number; mms: number };
  error?: string;
};

let status: SmsSyncStatus = { available: false, permission: 'unknown', running: false, lastRunAt: null };
const listeners = new Set<() => void>();
const setStatus = (s: Partial<SmsSyncStatus>) => { status = { ...status, ...s }; listeners.forEach((l) => l()); };

const native = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

/** 지금 새 문자를 읽어 넣는다. 조건이 안 되면(데모·설정 전·권한 없음) 아무것도 하지 않는다. */
export async function syncSmsNow(): Promise<void> {
  if (!native() || status.running) return;
  const s = appStore.getState();
  if (s.profile.mode !== 'real' || !smsSettingsReady(s.smsSettings)) return;
  setStatus({ running: true, error: undefined });
  try {
    const perm = (await SmsReader.checkPermissions()).sms;
    setStatus({ permission: perm });
    if (perm !== 'granted') return;
    const now = Date.now();
    const since = syncSince(s.txs, s.smsLastReadAt, now);
    const r = await SmsReader.read({ since, senders: Object.values(SMS_SENDERS) });
    const cur = appStore.getState(); // 읽는 동안 바뀌었을 수 있다
    if (!smsSettingsReady(cur.smsSettings)) return;
    const res = ingestSms(r.messages, cur.txs, domainConfigOf(cur.profile, cur.smsSettings), cur.learned, now);
    cur.addSmsTxs(res.added, res.readAt);
    setStatus({
      lastRunAt: now,
      last: { read: r.messages.length, added: res.added.length, review: res.added.filter((t) => t.status === 'needs_review').length, ignored: res.ignored, duplicate: res.duplicate, sms: r.sms, mms: r.mms },
    });
  } catch (e) {
    setStatus({ error: e instanceof Error ? e.message : '문자를 읽지 못했어요' });
  } finally {
    setStatus({ running: false });
  }
}

/** 권한을 묻고(처음 한 번), 허용되면 바로 읽는다. */
export async function requestSmsPermission(): Promise<void> {
  if (!native()) return;
  try {
    const perm = (await SmsReader.requestPermissions()).sms;
    setStatus({ permission: perm });
    if (perm === 'granted') await syncSmsNow();
  } catch (e) {
    setStatus({ error: e instanceof Error ? e.message : '권한을 요청하지 못했어요' });
  }
}

/** 앱 시작 때 한 번 부른다: 지금 읽고, 앱을 다시 볼 때마다 다시 읽는다. */
export function startSmsSync(): void {
  if (!native()) return;
  setStatus({ available: true });
  void SmsReader.checkPermissions().then((p) => setStatus({ permission: p.sms }), () => {});
  void syncSmsNow();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void syncSmsNow(); });
  // 문자 설정을 처음 넣으면 바로 읽어 본다
  appStore.subscribe((s, prev) => { if (s.smsSettings !== prev.smsSettings || s.profile.mode !== prev.profile.mode) void syncSmsNow(); });
}

export function useSmsSync(): SmsSyncStatus {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => status);
}
