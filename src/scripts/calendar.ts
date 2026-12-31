/**
 * 월간 캘린더 (바닐라 JS). 팝업 데이터는 빌드 시 #calendar-data 에 JSON으로 들어 있고,
 * Notion에 행을 추가·수정하면 다음 빌드부터 자동으로 달력에 나타납니다.
 *   ?month=2026-12&date=2026-12-24
 * 오늘 날짜는 방문자 브라우저의 날짜(한국 시간 기준)로 표시하므로 재빌드 전에도 정확합니다.
 */
import { buildMonthGrid, formatMonth, parseMonth, popupsOn, shiftMonth, type CalendarPopup } from '../lib/calendar';

type Item = CalendarPopup & { period: string };

const data = JSON.parse(document.getElementById('calendar-data')!.textContent || '[]') as Item[];
const gridEl = document.getElementById('cal-grid') as HTMLElement;
const titleEl = document.getElementById('cal-title') as HTMLElement;
const detailTitle = document.getElementById('cal-detail-title') as HTMLElement;
const detailList = document.getElementById('cal-detail-list') as HTMLElement;
const detailEmpty = document.getElementById('cal-detail-empty') as HTMLElement;
const monthCountEl = document.getElementById('cal-month-count') as HTMLElement;
const prevBtn = document.getElementById('cal-prev') as HTMLButtonElement;
const nextBtn = document.getElementById('cal-next') as HTMLButtonElement;
const todayBtn = document.getElementById('cal-today') as HTMLButtonElement;

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
const todayMonth = parseMonth(today.slice(0, 7))!;

const state = { year: todayMonth.year, month: todayMonth.month, selected: null as string | null };

function readUrl() {
  const params = new URLSearchParams(location.search);
  const m = parseMonth(params.get('month'));
  const d = params.get('date');
  const validDate = d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : null;
  if (m) {
    state.year = m.year;
    state.month = m.month;
  } else if (validDate) {
    state.year = Number(validDate.slice(0, 4));
    state.month = Number(validDate.slice(5, 7));
  } else {
    state.year = todayMonth.year;
    state.month = todayMonth.month;
  }
  // 선택일은 보고 있는 달 안에 있을 때만 유효. 없으면 오늘(그 달이면) 선택
  const cur = formatMonth(state.year, state.month);
  state.selected = validDate && validDate.startsWith(cur) ? validDate : today.startsWith(cur) ? today : null;
}

function writeUrl(mode: 'push' | 'replace') {
  const params = new URLSearchParams();
  const cur = formatMonth(state.year, state.month);
  if (cur !== today.slice(0, 7)) params.set('month', cur);
  if (state.selected && state.selected !== today) params.set('date', state.selected);
  const qs = params.toString();
  const url = location.pathname + (qs ? `?${qs}` : '');
  if (url === location.pathname + location.search) return;
  history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', url);
}

/** 오늘 기준 진행 상태별 색 (목록의 상태 배지와 같은 의미) */
function chipClass(p: CalendarPopup): string {
  if (p.endDate && p.endDate < today) return 'bg-zinc-200 text-zinc-600';
  if (p.startDate && p.startDate > today) return 'bg-amber-100 text-amber-800';
  return 'bg-indigo-100 text-indigo-800';
}

