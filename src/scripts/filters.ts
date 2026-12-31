/**
 * 목록 필터/정렬/검색 (바닐라 JS). 카드는 빌드 시 전부 렌더링되어 있고,
 * 여기서는 hidden 토글 + 순서 변경 + URL 쿼리 동기화만 합니다.
 *   ?status=upcoming&category=뷰티&category=패션&region=성수&sort=start&q=글로우
 *
 * 브라우저 이력: 탭·칩·정렬·전체 해제는 pushState(뒤로가기로 이전 상태 복원),
 * 검색어 입력은 replaceState(타이핑마다 이력이 쌓이지 않게).
 */
import { matchesTokens, MAX_QUERY_LENGTH, parseQuery } from '../lib/search';

type Status = 'active' | 'upcoming' | 'ended';
type Sort = 'end' | 'start';
type HistoryMode = 'push' | 'replace' | 'none';

const STATUSES: Status[] = ['active', 'upcoming', 'ended'];
const SEARCH_DEBOUNCE_MS = 200;

const grid = document.getElementById('grid') as HTMLElement;
const cards = [...grid.querySelectorAll<HTMLElement>('[data-card]')];
const chips = [...document.querySelectorAll<HTMLButtonElement>('[data-filter]')];
const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-status-tab]')];
const sortSelect = document.getElementById('sort') as HTMLSelectElement;
const searchInput = document.getElementById('q') as HTMLInputElement;
const emptyEl = document.getElementById('empty') as HTMLElement;
const countEl = document.getElementById('result-count') as HTMLElement;

const state = {
  status: 'active' as Status,
  category: new Set<string>(),
  region: new Set<string>(),
  sort: 'end' as Sort,
  q: '',
};

// ---- URL → state (기본값으로 초기화한 뒤 읽기. 존재하지 않는 값은 무시)
function readUrl() {
  state.status = 'active';
  state.category.clear();
  state.region.clear();
  state.sort = 'end';
  state.q = '';

  const q = new URLSearchParams(location.search);
  const s = q.get('status') as Status | null;
  if (s && STATUSES.includes(s)) state.status = s;
  const valid = (kind: 'category' | 'region') =>
    new Set(chips.filter((c) => c.dataset.filter === kind).map((c) => c.dataset.value!));
  for (const kind of ['category', 'region'] as const) {
    const ok = valid(kind);
    const values = q.getAll(kind).flatMap((v) => v.split(',')).filter((v) => ok.has(v));
    // 지역은 하나만 선택 가능: 주소에 여러 개가 있어도 첫 번째만 사용
    (kind === 'region' ? values.slice(0, 1) : values).forEach((v) => state[kind].add(v));
  }
  if (q.get('sort') === 'start') state.sort = 'start';
  state.q = (q.get('q') ?? '').slice(0, MAX_QUERY_LENGTH).trim();
}

// ---- state → URL (기본값은 생략해서 깔끔하게)
function buildQueryString(): string {
  const q = new URLSearchParams();
  if (state.status !== 'active') q.set('status', state.status);
  state.category.forEach((v) => q.append('category', v));
  state.region.forEach((v) => q.append('region', v));
  if (state.sort !== 'end') q.set('sort', state.sort);
  if (state.q) q.set('q', state.q);
  return q.toString();
}

function writeUrl(mode: HistoryMode) {
  if (mode === 'none') return;
  const qs = buildQueryString();
  const next = location.pathname + (qs ? `?${qs}` : '');
  if (mode === 'push') {
    // 주소가 그대로면(예: 이미 선택된 탭을 다시 클릭) 이력을 쌓지 않음
    if (next !== location.pathname + location.search) history.pushState(null, '', next);
  } else {
    history.replaceState(null, '', next);
  }
}

/** 분야·지역·검색어 필터 통과 여부. 분야는 선택된 것 중 하나라도 포함(OR), 분야×지역×검색은 AND */
function matchesFilters(el: HTMLElement, tokens: string[]): boolean {
  if (state.category.size) {
    const cats: string[] = JSON.parse(el.dataset.categories ?? '[]');
    if (!cats.some((c) => state.category.has(c))) return false;
  }
  if (state.region.size && !state.region.has(el.dataset.region ?? '')) return false;
  return matchesTokens(el.dataset.search ?? '', tokens);
}

