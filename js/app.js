import { parseMany, guessCategory } from './parser.js';
import {
  loadState, saveState, defaultState, summarize, crossedWarnings, noSpendStats, periodHistory,
  periodOf, txsIn, dayKey, uid, isDuplicate, findCancelTarget, learnMerchant, DAY,
} from './store.js';

// ---------- 상태 ----------
let state = loadState();
const ui = {
  tab: 'home',
  addMode: 'paste', // paste | manual
  pasteText: '',
  parsed: [], // 미리보기 항목
  historyOffset: 0,
  historyCat: 'all',
  manual: null,
};

const $view = document.getElementById('view');
const $sheet = document.getElementById('sheet');

// ---------- 유틸 ----------
const won = (n) => `${Math.round(n).toLocaleString('ko-KR')}원`;
const man = (n) => {
  const a = Math.abs(n);
  if (a >= 100000000) return `${(n / 100000000).toFixed(1).replace(/\.0$/, '')}억`;
  if (a >= 10000) return `${(n / 10000).toFixed(a >= 1000000 ? 0 : 1).replace(/\.0$/, '')}만`;
  return Math.round(n).toLocaleString('ko-KR');
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일`;
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const hm = (ts) => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const catById = (id) => state.categories.find(c => c.id === id) || { id, name: '미분류', emoji: '❔', budget: 0 };
const catIds = () => state.categories.map(c => c.id);
const toLocalInput = (ts) => { const d = new Date(ts); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fromLocalInput = (v) => new Date(v).getTime();
const LEVEL_ICON = ['', '⚠️', '⛔'];
const LEVEL_TEXT = ['', '주의', '초과'];

function persist() { saveState(state); }

function toast(html, level = 0, ms = 3500) {
  const el = document.createElement('div');
  el.className = `toast l${level}`;
  el.innerHTML = html;
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => el.remove(), ms);
}

/** 지출 추가 전후를 비교해서 경고를 띄운다 */
function notifyWarnings(before) {
  const after = summarize(state);
  const warns = crossedWarnings(before, after);
  for (const w of warns) {
    const pct = Math.round(w.ratio * 100);
    const msg = w.level === 2
      ? `${w.emoji} ${w.name} 예산을 <b>초과</b>했어요 (${pct}%) · ${won(-w.remaining)} 넘음`
      : `${w.emoji} ${w.name} 예산의 <b>${pct}%</b>를 썼어요 · 남은 돈 ${won(w.remaining)}`;
    toast(`<span>${LEVEL_ICON[w.level]}</span><span>${msg}</span>`, w.level, 6000);
    if (state.settings.notify && 'Notification' in window && Notification.permission === 'granted') {
      const plain = msg.replace(/<[^>]+>/g, '');
      navigator.serviceWorker?.ready
        .then(reg => reg.showNotification(`${LEVEL_TEXT[w.level]}: 예산 알림`, { body: plain, icon: 'icons/icon-192.png', tag: `warn-${w.id || 'total'}` }))
        .catch(() => new Notification(`${LEVEL_TEXT[w.level]}: 예산 알림`, { body: plain }));
    }
  }
  if (after.todayLeft < 0 && before.todayLeft >= 0) {
    toast(`<span>⛔</span><span>오늘 쓸 수 있는 돈을 넘었어요. 내일 하루 예산이 줄어들어요.</span>`, 2, 6000);
  }
}

// ---------- 라우팅 ----------
const TITLES = { home: '내 가계부', add: '지출 입력', history: '내역', stats: '통계', settings: '설정' };
function go(tab) {
  ui.tab = tab;
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  render();
  window.scrollTo(0, 0);
}
document.querySelector('.tabbar').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (b) go(b.dataset.tab);
});

function render() {
  const s = summarize(state);
  document.getElementById('page-title').textContent = TITLES[ui.tab];
  document.getElementById('period-label').textContent =
    `${md(s.period.start)} ~ ${md(new Date(s.period.end - DAY))} · D-${s.remainingDays - 1}`;
  const fn = { home: renderHome, add: renderAdd, history: renderHistory, stats: renderStats, settings: renderSettings }[ui.tab];
  $view.innerHTML = fn(s);
  bind[ui.tab]?.();
}

// ---------- 홈 ----------
function meter(ratio, level, pace) {
  const w = Math.min(100, Math.max(0, ratio * 100));
  return `<div class="meter l${level}" role="img" aria-label="${Math.round(ratio * 100)}% 사용">
    <div class="fill" style="width:${w}%"></div>
    ${pace != null ? `<div class="pace" style="left:calc(${Math.min(100, pace * 100)}% - 1px)" title="오늘까지 써도 되는 위치"></div>` : ''}
  </div>`;
}

function renderHome(s) {
  const over = s.todayLeft < 0;
  const alerts = [
    ...(s.level ? [{ emoji: '💰', name: '이번 달 전체', level: s.level, ratio: s.spentRatio, remaining: s.remaining }] : []),
    ...s.categories.filter(c => c.level > 0).sort((a, b) => b.ratio - a.ratio),
  ];
  const paceMsg = s.spentRatio > s.timeRatio + 0.05
    ? `<span class="badge l1">⚠️ 페이스 빠름</span> 지금 속도면 예산이 일찍 바닥나요`
    : `<span class="badge good">✓ 페이스 양호</span> 기간 ${Math.round(s.timeRatio * 100)}% 지남 · 예산 ${Math.round(s.spentRatio * 100)}% 사용`;
  const recent = [...state.txs].sort((a, b) => b.ts - a.ts).slice(0, 5);
  const ns = noSpendStats(state);

  return `
  <section class="card hero ${over ? 'over' : ''}">
    <div class="label">오늘 쓸 수 있는 돈</div>
    <div class="big num">${over ? '-' : ''}${Math.abs(s.todayLeft).toLocaleString('ko-KR')}<small>원</small></div>
    <div class="sub">${over ? '⛔ 오늘 예산을 넘었어요 · ' : ''}하루 예산 ${won(s.dailyBudget)} · 오늘 ${won(s.spentToday)} 씀</div>
    <div class="sub small" style="margin-top:6px">${ns.todayClean ? `🔥 오늘 아직 무지출! ${ns.streak ? `(연속 ${ns.streak}일째)` : ''}` : ''}</div>
  </section>

  <section class="card">
    <h2>이번 달 예산 <span class="muted">${won(s.totalBudget)}</span></h2>
    ${meter(s.spentRatio, s.level, s.timeRatio)}
    <div class="meter-row"><span><b class="num">${won(s.spent)}</b> 사용</span><span>${s.remaining >= 0 ? `남은 돈 <b class="num">${won(s.remaining)}</b>` : `<b class="num" style="color:var(--critical-ink)">${won(-s.remaining)} 초과</b>`}</span></div>
    <div class="small muted" style="margin-top:8px">${paceMsg}</div>
  </section>

  ${alerts.length ? `<section>${alerts.map(a => `
    <div class="alert l${a.level}"><span class="ico">${LEVEL_ICON[a.level]}</span>
      <div><b>${a.emoji} ${esc(a.name)}</b> ${a.level === 2 ? `예산 초과 · ${won(-a.remaining)} 넘음` : `${Math.round(a.ratio * 100)}% 사용 · ${won(a.remaining)} 남음`}</div>
    </div>`).join('')}</section>` : ''}

  <section class="card">
    <h2>카테고리별 예산 <span class="muted">세로선 = 오늘까지 기준</span></h2>
    ${s.categories.filter(c => c.budget > 0 || c.spent > 0).map(c => `
      <div class="cat">
        <div class="cat-head">
          <span class="cat-name">${c.emoji} ${esc(c.name)} ${c.level ? `<span class="badge l${c.level}">${LEVEL_ICON[c.level]} ${LEVEL_TEXT[c.level]}</span>` : ''}</span>
          <span class="cat-left num">${c.remaining >= 0 ? `${won(c.remaining)} 남음` : `${won(-c.remaining)} 초과`}</span>
        </div>
        ${meter(c.ratio, c.level, s.timeRatio)}
        <div class="meter-row"><span class="num">${won(c.spent)} / ${won(c.budget)}</span><span class="num">${isFinite(c.ratio) ? Math.round(c.ratio * 100) + '%' : ''}</span></div>
      </div>`).join('')}
  </section>

  <section class="card">
    <h2>최근 지출 <button class="link" data-go="history">전체 보기</button></h2>
    ${recent.length ? recent.map(txRow).join('') : `<div class="empty"><div class="big">🧾</div>아직 기록이 없어요.<br>카드 문자를 붙여넣어 시작해 보세요.</div>`}
  </section>
  <button class="fab" data-go="add" aria-label="지출 입력">+</button>`;
}

function txRow(t) {
  const c = catById(t.categoryId);
  const d = new Date(t.ts);
  return `<div class="tx" data-tx="${t.id}">
    <div class="emoji" aria-hidden="true">${c.emoji}</div>
    <div class="info">
      <div class="title">${esc(t.merchant)}${t.impulse ? '<span class="tag impulse">충동</span>' : ''}${t.fixed ? '<span class="tag">고정</span>' : ''}</div>
      <div class="meta">${esc(c.name)} · ${d.getMonth() + 1}/${d.getDate()} ${hm(t.ts)}${t.memo ? ' · ' + esc(t.memo) : ''}</div>
    </div>
    <div class="amt num">${won(t.amount)}</div>
  </div>`;
}

function bindCommon() {
  $view.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
  $view.querySelectorAll('[data-tx]').forEach(el => el.addEventListener('click', () => openEdit(el.dataset.tx)));
}

// ---------- 입력 ----------
function renderAdd() {
  return `
  <div class="segmented" role="tablist">
    <button data-mode="paste" class="${ui.addMode === 'paste' ? 'active' : ''}">📩 문자 붙여넣기</button>
    <button data-mode="manual" class="${ui.addMode === 'manual' ? 'active' : ''}">✍️ 직접 입력</button>
  </div>
  ${ui.addMode === 'paste' ? renderPaste() : renderManual()}`;
}

function renderPaste() {
  const selected = ui.parsed.filter(p => p.on);
  return `
  <section class="card">
    <p class="help">카드 승인 문자나 알림을 <b>복사해서 붙여넣으세요</b>. 여러 건을 한 번에 붙여넣어도 돼요.<br>
    한 번 고른 카테고리는 가맹점별로 기억해서 다음부터 자동으로 분류해요.</p>
    <textarea id="paste" placeholder="[Web발신]&#10;신한카드(1234)승인&#10;홍*동&#10;12,500원(일시불)&#10;12/17 13:45&#10;스타벅스 강남역점">${esc(ui.pasteText)}</textarea>
    <div class="spacer"></div>
    <div class="row">
      <button class="btn" id="clip">📋 클립보드에서</button>
      <button class="btn primary" id="analyze">분석하기</button>
    </div>
  </section>
  ${ui.parsed.length ? `
  <section class="card">
    <h2>인식 결과 <span class="muted">${ui.parsed.length}건</span></h2>
    ${ui.parsed.map((p, i) => parsedItem(p, i)).join('')}
    <button class="btn primary block" id="save-parsed" ${selected.length ? '' : 'disabled'}>${selected.length}건 저장하기</button>
  </section>` : ''}`;
}

function catOptions(selected) {
  return state.categories.map(c => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${c.emoji} ${esc(c.name)}</option>`).join('');
}

