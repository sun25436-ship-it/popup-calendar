import { describe, expect, it } from 'vitest';
import { PINNED_REGIONS, mergeRegionOptions } from './regions';

describe('mergeRegionOptions', () => {
  it('데이터가 없어도 고정 지역이 순서대로 나온다', () => {
    expect(mergeRegionOptions(PINNED_REGIONS, [], [])).toEqual(['성수', '홍대', '여의도', '용산']);
  });
  it('Notion 옵션과 데이터의 다른 지역은 뒤에 붙고 중복은 제거된다', () => {
    expect(mergeRegionOptions(['성수', '홍대'], ['홍대', '잠실'], ['부산', '성수', '잠실'])).toEqual(['성수', '홍대', '잠실', '부산']);
  });
  it('빈 값·공백은 무시하고 앞뒤 공백은 정리한다', () => {
    expect(mergeRegionOptions(['성수'], [' 용산 ', ''], ['  '])).toEqual(['성수', '용산']);
  });
});
