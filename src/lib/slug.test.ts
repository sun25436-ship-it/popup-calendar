import { describe, expect, it } from 'vitest';
import { normalizeSlug, resolveSlugs } from './slug';

describe('normalizeSlug', () => {
  it('영문 소문자·숫자·하이픈 허용', () => {
    expect(normalizeSlug('glowlab-seongsu')).toBe('glowlab-seongsu');
    expect(normalizeSlug('popup2026')).toBe('popup2026');
  });
  it('대문자·공백은 정리', () => {
    expect(normalizeSlug('  Glow Lab  ')).toBe('glow-lab');
  });
  it('비었거나 null이면 null', () => {
    expect(normalizeSlug('')).toBeNull();
    expect(normalizeSlug('   ')).toBeNull();
    expect(normalizeSlug(null)).toBeNull();
    expect(normalizeSlug(undefined)).toBeNull();
  });
  it('한글·특수문자·경로 문자는 거부', () => {
    expect(normalizeSlug('글로우랩')).toBeNull();
    expect(normalizeSlug('a/b')).toBeNull();
    expect(normalizeSlug('a#1?')).toBeNull();
    expect(normalizeSlug('a_b')).toBeNull();
    expect(normalizeSlug('..')).toBeNull();
  });
  it('하이픈이 처음·끝·연속이면 거부', () => {
    expect(normalizeSlug('-a')).toBeNull();
    expect(normalizeSlug('a-')).toBeNull();
    expect(normalizeSlug('a--b')).toBeNull();
  });
  it('너무 길면 거부', () => {
    expect(normalizeSlug('a'.repeat(81))).toBeNull();
    expect(normalizeSlug('a'.repeat(80))).toBe('a'.repeat(80));
  });
});

describe('resolveSlugs', () => {
  it('유효한 슬러그는 사용, 없으면 id', () => {
    expect(resolveSlugs([{ id: 'id1', slug: 'one' }, { id: 'id2', slug: '' }, { id: 'id3' }])).toEqual(['one', 'id2', 'id3']);
  });
  it('중복이면 먼저 나온 항목만 사용하고 나머지는 id', () => {
    expect(resolveSlugs([{ id: 'id1', slug: 'dup' }, { id: 'id2', slug: 'DUP' }])).toEqual(['dup', 'id2']);
  });
  it('다른 항목의 id와 겹치면 id 사용', () => {
    expect(resolveSlugs([{ id: 'abc', slug: 'xyz' }, { id: 'xyz', slug: 'abc' }])).toEqual(['abc', 'xyz']);
  });
  it('무효한 슬러그는 id로 대체', () => {
    expect(resolveSlugs([{ id: 'id1', slug: '한글' }])).toEqual(['id1']);
  });
});