function parsedItem(p, i) {
  const d = new Date(p.ts);
  if (p.cancel) {
    return `<div class="parsed cancel ${p.on ? '' : 'off'}" data-i="${i}">
      <div class="parsed-top"><input type="checkbox" class="pick" ${p.on ? 'checked' : ''} ${p.target ? '' : 'disabled'} aria-label="선택">
        <b>↩️ 취소 · ${esc(p.merchant)}</b><span class="amt num">-${won(p.amount)}</span></div>
      <div class="note muted">${p.target ? `기존 내역(${new Date(p.target.ts).getMonth() + 1}/${new Date(p.target.ts).getDate()} ${esc(p.target.merchant)})을 삭제해요` : '일치하는 결제 내역이 없어 건너뛰어요'}</div>
    </div>`;
  }
  return `<div class="parsed ${p.on ? '' : 'off'}" data-i="${i}">
    <div class="parsed-top">
      <input type="checkbox" class="pick" ${p.on ? 'checked' : ''} aria-label="저장할 항목 선택">
      <span class="small muted">${d.getMonth() + 1}/${d.getDate()}(${DOW[d.getDay()]}) ${hm(p.ts)}${p.card ? ' · ' + esc(p.card) : ''}</span>
      <span class="amt num">${won(p.amount)}</span>
    </div>
    ${p.dup ? `<div class="note" style="color:var(--warning-ink)">⚠️ 이미 저장된 내역과 같아 보여요 (중복)</div>` : ''}
    ${p.declined ? `<div class="note" style="color:var(--warning-ink)">⚠️ 승인 거절 문자예요</div>` : ''}
    <div class="row">
      <input type="text" class="merchant" value="${esc(p.merchant)}" aria-label="가맹점">
      <select class="cat-sel" aria-label="카테고리">${catOptions(p.categoryId)}</select>
    </div>
    <div class="checks">
      <label class="check"><input type="checkbox" class="impulse" ${p.impulse ? 'checked' : ''}> 충동구매</label>
      <label class="check"><input type="checkbox" class="fixed" ${p.fixed ? 'checked' : ''}> 고정지출</label>
    </div>
  </div>`;
}

