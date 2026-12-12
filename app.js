/* 하루연금 — 하루의 시간을 기록하면 노후 자산이 되는 장부 */
'use strict';

const LS_KEY = 'haruPension.v1';
const DAY = ['일', '월', '화', '수', '목', '금', '토'];
const STAR_MULT = { 5: 2, 4: 1.5, 3: 1, 2: 0.75, 1: 0.5 };

const PORTFOLIOS = [
  { id: 'asset',    name: '자산',  icon: '🌱', color: '#C6DEEE', kind: 'prod',   desc: '노후를 준비하는 시간' },
  { id: 'health',   name: '건강',  icon: '💪', color: '#CFE4B6', kind: 'prod',   desc: '노후를 지키는 시간' },
  { id: 'relation', name: '관계',  icon: '💌', color: '#DACDF3', kind: 'prod',   desc: '노후를 함께하는 시간' },
  { id: 'waste',    name: '낭비',  icon: '📱', color: '#DED9CF', kind: 'unprod', desc: '새어나가는 시간' },
  { id: 'work',     name: '근무',  icon: '💼', color: '#EFE3A3', kind: 'none',   desc: '이미 판 시간' },
  { id: 'sleep',    name: '수면',  icon: '🌙', color: '#E6E2F3', kind: 'none',   desc: '충전하는 시간' },
];
const pfOf = id => PORTFOLIOS.find(p => p.id === id) || PORTFOLIOS[0];

/* ── 날짜 유틸 ─────────────────────────── */
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoOf(new Date());
function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}
function addDaysISO(s, n) { const d = parseISO(s); d.setDate(d.getDate() + n); return isoOf(d); }
function weekStartISO(s) { const d = parseISO(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoOf(d); }
function monthStartISO(s) { const d = parseISO(s); d.setDate(1); return isoOf(d); }
const toMin = t => { const [h, m] = (t || '00:00').split(':').map(Number); return h * 60 + m; };
const fromMin = m => `${pad(Math.floor((((m % 1440) + 1440) % 1440) / 60))}:${pad(((m % 60) + 60) % 60)}`;
function dur(min) { if (min < 60) return `${min}분`; const h = Math.floor(min / 60), m = min % 60; return m ? `${h}시간 ${m}분` : `${h}시간`; }
function durShort(min) { const h = Math.floor(min / 60), m = min % 60; if (!h) return `${m}분`; return m ? `${h}:${pad(m)}` : `${h}시간`; }
const won = n => n.toLocaleString('ko-KR') + '원';
const signedWon = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('ko-KR') + '원';
const uid = () => Math.random().toString(36).slice(2, 9);

/* ── 상태 ─────────────────────────────── */
let S = null;
let sel = todayISO();
let calCursor = todayISO();
let tbWeek = weekStartISO(todayISO());
let repMode = 'week';
let repCursor = todayISO();
let portfolioTab = 'asset';
let ui = { adding: null, del: false, reset: false, rateMode: 'calc', actForm: false };
let editingId = null;
let form = { actId: null, rating: 4, date: sel, start: '09:00', end: '10:00' };

function seed() {
  const t = todayISO(), y = addDaysISO(t, -1), y2 = addDaysISO(t, -2);
  const A = (id, name, pf) => ({ id, name, pf });
  const actions = [
    A('a1', '연금·노후 공부', 'asset'), A('a2', '고객 상담 준비', 'asset'),
    A('a3', '블로그·콘텐츠', 'asset'), A('a4', '자산 점검', 'asset'),
    A('a5', '건강한 식사', 'health'), A('a6', '운동', 'health'), A('a7', '산책', 'health'),
    A('a8', '가족과 시간', 'relation'), A('a9', '안부 연락', 'relation'),
    A('a10', 'SNS·숏폼', 'waste'), A('a11', '유튜브', 'waste'),
    A('a12', '근무', 'work'), A('a13', '수면', 'sleep'),
  ];
  const rec = (date, start, end, actId, rating, memo) => ({ id: uid(), date, start, end, actId, rating, memo: memo || '' });
  return {
    settings: {
      name: '', rateMode: 'calc', income: 3000000, hours: 160, rateDirect: 72000,
      font: 'gaegu', createdAt: t,
    },
    actions,
    records: [
      rec(t, '23:40', '06:40', 'a13', 4, ''),
      rec(t, '07:00', '07:30', 'a5', 5, '아침은 집에서. 배달 대신 직접.'),
      rec(t, '08:00', '09:30', 'a2', 5, '신규 고객 2명 노후 준비 점검표'),
      rec(t, '09:40', '10:20', 'a1', 4, '연금 수령액 계산 방식 복습'),
      rec(t, '12:10', '12:50', 'a5', 4, ''),
      rec(t, '14:00', '17:00', 'a12', 3, '고객 미팅 3건'),
      rec(t, '19:00', '19:40', 'a7', 5, '동네 한 바퀴'),
      rec(t, '21:10', '22:00', 'a10', 2, '숏폼 50분... 내일은 10분'),
      rec(y, '07:10', '07:40', 'a5', 4, ''),
      rec(y, '09:00', '10:30', 'a2', 5, '계약 점검'),
      rec(y, '11:00', '12:00', 'a3', 4, '연금 글 초안'),
      rec(y, '20:00', '20:30', 'a8', 5, '아이와 산책'),
      rec(y2, '08:30', '09:30', 'a1', 4, ''),
      rec(y2, '18:00', '19:00', 'a6', 3, ''),
    ],
    todos: [
      { id: uid(), date: t, text: '고객 콜백 2명', done: true },
      { id: uid(), date: t, text: '연금 계산기 숫자 검토', done: true },
      { id: uid(), date: t, text: '보험 비교표 수정', done: false },
      { id: uid(), date: t, text: '블로그 제목 3개', done: false },
      { id: uid(), date: t, text: '내 연금 예상 수령액 확인', done: false },
      { id: uid(), date: t, text: '하루 회고 한 줄', done: false },
    ],
    routines: [
      { id: uid(), name: '모닝 루틴', days: [0, 1, 2, 3, 4, 5, 6], log: { [y]: true, [y2]: true } },
      { id: uid(), name: '운동 20분', days: [1, 3, 5], log: { [y]: true } },
      { id: uid(), name: '하루 회고', days: [0, 1, 2, 3, 4, 5, 6], log: { [y]: true } },
    ],
    goals: [
      { id: uid(), type: 'money', name: '이번 달 노후자산', target: 500000 },
      { id: uid(), type: 'time', name: '이번 주 연금·노후 공부 3시간', pf: 'asset', actId: 'a1', target: 180 },
      { id: uid(), type: 'count', name: '노후 상담 고객', target: 20, current: 6, unit: '명' },
    ],
  };
}

function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) { const v = JSON.parse(raw); if (v && v.settings && Array.isArray(v.records)) return v; }
  } catch (e) { /* noop */ }
  return seed();
}
function save() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(S)); }
  catch (e) { toast('저장 공간이 부족해요'); }
}

