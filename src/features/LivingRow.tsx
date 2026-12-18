import { manShort } from '../domain/money';
import { useApp } from '../state/store';

/** 변동비를 생활비통장 이체액(설정의 월급날 분배)과도 비교: 상한과 함께 '통장 기준 남은 돈'을 보여준다. */
export function LivingRow({ used }: { used: number }) {
  const living = useApp((s) => s.profile.allocation.living);
  if (!living) return null;
  const left = living - used;
  return (
    <div className="vrow living">
      <span>생활비통장 {manShort(living)} 기준</span>
      <span>{left >= 0 ? <>남은 <b>{manShort(left)}</b></> : <>초과 <b className="neg">{manShort(-left)}</b></>}</span>
    </div>
  );
}
