// 카드 승인 문자/알림 파서
// 여러 카드사의 서로 다른 문자 형식을 "줄 단위 규칙"으로 해석한다.
// 반환: [{ amount, merchant, date: Date, card, cancel, raw }]

const NOISE_LINE = /^(\[?web발신\]?|\[?국외발신\]?|누적|잔액|잔여|한도|사용가능|체크카드잔액|일시불|할부|\(?광고\)?)/i;
const NAME_LINE = /^[가-힣]\*[가-힣]{0,3}(님)?$|^[가-힣]{1,2}\*{1,2}[가-힣]?(님)?$/; // 홍*동, 김**
const CARD_RE = /([가-힣A-Za-z]+(?:카드|체크|페이|뱅크|은행))/;
const AMOUNT_RE = /(\d[\d,]{0,12})\s*원/;
const DATE_TIME_RE = /(?:(\d{4})[./-])?(\d{1,2})[./-](\d{1,2})\s*(?:\([월화수목금토일]\))?\s*(\d{1,2}):(\d{2})(?::\d{2})?/;
const DATE_ONLY_RE = /(?:(\d{4})[./-])?(\d{1,2})[./-](\d{1,2})(?!\d)/;

/** 여러 문자를 한꺼번에 붙여넣은 경우 메시지 단위로 나눈다. */
export function splitMessages(text) {
  const norm = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!norm) return [];
  // [Web발신] 기준으로 먼저 분리
  let parts = norm.split(/(?=\[(?:web발신|국외발신)\])/i).map(s => s.trim()).filter(Boolean);
  // 각 조각 안에서 빈 줄로 한 번 더 분리 (승인 문자가 빈 줄로 구분된 경우)
  parts = parts.flatMap(p => p.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean));
  // 금액이 없는 조각은 앞 조각에 붙인다 (메시지 중간 빈 줄 대비)
  const merged = [];
  for (const p of parts) {
    if (merged.length && !AMOUNT_RE.test(p)) merged[merged.length - 1] += '\n' + p;
    else merged.push(p);
  }
  return merged;
}

function toNumber(s) {
  return Number(String(s).replace(/,/g, ''));
}

function buildDate(m, now, withTime) {
  let year = m[1] ? Number(m[1]) : now.getFullYear();
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const h = withTime ? Number(m[4]) : now.getHours();
  const min = withTime ? Number(m[5]) : now.getMinutes();
  let d = new Date(year, month, day, h, min);
  // 연도가 없고 미래 날짜가 되면(1월에 12월 문자 붙여넣기) 작년으로
  if (!m[1] && d.getTime() - now.getTime() > 2 * 86400000) {
    d = new Date(year - 1, month, day, h, min);
  }
  if (month < 0 || month > 11 || day < 1 || day > 31 || isNaN(d)) return null;
  return d;
}

/** 한 건의 문자를 파싱한다. 금액을 못 찾으면 null */
export function parseMessage(raw, now = new Date()) {
  const text = String(raw || '').replace(/\r\n?/g, '\n').trim();
  if (!text) return null;
  const cancel = /취소|환불|승인거절|거절/.test(text);
  const declined = /거절/.test(text);

  // 금액: 누적/잔액 줄이 아닌 곳의 첫 번째 "...원"
  let amount = null;
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  let amountLineIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^(누적|잔액|잔여|한도|사용가능)/.test(line)) continue;
    const segs = line.split(/(?=누적|잔액|잔여|한도)/); // "12,000원 누적 50,000원" 같은 한 줄
    const m = segs[0].match(AMOUNT_RE);
    if (m) { amount = Math.abs(toNumber(m[1])); amountLineIdx = i; break; }
  }
  if (!amount || !isFinite(amount)) return null;

  // 카드명
  const cardM = text.match(CARD_RE);
  const card = cardM ? cardM[1].replace(/^\[?web발신\]?/i, '') : '';

  // 날짜
  let date = null, dateLineIdx = -1, dateMatchEnd = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(DATE_TIME_RE);
    if (m) { date = buildDate(m, now, true); dateLineIdx = i; dateMatchEnd = m.index + m[0].length; break; }
  }
  if (!date) {
    for (let i = 0; i < lines.length; i++) {
      if (i === amountLineIdx) continue;
      const m = lines[i].match(DATE_ONLY_RE);
      if (m && Number(m[2]) <= 12) { date = buildDate(m, now, false); dateLineIdx = i; dateMatchEnd = m.index + m[0].length; break; }
    }
  }
  if (!date) date = new Date(now);

  // 가맹점: (1) 날짜/시간 뒤 같은 줄의 나머지 (2) 날짜 줄 다음 줄 (3) 남은 줄 중 노이즈가 아닌 것
  const isCandidate = (l) => l && !NOISE_LINE.test(l) && !NAME_LINE.test(l)
    && !AMOUNT_RE.test(l) && !DATE_TIME_RE.test(l) && !/승인|취소|결제\s*$/.test(l)
    && !CARD_RE.test(l) && !/^\d+$/.test(l) && !/^[*\d\s-]+$/.test(l);
  const clean = (s) => s.replace(/^[\s\-:|/]+|[\s\-:|/]+$/g, '').replace(/\s*누적.*$|\s*잔액.*$/, '').trim();

  let merchant = '';
  if (dateLineIdx >= 0) {
    const rest = clean(lines[dateLineIdx].slice(dateMatchEnd));
    if (rest && !AMOUNT_RE.test(rest) && !/^(일시불|할부)/.test(rest)) merchant = rest;
    if (!merchant) {
      for (let i = dateLineIdx + 1; i < lines.length; i++) {
        if (isCandidate(lines[i])) { merchant = clean(lines[i]); break; }
      }
    }
  }
  if (!merchant) {
    const after = lines.slice(amountLineIdx + 1).find(isCandidate)
      || lines.find(isCandidate);
    if (after) merchant = clean(after);
  }
  // 금액 줄에 가맹점이 같이 있는 형식: "12,500원 일시불 스타벅스"
  if (!merchant && amountLineIdx >= 0) {
    const rest = clean(lines[amountLineIdx].replace(AMOUNT_RE, '').replace(/일시불|\d+개월|할부/g, ''));
    if (rest && !DATE_TIME_RE.test(rest)) merchant = rest;
  }

  return { amount, merchant: merchant || '알 수 없음', date, card, cancel, declined, raw: text };
}

