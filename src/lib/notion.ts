/**
 * 데이터 접근은 전부 이 파일에서만 합니다.
 *  - NOTION_TOKEN / NOTION_DATABASE_ID 가 있으면 Notion API (빌드 시점에만 호출)
 *  - 없으면 src/data/mock.json 샘플 데이터
 * 페이지/컴포넌트는 getPopups(), getPopupBody(), getFilterOptions()만 사용하세요.
 *
 * 안정성:
 *  - 목록·본문·이미지를 로딩 단계에서 한 번에 가져옵니다(실패하면 페이지 렌더 전에 바로 빌드 실패).
 *  - 본문 조회·이미지 다운로드는 동시 실행 개수를 제한하고, 일시적 오류는 재시도합니다.
 *  - Notion 오류는 원인·조치 방법이 담긴 한국어 메시지로 빌드를 실패시킵니다.
 *    (Vercel/Netlify는 실패한 빌드가 기존 배포를 교체하지 않으므로 마지막 성공본이 유지됩니다)
 *  - NOTION_FALLBACK=snapshot 이면 실패 시 마지막 성공 스냅샷(.cache/)으로 빌드하고 경고를 크게 남깁니다.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from '@notionhq/client';
import { NotionToMarkdown } from 'notion-to-md';
import sharp from 'sharp';
import mock from '../data/mock.json';
import { createLimiter, HttpError, isTransient, withRetry } from './concurrency';
import { toBuildError } from './errors';
import { isOptimizable, optimizeImage, thumbPath } from './image';
import { mergeRegionOptions, PINNED_REGIONS } from './regions';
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
// SDK 내장 재시도: 429는 Retry-After를 따르고 5xx는 지수 백오프
const notion = usingNotion ? new Client({ auth: TOKEN, retry: { maxRetries: 5 } }) : null;

// Notion API는 평균 초당 3회 정도가 안전선. 이미지 서버는 더 여유 있지만 같이 제한
const imageLimit = createLimiter(4);
const bodyLimit = createLimiter(3);

// ---------------------------------------------------------------- 이미지
export interface LocalImage {
  /** 사이트 기준 경로 (/notion-images/xxx.webp) */
  src: string;
  /** 최적화한 이미지만 값이 있음 (없으면 원본 그대로 저장한 것) */
  width: number | null;
  height: number | null;
}

/** 임시 파일에 쓴 뒤 이름 변경 → 중간에 끊겨도 깨진 이미지가 캐시로 남지 않음 */
async function writeAtomic(file: string, data: Buffer) {
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, file);
}

/**
 * Notion 이미지는 URL이 1시간 뒤 만료 → 빌드 때 public/ 으로 저장하고 로컬 경로를 반환.
 * 래스터 이미지는 리사이즈·WebP로 최적화(원본 + 카드용 썸네일)하고, 최적화할 수 없으면 원본을 그대로 저장한다.
 */