/* ── 계산 ─────────────────────────────── */
function hourlyRate() {
  const s = S.settings;
  if (s.rateMode === 'direct') return Math.max(0, Number(s.rateDirect) || 0);
  const h = Number(s.hours) || 0;
  if (!h) return 0;
  return Math.round((Number(s.income) || 0) / h);
}
const actOf = id => S.actions.find(a => a.id === id) || S.actions[0];
const pfOfAct = id => pfOf(actOf(id).pf);
const recMin = r => { let m = toMin(r.end) - toMin(r.start); if (m <= 0) m += 1440; return Math.min(m, 1440); };
function recValue(r) {
  const pr = pfOfAct(r.actId);
  const base = (recMin(r) / 60) * hourlyRate();
  if (pr.kind === 'prod') return Math.round(base * (STAR_MULT[r.rating] || 1) / 100) * 100;
  if (pr.kind === 'unprod') return -Math.round(base / 100) * 100;
  return 0;
}
const recsOf = date => S.records.filter(r => r.date === date).sort((a, b) => toMin(a.start) - toMin(b.start));
const sumMin = list => list.reduce((a, r) => a + recMin(r), 0);
const sumVal = list => list.reduce((a, r) => a + recValue(r), 0);
const dateSet = (startISO, len) => new Set(Array.from({ length: len }, (_, i) => addDaysISO(startISO, i)));
function recsIn(startISO, len) { const set = dateSet(startISO, len); return S.records.filter(r => set.has(r.date)); }
const monthLen = iso => new Date(parseISO(iso).getFullYear(), parseISO(iso).getMonth() + 1, 0).getDate();
const monthRecs = iso => recsIn(monthStartISO(iso), monthLen(iso));
const positiveVal = list => list.filter(r => recValue(r) > 0).reduce((a, r) => a + recValue(r), 0);
const negativeVal = list => list.filter(r => recValue(r) < 0).reduce((a, r) => a + recValue(r), 0);

/* ── 기타 ─────────────────────────────── */
let toastTimer = null;
function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 1800);
}
function $(s) { return document.querySelector(s); }
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