function analyze(text) {
  ui.pasteText = text;
  const items = parseMany(text);
  if (!items.length) {
    ui.parsed = [];
    toast('금액을 찾지 못했어요. 승인 문자 전체를 붙여넣어 주세요.', 1);
    return;
  }
  ui.parsed = items.map(r => {
    const ts = r.date.getTime();
    const categoryId = guessCategory(r.merchant, state.merchantMap, catIds());
    const base = { amount: r.amount, merchant: r.merchant, ts, card: r.card, categoryId, cancel: r.cancel && !r.declined, declined: r.declined, impulse: false, fixed: !!catById(categoryId).fixedDefault };
    if (base.cancel) {
      const target = findCancelTarget(state, base);
      return { ...base, target, on: !!target };
    }
    const dup = isDuplicate(state, base);
    return { ...base, dup, on: !dup && !r.declined };
  });
}

function savePasted() {
  const before = summarize(state);
  let added = 0, removed = 0;
  for (const p of ui.parsed) {
    if (!p.on) continue;
    if (p.cancel) {
      if (p.target) { state.txs = state.txs.filter(t => t.id !== p.target.id); removed++; }
      continue;
    }
    state.txs.push({ id: uid(), ts: p.ts, amount: p.amount, categoryId: p.categoryId, merchant: p.merchant.trim() || '알 수 없음', memo: '', impulse: p.impulse, fixed: p.fixed, source: 'sms', card: p.card });
    learnMerchant(state, p.merchant, p.categoryId);
    added++;
  }
  persist();
  ui.parsed = []; ui.pasteText = '';
  toast(`✅ ${added}건 저장${removed ? `, ${removed}건 취소 반영` : ''}`);
  notifyWarnings(before);
  go('home');
}

