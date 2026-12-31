/**
 * 지역 필터 옵션 규칙.
 *
 * 필터 칩은 PINNED_REGIONS 를 데이터가 없어도 항상(이 순서대로) 보여줍니다.
 * 지역을 더 고정하고 싶으면 아래 배열에 추가하세요. Notion "지역" Select의 옵션 이름과 정확히 같아야 필터됩니다.
 * 그 밖에 Notion 지역 속성에 정의된 옵션, 실제 팝업에 쓰인 지역은 자동으로 뒤에 붙습니다.
 */
export const PINNED_REGIONS = ['성수', '홍대', '여의도', '용산'];

/** 고정 지역 → Notion에 정의된 옵션 순서 → 데이터에 등장한 나머지(등장 순). 중복·빈 값은 제거 */
export function mergeRegionOptions(pinned: string[], schemaOrder: string[], present: string[]): string[] {
  const out: string[] = [];
  for (const v of [...pinned, ...schemaOrder, ...present]) {
    const name = v.trim();
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}
