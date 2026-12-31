# 🎈 팝업스토어 일정 사이트 스타터킷

Notion을 CMS로 쓰는 정적 사이트입니다. (Astro + TypeScript + Tailwind CSS v4 + `@notionhq/client`)
Notion DB에 행을 추가하고 **공개**를 체크하면, 다음 빌드 때 사이트에 반영됩니다.

- 환경변수가 없으면 `src/data/mock.json` 샘플(13개)로 동작 → 바로 `npm run dev`
- 필터(상태·분야·지역·정렬)는 바닐라 JS, 선택 상태는 URL 쿼리에 반영 (`?category=뷰티&region=성수`)
- 분야 옵션은 Notion 데이터에서 자동 추출. 지역은 성수·홍대·여의도·용산이 데이터가 없어도 항상 표시되고(`src/lib/regions.ts`의 `PINNED_REGIONS`에서 수정), Notion 지역 옵션과 데이터에 있는 다른 지역은 자동으로 뒤에 붙음

## 폴더 구조

```
src/
  components/   PopupCard.astro, FilterChips.astro
  layouts/      Layout.astro
  lib/
    notion.ts   ★ 데이터 접근 전부 (Notion API / mock / 이미지 다운로드 / 본문 변환)
    status.ts   진행 상태·"이번 주 종료"·기간 포맷 계산
    types.ts
  pages/        index.astro (목록), popup/[slug].astro (상세)
  scripts/      filters.ts (필터·정렬·URL 동기화)
  data/         mock.json
```

---

## 1. Notion DB 만들기 & Integration 연결

### 1-1. 데이터베이스 만들기
Notion에서 새 페이지를 만들고 **Database – Full page**(표)를 추가한 뒤, 아래 속성을 **이름과 타입을 똑같이** 만드세요.

| 속성 이름 | 타입 | 설명 |
|---|---|---|
| 이름 | Title | 팝업스토어 이름 |
| 카테고리 | Multi-select | 뷰티, 패션, 전자기기, 푸드, 캐릭터/굿즈, 라이프스타일, 기타 |
| 지역 | Select | 성수, 홍대, 여의도, 용산 (그 밖의 지역은 자유롭게 추가 가능) |
| 브랜드 | Text | |
| 시작일 | Date | |
| 종료일 | Date | |
| 장소 | Text | 상세 주소 |
| 운영 시간 | Text | |
| 입장 방식 | Select | 무료, 사전예약, 현장대기 |
| 대표 이미지 | Files & media | 첫 번째 파일만 사용 |
| 링크 | URL | 공식 링크 |
| 공개 | Checkbox | **체크된 항목만** 사이트에 노출 |
| 슬러그 | Text | *(선택)* 영문 소문자·숫자·하이픈. 비우면 페이지 ID가 URL이 됩니다 |

- 옵션 목록은 위 예시일 뿐입니다. Notion에서 옵션을 추가/삭제하면 사이트 필터에 **자동 반영**됩니다(아직 쓰이지 않은 옵션은 숨김). 옵션의 표시 순서는 Notion에 정의된 순서를 따릅니다.
- 속성 이름을 바꾸고 싶다면 `src/lib/notion.ts` 맨 위 `PROP` 객체만 수정하세요.
- **상세 페이지 본문**: 각 행을 열어 페이지 본문에 글/이미지/목록 등을 자유롭게 쓰면 상세 페이지에 렌더링됩니다.
- 종료일이 비어 있으면 "계속 진행", 시작일이 비어 있으면 "이미 시작"으로 취급합니다.
- **슬러그(선택)**: `glowlab-seongsu`처럼 입력하면 상세 주소가 `/popup/glowlab-seongsu`가 됩니다. 한글·특수문자가 있거나 다른 항목과 겹치면 조용히 페이지 ID로 대체됩니다. **공유 링크가 깨지므로 게시한 뒤에는 슬러그를 바꾸지 마세요.**

### 1-2. Integration 만들고 DB 연결
1. <https://www.notion.so/my-integrations> → **New integration** → 워크스페이스 선택, 타입 *Internal* → 생성
2. **Internal Integration Secret**을 복사 → 이것이 `NOTION_TOKEN`
3. 위에서 만든 DB 페이지 우측 상단 `···` → **연결(Connections)** → 방금 만든 Integration 추가 ⚠️ 이 단계를 빼먹으면 `object_not_found` 오류가 납니다.
4. DB 페이지 URL에서 ID 복사:
   `https://www.notion.so/<워크스페이스>/`**`abcdef0123456789abcdef0123456789`**`?v=...` ← `?v=` 앞의 32자리가 `NOTION_DATABASE_ID`