function renderManual() {
  const m = ui.manual ||= { amount: '', categoryId: state.categories[0]?.id, merchant: '', ts: Date.now(), memo: '', impulse: false, fixed: false };
  return `
  <section class="card">
    <label class="field"><span>금액</span>
      <input type="text" inputmode="numeric" class="amount-input num" id="m-amount" placeholder="0원" value="${m.amount ? Number(m.amount).toLocaleString('ko-KR') : ''}" autocomplete="off"></label>
    <div class="field"><span class="small muted">카테고리</span>
      <div class="chips" id="m-cats">${state.categories.map(c => `<button class="chip" aria-pressed="${c.id === m.categoryId}" data-cat="${c.id}">${c.emoji} ${esc(c.name)}</button>`).join('')}</div></div>
    <label class="field"><span>어디서</span><input type="text" id="m-merchant" placeholder="예: 편의점" value="${esc(m.merchant)}"></label>
    <label class="field"><span>언제</span><input type="datetime-local" id="m-ts" value="${toLocalInput(m.ts)}"></label>
    <label class="field"><span>메모</span><input type="text" id="m-memo" value="${esc(m.memo)}" placeholder="선택"></label>
    <label class="check"><input type="checkbox" id="m-impulse" ${m.impulse ? 'checked' : ''}> 충동구매였어요</label>
    <label class="check"><input type="checkbox" id="m-fixed" ${m.fixed ? 'checked' : ''}> 고정지출 (구독·관리비 등, 하루 예산·무지출에서 제외)</label>
    <div class="spacer"></div>
    <button class="btn primary block" id="m-save">저장하기</button>
  </section>`;
}

// ---------- 내역 ----------
function renderHistory() {
  const p = periodOf(new Date(), state.settings.startDay, ui.historyOffset);
  let list = txsIn(state.txs, p.start, p.end).sort((a, b) => b.ts - a.ts);
  const total = list.reduce((a, t) => a + t.amount, 0);
  if (ui.historyCat !== 'all') list = list.filter(t => t.categoryId === ui.historyCat);
  const groups = new Map();
  for (const t of list) { const k = dayKey(t.ts); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  return `
  <section class="card" style="padding:12px 14px">
    <div class="row" style="align-items:center">
      <button class="btn small" id="h-prev" style="flex:none" aria-label="이전 기간">◀</button>
      <div style="text-align:center"><b>${md(p.start)} ~ ${md(new Date(p.end - DAY))}</b><div class="small muted num">총 ${won(total)}</div></div>
      <button class="btn small" id="h-next" style="flex:none" ${ui.historyOffset >= 0 ? 'disabled' : ''} aria-label="다음 기간">▶</button>
    </div>
  </section>
  <select id="h-cat" aria-label="카테고리 필터"><option value="all">전체 카테고리</option>${catOptions(ui.historyCat)}</select>
  ${list.length ? [...groups].map(([k, ts]) => {
    const d = new Date(ts[0].ts);
    return `<div class="day-head"><span>${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})</span><span class="num">${won(ts.reduce((a, t) => a + t.amount, 0))}</span></div>
      <section class="card" style="padding:6px 16px">${ts.map(txRow).join('')}</section>`;
  }).join('') : `<div class="empty"><div class="big">🌱</div>이 기간에는 기록이 없어요.</div>`}`;
}