/** 진행 중·예정은 빠른 날짜순, 종료 탭은 최근 것부터. 날짜 없는 항목은 맨 뒤 */
function compare(a: HTMLElement, b: HTMLElement): number {
  const key = state.sort === 'end' ? 'end' : 'start';
  const av = a.dataset[key] || '', bv = b.dataset[key] || '';
  if (av === bv) return 0;
  if (!av) return 1;
  if (!bv) return -1;
  const asc = av < bv ? -1 : 1;
  return state.status === 'ended' ? -asc : asc;
}

function render(mode: HistoryMode) {
  const tokens = parseQuery(state.q);
  const pass = cards.filter((c) => matchesFilters(c, tokens));
  const visible = pass.filter((c) => c.dataset.status === state.status).sort(compare);

  cards.forEach((c) => (c.hidden = true));
  visible.forEach((c) => { c.hidden = false; grid.appendChild(c); });

  tabs.forEach((t) => {
    const key = t.dataset.statusTab as Status;
    t.setAttribute('aria-pressed', String(key === state.status));
    t.querySelector('[data-count]')!.textContent = String(pass.filter((c) => c.dataset.status === key).length);
  });
  chips.forEach((c) => c.setAttribute('aria-pressed', String(state[c.dataset.filter as 'category' | 'region'].has(c.dataset.value!))));
  sortSelect.value = state.sort;
  // 사용자가 입력 중일 때는 덮어쓰지 않음 (공백 정리 등으로 커서가 튀는 것 방지)
  if (document.activeElement !== searchInput || mode === 'none') searchInput.value = state.q;

  emptyEl.hidden = visible.length > 0;
  countEl.textContent = `${visible.length}개의 팝업스토어`;
  writeUrl(mode);
}

// ---- 이벤트
tabs.forEach((t) => t.addEventListener('click', () => { state.status = t.dataset.statusTab as Status; render('push'); }));
chips.forEach((c) =>
  c.addEventListener('click', () => {
    const kind = c.dataset.filter as 'category' | 'region';
    const set = state[kind];
    const v = c.dataset.value!;
    if (kind === 'region') {
      // 지역은 하나만 선택: 다른 지역을 누르면 이전 선택이 해제되고, 같은 지역을 다시 누르면 선택 해제
      const wasSelected = set.has(v);
      set.clear();
      if (!wasSelected) set.add(v);
    } else {
      set.has(v) ? set.delete(v) : set.add(v);
    }
    render('push');
  }),
);
sortSelect.addEventListener('change', () => { state.sort = sortSelect.value as Sort; render('push'); });
document.getElementById('reset')!.addEventListener('click', () => {
  state.category.clear();
  state.region.clear();
  state.q = '';
  searchInput.value = '';
  render('push');
});

// 검색: 입력 후 잠깐 멈추면 적용. 한글 조합(IME) 중에는 기다렸다가 조합이 끝나면 적용
let searchTimer: number | undefined;
let composing = false;
function applySearch() {
  window.clearTimeout(searchTimer);
  const next = searchInput.value.trim().slice(0, MAX_QUERY_LENGTH);
  if (next === state.q) return;
  state.q = next;
  render('replace');
}
searchInput.addEventListener('compositionstart', () => { composing = true; });
searchInput.addEventListener('compositionend', () => { composing = false; applySearch(); });
searchInput.addEventListener('input', () => {
  if (composing) return;
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(applySearch, SEARCH_DEBOUNCE_MS);
});
// 입력 직후 다른 컨트롤을 누르거나(blur) 지우기(×) 버튼을 눌러도(search) 대기 없이 반영
searchInput.addEventListener('blur', () => { if (!composing) applySearch(); });
searchInput.addEventListener('search', () => { if (!composing) applySearch(); });
searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); applySearch(); } });

// 뒤로/앞으로 가기: URL에서 상태를 다시 읽어 복원 (이력은 건드리지 않음)
window.addEventListener('popstate', () => {
  window.clearTimeout(searchTimer);
  readUrl();
  render('none');
});

readUrl();
render('replace');
