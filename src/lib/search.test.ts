import { describe, expect, it } from 'vitest';
import { matchesTokens, MAX_QUERY_LENGTH, normalizeText, parseQuery } from './search';

describe('normalizeText', () => {
  it('소문자·공백 정리', () => {
    expect(normalizeText('  GlowLab   Seongsu ')).toBe('glowlab seongsu');
  });
  it('null/undefined는 빈 문자열', () => {
    expect(normalizeText(null)).toBe('');
    expect(normalizeText(undefined)).toBe('');
  });
  it('한글 자모 분리형(NFD)도 조합형(NFC)과 같게 취급', () => {
    expect(normalizeText('글로우랩'.normalize('NFD'))).toBe(normalizeText('글로우랩'));
  });
});

describe('parseQuery', () => {
  it('공백으로 단어 분리', () => {
    expect(parseQuery('글로우랩  성수')).toEqual(['글로우랩', '성수']);
  });
  it('빈 값·공백만 있으면 []', () => {
    expect(parseQuery('')).toEqual([]);
    expect(parseQuery('   ')).toEqual([]);
    expect(parseQuery(null)).toEqual([]);
  });
  it(`${MAX_QUERY_LENGTH}자를 넘으면 잘라냄`, () => {
    expect(parseQuery('a'.repeat(500))[0]).toHaveLength(MAX_QUERY_LENGTH);
  });
});

describe('matchesTokens', () => {
  const hay = normalizeText('글로우랩 스킨 큐레이션 GLOWLAB');
  it('빈 검색어는 모두 통과', () => {
    expect(matchesTokens(hay, [])).toBe(true);
  });
  it('이름·브랜드 부분 일치, 대소문자 무시', () => {
    expect(matchesTokens(hay, parseQuery('glow'))).toBe(true);
    expect(matchesTokens(hay, parseQuery('스킨'))).toBe(true);
  });
  it('여러 단어는 모두 포함해야 함 (순서 무관)', () => {
    expect(matchesTokens(hay, parseQuery('큐레이션 글로우'))).toBe(true);
    expect(matchesTokens(hay, parseQuery('글로우 없는단어'))).toBe(false);
  });
  it('정규식 특수문자도 문자 그대로 비교', () => {
    expect(matchesTokens(normalizeText('a.b (test)'), parseQuery('(test)'))).toBe(true);
    expect(matchesTokens(normalizeText('axb'), parseQuery('a.b'))).toBe(false);
  });
});
