import { describe, expect, it } from 'vitest';
import { explainNotionError, NotionBuildError, toBuildError } from './errors';

const err = (code: string, message = '') => Object.assign(new Error(message), { code });

describe('explainNotionError', () => {
  it('잘못된 토큰(unauthorized)', () => {
    expect(explainNotionError(err('unauthorized'))).toContain('NOTION_TOKEN');
  });
  it('공유되지 않은 DB(object_not_found)', () => {
    const m = explainNotionError(err('object_not_found'));
    expect(m).toContain('연결(Connections)');
    expect(m).toContain('NOTION_DATABASE_ID');
  });
  it('없는 속성은 속성 이름을 알려줌', () => {
    const m = explainNotionError(err('validation_error', 'Could not find property with name or id: 공개'));
    expect(m).toContain('"공개"');
    expect(m).toContain('PROP');
  });
  it('그 외 validation_error는 원문 포함', () => {
    expect(explainNotionError(err('validation_error', 'bad body'))).toContain('bad body');
  });
  it('rate limit / 서버 오류는 재시도 안내', () => {
    expect(explainNotionError(err('rate_limited'))).toContain('다시 빌드');
    expect(explainNotionError(err('service_unavailable'))).toContain('다시 빌드');
  });
  it('네트워크 오류', () => {
    expect(explainNotionError(new TypeError('fetch failed'))).toContain('네트워크');
  });
  it('알 수 없는 오류는 원문 포함, 값이 이상해도 던지지 않음', () => {
    expect(explainNotionError(new Error('weird'))).toContain('weird');
    expect(() => explainNotionError(undefined)).not.toThrow();
    expect(() => explainNotionError(null)).not.toThrow();
    expect(() => explainNotionError('문자열 오류')).not.toThrow();
  });
});

describe('toBuildError', () => {
  it('원인을 보존한 NotionBuildError로 감쌈', () => {
    const cause = err('unauthorized');
    const b = toBuildError(cause);
    expect(b).toBeInstanceOf(NotionBuildError);
    expect(b.cause).toBe(cause);
  });
  it('메시지에 원본 오류 코드와 내용 포함', () => {
    const b = toBuildError(err('unauthorized', 'API token is invalid.'));
    expect(b.message).toContain('원본 오류: unauthorized: API token is invalid.');
  });
  it('이미 NotionBuildError면 그대로', () => {
    const b = new NotionBuildError('x');
    expect(toBuildError(b)).toBe(b);
  });
});
