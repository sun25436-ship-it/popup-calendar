/** 이미지 최적화: 리사이즈 + WebP 변환. 대표 이미지는 원본(최대 1200px)과 카드용 썸네일(480px)을 만든다. */
import sharp from 'sharp';

export const FULL_WIDTH = 1200;
export const THUMB_WIDTH = 480;

/** sharp로 변환할 수 있는(래스터) 확장자. svg 등은 원본 그대로 저장한다 */
const OPTIMIZABLE = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.tif', '.tiff']);
export const isOptimizable = (ext: string): boolean => OPTIMIZABLE.has(ext.toLowerCase());

export interface OptimizedImage {
  full: Buffer;
  thumb: Buffer;
  /** 변환된 원본(full)의 크기 */
  width: number;
  height: number;
}

export async function optimizeImage(input: Buffer): Promise<OptimizedImage> {
  // rotate(): EXIF 방향대로 회전, animated:false: 움직이는 이미지는 첫 프레임만 사용
  const base = () => sharp(input, { animated: false }).rotate();
  const { data: full, info } = await base()
    .resize({ width: FULL_WIDTH, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer({ resolveWithObject: true });
  const thumb = await base()
    .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
    .webp({ quality: 75 })
    .toBuffer();
  return { full, thumb, width: info.width, height: info.height };
}

/** 최적화된 이미지 경로(/notion-images/abc.webp) → 썸네일 경로(/notion-images/abc-480.webp) */
export const thumbPath = (src: string): string => src.replace(/\.webp$/, `-${THUMB_WIDTH}.webp`);
