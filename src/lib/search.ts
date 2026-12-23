/** 이름/브랜드 텍스트 검색. 브라우저 스크립트와 단위 테스트에서 함께 씁니다 (DOM 의존 없음). */

export const MAX_QUERY_LENGTH = 100;

/** 비교용 정규화: 한글 조합형(NFC), 소문자, 연속 공백 1칸, 앞뒤 공백 제거 */
export function normalizeText(s: string | null | undefined): string {
  return (s ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** 검색어를 단어 목록으로. 비어 있으면 [] */
export function parseQuery(raw: string | null | undefined): string[] {
  const q = normalizeText((raw ?? '').slice(0, MAX_QUERY_LENGTH));
  return q ? q.split(' ') : [];
}

/** 정규화된 haystack에 모든 단어가 포함되면 true (단어 AND, 빈 검색어는 항상 true) */
export function matchesTokens(haystack: string, tokens: string[]): boolean {
  return tokens.every((t) => haystack.includes(t));
}
