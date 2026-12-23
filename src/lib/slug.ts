/**
 * 선택 속성 "슬러그"로 읽기 쉬운 URL(/popup/<slug>)을 만듭니다.
 * 영문 소문자·숫자·하이픈만 허용하고, 비었거나 규칙에 맞지 않거나 중복이면 페이지 ID로 되돌립니다.
 * (한글·공백·# ? 같은 문자는 URL에서 깨지기 쉬워 허용하지 않습니다.)
 */

/** 입력을 슬러그 규칙으로 정리. 쓸 수 없으면 null */
export function normalizeSlug(raw: string | null | undefined): string | null {
  const s = (raw ?? '').trim().toLowerCase().replace(/\s+/g, '-');
  if (!s || s.length > 80) return null;
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) ? s : null;
}

/** 각 항목의 최종 slug 결정. 먼저 나온 항목이 우선이고, 중복·무효는 id 사용 */
export function resolveSlugs(items: { id: string; slug?: string | null }[]): string[] {
  const used = new Set(items.map((i) => i.id)); // 다른 항목의 ID와 겹치는 것도 방지
  const taken = new Set<string>();
  return items.map((i) => {
    const s = normalizeSlug(i.slug);
    if (s && s !== i.id && !used.has(s) && !taken.has(s)) {
      taken.add(s);
      return s;
    }
    return i.id;
  });
}
