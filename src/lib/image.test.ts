import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { isOptimizable, optimizeImage, thumbPath } from './image';

const png = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: '#e11d48' } }).png().toBuffer();

describe('optimizeImage', () => {
  it('큰 이미지는 1200px로 줄이고 비율을 유지한 WebP로 만든다', async () => {
    const r = await optimizeImage(await png(2400, 1200));
    expect(r.width).toBe(1200);
    expect(r.height).toBe(600);
    expect((await sharp(r.full).metadata()).format).toBe('webp');
    expect((await sharp(r.thumb).metadata()).width).toBe(480);
  });
  it('작은 이미지는 키우지 않는다', async () => {
    const r = await optimizeImage(await png(300, 200));
    expect([r.width, r.height]).toEqual([300, 200]);
    expect((await sharp(r.thumb).metadata()).width).toBe(300);
  });
  it('이미지가 아닌 데이터는 오류', async () => {
    await expect(optimizeImage(Buffer.from('not an image'))).rejects.toThrow();
  });
});

describe('경로 헬퍼', () => {
  it('thumbPath', () => expect(thumbPath('/notion-images/abc.webp')).toBe('/notion-images/abc-480.webp'));
  it('isOptimizable: svg는 제외', () => {
    expect(isOptimizable('.PNG')).toBe(true);
    expect(isOptimizable('.svg')).toBe(false);
  });
});
