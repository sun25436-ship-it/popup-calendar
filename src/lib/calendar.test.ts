import { describe, expect, it } from 'vitest';
import { buildMonthGrid, countUnscheduled, isOpenOn, parseMonth, popupsOn, shiftMonth } from './calendar';

describe('parseMonth', () => {
  it('정상 값', () => expect(parseMonth('2026-12')).toEqual({ year: 2026, month: 12 }));
  it('잘못된 값은 null', () => {
    for (const v of ['2026-13', '2026-00', '2026', 'abc', '', null, undefined]) expect(parseMonth(v)).toBeNull();
  });
});

describe('shiftMonth', () => {
  it('연도 경계를 넘는다', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 5, 0)).toEqual({ year: 2026, month: 5 });
  });
});

describe('buildMonthGrid', () => {
  it('2026-12: 12/1은 화요일 → 앞에 일·월 2칸, 5주', () => {
    const g = buildMonthGrid(2026, 12);
    expect(g).toHaveLength(35);
    expect(g[0]).toEqual({ date: '2026-11-29', inMonth: false });
    expect(g[2]).toEqual({ date: '2026-12-01', inMonth: true });
    expect(g[32]).toEqual({ date: '2026-12-31', inMonth: true });
    expect(g[34]).toEqual({ date: '2027-01-02', inMonth: false });
  });
  it('일요일에 시작하는 달은 앞 채움이 없다 (2026-02)', () => {
    const g = buildMonthGrid(2026, 2);
    expect(g[0]).toEqual({ date: '2026-02-01', inMonth: true });
    expect(g).toHaveLength(28);
  });
  it('6주가 필요한 달 (2026-05)', () => expect(buildMonthGrid(2026, 5)).toHaveLength(42));
  it('윤년 2월 (2028-02)', () => {
    const g = buildMonthGrid(2028, 2);
    expect(g.filter((c) => c.inMonth)).toHaveLength(29);
  });
});

describe('isOpenOn / popupsOn', () => {
  const p = { startDate: '2026-12-10', endDate: '2026-12-20' };
  it('시작일·종료일 당일 포함', () => {
    expect(isOpenOn(p, '2026-12-10')).toBe(true);
    expect(isOpenOn(p, '2026-12-20')).toBe(true);
    expect(isOpenOn(p, '2026-12-09')).toBe(false);
    expect(isOpenOn(p, '2026-12-21')).toBe(false);
  });
  it('종료일이 없으면 시작일 이후 계속', () => {
    expect(isOpenOn({ startDate: '2026-12-10', endDate: null }, '2027-06-01')).toBe(true);
    expect(isOpenOn({ startDate: '2026-12-10', endDate: null }, '2026-12-09')).toBe(false);
  });
  it('시작일이 없으면 종료일까지', () => {
    expect(isOpenOn({ startDate: null, endDate: '2026-12-10' }, '2020-01-01')).toBe(true);
    expect(isOpenOn({ startDate: null, endDate: '2026-12-10' }, '2026-12-11')).toBe(false);
  });
  it('날짜가 없으면 표시하지 않는다', () => {
    expect(isOpenOn({ startDate: null, endDate: null }, '2026-12-10')).toBe(false);
    expect(countUnscheduled([p, { startDate: null, endDate: null }])).toBe(1);
  });
  it('popupsOn은 해당 날짜의 팝업만 돌려준다', () => {
    const list = [p, { startDate: '2026-12-25', endDate: '2026-12-30' }];
    expect(popupsOn(list, '2026-12-15')).toEqual([p]);
    expect(popupsOn(list, '2026-12-22')).toEqual([]);
  });
});
