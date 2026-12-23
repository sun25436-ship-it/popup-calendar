/** Notion 오류를 운영자가 바로 조치할 수 있는 한국어 메시지로 바꿉니다 (빌드 로그에 그대로 노출됨). */

export class NotionBuildError extends Error {
  constructor(message: string, public cause?: unknown) {
    super(message);
    this.name = 'NotionBuildError';
  }
}

interface MaybeNotionError {
  code?: unknown;
  status?: unknown;
  message?: unknown;
}

/** 원인 + 조치 방법을 한 문장씩. 알 수 없는 오류는 원문 메시지를 포함 */
export function explainNotionError(error: unknown): string {
  const e = (error ?? {}) as MaybeNotionError;
  const code = typeof e.code === 'string' ? e.code : '';
  const raw = typeof e.message === 'string' ? e.message : String(error);

  switch (code) {
    case 'unauthorized':
      return 'NOTION_TOKEN이 올바르지 않거나 만료되었습니다. https://www.notion.so/my-integrations 에서 시크릿을 다시 복사해 환경변수를 갱신하세요.';
    case 'restricted_resource':
      return 'Integration에 이 데이터베이스를 읽을 권한이 없습니다. Integration 설정의 "콘텐츠 읽기" 권한을 확인하세요.';
    case 'object_not_found':
      return 'NOTION_DATABASE_ID의 데이터베이스를 찾을 수 없거나 Integration에 공유되지 않았습니다. DB 페이지의 ⋯ → 연결(Connections)에서 Integration을 추가하고, ID가 ?v= 앞의 32자리인지 확인하세요.';
    case 'rate_limited':
      return 'Notion API 요청 한도(429)를 초과했습니다. 잠시 뒤 다시 빌드하세요. (자동 재시도 후에도 실패한 경우입니다)';
    case 'validation_error': {
      const m = raw.match(/Could not find property with name or id: (.+)$/);
      if (m) return `Notion DB에 "${m[1].trim()}" 속성이 없습니다. README의 DB 스키마대로 속성을 만들거나 src/lib/notion.ts의 PROP 이름을 DB에 맞게 수정하세요.`;
      return `Notion 요청 형식 오류입니다: ${raw}`;
    }
    case 'internal_server_error':
    case 'service_unavailable':
    case 'gateway_timeout':
      return `Notion 서버 오류(${code})입니다. 잠시 뒤 다시 빌드하세요. (자동 재시도 후에도 실패한 경우입니다)`;
  }
  if (/fetch failed|ENOTFOUND|ECONNRESET|ETIMEDOUT|EAI_AGAIN/i.test(raw)) {
    return `Notion에 연결할 수 없습니다(네트워크 오류): ${raw}`;
  }
  return `Notion 데이터를 불러오지 못했습니다: ${raw}`;
}

/** 원인을 감싼 NotionBuildError 생성 */
export function toBuildError(error: unknown): NotionBuildError {
  if (error instanceof NotionBuildError) return error;
  const e = (error ?? {}) as MaybeNotionError;
  const original = [typeof e.code === 'string' ? e.code : '', typeof e.message === 'string' ? e.message : String(error)].filter(Boolean).join(': ');
  return new NotionBuildError(`${explainNotionError(error)}\n  └ 원본 오류: ${original}`, error);
}
