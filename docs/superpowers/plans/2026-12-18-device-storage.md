# 기기 저장 (IndexedDB) — 계획

목표: 앱에서 바꾼 내용(분류·직접 입력·상한·학습 규칙·마통 잔액·상환)이 **이 기기에만** 저장되어 다시 열어도 유지된다.
서버·클라우드 전송 없음. 나중에 안드로이드(SQLite)로 바꿀 때는 어댑터만 교체한다.

## 구조
- `src/data/snapshot.ts` (순수): 저장할 부분만 뽑는 `toSnapshot(state, savedAt)`, 읽은 값을 검사·이전하는 `parseSnapshot(raw)`.
  - 형식: `{ v: 1, savedAt, data: { txs, caps, learned, capHistory, minusBalance, minusHistory, repayments } }`
  - 모양이 틀리거나 모르는 버전이면 `null`(덮어쓰지 않고 데모로 시작, 원본 보존).
- `src/data/adapter.ts`: `DataAdapter { load, save, clear }` — `memoryAdapter()`(테스트), `indexedDbAdapter()`(DB `budget-app`, store `kv`, key `state`).
- `src/state/persist.ts`: `hydrate(store, adapter)` → 저장본이 있으면 적용(+5년 정리), `startPersist(store, adapter)` → 변경 시 300ms 뒤 저장, 화면 숨김·종료 시 즉시 저장.
  저장 상태(`lastSavedAt`, `error`)를 설정 탭에 표시. `navigator.storage.persist()`로 브라우저 자동 정리 방지 요청.
- `main.tsx`: 화면을 그리기 전에 불러오기(깜빡임 방지). 실패해도 앱은 뜨고 설정에 오류 표시.
- 상환: 스토어 `repayments[]`, `addRepayment` (잔액 초과 거절) → 대출 잔액 = 기준 잔액 − Σ상환.
- 설정 탭 '데이터': 저장 위치·마지막 저장 시각·영구 저장 여부·**처음 상태로 되돌리기**(확인 후 삭제·새로고침).

## 테스트
- snapshot: 왕복, `today`·함수 제외, 잘못된 값/버전 거절.
- persist: 바꾸면 저장됨, 새 스토어에 불러오면 같은 상태, 저장본 없으면 데모 유지, 손상되면 덮어쓰지 않음.
- adapter: fake-indexeddb로 save/load/clear.
- store: 상환 → 잔액 감소, 잔액 초과 거절.
- e2e: 바꾸고 새로고침 → 유지, 되돌리기 → 데모.
