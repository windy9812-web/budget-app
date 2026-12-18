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

  // 이자 입력
  await p.getByRole('button', { name: '저장' }).first().click();
  await p.getByText('입력됨').first().waitFor();

  // 예산 행 펼치기 → 12개월 통계
  await p.locator('nav.tab button', { hasText: '예산' }).click();
  await p.locator('.crow', { hasText: '배달' }).click();
  await p.getByText('12개월 평균').first().waitFor();
  assert.ok(await p.locator('.detail li').count() > 0, '최근 거래 표시');

  // 목표: 상환 입력
  await p.locator('nav.tab button', { hasText: '목표' }).click();
  await p.getByRole('button', { name: '상환 입력' }).click();
  await p.getByLabel('상환 금액').fill('1000000');
  await p.getByRole('button', { name: '저장' }).click();
  await p.getByText('상환 (데모라 저장되지 않아요)').waitFor();

  // 계획: 차트 툴팁, 표로 보기
  await p.locator('nav.tab button', { hasText: '계획' }).click();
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
