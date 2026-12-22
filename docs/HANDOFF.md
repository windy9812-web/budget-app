# 작업 이어가기 안내 (PC로 옮길 때) — 2026-12-20 기준

> **PC 이전은 끝났다(2026-12-19).** 최신 진행 현황·다음 할 일은 `CLAUDE.md` §11, PC 작업 메모는 §9.1.

> 이 문서는 **공개 저장소에 올라간다**. 실제 금액·이름·계좌·문자 원문은 넣지 않는다.
> 개인 자료와 실제 값이 담긴 시작 프롬프트는 따로 받은 **개인 패키지(zip)** 안의 `00-시작-프롬프트.md`에 있다.

## 1. 지금 상태 한눈에
- 앱: 목표 가계부 v2(옛 이름: 은퇴 준비 가계부). React 19 + TypeScript + Vite 6 + Zustand, 테스트는 Vitest와 Playwright 스모크.
- 안드로이드: Capacitor 7로 감싼 APK.
  - GitHub Actions(`.github/workflows/android.yml`)가 main에 푸시될 때마다 빌드해서 **Releases `apk-2.0.N`**으로 올린다. 마지막은 2.0.11(문자 자동 읽기).
- 데모(가짜 데이터): https://windy9812-web.github.io/budget-app/v2/ — Pages에는 저장소의 `v2/` 폴더가 그대로 올라간다.
- 데이터: 폰 안(IndexedDB)에만 저장한다. 저장본 형식은 **v4**(`src/data/snapshot.ts`, 문자 설정·마지막 읽은 시각 추가).
  - v1~v3 저장본은 읽을 때 자동으로 옮겨진다.
- 테스트: Vitest 223개 + node 테스트 19개.
- 규칙·설계의 정본은 **`CLAUDE.md`**다. 작업 전에 반드시 읽는다.

## 2. PC 준비 (Windows 기준, 한 번만)
1. 설치: Git, Node.js 22 LTS, Claude Code(데스크톱 앱 또는 CLI).
2. 내려받기:
   ```
   git clone https://github.com/windy9812-web/budget-app.git
   cd budget-app
   npm ci
   npx playwright install chromium   # e2e 스모크용(PC에는 브라우저가 따로 필요)
   ```
3. 확인:
   ```
   npm test            # Vitest + node 테스트
   npm run typecheck
   npm run build       # → v2/ (Pages 데모)
   npx vite preview --port 4173   # 다른 창에서 띄운 뒤
   npm run e2e         # 스모크
   npm run dev         # 개발 서버
   ```
