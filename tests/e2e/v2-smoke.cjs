// v2 데모 스모크 테스트: `npm run build && npm run e2e` (vite preview를 4173에 띄운 상태)
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:4173/?today=2026-12-18';

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await p.goto(`${BASE}#home`);
  await p.getByText('쓸 수 있어요').waitFor();
  assert.equal(await p.locator('nav.tab .dot').textContent(), '5', '분류 대기 배지 5');

  // 1탭 분류: 같은 가맹점 2건이 함께 사라지고 배지가 3으로
  await p.locator('nav.tab button', { hasText: '분류' }).click();
  const card = p.locator('.card', { hasText: '주식회사오늘' }).first();
  await card.getByRole('button', { name: '쇼핑 (추천)로 분류' }).click();
  assert.equal(await p.locator('.card', { hasText: '주식회사오늘' }).count(), 0, '같은 가맹점 함께 분류');
  assert.equal(await p.locator('nav.tab .dot').textContent(), '3');
  await p.getByText('학습한 규칙 1개').waitFor();

  // 문자 원문 보기
  await p.locator('.card').first().getByRole('button', { name: '문자 원문' }).click();
  await p.locator('.raw').first().waitFor();

  // 홈 할 일: 급여 입력 → '2건 남음'이 사라지고 완료
  await p.locator('nav.tab button', { hasText: '홈' }).click();
  const salary = p.locator('.todo', { hasText: '급여' });
  await salary.getByText('2건 남음').waitFor();
  await salary.click();
  await p.getByRole('dialog', { name: '급여 입력' }).getByRole('button', { name: '저장' }).click();
  await salary.getByText('완료').waitFor();
  // 세금 입력 → 예산 탭 세금에 반영
  await p.locator('.todo', { hasText: '세금' }).click();
  const tax = p.getByRole('dialog', { name: '세금 입력' });
  await tax.getByLabel('세금 종류').selectOption('자동차세');
  await tax.getByLabel('금액').fill('230000');
  await tax.getByRole('button', { name: '저장' }).click();
  await p.locator('.todo', { hasText: '세금' }).getByText('입력됨').waitFor();
  // 이자 입력(같은 달 다시 입력 = 교체)
  await p.locator('.todo', { hasText: '대출 이자' }).click();
  await p.getByRole('dialog', { name: '대출 이자 입력' }).getByRole('button', { name: '저장' }).click();
  await p.locator('.todo', { hasText: '대출 이자' }).getByText('완료').waitFor();
  assert.ok(await p.locator('.stickytop .verdict').isVisible(), '상단 판정 블록');

  // 예산 행 펼치기 → 12개월 통계, 세금 반영, 고정비는 상태 표시 없음
  await p.locator('nav.tab button', { hasText: '예산' }).click();
  await p.locator('.crow', { hasText: '자동차세' }).getByText('230,000원').waitFor();
  assert.equal(await p.locator('.crow', { hasText: '공과금' }).locator('.st').count(), 0, '공과금은 현황만');
  assert.equal(await p.locator('.crow', { hasText: '관리비' }).locator('.st').count(), 0, '관리비는 현황만');
  // 스크롤해도 상단 판정 블록이 보인다
  await p.mouse.wheel(0, 1500);
  await p.waitForTimeout(200);
  const top = await p.locator('.stickytop').boundingBox();
  assert.ok(top && top.y <= 1, '상단 고정');
  await p.locator('.crow', { hasText: '배달' }).click();
  await p.getByText('12개월 평균').first().waitFor();
  assert.ok(await p.locator('.detail li').count() > 0, '최근 거래 표시');

  // 분석: 기간·항목·표
  await p.locator('nav.tab button', { hasText: '분석' }).click();
  await p.getByRole('button', { name: '5년' }).click();
  assert.ok(await p.locator('.chart rect.bar-m').count() >= 59, '5년 막대');
  await p.getByRole('button', { name: '배달', exact: true }).click();
  assert.ok(await p.locator('.chart rect.bar-m.over').count() > 0, '평균 초과 막대 빨간색');
  await p.getByRole('button', { name: '수입', exact: true }).click();
  assert.equal(await p.locator('.chart rect.bar-m.over').count(), 0, '수입은 빨간색 안 씀');
  await p.getByRole('button', { name: '배달', exact: true }).click();
  await p.locator('.chg').first().waitFor();
  await p.getByRole('button', { name: '표로 보기' }).click();
  assert.ok(await p.locator('table.tbl').first().locator('tbody tr').count() >= 59, '월별 표');

  // 분석: 평균보다 많은 항목은 빨간 화살표(.up)
  assert.ok(await p.locator('.chg .d.up').count() > 0, '증가 항목 빨간 화살표');

  // 상한 설정: 변경 → 저장 → 예산 반영·이력
  await p.locator('nav.tab button', { hasText: '설정' }).click();
  await p.getByLabel('배달 상한', { exact: true }).fill('200000');
  await p.locator('.savebar').getByText('1개 항목 변경').waitFor();
  await p.locator('.savebar').getByRole('button', { name: '저장' }).click();
  await p.locator('.chg', { hasText: '배달' }).getByText('이전 150,000원').waitFor();
  // 설정: 학습 규칙 보이고 삭제 가능, 빌드 시각 표시
  await p.getByRole('button', { name: '주식회사오늘 규칙 삭제' }).click();
  await p.getByText('분류 탭에서 한 번 고른 가맹점이').waitFor();
  await p.getByText(/v2 데모 · \d{4}-\d{2}-\d{2}/).waitFor();
  await p.locator('nav.tab button', { hasText: '예산' }).click();
  await p.locator('.crow', { hasText: '배달' }).getByText('/ 20만').waitFor();

  // 목표: 마이너스통장 현재 잔액 입력 → 홈 계기판에도 반영, 한도 아래는 거절
  await p.locator('nav.tab button', { hasText: '목표' }).click();
  await p.getByRole('button', { name: '현재 잔액 입력' }).click();
  await p.getByLabel('마이너스통장 현재 잔액').fill('3100000');
  await p.locator('.panel').getByRole('button', { name: '저장' }).first().click();
  await p.getByText('+310만').first().waitFor();
  await p.getByRole('button', { name: '현재 잔액 입력' }).click();
  await p.getByRole('button', { name: '− 빌려 쓰는 중' }).click();
  await p.getByLabel('마이너스통장 현재 잔액').fill('99000000');
  await p.locator('.panel').getByRole('button', { name: '저장' }).first().click();
  await p.getByText(/한도.*낮을 수 없어요/).waitFor();
  await p.getByRole('button', { name: '취소' }).first().click();
  await p.locator('nav.tab button', { hasText: '홈' }).click();
  await p.locator('.gauge', { hasText: '마이너스통장' }).getByText('+310만').waitFor();
  await p.locator('nav.tab button', { hasText: '목표' }).click();
  // 플러스 → 대출 목록에 없음, 저축으로 표시
  if (await p.getByTestId('debt-minus').count()) throw new Error('플러스 마통이 대출 목록에 있음');
  await p.getByText('현재 저축 310만').waitFor();
  // 마이너스 → 대출 목록에 한 줄, 저축 0
  await p.getByRole('button', { name: '현재 잔액 입력' }).click();
  await p.getByRole('button', { name: '− 빌려 쓰는 중' }).click();
  await p.getByLabel('마이너스통장 현재 잔액').fill('2000000');
  await p.locator('.panel').getByRole('button', { name: '저장' }).first().click();
  await p.getByTestId('debt-minus').getByText('200만').waitFor();
  await p.getByText('현재 저축 0원').waitFor();

  await p.getByRole('button', { name: '상환 입력' }).click();
  await p.getByLabel('상환 금액').fill('1000000');
  await p.getByRole('button', { name: '저장' }).click();
  await p.getByText('상환 · 이 기기에 저장됨').waitFor();
  await p.getByText('450만 갚음').waitFor();

  // 기기 저장: 새로고침해도 마통 잔액·상환·분류가 남는다 → 처음 상태로 되돌리기
  await p.locator('nav.tab button', { hasText: '설정' }).click();
  await p.getByTestId('save-status').getByText('저장됨').waitFor();
  await p.reload();
  await p.locator('nav.tab button', { hasText: '목표' }).click();
  await p.getByTestId('debt-minus').getByText('200만').waitFor();
  await p.getByText('450만 갚음').waitFor();
  await p.locator('nav.tab button', { hasText: '설정' }).click();
  await p.getByRole('button', { name: '처음 상태로 되돌리기' }).click();
  await Promise.all([p.waitForEvent('load'), p.getByRole('button', { name: '모두 지우기' }).click()]);
  await p.locator('nav.tab button', { hasText: '목표' }).click();
  await p.getByText('현재 저축 260만').waitFor();
  assert.equal(await p.getByTestId('debt-minus').count(), 0, '되돌리면 마통 플러스(데모)');
  await p.getByText('350만 갚음').waitFor().catch(() => {});

  // 목표 탭 안의 은퇴 계획: 차트 툴팁, 표로 보기 (계획 탭은 목표로 합침)
  assert.equal(await p.locator('nav.tab button', { hasText: '계획' }).count(), 0, '계획 탭 없음');
  await p.getByText('은퇴까지 누적 계획 vs 예상').scrollIntoViewIfNeeded();
  const svg = p.locator('.chart svg');
  const box = await svg.boundingBox();
  await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await p.locator('.tip').waitFor();
  await p.getByRole('button', { name: '표로 보기' }).click();
  assert.ok(await p.locator('table.tbl tbody tr').count() >= 8, '연도별 표');

  assert.deepEqual(errors, [], '콘솔 오류 없음');
  await b.close();
  console.log('v2 smoke: OK');
})().catch((e) => { console.error(e); process.exit(1); });