## 2. 환경변수 설정

```bash
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
```

```env
NOTION_TOKEN=secret_xxx...
NOTION_DATABASE_ID=abcdef0123456789abcdef0123456789
```

- 토큰은 **빌드 시점(서버)에서만** 사용되고, 브라우저로 전달되지 않습니다. `.env`는 `.gitignore`에 포함되어 있으니 커밋하지 마세요.
- 둘 중 하나라도 비어 있으면 mock 데이터로 동작합니다.
- `NOTION_FALLBACK`(선택): `snapshot`으로 두면 Notion 오류 시 마지막 성공 데이터(`.cache/`, 7일 이내)로 빌드하고 빌드 로그에 큰 경고를 남깁니다. 기본값(미설정)은 **빌드를 실패시킵니다** — Vercel/Netlify는 실패한 빌드가 기존 배포를 교체하지 않으므로 사이트는 마지막 성공본 그대로 유지됩니다. 호스트의 빌드 실패 알림을 켜 두세요.
- `ENDED_RETENTION_DAYS`(선택, 기본 `30`): 종료 후 며칠까지 사이트에 보여줄지 정합니다. 지나면 목록과 상세 페이지에서 모두 빠집니다(다음 재빌드 때 반영). `0`은 종료 다음 날부터 제외, `-1`은 무제한입니다.

## 3. 로컬 실행

```bash
npm install
npm run dev       # http://localhost:4321  (환경변수 없으면 샘플 데이터)
npm run build     # dist/ 정적 파일 생성
npm run preview   # 빌드 결과 미리보기
npm run view      # 빌드 후 브라우저를 자동으로 열어 확인 (Windows는 view-site.bat 더블클릭)
```

> ⚠️ `dist/index.html`을 파일로 직접 열면(`file:///…`) 메뉴·CSS·팝업 링크가 `/calendar`처럼 사이트 루트 기준 주소라서 "파일에 액세스할 수 없음"이 나옵니다. 반드시 위 명령(웹 서버)이나 배포된 주소로 여세요.

- Notion 데이터를 쓸 때는 빌드/개발 서버 시작 시 이미지를 `public/notion-images/`에 내려받습니다. (Notion 이미지 URL은 약 1시간 후 만료되므로 빌드 시 로컬에 저장하는 방식입니다. 같은 이미지는 재다운로드하지 않습니다.) 데이터는 서버 시작/빌드 시 한 번 읽으므로, Notion 수정 후엔 dev 서버를 재시작하세요.
- 샘플 데이터(`mock.json`)의 날짜는 `startOffset`/`endOffset`(오늘 기준 ±일)으로 되어 있어 항상 진행 중/예정/종료가 골고루 보입니다.

## 4. Vercel 배포 & Notion 변경사항 반영

> 사이트는 **정적 빌드**입니다. Notion을 수정해도 **재빌드해야** 반영되고, "진행 중/예정/종료" 상태와 "이번 주 종료" 배지도 **빌드한 날짜 기준**입니다. 따라서 주기적 재빌드를 권장합니다.

