# 도메인 코어 (1단계) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** UI 없이 테스트로 검증되는 순수 도메인 로직 — 예산 월, 문자 해석·분류, 예산 상태, 대출·목표 계산.

**Architecture:** `src/domain/` 아래 순수 TypeScript 함수(UI·저장소 import 금지). 개인 값은 전부 `DomainConfig` 인자로 주입한다.
문자는 `parse`(형식만 해석) → `classify`(분류 규칙 적용) 두 단계로 나눈다.

**Tech Stack:** TypeScript 5.9 (strict), Vitest 3. v1 테스트(`node --test`)는 v1 제거 전까지 함께 돈다.

**Spec:** `CLAUDE.md` (§0 절대 규칙, §2 도메인, §3 문자, §3.5 목표, §4 예산)

## Global Constraints
- 돈은 정수(원). 비율 비교는 정수 곱셈으로(부동소수 비교 금지).
- 시간대는 한국(KST, UTC+9) 고정 — 컨테이너·폰의 TZ와 무관하게 결과가 같아야 한다.
- 예산 월 = 21일~다음달 20일, 키는 시작월(`2026-12`).
- 코드·테스트에는 `config/personal.example.json` 수준의 가짜 값만.
- 모르는 문자 형식은 예외를 던지지 않고 `needs_review`.

## Review Focus
1. 해를 넘기는 문자(12월 문자를 1월에 받음)의 연도 추론
2. `이마트24`(편의점) vs `이마트`(마트), `KTX`(기차) vs `KT`(통신비) 같은 접두어 충돌
3. 날짜/시간 줄이 없는 우리카드 변형(관리비, 기준일)
4. 사용률 경계값(정확히 80%, 100%, 경과율+5%p)
5. 마이너스통장 음수 잔액이 부채로 합산되는지

## File Structure
| 파일 | 책임 |
|---|---|
| `src/domain/time.ts` | KST 변환(`kstParts`, `kstEpoch`) |
| `src/domain/period.ts` | 예산 월 계산, 경과일 |
| `src/domain/money.ts` | 원 표기, 만원 반올림 |
| `src/domain/config.ts` | `DomainConfig` 타입 |
| `src/domain/sms/types.ts` | `SmsInput`, `ParsedSms` |
| `src/domain/sms/parse-woori-card.ts` · `parse-samsung-card.ts` · `parse-woori-bank.ts` | 형식별 어댑터 |
| `src/domain/sms/route.ts` | 발신번호 → 어댑터, `processSms` |
| `src/domain/classify/merchant-rules.ts` | 가맹점 → L1/L2/L3 (학습 규칙 > 기본 사전 > 기타) |
| `src/domain/classify/bank-rules.ts` | 우리은행 출금 분류(공과금 L3, 아이생활비) |
| `src/domain/budget.ts` | 상태 판정, 12개월 통계·상한 제안, 하루 사용 가능액 |
| `src/domain/loans.ts` | 잔액, 추정 금리, 상환 우선순위, 마통 단계, 순자산 |
| `src/domain/goals.ts` | 은퇴 목표 필요 페이스·상태 |

## Tasks
- [ ] **1. 기반**: tsconfig·vitest·`npm test` / time·period·money + 테스트 (예: 2026-12-20 → `2026-11`, 2026-12-21 → `2026-12`)
- [ ] **2. 문자 해석**: 3개 어댑터 + route, `tests/fixtures/sms/samples.json` 골든 테스트 전부 통과, 취소·모르는 형식·연도 넘김 테스트
- [ ] **3. 분류**: 가맹점 사전(§2.5)·학습 규칙 우선·personal `localMerchants`, 은행 출금 분류(보험료/대출이자+loanId/통신비, 아이 용돈 vs 생활비 지원)
- [ ] **4. 예산**: `budgetStatus`(정상/주의/위험/비활성, 페이스는 변동비만), `monthlyStats`(Avg/Min/Max/중앙값, 제안=평균 만원 반올림), `dailyAllowance`
- [ ] **5. 대출·목표**: `loanBalance`, `estimatedRateBp`, `repaymentPriority`, `minusAccountView`(쓸 수 있는 돈·부채), `netWorth`, `retirementPace`(정상 ≥100%, 주의 ≥80%, 위험, 상환 중지 기간은 정보)

각 작업: 실패하는 테스트 작성 → 실패 확인 → 최소 구현 → 전체 통과 → 개인정보 점검 후 커밋.