// ---------- 통계 ----------
function renderStats(s) {
  const ns = noSpendStats(state);
  const hist = periodHistory(state, new Date(), 6);
  const impulse = s.list.filter(t => t.impulse);
  const impulseSum = impulse.reduce((a, t) => a + t.amount, 0);
  const variable = ns.days.filter(d => d.amount > 0).map(d => d.amount).sort((a, b) => a - b);
  const q = (p) => variable.length ? variable[Math.min(variable.length - 1, Math.floor(p * variable.length))] : 0;
  const t1 = q(0.25), t2 = q(0.5), t3 = q(0.75);
  const level = (a) => a <= t1 ? 1 : a <= t2 ? 2 : a <= t3 ? 3 : 4;
  const lead = (ns.days[0].date.getDay());
  const goalRatio = ns.goal ? Math.min(1, ns.noSpendDays / ns.goal) : 0;
  const catsSorted = [...s.categories].filter(c => c.spent > 0).sort((a, b) => b.spent - a.spent);
  const maxCat = catsSorted[0]?.spent || 1;

  return `
  <section class="card">
    <h2>무지출 챌린지 <span class="muted">목표 ${ns.goal}일</span></h2>
    <div class="stat-grid">
      <div class="stat"><div class="v num">🔥 ${ns.streak}일</div><div class="k">연속 무지출</div></div>
      <div class="stat"><div class="v num">${ns.noSpendDays}일</div><div class="k">이번 기간 무지출</div></div>
      <div class="stat"><div class="v num">${ns.best}일</div><div class="k">최장 기록</div></div>
    </div>
    ${meter(goalRatio, 0)}
    <div class="meter-row"><span>목표까지 ${Math.max(0, ns.goal - ns.noSpendDays)}일</span><span>${ns.noSpendDays >= ns.goal ? '<span class="badge good">✓ 목표 달성</span>' : ''}</span></div>
    <div class="spacer"></div>
    <div class="cal" role="grid" aria-label="이번 기간 달력">
      ${DOW.map(d => `<div class="dow">${d}</div>`).join('')}
      ${'<div></div>'.repeat(lead)}
      ${ns.days.map(d => {
        const cls = d.future ? 'future' : d.beforeStart ? 'before' : d.amount === 0 ? (d.isToday ? '' : 'zero') : 's' + level(d.amount);
        const label = `${md(d.date)} ${d.future ? '' : d.amount ? won(d.amount) : (d.isToday ? '오늘 아직 지출 없음' : '무지출')}`;
        return `<div class="d ${cls} ${d.isToday ? 'today' : ''}" data-tip="${esc(label)}" aria-label="${esc(label)}">${d.date.getDate()}</div>`;
      }).join('')}
    </div>
    <div class="legend">
      <span><i style="background:color-mix(in srgb, var(--good) 18%, var(--surface))"></i>✓ 무지출</span>
      <span>적음 <i style="background:var(--seq-1)"></i><i style="background:var(--seq-2)"></i><i style="background:var(--seq-3)"></i><i style="background:var(--seq-4)"></i> 많음</span>
      <span class="small">고정지출 제외</span>
    </div>
  </section>

  <section class="card chart">
    <h2>기간별 지출 <span class="muted">점선 = 현재 총예산</span></h2>
    ${barChart(hist, s.totalBudget)}
    <details class="table-view"><summary>표로 보기</summary>
      <table><thead><tr><th>기간</th><th>지출</th><th>충동구매</th><th>건수</th></tr></thead>
      <tbody>${hist.map(h => `<tr><td>${md(h.start)}~</td><td class="num">${won(h.spent)}</td><td class="num">${won(h.impulse)}</td><td class="num">${h.count}</td></tr>`).join('')}</tbody></table>
    </details>
  </section>

  <section class="card">
    <h2>카테고리 순위 <span class="muted">이번 기간</span></h2>
    ${catsSorted.length ? catsSorted.map(c => `
      <div class="hbar"><span>${c.emoji} ${esc(c.name)}</span><div class="track"><div style="width:${(c.spent / maxCat) * 100}%"></div></div><span class="num">${won(c.spent)}</span></div>`).join('') : '<div class="muted small">아직 지출이 없어요.</div>'}
  </section>

  <section class="card">
    <h2>충동구매 <span class="muted">이번 기간</span></h2>
    ${impulse.length ? `
      <div class="stat-grid" style="grid-template-columns:1fr 1fr">
        <div class="stat"><div class="v num">${won(impulseSum)}</div><div class="k">${impulse.length}건</div></div>
        <div class="stat"><div class="v num">${s.spent ? Math.round(impulseSum / s.spent * 100) : 0}%</div><div class="k">전체 지출 중 비중</div></div>
      </div>
      <p class="small muted">충동구매를 안 했다면 오늘 쓸 수 있는 돈이 하루 <b>${won(Math.floor(impulseSum / Math.max(1, s.remainingDays)))}</b> 더 많았어요.</p>`
      : '<div class="muted small">충동구매로 표시한 지출이 없어요. 입력할 때 “충동구매”에 체크하면 여기서 모아 볼 수 있어요.</div>'}
  </section>`;
}

