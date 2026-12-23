/**
 * 데이터 접근은 전부 이 파일에서만 합니다.
 *  - NOTION_TOKEN / NOTION_DATABASE_ID 가 있으면 Notion API (빌드 시점에만 호출)
 *  - 없으면 src/data/mock.json 샘플 데이터
 * 페이지/컴포넌트는 getPopups(), getPopupBody(), getFilterOptions()만 사용하세요.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from '@notionhq/client';
import { NotionToMarkdown } from 'notion-to-md';
import mock from '../data/mock.json';
import { resolveSlugs } from './slug';
import { addDays, isExpired, parseRetentionDays, todayKST } from './status';
import type { FilterOptions, Popup } from './types';

/** Notion DB 속성 이름. DB에서 이름을 바꿨다면 여기만 수정하세요. */
const PROP = {
  name: '이름',
  category: '카테고리',
  region: '지역',
  brand: '브랜드',
  start: '시작일',
  end: '종료일',
  location: '장소',
  hours: '운영 시간',
  entry: '입장 방식',
  image: '대표 이미지',
  link: '링크',
  published: '공개',
  /** 선택 속성(Rich text). 없거나 비어 있으면 페이지 ID를 URL로 사용 */
  slug: '슬러그',
} as const;

const env = (key: string): string | undefined =>
  (import.meta.env[key] as string | undefined) || process.env[key] || undefined;

const TOKEN = env('NOTION_TOKEN');
const DATABASE_ID = env('NOTION_DATABASE_ID');
export const usingNotion = Boolean(TOKEN && DATABASE_ID);

const IMAGE_DIR = 'notion-images';
const notion = usingNotion ? new Client({ auth: TOKEN }) : null;

// ---------------------------------------------------------------- 이미지
/** Notion 이미지는 URL이 1시간 뒤 만료 → 빌드 때 public/ 으로 저장하고 로컬 경로를 반환 */
async function downloadImage(url: string): Promise<string | null> {
  try {
    const u = new URL(url);
    // 서명 쿼리(?X-Amz-...)를 뺀 경로로 해시 → 같은 이미지는 재다운로드 하지 않음
    const hash = createHash('sha1').update(u.origin + u.pathname).digest('hex').slice(0, 16);
    const ext = path.extname(u.pathname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.jpg';
    const fileName = `${hash}${ext}`;
    const dir = path.join(process.cwd(), 'public', IMAGE_DIR);
    const file = path.join(dir, fileName);
    if (!existsSync(file)) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await mkdir(dir, { recursive: true });
      await writeFile(file, Buffer.from(await res.arrayBuffer()));
    }
    return `/${IMAGE_DIR}/${fileName}`;
  } catch (e) {
    console.warn(`[notion] 이미지 다운로드 실패: ${(e as Error).message}`);
    return null;
  }
}

// ------------------------------------------------------------ 속성 파서
/* eslint-disable @typescript-eslint/no-explicit-any */
const plain = (rich: any[] | undefined): string => (rich ?? []).map((t) => t.plain_text).join('');

async function toPopup(page: any): Promise<Popup> {
  const p = page.properties;
  const file = p[PROP.image]?.files?.[0];
  const fileUrl: string | undefined = file?.file?.url ?? file?.external?.url;
  const id = String(page.id).replaceAll('-', '');
  return {
    id,
    // 기본은 페이지 ID. 선택 속성 '슬러그'가 유효하면 loadFromNotion에서 resolveSlugs로 교체(중복 검사 포함)
    slug: id,
    name: plain(p[PROP.name]?.title) || '(제목 없음)',
    categories: (p[PROP.category]?.multi_select ?? []).map((o: any) => o.name),
    region: p[PROP.region]?.select?.name ?? null,
    brand: plain(p[PROP.brand]?.rich_text),
    startDate: p[PROP.start]?.date?.start?.slice(0, 10) ?? null,
    endDate: (p[PROP.end]?.date?.start ?? p[PROP.start]?.date?.end)?.slice(0, 10) ?? null,
    location: plain(p[PROP.location]?.rich_text),
    hours: plain(p[PROP.hours]?.rich_text),
    entry: p[PROP.entry]?.select?.name ?? null,
    image: fileUrl ? await downloadImage(fileUrl) : null,
    link: p[PROP.link]?.url ?? null,
  };
}

// ------------------------------------------------------------- Notion 조회
/** 새 API(2025-09-03)는 database 아래의 data source를 조회. 이미 data source ID를 줘도 동작 */
async function resolveDataSourceId(client: Client, id: string): Promise<string> {
  try {
    const db: any = await client.databases.retrieve({ database_id: id });
    if (db.data_sources?.[0]?.id) return db.data_sources[0].id;
  } catch {
    /* data source ID로 간주 */
  }
  return id;
}

interface Loaded {
  popups: Popup[];
  /** Notion select 옵션 순서 (mock이면 비어 있음) */
  schemaOrder: FilterOptions;
}

