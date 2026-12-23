/**
 * 목록 필터/정렬 (바닐라 JS). 카드는 빌드 시 전부 렌더링되어 있고,
 * 여기서는 hidden 토글 + 순서 변경 + URL 쿼리 동기화만 합니다.
 *   ?status=upcoming&category=뷰티&category=패션&region=성수&sort=start
 */
type Status = 'active' | 'upcoming' | 'ended';
type Sort = 'end' | 'start';

const STATUSES: Status[] = ['active', 'upcoming', 'ended'];
const grid = document.getElementById('grid') as HTMLElement;
const cards = [...grid.querySelectorAll<HTMLElement>('[data-card]')];
const chips = [...document.querySelectorAll<HTMLButtonElement>('[data-filter]')];
const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-status-tab]')];
const sortSelect = document.getElementById('sort') as HTMLSelectElement;
const emptyEl = document.getElementById('empty') as HTMLElement;
const countEl = document.getElementById('result-count') as HTMLElement;

const state = { status: 'active' as Status, category: new Set<string>(), region: new Set<string>(), sort: 'end' as Sort };

// ---- URL → state (존재하지 않는 값은 무시)
function readUrl() {
  const q = new URLSearchParams(location.search);
  const s = q.get('status') as Status | null;
  if (s && STATUSES.includes(s)) state.status = s;
  const valid = (kind: 'category' | 'region') =>
    new Set(chips.filter((c) => c.dataset.filter === kind).map((c) => c.dataset.value!));
  for (const kind of ['category', 'region'] as const) {
    const ok = valid(kind);
    q.getAll(kind).flatMap((v) => v.split(',')).filter((v) => ok.has(v)).forEach((v) => state[kind].add(v));
  }
  if (q.get('sort') === 'start') state.sort = 'start';
}

// ---- state → URL (기본값은 생략해서 깔끔하게)
function writeUrl() {
  const q = new URLSearchParams();
  if (state.status !== 'active') q.set('status', state.status);
  state.category.forEach((v) => q.append('category', v));
  state.region.forEach((v) => q.append('region', v));
  if (state.sort !== 'end') q.set('sort', state.sort);
  const qs = q.toString();
  history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : ''));
}

/** 분야·지역 필터(AND) 통과 여부. 분야는 선택된 것 중 하나라도 포함(OR), 분야×지역은 AND */
function matchesFilters(el: HTMLElement): boolean {
  if (state.category.size) {
    const cats: string[] = JSON.parse(el.dataset.categories ?? '[]');
    if (!cats.some((c) => state.category.has(c))) return false;
  }
  if (state.region.size && !state.region.has(el.dataset.region ?? '')) return false;
  return true;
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

function render() {
  const pass = cards.filter(matchesFilters);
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

  emptyEl.hidden = visible.length > 0;
  countEl.textContent = `${visible.length}개의 팝업스토어`;
  writeUrl();
}

// ---- 이벤트
tabs.forEach((t) => t.addEventListener('click', () => { state.status = t.dataset.statusTab as Status; render(); }));
chips.forEach((c) =>
  c.addEventListener('click', () => {
    const set = state[c.dataset.filter as 'category' | 'region'];
    const v = c.dataset.value!;
    set.has(v) ? set.delete(v) : set.add(v);
    render();
  }),
);
sortSelect.addEventListener('change', () => { state.sort = sortSelect.value as Sort; render(); });
document.getElementById('reset')!.addEventListener('click', () => { state.category.clear(); state.region.clear(); render(); });

readUrl();
render();