export function parseMany(text, now = new Date()) {
  return splitMessages(text).map(m => parseMessage(m, now)).filter(Boolean);
}

// 가맹점 이름으로 카테고리 추측 (사용자가 지정한 학습 결과가 우선)
const KEYWORDS = {
  food: ['식당', '김밥', '분식', '치킨', '피자', '버거', '맥도날드', '롯데리아', '버거킹', '맘스터치', 'kfc', '배달의민족', '배민', '요기요', '쿠팡이츠', '국밥', '반점', '횟집', '고기', '갈비', '족발', '샤브', '초밥', '스시', '라멘', '서브웨이', '한솥', '본죽', '도시락'],
  cafe: ['스타벅스', '커피', '카페', '투썸', '이디야', '메가', '빽다방', '컴포즈', '폴바셋', '할리스', '파스쿠찌', '베이커리', '파리바게뜨', '뚜레쥬르', '던킨', '배스킨', '공차', '설빙'],
  mart: ['gs25', 'cu ', 'cu(', '씨유', '세븐일레븐', '이마트24', '이마트', '홈플러스', '롯데마트', '코스트코', '마트', '편의점', '다이소', '농협하나로', '킴스클럽', '트레이더스'],
  transport: ['택시', '카카오t', '카카오모빌리티', '티머니', '교통', '지하철', '버스', '코레일', 'srt', '주유', 'sk에너지', 'gs칼텍스', '에쓰오일', 's-oil', '현대오일뱅크', '주차', '하이패스', '쏘카', '타다'],
  shopping: ['쿠팡', '네이버페이', '11번가', 'g마켓', '옥션', '무신사', '지그재그', '에이블리', '올리브영', '29cm', 'ssg', '롯데온', '아마존', '알리', 'aliexpress', '테무', '백화점', '아울렛', '유니클로', '자라'],
  living: ['통신', 'skt', 'kt ', 'lg유플러스', '관리비', '전기', '가스', '수도', '보험', '넷플릭스', '유튜브', '스포티파이', '멜론', '디즈니', '왓챠', '티빙', '애플', 'google'],
  health: ['병원', '의원', '약국', '치과', '한의원', '헬스', '필라테스', '요가', '피트니스'],
  culture: ['cgv', '메가박스', '롯데시네마', '영화', '서점', '교보', 'yes24', '알라딘', '노래', 'pc방', '피씨방', '볼링', '인터파크', '티켓'],
};

export function guessCategory(merchant, merchantMap = {}, categoryIds = []) {
  const key = normalizeMerchant(merchant);
  if (merchantMap[key] && categoryIds.includes(merchantMap[key])) return merchantMap[key];
  const lower = ' ' + String(merchant || '').toLowerCase() + ' ';
  for (const [cat, words] of Object.entries(KEYWORDS)) {
    if (!categoryIds.includes(cat)) continue;
    if (words.some(w => lower.includes(w))) return cat;
  }
  return categoryIds.includes('etc') ? 'etc' : categoryIds[categoryIds.length - 1];
}

/** "스타벅스 강남역점" / "스타벅스강남R점" → "스타벅스" 처럼 지점명을 떼어 학습 키로 쓴다 */
export function normalizeMerchant(m) {
  return String(m || '')
    .toLowerCase()
    .replace(/\(주\)|주식회사|㈜/g, '')
    .replace(/\s+\S*점$/, '') // 띄어쓴 지점명만 제거: "스타벅스 강남역점" → "스타벅스"
    .replace(/\s+/g, '')
    .trim();
}