async function loadFromNotion(): Promise<Loaded> {
  const client = notion!;
  const dsId = await resolveDataSourceId(client, DATABASE_ID!);

  // '공개' 체크된 항목만, 페이지네이션 끝까지
  const pages: any[] = [];
  let cursor: string | undefined;
  do {
    const res: any = await client.dataSources.query({
      data_source_id: dsId,
      filter: { property: PROP.published, checkbox: { equals: true } },
      start_cursor: cursor,
      page_size: 100,
    });
    pages.push(...res.results);
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);

  const popups = await Promise.all(pages.map(toPopup));
  const slugs = resolveSlugs(pages.map((pg, i) => ({ id: popups[i].id, slug: plain(pg.properties[PROP.slug]?.rich_text) })));
  popups.forEach((p, i) => (p.slug = slugs[i]));

  // 드롭다운 옵션 순서를 Notion에 정의된 그대로 사용하기 위해 스키마 조회
  const ds: any = await client.dataSources.retrieve({ data_source_id: dsId });
  const names = (key: string, kind: 'select' | 'multi_select'): string[] =>
    (ds.properties?.[key]?.[kind]?.options ?? []).map((o: any) => o.name);

  return {
    popups,
    schemaOrder: {
      categories: names(PROP.category, 'multi_select'),
      regions: names(PROP.region, 'select'),
    },
  };
}

function loadFromMock(): Loaded {
  const today = todayKST();
  const popups: Popup[] = (mock.popups as any[]).map((m, i) => ({
    id: `mock-${i}`,
    slug: m.slug,
    name: m.name,
    categories: m.categories ?? [],
    region: m.region ?? null,
    brand: m.brand ?? '',
    // startOffset/endOffset: 빌드 날짜 기준 상대 일수 (샘플이 항상 신선하도록)
    startDate: m.startDate ?? (m.startOffset != null ? addDays(today, m.startOffset) : null),
    endDate: m.endDate ?? (m.endOffset != null ? addDays(today, m.endOffset) : null),
    location: m.location ?? '',
    hours: m.hours ?? '',
    entry: m.entry ?? null,
    image: m.image ?? null,
    link: m.link ?? null,
  }));
  return { popups, schemaOrder: { categories: [], regions: [] } };
}

// 한 번의 빌드 안에서 여러 페이지가 호출해도 API는 한 번만 부르도록 캐시
let cache: Promise<Loaded> | null = null;
const load = () => (cache ??= (usingNotion ? loadFromNotion() : Promise.resolve(loadFromMock())).then(dropExpired));

/** 종료 후 ENDED_RETENTION_DAYS(기본 30일)가 지난 팝업은 목록·상세 모두에서 제외 (-1이면 무제한) */
function dropExpired(loaded: Loaded): Loaded {
  const days = parseRetentionDays(env('ENDED_RETENTION_DAYS'));
  const today = todayKST();
  return { ...loaded, popups: loaded.popups.filter((p) => !isExpired(p, today, days)) };
}

// ------------------------------------------------------------------ 공개 API
export async function getPopups(): Promise<Popup[]> {
  return (await load()).popups;
}

export async function getPopupBySlug(slug: string): Promise<Popup | undefined> {
  return (await getPopups()).find((p) => p.slug === slug);
}

/** 카테고리/지역 옵션 자동 추출: 실제 데이터에 등장하는 값만, Notion 정의 순서 → 나머지는 등장 순 */
export async function getFilterOptions(): Promise<FilterOptions> {
  const { popups, schemaOrder } = await load();
  const collect = (values: string[], order: string[]) => {
    const present = new Set(values);
    const ordered = order.filter((v) => present.has(v));
    for (const v of values) if (!ordered.includes(v)) ordered.push(v);
    return ordered;
  };
  return {
    categories: collect(popups.flatMap((p) => p.categories), schemaOrder.categories),
    regions: collect(popups.flatMap((p) => (p.region ? [p.region] : [])), schemaOrder.regions),
  };
}

const bodyCache = new Map<string, Promise<string>>();

/** 상세 본문(마크다운). Notion 페이지 블록 → notion-to-md, 본문 속 이미지도 로컬로 저장 */
export function getPopupBody(popup: Popup): Promise<string> {
  if (!bodyCache.has(popup.id)) {
    bodyCache.set(popup.id, (async () => {
      if (!usingNotion) {
        return ((mock.popups as any[]).find((m) => m.slug === popup.slug)?.body as string) ?? '';
      }
      const n2m = new NotionToMarkdown({ notionClient: notion! });
      const blocks = await n2m.pageToMarkdown(popup.id);
      let md = n2m.toMarkdownString(blocks).parent ?? '';
      // ![alt](https://...notion 임시 URL) → 로컬 경로로 치환
      const imgs = [...md.matchAll(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)];
      for (const [full, alt, url] of imgs) {
        const local = await downloadImage(url);
        md = md.replace(full, local ? `![${alt}](${local})` : '');
      }
      return md;
    })());
  }
  return bodyCache.get(popup.id)!;
}
