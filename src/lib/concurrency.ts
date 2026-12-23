/** 동시 실행 개수 제한 + 재시도(지수 백오프). Notion/이미지 서버 rate limit(429) 방지용. */

export type Limiter = <T>(fn: () => Promise<T>) => Promise<T>;

/** 동시에 최대 `max`개까지만 fn을 실행하는 제한기 (요청 순서대로 시작) */
export function createLimiter(max: number): Limiter {
  const limit = Math.max(1, Math.floor(max));
  let active = 0;
  const queue: (() => void)[] = [];
  const next = () => {
    active--;
    queue.shift()?.();
  };
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= limit) await new Promise<void>((resolve) => queue.push(resolve));
    active++;
    try {
      return await fn();
    } finally {
      next();
    }
  };
}

export interface RetryOptions {
  /** 첫 시도를 제외한 재시도 횟수 (기본 3) */
  retries?: number;
  /** 첫 재시도 전 대기(ms). 이후 2배씩 증가 (기본 500) */
  baseDelayMs?: number;
  /** 대기 상한(ms) (기본 8000) */
  maxDelayMs?: number;
  /** false를 반환하면 즉시 포기 (예: 404처럼 다시 해도 소용없는 오류) */
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  onRetry?: (error: unknown, attempt: number, delayMs: number) => void;
  /** 테스트용 */
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const { retries = 3, baseDelayMs = 500, maxDelayMs = 8000, shouldRetry = () => true, onRetry, sleep = defaultSleep } = opts;
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= retries || !shouldRetry(error, attempt)) throw error;
      const delay = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      onRetry?.(error, attempt + 1, delay);
      await sleep(delay);
    }
  }
}

/** HTTP 응답 오류. status로 재시도 여부를 판단 */
export class HttpError extends Error {
  constructor(public status: number, message?: string) {
    super(message ?? `HTTP ${status}`);
    this.name = 'HttpError';
  }
}

/** 일시적 오류만 재시도: 네트워크 오류(status 없음), 408, 429, 5xx. 403/404 등 4xx는 즉시 포기 */
export function isTransient(error: unknown): boolean {
  if (error instanceof HttpError) return error.status === 408 || error.status === 429 || error.status >= 500;
  return true;
}
