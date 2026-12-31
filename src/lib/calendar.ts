/** 캘린더 계산 (순수 함수). 날짜는 모두 YYYY-MM-DD 문자열 */

export interface CalendarPopup {
  slug: string;
  name: string;
  brand: string;
  startDate: string | null;
  endDate: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function toDateString(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** "2026-12" → {year, month}. 형식이 잘못되면 null */
export function parseMonth(raw: string | null | undefined): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(raw ?? '');
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function formatMonth(year: number, month: number): string {
  return `${year}-${pad(month)}`;
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/**
 * 해당 월을 일요일 시작 주 단위로 채운 날짜 목록(항상 7의 배수).
 * inMonth=false 는 앞뒤로 채운 이전/다음 달 날짜.
 */
export function buildMonthGrid(year: number, month: number): { date: string; inMonth: boolean }[] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const lead = first.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const total = Math.ceil((lead + daysInMonth) / 7) * 7;
  const cells: { date: string; inMonth: boolean }[] = [];
  for (let i = 0; i < total; i++) {
    const d = new Date(Date.UTC(year, month - 1, 1 - lead + i));
    cells.push({
      date: toDateString(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()),
      inMonth: d.getUTCMonth() === month - 1,
    });
  }
  return cells;
}

/**
 * 그 날짜에 열려 있는 팝업인지. 시작일이 없으면 종료일까지, 종료일이 없으면 시작일 이후 계속 진행으로 본다
 * (목록의 상태 규칙과 동일). 날짜가 둘 다 없으면 캘린더에 올릴 수 없으므로 false.
 */
export function isOpenOn(p: Pick<CalendarPopup, 'startDate' | 'endDate'>, date: string): boolean {
  if (!p.startDate && !p.endDate) return false;
  if (p.startDate && p.startDate > date) return false;
  if (p.endDate && p.endDate < date) return false;
  return true;
}

export function popupsOn<T extends Pick<CalendarPopup, 'startDate' | 'endDate'>>(popups: T[], date: string): T[] {
  return popups.filter((p) => isOpenOn(p, date));
}

/** 날짜가 전혀 없어 캘린더에 표시할 수 없는 팝업 수 */
export function countUnscheduled(popups: Pick<CalendarPopup, 'startDate' | 'endDate'>[]): number {
  return popups.filter((p) => !p.startDate && !p.endDate).length;
}
