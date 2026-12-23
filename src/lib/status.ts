import type { Popup, PopupStatus } from './types';

const DAY = 86_400_000;

/** 빌드 시점의 오늘 날짜(YYYY-MM-DD, 한국 시간 기준) */
export function todayKST(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
}

/** 두 YYYY-MM-DD 사이의 일수 차이 (b - a) */
export function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / DAY);
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);
}

/** 오늘 날짜 기준 진행 상태. 시작일이 없으면 이미 시작, 종료일이 없으면 계속 진행으로 간주 */
export function getStatus(p: Pick<Popup, 'startDate' | 'endDate'>, today: string): PopupStatus {
  if (p.startDate && p.startDate > today) return 'upcoming';
  if (p.endDate && p.endDate < today) return 'ended';
  return 'active';
}

/** 진행 중이면서 7일 이내 종료 → "이번 주 종료" 배지. 오늘 종료면 0 */
export function daysUntilEnd(p: Pick<Popup, 'endDate'>, today: string): number | null {
  return p.endDate ? diffDays(today, p.endDate) : null;
}

export function isEndingThisWeek(p: Popup, today: string): boolean {
  if (getStatus(p, today) !== 'active') return false;
  const left = daysUntilEnd(p, today);
  return left !== null && left <= 7;
}

/** 종료 후 노출 기간(일) 기본값. 이후에는 목록·상세에서 제외 */
export const DEFAULT_ENDED_RETENTION_DAYS = 30;

/** ENDED_RETENTION_DAYS 환경변수 값 파싱. 비었거나 잘못된 값이면 기본값, 음수(-1)면 무제한(null) */
export function parseRetentionDays(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return DEFAULT_ENDED_RETENTION_DAYS;
  const n = Number(raw);
  if (!Number.isInteger(n)) return DEFAULT_ENDED_RETENTION_DAYS;
  return n < 0 ? null : n;
}

/** 종료일 + retentionDays 가 지나 사이트에서 내려가야 하는지. retentionDays가 null이면 항상 노출 */
export function isExpired(p: Pick<Popup, 'endDate'>, today: string, retentionDays: number | null): boolean {
  if (retentionDays === null || !p.endDate) return false;
  return diffDays(p.endDate, today) > retentionDays;
}

/** "2026.12.01 ~ 2026.12.20" 형식 */
export function formatPeriod(p: Pick<Popup, 'startDate' | 'endDate'>): string {
  const f = (d: string | null) => (d ? d.replaceAll('-', '.') : '');
  if (!p.startDate && !p.endDate) return '기간 미정';
  if (!p.endDate) return `${f(p.startDate)} ~`;
  if (!p.startDate || p.startDate === p.endDate) return f(p.endDate);
  return `${f(p.startDate)} ~ ${f(p.endDate)}`;
}