/* ── 장부 렌더 ─────────────────────────── */
function renderLedger() {
  const d = parseISO(sel);
  $('#d-date').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${DAY[d.getDay()]}요일`;
  $('#d-week').textContent = `${d.getFullYear()}년${sel === todayISO() ? ' · 오늘' : ''}`;

  const list = recsOf(sel);
  const net = sumVal(list), plus = positiveVal(list);
  $('#d-total').textContent = '총 기록 ' + (list.length ? dur(sumMin(list)) : '0분');
  $('#d-net').textContent = signedWon(net);
  $('#d-net').style.color = net >= 0 ? 'var(--ink)' : '#B4453C';
  $('#d-plus').textContent = signedWon(plus);

  $('#d-list').innerHTML = list.length ? list.map(r => {
    const pr = pfOfAct(r.actId);
    const v = recValue(r);
    const sign = v > 0 ? '+' : v < 0 ? '−' : '';
    return `<article class="rec" data-rec="${r.id}" style="--grey:${pr.color}">
      <div class="t hand">${r.start}<small>${durShort(recMin(r))}</small></div>
      <div class="body">
        <div class="top">
          <span class="act">${esc(actOf(r.actId).name)}</span>
          <span class="chip" style="background:${pr.color}">${pr.icon} ${pr.name}</span>
          ${v ? `<span class="money ${v < 0 ? 'neg' : ''}">${sign}${Math.abs(v).toLocaleString('ko-KR')}원</span>` : `<span class="money" style="color:var(--muted);font-size:12px">—</span>`}
        </div>
        <div class="meta">
          <span>${r.start} – ${r.end}</span>
          <span class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
        </div>
        ${r.memo ? `<div class="memo">${esc(r.memo)}</div>` : ''}
      </div>
    </article>`;
  }).join('') : `<div class="empty">오늘 기록이 없습니다.<br>방금 한 일부터 적어보세요 — 시간이 노후 자산이 됩니다.</div>`;

  // 포트폴리오 버튼
  const wk = recsIn(weekStartISO(sel), 7);
  $('#pf-btns').innerHTML = PORTFOLIOS.slice(0, 3).map(p => {
    const m = sumMin(wk.filter(r => pfOfAct(r.actId).id === p.id));
    return `<button class="pf-btn" data-pf="${p.id}" style="--pc:${p.color}">
      <span class="ic">${p.icon}</span>
      <span class="nm">${p.name}</span>
      <span class="tm">${m ? durShort(m) : '0분'}</span>
    </button>`;
  }).join('');

  // 오늘의 행동
  const todos = S.todos.filter(t => t.date === sel);
  const done = todos.filter(t => t.done).length;
  const pct = todos.length ? Math.round(done / todos.length * 100) : 0;
  $('#d-todocount').textContent = `오늘 행동 ${done} / ${todos.length}`;
  $('#d-ring').style.setProperty('--p', pct + '%');
  $('#d-ringnum').textContent = pct + '%';
  $('#d-todos').innerHTML = todos.length ? todos.map(t => `
    <li class="${t.done ? 'done' : ''}">
      <button class="box" data-tick="${t.id}">✓</button>
      <span class="txt">${esc(t.text)}</span>
      <button class="del" data-deltodo="${t.id}">✕</button>
    </li>`).join('') : `<li style="border:0;color:var(--muted);font-size:12px">오늘 할 행동 세 개만 적어보세요.</li>`;

  // 노후 준비 현황
  const mr = monthRecs(sel);
  const monthPlus = positiveVal(mr), monthMinus = negativeVal(mr);
  const moneyGoal = S.goals.find(g => g.type === 'money');
  const target = moneyGoal ? moneyGoal.target : 0;
  const pctGoal = target ? Math.min(100, Math.round(monthPlus / target * 100)) : 0;
  const allPlus = positiveVal(S.records);
  $('#d-wealth').innerHTML = `
    <div class="wealth">
      <div class="wmain"><span class="k">이번 달 쌓은 노후자산</span><b class="hand">${won(monthPlus)}</b></div>
      <div class="wbar"><i style="width:${pctGoal}%"></i></div>
      <div class="wsub">${moneyGoal ? `목표 ${won(target)} · ${pctGoal}%` : '목표를 정하면 진행률이 보여요'}</div>
      <div class="wrow">
        <div><span>새어나간 시간</span><b style="color:#B4453C">${monthMinus ? signedWon(monthMinus) : '0원'}</b></div>
        <div><span>지금까지 쌓은 자산</span><b>${won(allPlus)}</b></div>
      </div>
      <div class="wnote">${hourlyRate() ? `시간가치 ${won(hourlyRate())}/시간 기준 · 별점에 따라 ×0.5 ~ ×2` : '나의 계정에서 시간가치를 먼저 정해주세요'}</div>
    </div>`;

  // 목표(시간·개수)
  const extra = S.goals.filter(g => g.type !== 'money');
  $('#d-wealth').insertAdjacentHTML('beforeend', extra.map(g => goalRow(g)).join(''));

  renderCal();

  // 매일하기
  const routineForm = ui.adding === 'routine'
    ? `<div class="addrow"><input id="routine-input" placeholder="예: 물 2L 마시기" autocomplete="off"><button id="routine-save">추가</button></div>` : '';
  $('#d-routines').innerHTML = (S.routines.length ? S.routines.map(r => {
    const on = !!r.log[sel], st = streak(r, sel);
    return `<div class="routine">
      <button class="tick ${on ? 'on' : ''}" data-routine="${r.id}">✓</button>
      <span class="nm">${esc(r.name)} <span style="color:var(--muted);font-size:10.5px">${r.days.length === 7 ? '매일' : r.days.map(x => DAY[x]).join('·')}</span></span>
      <span class="streak">${st ? st + '일 연속' : ''}</span>
    </div>`;
  }).join('') : `<div class="note">매일 하려는 습관을 추가해보세요.</div>`) + routineForm;

  // 이번 주 요약
  const wmin = sumMin(wk), wval = sumVal(wk), daysRec = new Set(wk.map(r => r.date)).size;
  $('#d-weeksum').innerHTML = `
    <div class="fieldsline" style="justify-content:space-between"><span>기록한 시간</span><b class="hand" style="font-size:16px">${dur(wmin)}</b></div>
    <div class="fieldsline" style="justify-content:space-between;margin-top:6px"><span>행동 가치</span><b class="hand" style="font-size:16px;color:${wval >= 0 ? 'var(--violet)' : '#B4453C'}">${signedWon(wval)}</b></div>
    <div class="fieldsline" style="justify-content:space-between;margin-top:6px"><span>기록한 날</span><b class="hand" style="font-size:16px">${daysRec} / 7일</b></div>
    <div class="meter" style="margin-top:10px"><i style="width:${Math.round(daysRec / 7 * 100)}%"></i></div>`;
}

function goalRow(g) {
  if (g.type === 'time') {
    const list = recsIn(weekStartISO(sel), 7).filter(r => (!g.pf || pfOfAct(r.actId).id === g.pf) && (!g.actId || r.actId === g.actId));
    const cur = sumMin(list), pct = Math.min(100, Math.round(cur / Math.max(1, g.target) * 100));
    return `<div class="goal">
      <div class="gl"><b>${esc(g.name)}</b><span class="n">${dur(cur)} / ${dur(g.target)}</span></div>
      <div class="bar"><i style="width:${pct}%"></i></div></div>`;
  }
  const pct = Math.min(100, Math.round((g.current || 0) / Math.max(1, g.target) * 100));
  return `<div class="goal">
    <div class="gl"><b>${esc(g.name)}</b>
      <span class="n">${g.current || 0} / ${g.target}${g.unit || ''}</span>
      <button class="linkish" data-goalup="${g.id}" style="margin-left:4px">+1</button>
    </div>
    <div class="bar g"><i style="width:${pct}%"></i></div></div>`;
}

function streak(r, upTo) {
  let n = 0, d = parseISO(upTo);
  for (let i = 0; i < 400; i++) {
    const iso = isoOf(d);
    if (r.days.includes(d.getDay())) {
      if (r.log[iso]) n++; else if (iso !== upTo) break;
    }
    d.setDate(d.getDate() - 1);
  }
  return n;
}

function renderCal() {
  const cur = parseISO(calCursor);
  const first = new Date(cur.getFullYear(), cur.getMonth(), 1);
  const shift = (first.getDay() + 6) % 7;
  const days = new Date(cur.getFullYear(), cur.getMonth() + 1, 0).getDate();
  $('#cal-m').textContent = `${cur.getFullYear()} ${cur.toLocaleString('en-US', { month: 'long' })}`;
  const cells = [];
  ['월', '화', '수', '목', '금', '토', '일'].forEach((w, i) => cells.push(`<div class="dw ${i === 6 ? 'sun' : ''}">${w}</div>`));
  for (let i = 0; i < shift; i++) cells.push('<button class="out" disabled></button>');
  const byDate = {};
  S.records.forEach(r => { byDate[r.date] = (byDate[r.date] || 0) + recValue(r); });
  for (let day = 1; day <= days; day++) {
    const iso = `${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(day)}`;
    const cls = [iso === todayISO() ? 'today' : '', iso === sel ? 'sel' : ''].join(' ');
    cells.push(`<button class="${cls}" data-day="${iso}">${day}${byDate[iso] ? '<i class="dot"></i>' : ''}</button>`);
  }
  $('#cal').innerHTML = cells.join('');
}

/* ── 포트폴리오 렌더 ───────────────────── */
function renderPortfolio() {
  const pf = pfOf(portfolioTab);
  $('#pf-tabs').innerHTML = PORTFOLIOS.map(p =>
    `<button data-pftab="${p.id}" class="${p.id === portfolioTab ? 'on' : ''}" style="--pc:${p.color}">${p.icon} ${p.name}</button>`).join('');
  $('#pf-title').textContent = `${pf.icon} ${pf.name}`;
  $('#pf-desc').textContent = pf.desc || '';
  $('#pf-week-label').textContent = '이번 주';

  if (ui.actForm) {
    $('#act-form').innerHTML = `<div class="actform">
      <input id="act-name" placeholder="행동 이름 (예: 연금 수령액 공부)" autocomplete="off">
      <select id="act-pf">${PORTFOLIOS.map(p => `<option value="${p.id}" ${p.id === portfolioTab ? 'selected' : ''}>${p.icon} ${p.name}</option>`).join('')}</select>
      <button id="act-save" class="btn primary" style="flex:0 0 auto;padding:10px 14px">추가</button>
      <button id="act-cancel" class="btn" style="flex:0 0 auto;padding:10px 14px">취소</button>
    </div>`;
  } else $('#act-form').innerHTML = '';

  // 목표
  const shown = S.goals.filter(g => {
    if (g.type === 'money') return pf.id === 'asset';
    if (g.pf) return g.pf === pf.id;
    return pf.id === 'asset';
  });
  $('#pf-goal').innerHTML = shown.map(g => (g.type === 'money' ? moneyGoalRow(g) : goalRow(g))).join('') ||
    `<div class="note">목표는 장부 화면에서 기록으로 채워집니다.</div>`;

  // 행동 목록
  const wk = recsIn(weekStartISO(todayISO()), 7);
  const acts = S.actions.filter(a => a.pf === pf.id);
  $('#pf-actions').innerHTML = acts.length ? acts.map(a => {
    const mine = wk.filter(r => r.actId === a.id);
    const m = sumMin(mine), v = sumVal(mine);
    const maxM = Math.max(1, ...acts.map(x => sumMin(wk.filter(r => r.actId === x.id))));
    return `<div class="actrow">
      <div class="al"><b>${esc(a.name)}</b>
        <span class="am">${m ? durShort(m) : '기록 없음'}${v ? ` · ${signedWon(v)}` : ''}</span>
        <button class="linkish" data-recact="${a.id}">기록</button>
        <button class="del" data-delact="${a.id}">✕</button>
      </div>
      <div class="abar"><i style="width:${Math.round(m / maxM * 100)}%;background:${pf.color}"></i></div>
    </div>`;
  }).join('') : `<div class="note">이 포트폴리오에 행동을 추가해보세요.</div>`;

  // 이번 주 기록
  const recs = wk.filter(r => pfOfAct(r.actId).id === pf.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  $('#pf-recs').innerHTML = recs.length ? recs.slice(0, 30).map(r => {
    const d = parseISO(r.date), v = recValue(r);
    return `<div class="prec" data-rec="${r.id}">
      <span class="pd">${d.getMonth() + 1}/${d.getDate()}</span>
      <span class="pn">${esc(actOf(r.actId).name)}</span>
      <span class="pm">${durShort(recMin(r))}</span>
      <span class="pv ${v < 0 ? 'neg' : ''}">${v ? signedWon(v) : '—'}</span>
    </div>`;
  }).join('') : `<div class="note">이번 주 기록이 없습니다.</div>`;
}
function moneyGoalRow(g) {
  const cur = positiveVal(monthRecs(todayISO()));
  const pct = Math.min(100, Math.round(cur / Math.max(1, g.target) * 100));
  return `<div class="goal">
    <div class="gl"><b>${esc(g.name)}</b><span class="n">${won(cur)} / ${won(g.target)}</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div></div>`;
}

/* ── 타임박스 ─────────────────────────── */
function renderTimebox() {
  const days = Array.from({ length: 7 }, (_, i) => addDaysISO(tbWeek, i));
  const head = ['<div class="hd" style="grid-column:1;grid-row:1"></div>'].concat(days.map((iso, i) => {
    const d = parseISO(iso);
    return `<div class="hd ${d.getDay() === 0 ? 'sun' : ''} ${iso === todayISO() ? 'today' : ''}" style="grid-column:${i + 2};grid-row:1"><b>${d.getDate()}</b>${DAY[d.getDay()]}</div>`;
  })).join('');
  const hours = Array.from({ length: 24 }, (_, h) => `<div class="hr" style="grid-column:1;grid-row:${h + 2}">${h ? h + '시' : ''}</div>`).join('');
  const cols = days.map((iso, i) => {
    const blocks = recsOf(iso).map(r => {
      const pr = pfOfAct(r.actId);
      const top = toMin(r.start) / 1440 * 100, hgt = Math.max(1.4, recMin(r) / 1440 * 100);
      return `<div class="blk" data-rec="${r.id}" style="top:${top}%;height:${hgt}%;background:${pr.color}">
        <b>${esc(actOf(r.actId).name)}</b><span>${r.start} · ${durShort(recMin(r))}</span></div>`;
    }).join('');
    const now = iso === todayISO() ? `<div class="now" style="top:${(new Date().getHours() * 60 + new Date().getMinutes()) / 1440 * 100}%"></div>` : '';
    return `<div class="col ${parseISO(iso).getDay() === 0 ? 'sun' : ''}" data-colidx="${iso}" style="grid-column:${i + 2};grid-row:2 / 26">${blocks}${now}</div>`;
  }).join('');
  $('#tb').innerHTML = head + hours + cols;
  $('#tb-legend').innerHTML = PORTFOLIOS.map(p => `<span><i style="background:${p.color}"></i>${p.icon} ${p.name}</span>`).join('') +
    `<span style="margin-left:auto">빈 칸을 누르면 그 시간에 기록할 수 있어요</span>`;
  const s = parseISO(tbWeek), e = parseISO(addDaysISO(tbWeek, 6));
  $('#tb-range').textContent = `${s.getFullYear()}.${pad(s.getMonth() + 1)}.${pad(s.getDate())} ~ ${pad(e.getMonth() + 1)}.${pad(e.getDate())}`;
}

/* ── 레포트 ───────────────────────────── */
function repRange() {
  if (repMode === 'week') { const start = weekStartISO(repCursor); return { start, len: 7 }; }
  const start = monthStartISO(repCursor);
  return { start, len: monthLen(start) };
}
function renderReport() {
  const { start, len } = repRange();
  const days = Array.from({ length: len }, (_, i) => addDaysISO(start, i));
  const set = new Set(days);
  const list = S.records.filter(r => set.has(r.date));
  const s = parseISO(start), e = parseISO(days[days.length - 1]);
  $('#rep-range').textContent = `${s.getMonth() + 1}월 ${s.getDate()}일 ~ ${e.getMonth() + 1}월 ${e.getDate()}일`;
  $('#rep-catlabel').textContent = repMode === 'week' ? '이번 주' : '이번 달';

  const total = sumMin(list), net = sumVal(list), plus = positiveVal(list);
  const prodMin = list.filter(r => pfOfAct(r.actId).kind === 'prod').reduce((a, r) => a + recMin(r), 0);
  const wasteMin = list.filter(r => pfOfAct(r.actId).kind === 'unprod').reduce((a, r) => a + recMin(r), 0);
  const avgRating = list.length ? (list.reduce((a, r) => a + r.rating, 0) / list.length) : 0;
  $('#rep-stats').innerHTML = `
    <div class="stat"><div class="k">기록한 시간</div><div class="v">${Math.floor(total / 60)}<small>시간 ${total % 60}분</small></div></div>
    <div class="stat"><div class="k">쌓은 노후자산</div><div class="v" style="color:var(--violet)">${(plus / 10000).toFixed(plus >= 1000000 ? 0 : 1)}<small>만원</small></div></div>
    <div class="stat"><div class="k">새어나간 시간</div><div class="v" style="color:#B4453C">${Math.floor(wasteMin / 60)}<small>시간 ${wasteMin % 60}분</small></div></div>
    <div class="stat"><div class="k">평균 별점</div><div class="v">${avgRating.toFixed(1)}<small> / 5</small></div></div>`;

  const byAct = S.actions.map(a => ({ a, min: sumMin(list.filter(r => r.actId === a.id)) }))
    .filter(x => x.min > 0).sort((x, y) => y.min - x.min).slice(0, 10);
  const maxMin = Math.max(1, ...byAct.map(x => x.min));
  $('#rep-cats').innerHTML = byAct.length ? byAct.map(({ a, min }) => {
    const pr = pfOf(a.pf);
    return `<div class="catrow">
      <span class="cname"><i style="background:${pr.color}"></i>${esc(a.name)}</span>
      <span class="cbar"><i style="width:${Math.round(min / maxMin * 100)}%;background:${pr.color}"></i></span>
      <span class="cval">${durShort(min)}</span></div>`;
  }).join('') : `<div class="note">이 기간에 기록이 없습니다.</div>`;

  const denom = Math.max(1, prodMin + wasteMin);
  $('#rep-split').innerHTML = `
    <div class="split">
      <div class="sbar"><i style="width:${Math.round(prodMin / denom * 100)}%"></i></div>
      <div class="srow"><span><i class="dotg"></i>생산적 ${durShort(prodMin)} (${Math.round(prodMin / denom * 100)}%)</span>
        <span><i class="dotr"></i>낭비 ${durShort(wasteMin)} (${Math.round(wasteMin / denom * 100)}%)</span></div>
      <div class="note">생산적 시간이 낭비 시간보다 ${prodMin >= wasteMin ? '많아요. 지금 페이스가 노후를 만듭니다.' : '적어요. 낭비 시간을 30분만 줄여도 한 달에 ' + dur(15 * 30) + '을 되찾습니다.'}</div>
    </div>`;

  const dayMax = Math.max(1, ...days.map(iso => sumMin(S.records.filter(r => r.date === iso))));
  $('#rep-days').innerHTML = days.map(iso => {
    const d = parseISO(iso), m = sumMin(S.records.filter(r => r.date === iso));
    return `<div class="db"><i style="height:${Math.round(m / dayMax * 100)}%"></i><b>${DAY[d.getDay()]}</b></div>`;
  }).join('');

  const starCount = [5, 4, 3, 2, 1].map(n => ({ n, c: S.records.filter(r => set.has(r.date) && r.rating === n).length }));
  const starMax = Math.max(1, ...starCount.map(x => x.c));
  $('#rep-stars').innerHTML = starCount.map(({ n, c }) => `
    <div class="catrow" style="grid-template-columns:44px 1fr 44px">
      <span class="cname" style="color:#E7A93C">${'★'.repeat(n)}</span>
      <span class="cbar"><i style="width:${Math.round(c / starMax * 100)}%;background:#E7A93C"></i></span>
      <span class="cval">${c}건</span></div>`).join('');
  $('#rep-note').textContent = list.length
    ? `이 기간 기록 ${list.length}건 · 기록한 날 ${new Set(list.map(r => r.date)).size}일 · 행동 가치 합계 ${signedWon(net)}`
    : '이 기간에는 기록이 없습니다.';

  const hours = Array(24).fill(0);
  list.forEach(r => { hours[Math.floor(toMin(r.start) / 60)] += recMin(r); });
  const hMax = Math.max(1, ...hours);
  $('#rep-hours').innerHTML = hours.map((m, h) =>
    `<i title="${h}시 ${m}분" style="background:${m ? `rgba(123,91,230,${0.15 + 0.85 * m / hMax})` : '#EFEADD'}"></i>`).join('');
}

/* ── 기록 모달 ─────────────────────────── */
function openRecord(rec, preset) {
  if (rec) {
    editingId = rec.id;
    form = { actId: rec.actId, rating: rec.rating, date: rec.date, start: rec.start, end: rec.end };
    $('#rec-title').textContent = '기록 고치기';
    $('#rec-memo').value = rec.memo || '';
    $('#rec-del').classList.remove('hidden');
  } else {
    editingId = null;
    const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
    form = {
      actId: form.actId || S.actions[0].id, rating: 4, date: (preset && preset.date) || sel,
      start: (preset && preset.start) || fromMin(Math.max(0, nowMin - 30)),
      end: (preset && preset.end) || fromMin(nowMin),
    };
    $('#rec-title').textContent = '과제 기록';
    $('#rec-memo').value = '';
    $('#rec-del').classList.add('hidden');
  }
  $('#rec-act').innerHTML = PORTFOLIOS.map(p => {
    const acts = S.actions.filter(a => a.pf === p.id);
    if (!acts.length) return '';
    return `<optgroup label="${p.icon} ${p.name}">${acts.map(a =>
      `<option value="${a.id}" ${a.id === form.actId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</optgroup>`;
  }).join('');
  $('#rec-date').value = form.date;
  $('#rec-start').value = form.start;
  $('#rec-end').value = form.end;
  renderStars(); updatePreview();
  $('#modal').classList.add('on');
}
function renderStars() {
  const pr = pfOfAct(form.actId);
  $('#rec-stars').innerHTML = [1, 2, 3, 4, 5].map(n =>
    `<button data-star="${n}" class="${form.rating >= n ? 'on' : ''}">★</button>`).join('');
  $('#rec-starhint').textContent = pr.kind === 'prod'
    ? `별점 배수 ×${STAR_MULT[form.rating]} — 이 행동은 별점이 높을수록 더 큰 가치로 쌓입니다`
    : pr.kind === 'unprod'
      ? '낭비 행동은 별점과 상관없이 쓴 시간만큼 −로 기록됩니다'
      : '근무·수면은 가치 계산에서 빠집니다(미분류)';
}
function updatePreview() {
  const start = $('#rec-start').value || '00:00', end = $('#rec-end').value || '00:00';
  let m = toMin(end) - toMin(start); if (m <= 0) m += 1440;
  const pr = pfOfAct(form.actId), rate = hourlyRate();
  let v = 0;
  if (pr.kind === 'prod') v = Math.round((m / 60) * rate * (STAR_MULT[form.rating] || 1) / 100) * 100;
  if (pr.kind === 'unprod') v = -Math.round((m / 60) * rate / 100) * 100;
  $('#rec-value').innerHTML = pr.kind === 'none'
    ? `${dur(m)} · ${pr.name}은 가치 계산에서 빠집니다`
    : `${dur(m)} × ${won(rate)}${pr.kind === 'prod' ? ` × ${STAR_MULT[form.rating]}배` : ''} = <b style="${v < 0 ? 'color:#B4453C' : ''}">${signedWon(v)}</b>`;
}
function submitRecord() {
  const actId = $('#rec-act').value;
  const data = {
    date: $('#rec-date').value || sel,
    start: $('#rec-start').value || '00:00',
    end: $('#rec-end').value || '00:00',
    actId, rating: form.rating, memo: $('#rec-memo').value.trim(),
  };
  const m = (() => { let x = toMin(data.end) - toMin(data.start); if (x <= 0) x += 1440; return x; })();
  if (m === 1440 || m === 0) { toast('시작과 마감 시간을 확인해주세요'); return; }
  if (editingId) {
    const i = S.records.findIndex(r => r.id === editingId);
    if (i > -1) S.records[i] = { ...S.records[i], ...data };
    toast('기록을 고쳤어요');
  } else {
    S.records.push({ id: uid(), ...data });
    toast(`${actOf(actId).name} 기록 완료`);
  }
  sel = data.date; save(); closeModal(); renderAll();
}
function deleteRecord() {
  if (!editingId) return;
  if (!ui.del) { ui.del = true; $('#rec-del').textContent = '정말 삭제?'; return; }
  S.records = S.records.filter(r => r.id !== editingId);
  ui.del = false; save(); closeModal(); renderAll(); toast('지웠어요');
}
function closeModal() {
  $('#modal').classList.remove('on'); editingId = null; ui.del = false;
  const d = $('#rec-del'); if (d) d.textContent = '삭제';
}

