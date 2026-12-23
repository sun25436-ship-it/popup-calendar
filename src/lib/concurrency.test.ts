import { describe, expect, it, vi } from 'vitest';
import { createLimiter, HttpError, isTransient, withRetry } from './concurrency';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createLimiter', () => {
  it('동시 실행이 max를 넘지 않음', async () => {
    const limit = createLimiter(3);
    let active = 0;
    let peak = 0;
    const task = async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
    };
    await Promise.all(Array.from({ length: 20 }, () => limit(task)));
    expect(peak).toBe(3);
  });

  it('모든 결과를 순서대로 반환', async () => {
    const limit = createLimiter(2);
    const out = await Promise.all([1, 2, 3, 4, 5].map((n) => limit(async () => n * 2)));
    expect(out).toEqual([2, 4, 6, 8, 10]);
  });

  it('실패해도 슬롯을 반환해 다음 작업이 실행됨', async () => {
    const limit = createLimiter(1);
    const bad = limit(async () => { throw new Error('boom'); });
    const good = limit(async () => 'ok');
    await expect(bad).rejects.toThrow('boom');
    await expect(good).resolves.toBe('ok');
  });

  it('max가 1 미만이어도 최소 1로 동작', async () => {
    const limit = createLimiter(0);
    await expect(limit(async () => 1)).resolves.toBe(1);
  });

  it('대기열은 요청 순서(FIFO)대로 시작', async () => {
    const limit = createLimiter(1);
    const started: number[] = [];
    await Promise.all([1, 2, 3].map((n) => limit(async () => { started.push(n); await tick(); })));
    expect(started).toEqual([1, 2, 3]);
  });
});

describe('withRetry', () => {
  const sleep = vi.fn(async (_ms: number) => {});

  it('성공하면 한 번만 호출', async () => {
    const fn = vi.fn(async () => 'ok');
    await expect(withRetry(fn, { sleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('일시적 실패 후 성공하면 재시도해서 결과 반환', async () => {
    sleep.mockClear();
    let n = 0;
    const fn = vi.fn(async () => { if (++n < 3) throw new HttpError(429); return 'ok'; });
    await expect(withRetry(fn, { sleep, baseDelayMs: 100 })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('대기 시간은 지수 증가하고 상한을 넘지 않음', async () => {
    sleep.mockClear();
    const fn = vi.fn(async () => { throw new HttpError(503); });
    await expect(withRetry(fn, { sleep, retries: 4, baseDelayMs: 100, maxDelayMs: 300 })).rejects.toThrow('HTTP 503');
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200, 300, 300]);
    expect(fn).toHaveBeenCalledTimes(5);
  });

  it('retries 소진 시 마지막 오류를 던짐', async () => {
    await expect(withRetry(async () => { throw new Error('x'); }, { sleep, retries: 2 })).rejects.toThrow('x');
  });

  it('shouldRetry가 false면 즉시 포기', async () => {
    const fn = vi.fn(async () => { throw new HttpError(404); });
    await expect(withRetry(fn, { sleep, shouldRetry: isTransient })).rejects.toThrow('HTTP 404');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('onRetry에 시도 횟수와 대기 시간 전달', async () => {
    const onRetry = vi.fn();
    let n = 0;
    await withRetry(async () => { if (n++ === 0) throw new Error('once'); }, { sleep, baseDelayMs: 250, onRetry });
    expect(onRetry).toHaveBeenCalledWith(expect.any(Error), 1, 250);
  });
});

describe('isTransient', () => {
  it('429·408·5xx·네트워크 오류는 재시도 대상', () => {
    expect(isTransient(new HttpError(429))).toBe(true);
    expect(isTransient(new HttpError(408))).toBe(true);
    expect(isTransient(new HttpError(500))).toBe(true);
    expect(isTransient(new HttpError(503))).toBe(true);
    expect(isTransient(new TypeError('fetch failed'))).toBe(true);
  });
  it('403·404 같은 4xx는 재시도하지 않음', () => {
    expect(isTransient(new HttpError(403))).toBe(false);
    expect(isTransient(new HttpError(404))).toBe(false);
    expect(isTransient(new HttpError(400))).toBe(false);
  });
});