function statusLabel(p: CalendarPopup): string {
  if (p.endDate && p.endDate < today) return '종료';
  if (p.startDate && p.startDate > today) return '오픈 예정';
  return '진행 중';
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function formatKorean(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${y}년 ${m}월 ${d}일 (${wd})`;
}

function renderGrid() {
  titleEl.textContent = `${state.year}년 ${state.month}월`;
  gridEl.replaceChildren();
  const cells = buildMonthGrid(state.year, state.month);
  const monthPopups = new Set<string>();

  cells.forEach(({ date, inMonth }, i) => {
    const list = popupsOn(data, date);
    if (inMonth) list.forEach((p) => monthPopups.add(p.slug));
    const isToday = date === today;
    const isSelected = date === state.selected;
    const dow = i % 7;
    const dayNum = Number(date.slice(8));

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.date = date;
    btn.setAttribute('aria-pressed', String(isSelected));
    if (isToday) btn.setAttribute('aria-current', 'date');
    btn.setAttribute(
      'aria-label',
      `${formatKorean(date)}${isToday ? ', 오늘' : ''}${list.length ? `, 팝업스토어 ${list.length}곳` : ''}`,
    );
    btn.className = [
      'flex min-h-16 flex-col items-stretch gap-1 border-b border-r border-zinc-200 p-1 text-left align-top sm:min-h-28 sm:p-1.5',
      'focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-600',
      isToday ? 'bg-indigo-50' : inMonth ? 'bg-white hover:bg-zinc-50' : 'bg-zinc-50 hover:bg-zinc-100',
      isSelected ? 'ring-2 ring-inset ring-indigo-600' : '',
    ].join(' ');

    // 날짜 숫자: 오늘은 색 채운 원, 일요일 빨강/토요일 파랑, 이웃 달은 흐리게
    const num = document.createElement('span');
    const numColor = isToday
      ? 'bg-indigo-600 font-bold text-white'
      : !inMonth
        ? 'text-zinc-400'
        : dow === 0
          ? 'text-red-600'
          : dow === 6
            ? 'text-blue-600'
            : 'text-zinc-800';
    num.className = `inline-flex h-6 min-w-6 items-center justify-center self-start rounded-full px-1 text-xs sm:text-sm ${numColor}`;
    num.textContent = String(dayNum);
    btn.append(num);
    if (isToday) {
      const tag = document.createElement('span');
      tag.className = 'hidden text-[10px] font-semibold text-indigo-700 sm:block';
      tag.textContent = '오늘';
      btn.append(tag);
    }

    // 데스크톱: 팝업 이름 칩(최대 2개 + 나머지 개수) / 모바일: 점
    const MAX = 2;
    list.slice(0, MAX).forEach((p) => {
      const chip = document.createElement('span');
      chip.className = `hidden truncate rounded px-1.5 py-0.5 text-[11px] font-medium leading-tight sm:block ${chipClass(p)}`;
      chip.textContent = p.name;
      btn.append(chip);
    });
    if (list.length > MAX) {
      const more = document.createElement('span');
      more.className = 'hidden px-1 text-[11px] font-medium text-zinc-500 sm:block';
      more.textContent = `+${list.length - MAX}개 더`;
      btn.append(more);
    }
    if (list.length) {
      const dots = document.createElement('span');
      dots.className = 'flex flex-wrap gap-0.5 px-0.5 sm:hidden';
      list.slice(0, 4).forEach((p) => {
        const dot = document.createElement('span');
        dot.className = `h-1.5 w-1.5 rounded-full ${chipClass(p).split(' ')[0]}`;
        dot.style.filter = 'saturate(3) brightness(0.8)';
        dots.append(dot);
      });
      btn.append(dots);
    }

    gridEl.append(btn);
  });

  monthCountEl.textContent = monthPopups.size ? `이 달에 열리는 팝업스토어 ${monthPopups.size}곳` : '이 달에는 등록된 팝업스토어가 없어요';
  todayBtn.disabled = state.year === todayMonth.year && state.month === todayMonth.month;
}

function renderDetail() {
  detailList.replaceChildren();
  if (!state.selected) {
    detailTitle.textContent = '날짜를 선택하세요';
    detailEmpty.hidden = false;
    detailEmpty.textContent = '달력에서 날짜를 누르면 그날 열리는 팝업스토어가 여기에 나와요.';
    return;
  }
  detailTitle.textContent = `${formatKorean(state.selected)}${state.selected === today ? ' · 오늘' : ''}`;
  const list = popupsOn(data, state.selected);
  detailEmpty.hidden = list.length > 0;
  detailEmpty.textContent = '이 날 열리는 팝업스토어가 없어요.';
  list.forEach((p) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = `/popup/${encodeURIComponent(p.slug)}`;
    a.className =
      'flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-zinc-200 bg-white px-4 py-3 hover:border-indigo-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600';
    const badge = document.createElement('span');
    badge.className = `rounded-full px-2 py-0.5 text-xs font-semibold ${chipClass(p)}`;
    badge.textContent = statusLabel(p);
    const name = document.createElement('span');
    name.className = 'font-semibold';
    name.textContent = p.name;
    const meta = document.createElement('span');
    meta.className = 'text-sm text-zinc-500';
    meta.textContent = [p.brand, p.period].filter(Boolean).join(' · ');
    a.append(badge, name, meta);
    li.append(a);
    detailList.append(li);
  });
}

function render() {
  renderGrid();
  renderDetail();
}

function go(delta: number) {
  const next = shiftMonth(state.year, state.month, delta);
  state.year = next.year;
  state.month = next.month;
  const cur = formatMonth(state.year, state.month);
  state.selected = today.startsWith(cur) ? today : null;
  writeUrl('push');
  render();
}

prevBtn.addEventListener('click', () => go(-1));
nextBtn.addEventListener('click', () => go(1));
todayBtn.addEventListener('click', () => {
  state.year = todayMonth.year;
  state.month = todayMonth.month;
  state.selected = today;
  writeUrl('push');
  render();
});
gridEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-date]');
  if (!btn) return;
  const date = btn.dataset.date!;
  state.selected = date;
  // 이웃 달 날짜를 누르면 그 달로 이동
  if (!date.startsWith(formatMonth(state.year, state.month))) {
    state.year = Number(date.slice(0, 4));
    state.month = Number(date.slice(5, 7));
  }
  writeUrl('replace');
  render();
  gridEl.querySelector<HTMLButtonElement>(`button[data-date="${date}"]`)?.focus();
});
window.addEventListener('popstate', () => {
  readUrl();
  render();
});

readUrl();
render();