### 배포
1. 이 프로젝트를 GitHub에 push
2. [Vercel](https://vercel.com) → **Add New → Project** → 저장소 선택 (Framework: Astro 자동 감지)
3. **Environment Variables**에 `NOTION_TOKEN`, `NOTION_DATABASE_ID` 등록 → Deploy

(Netlify도 동일: Build command `npm run build`, Publish directory `dist`, 환경변수 등록)

### Notion 변경 반영 방법

**A. Deploy Hook (수동/자동 트리거)**
1. Vercel 프로젝트 → Settings → **Git → Deploy Hooks** → 이름·브랜치 지정 후 URL 생성
2. 아래처럼 호출하면 재빌드됩니다.
   ```bash
   curl -X POST "https://api.vercel.com/v1/integrations/deploy/prj_xxx/yyy"
   ```
3. Notion 자동화(버튼 속성의 *Send webhook*, Zapier/Make 등)에 이 URL을 연결하면 "게시" 버튼 한 번으로 갱신할 수 있습니다.

**B. 주기적 재빌드 (매일 날짜 상태 갱신용 — 권장)**
저장소에 `.github/workflows/rebuild.yml`이 들어 있어, 매일 한국시간 00:10에 Deploy Hook을 호출해 재빌드합니다. 사용하려면 Hook URL을 GitHub Secret으로 등록하세요.

1. 위 A단계에서 만든 Deploy Hook URL을 복사합니다. (Netlify: Site configuration → Build & deploy → Build hooks)
2. GitHub 저장소 → **Settings → Secrets and variables → Actions → New repository secret**
   - Name: `DEPLOY_HOOK_URL` (정확히 이 이름)
   - Secret: 복사한 Hook URL
3. 저장소 **Actions** 탭 → **Daily rebuild** → **Run workflow**로 한 번 수동 실행해 초록색(성공)인지 확인합니다.

- Hook URL은 비밀번호처럼 취급하세요(아는 사람은 누구나 재빌드를 일으킬 수 있습니다). 코드·README·이슈에 붙여 넣지 마세요.
- 시크릿이 없으면 워크플로가 "DEPLOY_HOOK_URL 시크릿이 없습니다"라는 오류로 실패해 알려 줍니다.
- GitHub 스케줄 실행은 몇 분~수십 분 늦을 수 있고, 공개 저장소는 60일간 활동이 없으면 스케줄이 자동으로 꺼집니다(Actions 탭에서 다시 켤 수 있음).
- 실행 시각을 바꾸려면 워크플로의 `cron`(UTC 기준)을 수정하세요. 한국시간 = UTC + 9시간.

## 구현 메모

- **상태 계산**: `src/lib/status.ts` — 한국 시간(KST) 기준 오늘 날짜로 진행 중/예정/종료 판정. 진행 중이며 종료까지 7일 이내면 "이번 주 종료", 당일이면 "오늘 종료" 배지. (달력 주가 아니라 *오늘부터 7일 이내* 기준이라 요일과 무관하게 일정합니다.)
- **종료된 팝업 노출 기간**: 종료일 + `ENDED_RETENTION_DAYS`(기본 30일)까지만 노출합니다. 일일 재빌드를 켜 두면 자동으로 정리됩니다.
- **상세 주소(slug)**: 선택 속성 `슬러그`가 규칙(영문 소문자·숫자·하이픈, 80자 이하)에 맞고 중복이 아니면 사용하고, 아니면 페이지 ID를 씁니다(`src/lib/slug.ts`).
- **필터 조합**: 분야 칩은 선택한 것 중 하나라도 포함(OR), 분야 × 지역은 AND. 상태 탭 숫자는 현재 필터 기준으로 갱신됩니다.
- **검색**: 이름·브랜드를 공백으로 나눈 단어가 **모두** 들어 있는 팝업만 보여줍니다(대소문자 무시). 검색어는 `?q=`로 URL에 저장돼 링크로 공유됩니다. 한글 조합 중에는 기다렸다가 조합이 끝나면 적용합니다. 로직은 `src/lib/search.ts`.
- **뒤로가기**: 탭·칩·정렬을 바꾸면 브라우저 이력이 쌓여 뒤로가기로 이전 상태가 복원됩니다. 검색어 입력은 이력을 쌓지 않습니다.
- **정렬**: 종료 임박순(기본) / 오픈일순. "종료" 탭에서는 최근 종료·최근 시작 순으로 보입니다.
- **접근성**: 모든 토글은 `<button aria-pressed>`, 키보드 포커스 링, "본문으로 건너뛰기" 링크, 카드 전체 클릭 영역은 제목 링크 하나로 통합.
- **본문 렌더링**: `notion-to-md`로 Notion 블록 → 마크다운 → `marked`로 HTML → `sanitize-html`(허용 목록)로 정제합니다. 스크립트·이벤트 속성·`javascript:` 링크·iframe 등은 제거되고 외부 링크는 새 탭 + `noopener`로 열립니다(`src/lib/sanitize.ts`). 본문 내 이미지도 빌드 시 로컬 저장합니다.
- **빌드 안정성**: 본문·이미지는 동시 실행 개수를 제한(각 3·4개)하고 429/5xx/네트워크 오류는 지수 백오프로 재시도합니다(`src/lib/concurrency.ts`). Notion 오류는 원인과 조치 방법이 담긴 메시지로 빌드를 실패시킵니다(`src/lib/errors.ts`).
- **Notion API 버전**: `@notionhq/client` v5(API `2025-09-03`)의 `dataSources.query`를 사용합니다. DB ID를 넣으면 첫 번째 data source를 자동으로 찾습니다.