/* ── 계정/설정 ─────────────────────────── */
function openSettings() {
  $('#set-name').value = S.settings.name || '';
  $('#set-income').value = S.settings.income;
  $('#set-hours').value = S.settings.hours;
  $('#set-rate').value = S.settings.rateDirect;
  $('#set-font').value = S.settings.font || 'gaegu';
  ui.rateMode = S.settings.rateMode || 'calc';
  renderRateUI();
  $('#settings').classList.add('on');
}
function renderRateUI() {
  const calc = ui.rateMode === 'calc';
  $('#rate-calc').classList.toggle('on', calc);
  $('#rate-direct').classList.toggle('on', !calc);
  $('#rate-calc-body').classList.toggle('hidden', !calc);
  $('#rate-direct-body').classList.toggle('hidden', calc);
  const income = Number($('#set-income').value) || 0, hours = Number($('#set-hours').value) || 0;
  $('#rate-calc-result').textContent = hours ? won(Math.round(income / hours)) : '—';
  $('#rate-now').textContent = won(hourlyRate());
}
function saveSettings() {
  S.settings.name = $('#set-name').value.trim();
  S.settings.income = Math.max(0, Number($('#set-income').value) || 0);
  S.settings.hours = Math.max(0, Number($('#set-hours').value) || 0);
  S.settings.rateDirect = Math.max(0, Number($('#set-rate').value) || 0);
  S.settings.rateMode = ui.rateMode;
  S.settings.font = $('#set-font').value;
  document.body.className = 'font-' + S.settings.font;
  save(); $('#settings').classList.remove('on'); renderAll(); toast('저장했어요');
}

