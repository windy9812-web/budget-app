/**
 * 예전 화면이 남는 문제 방지: GitHub Pages(약 10분 캐시)와 폰 브라우저 캐시 때문에
 * 새로 올린 버전이 바로 안 보일 수 있다. 앱이 열리거나 다시 보일 때 version.json을
 * 캐시 없이 읽어 빌드 시각이 다르면 주소에 ?v=를 붙여 한 번 새로 불러온다.
 */
export function shouldReload(current: string, latest: string | undefined, alreadyTried: string | null): boolean {
  return !!latest && latest !== current && alreadyTried !== latest;
}

export function reloadUrl(href: string, build: string): string {
  const u = new URL(href);
  u.searchParams.set('v', build.replace(/\D/g, ''));
  return u.toString();
}

async function check() {
  try {
    const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const { build } = (await res.json()) as { build?: string };
    const tried = sessionStorage.getItem('reloaded-for');
    if (shouldReload(__BUILD__, build, tried)) {
      sessionStorage.setItem('reloaded-for', build!);
      location.replace(reloadUrl(location.href, build!));
    }
  } catch {
    /* 오프라인 등: 지금 화면 유지 */
  }
}

export function startUpdateCheck() {
  if (location.hostname === 'localhost' && location.port === '5173') return; // 개발 서버
  check();
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  // 같은 주소 범위의 예전(v1) 서비스 워커도 새 파일로 갱신
  navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.update().catch(() => {}))).catch(() => {});
}
