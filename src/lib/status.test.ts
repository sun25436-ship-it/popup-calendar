import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addDays,
  daysUntilEnd,
  diffDays,
  formatPeriod,
  getStatus,
  isEndingThisWeek,
  isExpired,
  parseRetentionDays,
  todayKST,
} from './status';
import type { Popup } from './types';

const TODAY = '2026-12-20';

const range = (startDate: string | null, endDate: string | null) => ({ startDate, endDate });
const popup = (startDate: string | null, endDate: string | null) =>
  range(startDate, endDate) as Popup;

describe('getStatus', () => {
  it('시작일이 내일이면 오픈 예정', () => {
    expect(getStatus(range('2026-12-21', '2026-12-30'), TODAY)).toBe('upcoming');
  });
  it('시작일이 오늘이면 진행 중', () => {
    expect(getStatus(range(TODAY, '2026-12-30'), TODAY)).toBe('active');
  });
  it('종료일이 오늘이면 아직 진행 중', () => {
    expect(getStatus(range('2026-12-01', TODAY), TODAY)).toBe('active');
  });
  it('종료일이 어제면 종료', () => {
    expect(getStatus(range('2026-12-01', '2026-12-19'), TODAY)).toBe('ended');
  });
  it('시작일·종료일이 오늘인 하루짜리는 진행 중', () => {
    expect(getStatus(range(TODAY, TODAY), TODAY)).toBe('active');
  });
  it('시작일 없음 = 이미 시작', () => {
    expect(getStatus(range(null, '2026-12-30'), TODAY)).toBe('active');
  });
  it('종료일 없음 = 계속 진행', () => {
    expect(getStatus(range('2026-12-01', null), TODAY)).toBe('active');
  });
  it('시작일·종료일 모두 없으면 진행 중', () => {
    expect(getStatus(range(null, null), TODAY)).toBe('active');
  });
  it('종료일이 없고 시작일이 미래면 오픈 예정', () => {
    expect(getStatus(range('2027-01-01', null), TODAY)).toBe('upcoming');
  });
  it('시작일이 없고 종료일이 과거면 종료', () => {
    expect(getStatus(range(null, '2026-12-01'), TODAY)).toBe('ended');
  });
});

describe('daysUntilEnd', () => {
  it('오늘 종료는 0', () => {
    expect(daysUntilEnd({ endDate: TODAY }, TODAY)).toBe(0);
  });
  it('7일 뒤 종료는 7', () => {
    expect(daysUntilEnd({ endDate: '2026-12-27' }, TODAY)).toBe(7);
  });
  it('이미 지난 종료일은 음수', () => {
    expect(daysUntilEnd({ endDate: '2026-12-19' }, TODAY)).toBe(-1);
  });
  it('종료일이 없으면 null', () => {
    expect(daysUntilEnd({ endDate: null }, TODAY)).toBeNull();
  });
});

describe('isEndingThisWeek', () => {
  it('오늘 종료는 배지 대상', () => {
    expect(isEndingThisWeek(popup('2026-12-01', TODAY), TODAY)).toBe(true);
  });
  it('종료까지 7일은 배지 대상', () => {
    expect(isEndingThisWeek(popup('2026-12-01', '2026-12-27'), TODAY)).toBe(true);
  });
  it('종료까지 8일은 배지 제외', () => {
    expect(isEndingThisWeek(popup('2026-12-01', '2026-12-28'), TODAY)).toBe(false);
  });
  it('이미 종료된 팝업은 배지 제외 (종료 다음날)', () => {
    expect(isEndingThisWeek(popup('2026-12-01', '2026-12-19'), TODAY)).toBe(false);
  });
  it('오픈 예정은 종료가 가까워도 배지 제외', () => {
    expect(isEndingThisWeek(popup('2026-12-22', '2026-12-24'), TODAY)).toBe(false);
  });
  it('종료일이 없으면 배지 제외', () => {
    expect(isEndingThisWeek(popup('2026-12-01', null), TODAY)).toBe(false);
  });
  it('시작일이 없어도 종료가 임박하면 배지 대상', () => {
    expect(isEndingThisWeek(popup(null, '2026-12-23'), TODAY)).toBe(true);
  });
});