4. 개인 패키지 zip은 **저장소 밖**에 푼다(예: `C:\가계부-개인자료\`).
   - 개발용 개인 설정 파일만 저장소의 `config/`로 복사한다. `config/*.local.*` 패턴이라 git에서 제외된다.
     - `personal.local.json`
     - `income.local.tsv`
     - 보조 스크립트 `*.local.ts`·`*.local.py`·`*.local.cjs`
   - 디자인 시안은 `design/`에 복사해도 git에서 제외된다(`*.local.*`).
5. Claude Code를 `budget-app` 폴더에서 열고, 개인 패키지의 `00-시작-프롬프트.md` 내용을 첫 메시지로 붙여넣는다.

## 3. 자주 쓰는 작업
- **APK 새로 받기:** main에 앱 코드를 푸시하면 자동으로 빌드된다. 폰에서 Releases의 최신 apk를 **기존 앱 위에 설치**한다(지우면 폰 데이터가 사라진다).
- **서명:** `android/release.keystore` + GitHub Secret `ANDROID_KEYSTORE_PASSWORD`.
  - 키나 암호를 바꾸면 앱을 지워야 업데이트되고 데이터가 사라지므로 **절대 바꾸지 않는다**.
  - 암호는 저장소에 없다. 개인 패키지에 사본이 있다.
- **내 문자 백업 → 앱 가져오기 파일:**
  ```
  npx vite-node --root . scripts/make-import.ts -- --config config/personal.local.json --sms <SMS Backup&Restore xml> --income config/income.local.tsv --today YYYY-MM-DD --out config/import.local.json
  ```
  결과 파일은 폰에서 설정 → 데이터 → 파일에서 가져오기로 넣는다. 가져오면 지금 기록이 그 파일 내용으로 바뀐다.
  - `--sms-settings-out config/sms-settings.local.json`을 더하면 **문자 설정만 든 파일**도 만든다(폰 기록은 그대로 두고 문자 자동 읽기 설정만 넣을 때).
- **커밋 전:** diff에 개인 정보(이름·금액·계좌·지역)가 없는지 grep으로 확인한다. 테스트 픽스처는 가짜 값만 쓴다.

## 4. 지금까지 만든 기능 (요약)
- **탭 6개:** 홈 / 예산 / 분류 / 분석 / 목표 / 설정. 상단(제목 + 판정 블록)은 고정된다.
- **홈**
  - 하루 쓸 수 있는 돈, 그 근거, 알람.
  - 목표 계기판, 할 일(급여·상여금·대출 이자·세금&범칙금 직접 입력).
  - 변동비 남은 돈을 **상한 기준 + 생활비통장 이체액 기준** 두 가지로 보여 준다.
- **예산**
  - 변동비·고정비·아이생활비 행. 항목을 누르면 이번 달 거래가 나오고, 거래를 누르면 분류를 고칠 수 있다.
  - **세금&범칙금** 올해 내역: 문자 자동 + 직접 입력. 최근 3건만 보이고 '모두 보기/접기'. 누르면 종류(재산세·토지세 등)를 고친다.
- **분류:** 분류 대기 1탭 분류(같은 가맹점 함께 + 학습), **분류 고치기**(확정·무시 거래 검색 → 재분류, 같은 가맹점 모두 바꾸기).
- **분석**
  - 끝난 예산 월 vs 이전 12개월 평균, 월별 추이(평균 초과는 빨강), 항목별 변화.
  - 연도별 합계는 변동비 기록이 3개월 이상인 해부터 보인다.
- **목표:** 마이너스통장(직접 입력, 마이너스면 대출·플러스면 저축), 은퇴 페이스, 대출, 순자산.
- **설정:** 내 정보(첫 실행 마법사와 같은 화면), 항목별 상한, 학습 규칙, 파일에서 가져오기, 처음 상태로 되돌리기.
- **문자 해석:** 우리카드·삼성카드·우리은행.
  - RCS(채팅+) JSON 본문, 한 줄 은행 형식, 취소·매출접수 변형을 처리한다.
  - 본인 이름 이체는 무시한다.
  - 가맹점 사전, 세금&범칙금 자동 분류(`src/domain/classify/tax-rules.ts`).
- **대출 이자 알림톡(카카오톡):** 앱이 읽을 수 없어서 이자 입력 시트에 '은행 알림톡 붙여넣기'를 두었다(`src/domain/sms/loan-notice.ts`).

## 5. 남은 일 / 확인할 것
- [x] 안드로이드 **문자 읽기 플러그인**(`READ_SMS`, 화이트리스트 발신번호만, 앱 열 때마다) — 2026-12-20. 폰에서 확인할 것: 긴 문자(MMS)·RCS가 읽히는지(설정 탭 '마지막 읽기'의 일반/긴 문자 건수).
- [ ] 알림톡 자동 받기: 알림 접근 권한(NotificationListener) 플러그인(❓).
- [ ] 앱 안에서 **내보내기/암호화 백업**(지금은 가져오기만 있음, 평문 JSON).
- [ ] 지문/PIN 잠금, SQLite(SQLCipher) 어댑터(지금은 IndexedDB).
- [ ] 분류 체계 편집 화면(지금은 코드 상수).
- [x] 예전 커밋에 남아 있던 실제 값 → 2026-12-20 git 기록 전체에서 가짜 값으로 바꿈(강제 푸시). 다른 PC에 예전 사본이 있으면 새로 clone할 것.
- [ ] 개인 데이터 불일치 확인 목록은 개인 패키지의 시작 프롬프트에 있다.
