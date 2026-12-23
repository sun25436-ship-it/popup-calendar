/** 사이트 전체에서 쓰는 팝업스토어 데이터 형태 (Notion/mock 공통) */
export interface Popup {
  id: string;
  slug: string;
  name: string;
  categories: string[];
  region: string | null;
  brand: string;
  /** YYYY-MM-DD (없으면 null) */
  startDate: string | null;
  endDate: string | null;
  location: string;
  hours: string;
  entry: string | null;
  /** 사이트 기준 경로(예: /notion-images/abc.jpg). 없으면 null */
  image: string | null;
  /** 최적화된 이미지의 크기(레이아웃 시프트 방지용). 최적화하지 못한 이미지·샘플은 null/없음 */
  imageWidth?: number | null;
  imageHeight?: number | null;
  link: string | null;
}

export type PopupStatus = 'active' | 'upcoming' | 'ended';

export interface FilterOptions {
  categories: string[];
  regions: string[];
}