describe('formatPeriod', () => {
  it('시작~종료', () => {
    expect(formatPeriod(range('2026-12-01', '2026-12-20'))).toBe('2026.12.01 ~ 2026.12.20');
  });
  it('시작일=종료일이면 하루만 표시', () => {
    expect(formatPeriod(range('2026-12-20', '2026-12-20'))).toBe('2026.12.20');
  });
  it('종료일 없음', () => {
    expect(formatPeriod(range('2026-12-01', null))).toBe('2026.12.01 ~');
  });
  it('시작일 없음은 종료일만 표시', () => {
    expect(formatPeriod(range(null, '2026-12-20'))).toBe('2026.12.20');
  });
  it('둘 다 없으면 기간 미정', () => {
    expect(formatPeriod(range(null, null))).toBe('기간 미정');
  });
});

describe('날짜 유틸', () => {
  it('diffDays는 b - a', () => {
    expect(diffDays('2026-12-20', '2026-12-27')).toBe(7);
    expect(diffDays('2026-12-27', '2026-12-20')).toBe(-7);
    expect(diffDays(TODAY, TODAY)).toBe(0);
  });
  it('월·연 경계를 넘어 계산', () => {
    expect(diffDays('2026-12-31', '2027-01-01')).toBe(1);
    expect(diffDays('2028-02-28', '2028-03-01')).toBe(2); // 윤년
  });
  it('addDays', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-12-20', -20)).toBe('2026-11-30');
  });
});

describe('todayKST', () => {
  afterEach(() => vi.useRealTimers());

  it('UTC 15:00 이후는 한국 시간 기준 다음 날', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T15:30:00Z'));
    expect(todayKST()).toBe('2026-12-21');
  });
  it('UTC 14:59는 한국 시간 기준 같은 날', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T14:59:00Z'));
    expect(todayKST()).toBe('2026-12-20');
  });
});

describe("parseRetentionDays", () => {
  it("미설정·빈 값·잘못된 값은 기본 30일", () => {
    expect(parseRetentionDays(undefined)).toBe(30);
    expect(parseRetentionDays("")).toBe(30);
    expect(parseRetentionDays("abc")).toBe(30);
    expect(parseRetentionDays("1.5")).toBe(30);
  });
  it("0 이상 정수는 그대로", () => {
    expect(parseRetentionDays("0")).toBe(0);
    expect(parseRetentionDays("7")).toBe(7);
  });
  it("음수는 무제한(null)", () => {
    expect(parseRetentionDays("-1")).toBeNull();
  });
});

describe("isExpired", () => {
  it("종료일 + 노출 기간까지는 노출 (경계 포함)", () => {
    expect(isExpired({ endDate: "2026-11-20" }, TODAY, 30)).toBe(false); // 정확히 30일 뒤
  });
  it("노출 기간을 하루 넘기면 제외", () => {
    expect(isExpired({ endDate: "2026-11-19" }, TODAY, 30)).toBe(true); // 31일 뒤
  });
  it("진행 중·종료일 없음은 제외하지 않음", () => {
    expect(isExpired({ endDate: "2026-12-25" }, TODAY, 0)).toBe(false);
    expect(isExpired({ endDate: null }, TODAY, 0)).toBe(false);
  });
  it("retention 0이면 종료 다음 날부터 제외, 당일은 노출", () => {
    expect(isExpired({ endDate: TODAY }, TODAY, 0)).toBe(false);
    expect(isExpired({ endDate: "2026-12-19" }, TODAY, 0)).toBe(true);
  });
  it("무제한(null)이면 오래 지나도 노출", () => {
    expect(isExpired({ endDate: "2020-01-01" }, TODAY, null)).toBe(false);
  });
});