function barChart(hist, budget) {
  const W = 340, H = 190, padL = 8, padR = 8, top = 22, bottom = 26;
  const max = Math.max(budget, ...hist.map(h => h.spent), 1) * 1.08;
  const bw = (W - padL - padR) / hist.length;
  const y = (v) => top + (H - top - bottom) * (1 - v / max);
  const barW = Math.min(36, bw * 0.55);
  const bars = hist.map((h, i) => {
    const x = padL + bw * i + (bw - barW) / 2;
    const yy = y(h.spent), hgt = Math.max(0, H - bottom - yy);
    const r = Math.min(4, hgt / 2);
    const cur = i === hist.length - 1;
    // 위쪽 모서리만 둥근 막대
    const path = hgt > 0 ? `M${x},${H - bottom} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + barW - r} Q${x + barW},${yy} ${x + barW},${yy + r} V${H - bottom} Z` : '';
    const tip = `${md(h.start)}~ · ${won(h.spent)}${h.impulse ? ` (충동 ${won(h.impulse)})` : ''}`;
    return `<g>
      <rect class="hit" x="${padL + bw * i}" y="${top}" width="${bw}" height="${H - top - bottom}" data-tip="${esc(tip)}"></rect>
      <path class="bar ${cur ? 'cur' : 'past'}" d="${path}" pointer-events="none"></path>
      ${(cur || h.spent === Math.max(...hist.map(x => x.spent))) && h.spent ? `<text class="val" x="${x + barW / 2}" y="${yy - 6}" text-anchor="middle">${man(h.spent)}</text>` : ''}
      <text x="${x + barW / 2}" y="${H - 8}" text-anchor="middle">${h.start.getMonth() + 1}월${cur ? '(현재)' : ''}</text>
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="최근 6개 기간 지출 막대 그래프">
    <line class="grid" x1="${padL}" x2="${W - padR}" y1="${H - bottom}" y2="${H - bottom}"></line>
    ${budget ? `<line class="ref" x1="${padL}" x2="${W - padR}" y1="${y(budget)}" y2="${y(budget)}"></line>
    <text x="${W - padR}" y="${y(budget) - 5}" text-anchor="end">예산 ${man(budget)}</text>` : ''}
    ${bars}
  </svg>`;
}

// ---------- 설정 ----------
function renderSettings() {
  const total = state.categories.reduce((a, c) => a + (Number(c.budget) || 0), 0);
  const learned = Object.keys(state.merchantMap).length;
  const notifySupported = 'Notification' in window;
  return `
  <section class="card">
    <h2>예산 기간</h2>
    <label class="field"><span>매달 시작일 (월급날에 맞추면 편해요)</span>
      <select id="s-start">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${state.settings.startDay === i + 1 ? 'selected' : ''}>${i + 1}일</option>`).join('')}</select></label>
    <label class="field"><span>무지출 목표 (기간당 일수)</span>
      <input type="number" id="s-goal" min="0" max="31" value="${state.settings.noSpendGoal}"></label>
  </section>

  <section class="card">
    <h2>카테고리별 월 예산 <span class="muted num">합계 ${won(total)}</span></h2>
    <div id="cat-list">
    ${state.categories.map(c => `
      <div class="cat-edit" data-id="${c.id}">
        <input class="emoji-in" value="${esc(c.emoji)}" maxlength="4" aria-label="아이콘">
        <input type="text" class="name-in" value="${esc(c.name)}" aria-label="이름">
        <input type="number" class="budget-in num" value="${c.budget}" step="10000" min="0" inputmode="numeric" aria-label="예산">
        <button class="icon-btn del-cat" aria-label="${esc(c.name)} 삭제">✕</button>
      </div>`).join('')}
    </div>
    <div class="row" style="margin-top:8px">
      <button class="btn" id="add-cat">+ 카테고리 추가</button>
      <button class="btn primary" id="save-cats">예산 저장</button>
    </div>
  </section>

  <section class="card">
    <h2>알림</h2>
    ${notifySupported ? `<label class="check"><input type="checkbox" id="s-notify" ${state.settings.notify ? 'checked' : ''}> 예산 80%·100% 도달 시 휴대폰 알림 받기</label>
    <p class="small muted">앱 안에서는 항상 경고가 표시돼요. iPhone은 홈 화면에 추가한 뒤에만 알림을 받을 수 있어요.</p>` : '<p class="small muted">이 브라우저는 알림을 지원하지 않아요. 앱 안의 경고는 계속 표시돼요.</p>'}
  </section>

  <section class="card">
    <h2>데이터</h2>
    <p class="small muted">모든 데이터는 이 기기 안에만 저장돼요. 기기를 바꾸거나 브라우저 데이터를 지우기 전에 백업하세요.</p>
    <div class="row"><button class="btn" id="export">⬇️ 백업 내보내기</button><button class="btn" id="import">⬆️ 백업 불러오기</button></div>
    <input type="file" id="import-file" accept="application/json,.json" hidden>
    <div class="spacer"></div>
    <div class="row"><button class="btn" id="csv">📄 CSV 내보내기</button><button class="btn" id="forget" ${learned ? '' : 'disabled'}>🧠 학습 초기화 (${learned})</button></div>
    <div class="spacer"></div>
    <button class="btn danger block" id="reset">모든 데이터 삭제</button>
  </section>
  <p class="small muted" style="text-align:center">내 가계부 · 데이터 ${state.txs.length}건</p>`;
}

// ---------- 편집 시트 ----------
function openEdit(id) {
  const t = state.txs.find(x => x.id === id);
  if (!t) return;
  $sheet.innerHTML = `
    <h3>지출 수정</h3>
    <form method="dialog" id="edit-form">
      <label class="field"><span>금액</span><input type="text" inputmode="numeric" class="amount-input num" name="amount" value="${t.amount.toLocaleString('ko-KR')}"></label>
      <label class="field"><span>카테고리</span><select name="categoryId">${catOptions(t.categoryId)}</select></label>
      <label class="field"><span>어디서</span><input type="text" name="merchant" value="${esc(t.merchant)}"></label>
      <label class="field"><span>언제</span><input type="datetime-local" name="ts" value="${toLocalInput(t.ts)}"></label>
      <label class="field"><span>메모</span><input type="text" name="memo" value="${esc(t.memo || '')}"></label>
      <label class="check"><input type="checkbox" name="impulse" ${t.impulse ? 'checked' : ''}> 충동구매</label>
      <label class="check"><input type="checkbox" name="fixed" ${t.fixed ? 'checked' : ''}> 고정지출</label>
      <div class="spacer"></div>
      <div class="row">
        <button type="button" class="btn danger" id="del">삭제</button>
        <button type="button" class="btn" id="cancel">닫기</button>
        <button type="submit" class="btn primary" value="save">저장</button>
      </div>
    </form>`;
  const f = $sheet.querySelector('form');
  attachAmountFormat(f.amount);
  $sheet.querySelector('#cancel').onclick = () => $sheet.close();
  $sheet.querySelector('#del').onclick = () => {
    if (!confirm('이 지출을 삭제할까요?')) return;
    state.txs = state.txs.filter(x => x.id !== id);
    persist(); $sheet.close(); render(); toast('🗑️ 삭제했어요');
  };
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = parseAmount(f.amount.value);
    if (!amount) { toast('금액을 입력해 주세요', 1); return; }
    const before = summarize(state);
    const catChanged = t.categoryId !== f.categoryId.value;
    Object.assign(t, { amount, categoryId: f.categoryId.value, merchant: f.merchant.value.trim() || '알 수 없음', ts: fromLocalInput(f.ts.value) || t.ts, memo: f.memo.value.trim(), impulse: f.impulse.checked, fixed: f.fixed.checked });
    if (catChanged) learnMerchant(state, t.merchant, t.categoryId);
    persist(); $sheet.close(); render();
    notifyWarnings(before);
  });
  $sheet.showModal();
}
$sheet.addEventListener('click', (e) => { if (e.target === $sheet) $sheet.close(); });

const parseAmount = (v) => Math.abs(Number(String(v).replace(/[^\d]/g, ''))) || 0;
function attachAmountFormat(input) {
  input.addEventListener('input', () => {
    const n = parseAmount(input.value);
    input.value = n ? n.toLocaleString('ko-KR') : '';
  });
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- 이벤트 연결 ----------
const bind = {
  home: bindCommon,
  history() {
    bindCommon();
    $view.querySelector('#h-prev').onclick = () => { ui.historyOffset--; render(); };
    $view.querySelector('#h-next').onclick = () => { ui.historyOffset = Math.min(0, ui.historyOffset + 1); render(); };
    $view.querySelector('#h-cat').onchange = (e) => { ui.historyCat = e.target.value; render(); };
  },
  stats() {
    const tip = document.getElementById('tooltip');
    $view.querySelectorAll('[data-tip]').forEach(el => {
      const show = (e) => {
        tip.textContent = el.dataset.tip; tip.hidden = false;
        const r = el.getBoundingClientRect();
        const x = Math.min(window.innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2));
        tip.style.left = x + 'px';
        tip.style.top = Math.max(8, r.top - tip.offsetHeight - 6) + 'px';
        if (e.type === 'click') setTimeout(() => (tip.hidden = true), 2000);
      };
      el.addEventListener('mouseenter', show);
      el.addEventListener('click', show);
      el.addEventListener('mouseleave', () => (tip.hidden = true));
    });
  },
  add() {
    $view.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { ui.addMode = b.dataset.mode; render(); });
    if (ui.addMode === 'paste') {
      const ta = $view.querySelector('#paste');
      ta.addEventListener('input', () => (ui.pasteText = ta.value));
      $view.querySelector('#analyze').onclick = () => { analyze(ta.value); render(); };
      $view.querySelector('#clip').onclick = async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (!text) { toast('클립보드가 비어 있어요', 1); return; }
          analyze(text); render();
        } catch { toast('클립보드 접근이 막혀 있어요. 입력칸을 길게 눌러 붙여넣어 주세요.', 1); ta.focus(); }
      };
      $view.querySelectorAll('.parsed').forEach(el => {
        const p = ui.parsed[el.dataset.i];
        el.querySelector('.pick').onchange = (e) => { p.on = e.target.checked; render(); };
        el.querySelector('.merchant')?.addEventListener('change', (e) => {
          p.merchant = e.target.value;
          p.categoryId = guessCategory(p.merchant, state.merchantMap, catIds());
          render();
        });
        el.querySelector('.cat-sel')?.addEventListener('change', (e) => { p.categoryId = e.target.value; p.fixed = !!catById(p.categoryId).fixedDefault || p.fixed; render(); });
        el.querySelector('.impulse')?.addEventListener('change', (e) => (p.impulse = e.target.checked));
        el.querySelector('.fixed')?.addEventListener('change', (e) => (p.fixed = e.target.checked));
      });
      $view.querySelector('#save-parsed')?.addEventListener('click', savePasted);
    } else {
      const m = ui.manual;
      const amt = $view.querySelector('#m-amount');
      attachAmountFormat(amt);
      amt.addEventListener('input', () => (m.amount = parseAmount(amt.value)));
      $view.querySelectorAll('#m-cats .chip').forEach(b => b.onclick = () => {
        m.categoryId = b.dataset.cat;
        m.fixed = !!catById(m.categoryId).fixedDefault;
        render();
      });
      const mer = $view.querySelector('#m-merchant');
      mer.addEventListener('input', () => (m.merchant = mer.value));
      // 가맹점을 적으면 학습 기록/키워드로 카테고리를 자동 선택 (못 찾으면 그대로)
      mer.addEventListener('change', () => {
        const fallback = catIds().includes('etc') ? 'etc' : catIds().at(-1);
        const g = guessCategory(mer.value, state.merchantMap, catIds());
        if (g !== fallback && g !== m.categoryId) { m.categoryId = g; m.fixed = !!catById(g).fixedDefault; render(); }
      });
      $view.querySelector('#m-ts').addEventListener('change', (e) => (m.ts = fromLocalInput(e.target.value) || Date.now()));
      $view.querySelector('#m-memo').addEventListener('input', (e) => (m.memo = e.target.value));
      $view.querySelector('#m-impulse').addEventListener('change', (e) => (m.impulse = e.target.checked));
      $view.querySelector('#m-fixed').addEventListener('change', (e) => (m.fixed = e.target.checked));
      $view.querySelector('#m-save').onclick = () => {
        if (!m.amount) { toast('금액을 입력해 주세요', 1); amt.focus(); return; }
        const before = summarize(state);
        state.txs.push({ id: uid(), ts: m.ts, amount: m.amount, categoryId: m.categoryId, merchant: m.merchant.trim() || catById(m.categoryId).name, memo: m.memo.trim(), impulse: m.impulse, fixed: m.fixed, source: 'manual' });
        if (m.merchant.trim()) learnMerchant(state, m.merchant, m.categoryId);
        persist();
        ui.manual = null;
        toast(`✅ ${won(m.amount)} 저장`);
        notifyWarnings(before);
        go('home');
      };
      if (!m.amount) amt.focus();
    }
  },
  settings() {
    $view.querySelector('#s-start').onchange = (e) => { state.settings.startDay = Number(e.target.value); persist(); render(); toast('예산 기간을 바꿨어요'); };
    $view.querySelector('#s-goal').onchange = (e) => { state.settings.noSpendGoal = Math.max(0, Math.min(31, Number(e.target.value) || 0)); persist(); };
    const readCats = () => [...$view.querySelectorAll('.cat-edit')].map(row => {
      const old = state.categories.find(c => c.id === row.dataset.id) || {};
      return { ...old, id: row.dataset.id, emoji: row.querySelector('.emoji-in').value.trim() || '📦', name: row.querySelector('.name-in').value.trim() || '이름 없음', budget: Math.max(0, Number(row.querySelector('.budget-in').value) || 0) };
    });
    $view.querySelector('#save-cats').onclick = () => { state.categories = readCats(); persist(); render(); toast('✅ 예산을 저장했어요'); };
    $view.querySelector('#add-cat').onclick = () => { state.categories = [...readCats(), { id: 'c' + uid(), name: '새 카테고리', emoji: '🏷️', budget: 0 }]; persist(); render(); };
    $view.querySelectorAll('.del-cat').forEach(b => b.onclick = () => {
      const id = b.closest('.cat-edit').dataset.id;
      const used = state.txs.filter(t => t.categoryId === id).length;
      if (state.categories.length <= 1) { toast('카테고리는 최소 1개가 필요해요', 1); return; }
      const fallback = state.categories.find(c => c.id === 'etc' && c.id !== id) || state.categories.find(c => c.id !== id);
      if (!confirm(used ? `이 카테고리의 지출 ${used}건은 '${fallback.name}'(으)로 옮겨져요. 삭제할까요?` : '이 카테고리를 삭제할까요?')) return;
      state.txs.forEach(t => { if (t.categoryId === id) t.categoryId = fallback.id; });
      for (const k in state.merchantMap) if (state.merchantMap[k] === id) delete state.merchantMap[k];
      state.categories = readCats().filter(c => c.id !== id);
      persist(); render();
    });
    $view.querySelector('#s-notify')?.addEventListener('change', async (e) => {
      if (e.target.checked) {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') { e.target.checked = false; toast('알림 권한이 허용되지 않았어요', 1); return; }
      }
      state.settings.notify = e.target.checked; persist();
    });
    $view.querySelector('#export').onclick = () => download(`가계부-백업-${dayKey(Date.now())}.json`, JSON.stringify(state, null, 2), 'application/json');
    $view.querySelector('#csv').onclick = () => {
      const rows = [['날짜', '시간', '금액', '카테고리', '가맹점', '메모', '충동구매', '고정지출']]
        .concat([...state.txs].sort((a, b) => a.ts - b.ts).map(t => [dayKey(t.ts), hm(t.ts), t.amount, catById(t.categoryId).name, t.merchant, t.memo || '', t.impulse ? 'Y' : '', t.fixed ? 'Y' : '']));
      const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      download(`가계부-${dayKey(Date.now())}.csv`, csv, 'text/csv');
    };
    const file = $view.querySelector('#import-file');
    $view.querySelector('#import').onclick = () => file.click();
    file.onchange = async () => {
      try {
        const data = JSON.parse(await file.files[0].text());
        if (!Array.isArray(data.txs) || !Array.isArray(data.categories)) throw new Error('형식 오류');
        if (!confirm(`백업(지출 ${data.txs.length}건)으로 현재 데이터를 덮어쓸까요?`)) return;
        localStorage.setItem('my-budget-v1', JSON.stringify(data));
        state = loadState(); render(); toast('✅ 백업을 불러왔어요');
      } catch { toast('백업 파일을 읽지 못했어요', 2); }
    };
    $view.querySelector('#forget').onclick = () => { if (confirm('가맹점별로 학습한 카테고리를 모두 지울까요?')) { state.merchantMap = {}; persist(); render(); } };
    $view.querySelector('#reset').onclick = () => {
      if (!confirm('모든 지출 기록과 설정이 삭제돼요. 계속할까요?')) return;
      if (!confirm('정말 삭제할까요? 되돌릴 수 없어요.')) return;
      state = defaultState(); persist(); render(); toast('초기화했어요');
    };
  },
};

// ---------- 공유하기(Share Target)·실행 ----------
function handleIncomingShare() {
  const params = new URLSearchParams(location.search);
  const shared = [params.get('title'), params.get('text'), params.get('url')].filter(Boolean).join('\n');
  if (params.get('tab')) ui.tab = params.get('tab');
  if (shared) {
    ui.tab = 'add'; ui.addMode = 'paste';
    analyze(shared);
  }
  if (location.search) history.replaceState(null, '', location.pathname);
}

handleIncomingShare();
go(ui.tab);

// 다른 탭/창에서 데이터가 바뀌면 반영
window.addEventListener('storage', (e) => { if (e.key === 'my-budget-v1') { state = loadState(); render(); } });
// 자정이 지나 앱을 다시 열면 "오늘" 계산 갱신
document.addEventListener('visibilitychange', () => { if (!document.hidden && ui.tab !== 'add') render(); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
