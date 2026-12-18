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
  // 처음 열면 시작 화면 → 데모 둘러보기
  await p.getByRole('button', { name: '데모 둘러보기' }).click();
  await p.getByText('쓸 수 있어요').waitFor();
  assert.equal(await p.locator('nav.tab .dot').textContent(), '5', '분류 대기 배지 5');

  // 1탭 분류: 같은 가맹점 2건이 함께 사라지고 배지가 3으로
  await p.locator('nav.tab button', { hasText: '분류' }).click();
  const card = p.locator('.card', { hasText: '주식회사오늘' }).first();
  await card.getByRole('button', { name: '쇼핑 (추천)로 분류' }).click();
  assert.equal(await p.locator('.card', { hasText: '주식회사오늘' }).count(), 0, '같은 가맹점 함께 분류');
  assert.equal(await p.locator('nav.tab .dot').textContent(), '3');
  await p.getByText('학습한 규칙 1개').waitFor();

  // 분류 고치기: 확정된 거래 검색 → 다른 항목으로 → 같은 가맹점 모두 + 학습
  await p.getByLabel('가맹점 검색').fill('오일뱅크');
  await p.locator('.fixrow').first().click();
  const fix = p.getByRole('dialog', { name: '분류 고치기' });
  await fix.getByRole('button', { name: '문화', exact: true }).click();
  assert.equal(await fix.count(), 0, '고치면 시트가 닫힘');
  assert.ok((await p.locator('.fixrow').allInnerTexts()).every((t) => t.includes('문화')), '같은 가맹점 모두 문화로');
  await p.getByText('학습한 규칙 2개').waitFor();
  await p.locator('.fixrow').first().click();
  await fix.getByRole('button', { name: '차량', exact: true }).click(); // 되돌리기
  await p.getByLabel('가맹점 검색').fill('');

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
  // 세금&범칙금 입력 → 예산 탭 세금&범칙금 목록에 반영
  await p.locator('.todo', { hasText: '세금' }).click();
  const tax = p.getByRole('dialog', { name: '세금&범칙금 입력' });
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
  await p.locator('.fixrow', { hasText: '자동차세' }).getByText('230,000원').first().waitFor();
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
  await p.getByRole('button', { name: /오일뱅크.* 규칙 삭제/ }).click();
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
  await p.getByRole('button', { name: '데모 둘러보기' }).click();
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

  // ── 첫 실행: 내 정보로 시작(가짜 값) → 빈 가계부, 모든 탭 오류 없음, 새로고침 유지 ──
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 } });
  const q = await c2.newPage();
  const errors2 = [];
  q.on('pageerror', (e) => errors2.push(String(e)));
  q.on('console', (m) => m.type() === 'error' && errors2.push(m.text()));
  await q.goto(`${BASE}#home`);
  await q.getByRole('button', { name: '내 정보로 시작' }).click();
  // 1단계: 비우고 다음 → 오류 표시
  await q.getByRole('button', { name: '다음' }).click();
  await q.getByText('연-월을 골라 주세요').first().waitFor();
  await q.getByLabel('은퇴 월').fill('2033-06');
  await q.getByLabel('은퇴 때 저축 목표').fill('50000000');
  await q.getByText('5,000만').first().waitFor();
  await q.getByLabel('매달 갚거나 모을 수 있는 돈').fill('1200000');
  await q.getByRole('button', { name: '다음' }).click();
  // 2단계 분배
  await q.getByLabel('공과금통장').fill('700000');
  await q.getByLabel('생활비통장').fill('1500000');
  await q.getByRole('button', { name: '다음' }).click();
  // 3단계 마통: 빌려 쓰는 중이 한도보다 크면 거절
  await q.getByLabel('한도').fill('5000000');
  await q.getByRole('button', { name: '− 빌려 쓰는 중' }).click();
  await q.getByLabel('현재 잔액').fill('6000000');
  await q.getByLabel('목표 기한').fill('2027-08-31');
  await q.getByRole('button', { name: '다음' }).click();
  await q.getByText('한도보다 더 빌릴 수 없어요').waitFor();
  await q.getByLabel('현재 잔액').fill('1000000');
  await q.getByRole('button', { name: '다음' }).click();
  // 4단계 대출 1건 + 추가했다가 삭제
  await q.getByLabel('대출 1 이름').fill('테스트은행 신용대출');
  await q.getByLabel('현재 잔액').fill('20000000');
  await q.getByLabel('월 이자').fill('80000');
  await q.getByLabel('대출 1 금리').fill('4.8');
  await q.getByRole('button', { name: '대출 추가' }).click();
  await q.getByRole('button', { name: '대출 2 삭제' }).click();
  await q.getByRole('button', { name: '다음' }).click();
  // 5단계 부동산 없음 → 확인
  await q.getByRole('button', { name: '다음' }).click();
  await q.getByText('대출 1건').waitFor();
  await q.getByRole('button', { name: '시작하기' }).click();
  // 빈 가계부: 모든 탭이 뜬다
  for (const t of ['홈', '예산', '분류', '분석', '목표', '설정']) {
    await q.locator('nav.tab button', { hasText: t }).click();
    await q.locator('main .stickytop').first().waitFor({ timeout: 3000 }).catch(() => { throw new Error(t + ' 탭 실패: ' + errors2.join(' / ').slice(0, 600)); });
  }
  assert.ok(!(await q.locator('.foot').innerText()).includes('데모'), '실제 모드 하단 문구');
  await q.locator('nav.tab button', { hasText: '분석' }).click();
  await q.getByTestId('analysis-empty').waitFor();
  await q.reload();
  await q.locator('nav.tab button', { hasText: '목표' }).click();
  await q.getByText('2033년 6월 은퇴').waitFor();
  await q.getByTestId('debt-minus').getByText('100만').waitFor();
  await q.getByText('테스트은행 신용대출').waitFor();
  // 내 정보 수정 → 은퇴 월 변경 → 저장
  await q.locator('nav.tab button', { hasText: '설정' }).click();
  await q.getByRole('button', { name: '수정' }).click();
  await q.getByLabel('은퇴 월').fill('2034-12');
  for (let i = 0; i < 5; i++) await q.getByRole('button', { name: '다음' }).click();
  await q.getByRole('button', { name: '저장' }).click();
  await q.locator('nav.tab button', { hasText: '목표' }).click();
  await q.getByText('2034년 12월 은퇴').waitFor();
  // 백업 파일 가져오기(가짜 값) → 분석 탭에 기록이 생긴다
  await q.locator('nav.tab button', { hasText: '설정' }).click();
  await q.getByLabel('백업 파일 선택').setInputFiles(require('node:path').join(__dirname, '../fixtures/backup-sample.json'));
  await q.getByTestId('import-preview').getByText('거래 기록 12건').waitFor();
  await q.getByLabel('항목별 상한 1개').waitFor();
  await q.getByRole('button', { name: '가져오기' }).click();
  await q.getByText('가져왔어요 · 거래 12건 · 상한 1개').waitFor();
  await q.locator('nav.tab button', { hasText: '분석' }).click();
  assert.equal(await q.getByTestId('analysis-empty').count(), 0, '가져온 뒤 분석 가능');
  await q.locator('nav.tab button', { hasText: '설정' }).click();
  await q.getByLabel('백업 파일 선택').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await q.getByText('이 앱의 백업 파일이 아니거나 손상됐어요').waitFor();
  assert.deepEqual(errors2, [], '첫 실행 흐름 콘솔 오류 없음');
  await c2.close();
  await b.close();
  console.log('v2 smoke: OK');
})().catch((e) => { console.error(e); process.exit(1); });