/* ── 뷰 전환 ───────────────────────────── */
let activeView = 'ledger';
function renderAll() {
  if (activeView === 'ledger') renderLedger();
  else if (activeView === 'portfolio') renderPortfolio();
  else if (activeView === 'timebox') renderTimebox();
  else if (activeView === 'report') renderReport();
}
function switchView(v) {
  activeView = v;
  document.querySelectorAll('.view').forEach(el => el.classList.toggle('on', el.id === 'view-' + v));
  document.querySelectorAll('.tabs button[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  renderAll();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ── 이벤트 ───────────────────────────── */
function bind() {
  document.querySelectorAll('.tabs button[data-view]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));

  document.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.nav;
    sel = v === 'today' ? todayISO() : addDaysISO(sel, Number(v));
    calCursor = sel; renderLedger();
  }));

  $('#d-add').addEventListener('click', () => openRecord());
  $('#fab').addEventListener('click', () => openRecord());
  $('#btn-settings').addEventListener('click', openSettings);

  document.addEventListener('click', e => {
    const t = e.target;
    const rec = t.closest('[data-rec]');
    if (rec) { const r = S.records.find(x => x.id === rec.dataset.rec); if (r) openRecord(r); return; }

    const day = t.closest('[data-day]');
    if (day && day.dataset.day) { sel = day.dataset.day; calCursor = sel; renderLedger(); return; }

    const pfBtn = t.closest('[data-pf]');
    if (pfBtn) { portfolioTab = pfBtn.dataset.pf; switchView('portfolio'); return; }

    const pfTab = t.closest('[data-pftab]');
    if (pfTab) { portfolioTab = pfTab.dataset.pftab; ui.actForm = false; renderPortfolio(); return; }

    const recAct = t.closest('[data-recact]');
    if (recAct) { form.actId = recAct.dataset.recact; openRecord(); return; }

    const tick = t.closest('[data-tick]');
    if (tick) { const td = S.todos.find(x => x.id === tick.dataset.tick); if (td) { td.done = !td.done; save(); renderLedger(); } return; }

    const delTodo = t.closest('[data-deltodo]');
    if (delTodo) { S.todos = S.todos.filter(x => x.id !== delTodo.dataset.deltodo); save(); renderLedger(); return; }

    const rou = t.closest('[data-routine]');
    if (rou) { const r = S.routines.find(x => x.id === rou.dataset.routine);
      if (r) { if (r.log[sel]) delete r.log[sel]; else r.log[sel] = true; save(); renderLedger(); } return; }

    const gu = t.closest('[data-goalup]');
    if (gu) { const g = S.goals.find(x => x.id === gu.dataset.goalup); if (g) { g.current = (g.current || 0) + 1; save(); renderPortfolio(); renderLedger(); } return; }

    const delAct = t.closest('[data-delact]');
    if (delAct) {
      const id = delAct.dataset.delact;
      if (S.records.some(r => r.actId === id)) { toast('기록이 있는 행동은 지울 수 없어요'); return; }
      S.actions = S.actions.filter(a => a.id !== id); save(); renderPortfolio(); return;
    }

    if (t.closest('#cal-prev')) { const c = parseISO(calCursor); c.setDate(1); c.setMonth(c.getMonth() - 1); calCursor = isoOf(c); renderCal(); return; }
    if (t.closest('#cal-next')) { const c = parseISO(calCursor); c.setDate(1); c.setMonth(c.getMonth() + 1); calCursor = isoOf(c); renderCal(); return; }
    if (t.closest('#tb-prev')) { tbWeek = addDaysISO(tbWeek, -7); renderTimebox(); return; }
    if (t.closest('#tb-next')) { tbWeek = addDaysISO(tbWeek, 7); renderTimebox(); return; }
    if (t.closest('#tb-today')) { tbWeek = weekStartISO(todayISO()); renderTimebox(); return; }
    if (t.closest('#rep-prev')) { repCursor = repMode === 'week' ? addDaysISO(repCursor, -7) : (() => { const c = parseISO(repCursor); c.setMonth(c.getMonth() - 1, 1); return isoOf(c); })(); renderReport(); return; }
    if (t.closest('#rep-next')) { repCursor = repMode === 'week' ? addDaysISO(repCursor, 7) : (() => { const c = parseISO(repCursor); c.setMonth(c.getMonth() + 1, 1); return isoOf(c); })(); renderReport(); return; }
    if (t.closest('#rep-week')) { repMode = 'week'; $('#rep-week').classList.add('on'); $('#rep-month').classList.remove('on'); renderReport(); return; }
    if (t.closest('#rep-month')) { repMode = 'month'; $('#rep-month').classList.add('on'); $('#rep-week').classList.remove('on'); renderReport(); return; }

    // 타임박스 빈 칸 → 그 시간에 기록
    const col = t.closest('.col[data-colidx]');
    if (col && !t.closest('.blk')) {
      const rect = col.getBoundingClientRect();
      const ratio = Math.min(0.999, Math.max(0, (e.clientY - rect.top) / rect.height));
      const hour = Math.floor(ratio * 24);
      sel = col.dataset.colidx;
      openRecord(null, { date: col.dataset.colidx, start: fromMin(hour * 60), end: fromMin(hour * 60 + 60) });
      return;
    }

    // 행동 추가 폼
    if (t.closest('#act-add-toggle')) { ui.actForm = !ui.actForm; renderPortfolio(); if (ui.actForm) $('#act-name')?.focus(); return; }
    if (t.closest('#act-cancel')) { ui.actForm = false; renderPortfolio(); return; }
    if (t.closest('#act-save')) {
      const name = ($('#act-name')?.value || '').trim();
      if (!name) { toast('행동 이름을 적어주세요'); return; }
      S.actions.push({ id: uid(), name, pf: $('#act-pf').value });
      ui.actForm = false; save(); renderPortfolio(); toast('행동을 추가했어요'); return;
    }
    if (t.closest('#routine-save')) {
      const v = ($('#routine-input')?.value || '').trim();
      if (!v) { toast('습관 이름을 적어주세요'); return; }
      S.routines.push({ id: uid(), name: v, days: [0, 1, 2, 3, 4, 5, 6], log: {} });
      ui.adding = null; save(); renderLedger(); toast('루틴을 추가했어요'); return;
    }
  });

  const addTodo = () => {
    const v = $('#d-todoinput').value.trim(); if (!v) return;
    S.todos.push({ id: uid(), date: sel, text: v, done: false });
    $('#d-todoinput').value = ''; save(); renderLedger();
  };
  $('#d-todoadd').addEventListener('click', addTodo);
  $('#d-todoinput').addEventListener('keydown', e => { if (e.key === 'Enter') addTodo(); });
  document.addEventListener('keydown', e => {
    if (e.target.id === 'routine-input' && e.key === 'Enter') { e.preventDefault(); $('#routine-save')?.click(); }
    if (e.target.id === 'act-name' && e.key === 'Enter') { e.preventDefault(); $('#act-save')?.click(); }
    if (e.key === 'Escape') { closeModal(); $('#settings').classList.remove('on'); }
    if (e.key === 'Enter' && $('#modal').classList.contains('on') && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'SELECT') submitRecord();
  });

  $('#d-routineadd').addEventListener('click', () => {
    ui.adding = ui.adding === 'routine' ? null : 'routine';
    renderLedger(); if (ui.adding) $('#routine-input')?.focus();
  });

  // 기록 모달
  $('#rec-act').addEventListener('change', e => { form.actId = e.target.value; renderStars(); updatePreview(); });
  $('#rec-stars').addEventListener('click', e => {
    const b = e.target.closest('[data-star]'); if (!b) return;
    form.rating = Number(b.dataset.star); renderStars(); updatePreview();
  });
  $('#rec-quick').addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    const q = b.dataset.q;
    if (q === 'now') { const n = new Date(); $('#rec-end').value = fromMin(n.getHours() * 60 + n.getMinutes()); }
    else {
      const target = b.closest('#rec-quick').contains(b) ? $('#rec-end') : null;
      const cur = toMin(target.value || '00:00');
      target.value = fromMin(cur + Number(q));
    }
    updatePreview();
  });
  ['#rec-start', '#rec-end'].forEach(s => $(s).addEventListener('input', updatePreview));
  $('#rec-save').addEventListener('click', submitRecord);
  $('#rec-cancel').addEventListener('click', closeModal);
  $('#rec-del').addEventListener('click', deleteRecord);
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

  // 설정
  $('#set-save').addEventListener('click', saveSettings);
  $('#set-cancel').addEventListener('click', () => $('#settings').classList.remove('on'));
  $('#rate-calc').addEventListener('click', () => { ui.rateMode = 'calc'; renderRateUI(); });
  $('#rate-direct').addEventListener('click', () => { ui.rateMode = 'direct'; renderRateUI(); });
  ['#set-income', '#set-hours', '#set-rate'].forEach(s => $(s).addEventListener('input', renderRateUI));
  $('#settings').addEventListener('click', e => { if (e.target.id === 'settings') $('#settings').classList.remove('on'); });
  $('#set-reset').addEventListener('click', () => {
    if (!ui.reset) { ui.reset = true; $('#set-reset').textContent = '정말 초기화할까요? (한 번 더)'; return; }
    ui.reset = false; $('#set-reset').textContent = '예시 데이터로 초기화';
    S = seed(); sel = todayISO(); calCursor = sel; tbWeek = weekStartISO(todayISO()); repCursor = sel;
    save(); $('#settings').classList.remove('on'); renderAll(); toast('초기화했어요');
  });
}

/* ── 시작 ─────────────────────────────── */
S = load();
document.body.className = 'font-' + (S.settings.font || 'gaegu');
bind();
renderAll();