async function downloadImage(url: string): Promise<LocalImage | null> {
  try {
    const u = new URL(url);
    // 서명 쿼리(?X-Amz-...)를 뺀 경로로 해시 → 같은 이미지는 재다운로드 하지 않음
    const hash = createHash('sha1').update(u.origin + u.pathname).digest('hex').slice(0, 16);
    const ext = path.extname(u.pathname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.jpg';
    const dir = path.join(process.cwd(), 'public', IMAGE_DIR);
    const optimizedName = `${hash}.webp`;
    const optimizedFile = path.join(dir, optimizedName);
    const thumbFile = path.join(dir, thumbPath(`/${optimizedName}`).slice(1));
    const rawName = `${hash}${ext}`;
    const rawFile = path.join(dir, rawName);

    // 캐시 확인: 최적화본(원본+썸네일)이 있으면 크기만 읽고, 원본 저장본이 있으면 그대로 사용
    if (existsSync(optimizedFile) && existsSync(thumbFile)) {
      const { width, height } = await sharp(optimizedFile).metadata();
      return { src: `/${IMAGE_DIR}/${optimizedName}`, width: width ?? null, height: height ?? null };
    }
    if (!isOptimizable(ext) && existsSync(rawFile)) return { src: `/${IMAGE_DIR}/${rawName}`, width: null, height: null };

    return await imageLimit(() =>
      withRetry(
        async () => {
          const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
          if (!res.ok) throw new HttpError(res.status);
          const data = Buffer.from(await res.arrayBuffer());
          await mkdir(dir, { recursive: true });
          if (isOptimizable(ext)) {
            try {
              const o = await optimizeImage(data);
              await writeAtomic(thumbFile, o.thumb);
              await writeAtomic(optimizedFile, o.full); // 마지막에 써서, 이 파일이 있으면 썸네일도 있음
              return { src: `/${IMAGE_DIR}/${optimizedName}`, width: o.width, height: o.height };
            } catch (e) {
              // 변환 실패(손상·미지원 형식)는 재시도해도 같으므로 원본을 그대로 저장
              console.warn(`[notion] 이미지 최적화 실패(원본 그대로 사용): ${(e as Error).message}`);
            }
          }
          await writeAtomic(rawFile, data);
          return { src: `/${IMAGE_DIR}/${rawName}`, width: null, height: null };
        },
        {
          shouldRetry: isTransient,
          onRetry: (e, n, ms) => console.warn(`[notion] 이미지 다운로드 재시도 ${n}회 (${ms}ms 후): ${(e as Error).message}`),
        },
      ),
    );
  } catch (e) {
    console.warn(`[notion] 이미지 다운로드 실패(이미지 없이 계속): ${(e as Error).message}`);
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
  const image = fileUrl ? await downloadImage(fileUrl) : null;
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
    image: image?.src ?? null,
    imageWidth: image?.width ?? null,
    imageHeight: image?.height ?? null,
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
  /** 상세 본문 마크다운 (popup.id → markdown) */
  bodies: Record<string, string>;
}

const escapeAttr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 상세 본문(마크다운). Notion 페이지 블록 → notion-to-md, 본문 속 이미지도 로컬로 저장 */
async function fetchBody(pageId: string): Promise<string> {
  const n2m = new NotionToMarkdown({ notionClient: notion! });
  const blocks = await n2m.pageToMarkdown(pageId);
  let md = n2m.toMarkdownString(blocks).parent ?? '';
  // ![alt](https://...notion 임시 URL) → 로컬 경로로 치환
  const imgs = [...md.matchAll(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)];
  for (const [full, alt, url] of imgs) {
    const local = await downloadImage(url);
    // 크기를 아는 이미지는 width/height가 있는 <img>로 (본문 로딩 중 레이아웃 시프트 방지). sanitize가 허용하는 속성만 사용
    const html = local?.width && local.height
      ? `<img src="${local.src}" alt="${escapeAttr(alt)}" width="${local.width}" height="${local.height}">`
      : local ? `![${alt}](${local.src})` : '';
    md = md.replace(full, () => html);
  }
  return md;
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

  // 본문도 여기서 미리 가져옴: 문제가 있으면 페이지 렌더 전에 한 번에 실패하고, 스냅샷에도 포함할 수 있음
  const bodies: Record<string, string> = {};
  await Promise.all(popups.map((p) => bodyLimit(async () => { bodies[p.id] = await fetchBody(p.id); })));

  return {
    popups,
    schemaOrder: {
      categories: names(PROP.category, 'multi_select'),
      regions: names(PROP.region, 'select'),
    },
    bodies,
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
  const bodies = Object.fromEntries(popups.map((p, i) => [p.id, ((mock.popups as any[])[i].body as string) ?? '']));
  return { popups, schemaOrder: { categories: [], regions: [] }, bodies };
}

// 한 번의 빌드 안에서 여러 페이지가 호출해도 API는 한 번만 부르도록 캐시
let cache: Promise<Loaded> | null = null;
const load = () => (cache ??= (usingNotion ? loadNotionOrFallback() : Promise.resolve(loadFromMock())).then(dropExpired));

// ---------------------------------------------------------- 실패 처리 / 스냅샷
const SNAPSHOT_FILE = path.join(process.cwd(), '.cache', 'notion-snapshot.json');
const SNAPSHOT_MAX_AGE_DAYS = 7;

async function saveSnapshot(loaded: Loaded) {
  try {
    await mkdir(path.dirname(SNAPSHOT_FILE), { recursive: true });
    const tmp = `${SNAPSHOT_FILE}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify({ savedAt: new Date().toISOString(), loaded }));
    await rename(tmp, SNAPSHOT_FILE);
  } catch (e) {
    console.warn(`[notion] 스냅샷 저장 실패(빌드는 계속): ${(e as Error).message}`);
  }
}

async function loadSnapshot(): Promise<{ savedAt: Date; loaded: Loaded } | null> {
  try {
    const raw = JSON.parse(await readFile(SNAPSHOT_FILE, 'utf8'));
    const savedAt = new Date(raw.savedAt);
    const ageDays = (Date.now() - savedAt.getTime()) / 86_400_000;
    if (!raw.loaded?.popups || Number.isNaN(ageDays) || ageDays > SNAPSHOT_MAX_AGE_DAYS) return null;
    const loaded: Loaded = raw.loaded;
    // 이미지 파일이 사라진 항목은 플레이스홀더로
    loaded.popups = loaded.popups.map((p) =>
      p.image && !existsSync(path.join(process.cwd(), 'public', p.image)) ? { ...p, image: null } : p,
    );
    return { savedAt, loaded };
  } catch {
    return null;
  }
}

/** 빌드 로그에서 눈에 띄도록 크게 경고 (GitHub Actions면 주석으로도 표시) */
function alertFallback(message: string, detail: string) {
  const bar = '='.repeat(72);
  console.error(`\n${bar}\n⚠️  [notion] ${message}\n${detail}\n${bar}\n`);
  if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Notion 데이터 폴백::${message}`);
}

async function loadNotionOrFallback(): Promise<Loaded> {
  try {
    const loaded = await loadFromNotion();
    await saveSnapshot(loaded);
    return loaded;
  } catch (e) {
    const failure = toBuildError(e);
    if (env('NOTION_FALLBACK') === 'snapshot') {
      const snap = await loadSnapshot();
      if (snap) {
        alertFallback(
          `Notion를 불러오지 못해 ${snap.savedAt.toISOString()} 의 마지막 성공 데이터로 빌드합니다. 사이트 내용이 최신이 아닐 수 있습니다.`,
          failure.message,
        );
        return snap.loaded;
      }
      console.error(`[notion] NOTION_FALLBACK=snapshot 이지만 사용할 수 있는 스냅샷이 없습니다(없거나 ${SNAPSHOT_MAX_AGE_DAYS}일 초과).`);
    }
    throw failure;
  }
}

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
    // 지역은 데이터가 없어도 고정 지역(성수·홍대·여의도·용산)을 항상 보여줌 (src/lib/regions.ts)
    regions: mergeRegionOptions(PINNED_REGIONS, schemaOrder.regions, popups.flatMap((p) => (p.region ? [p.region] : []))),
  };
}

/** 상세 본문(마크다운). 로딩 단계에서 이미 가져온 값을 반환 */
export async function getPopupBody(popup: Popup): Promise<string> {
  return (await load()).bodies[popup.id] ?? '';
}
