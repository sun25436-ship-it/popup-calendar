import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Notion 이미지는 페이지 렌더링 중에 public/notion-images 로 내려받는데, Astro는 렌더링 전에 public을 dist로 복사합니다.
// 그래서 캐시가 없는 새 환경(Vercel 등)에서는 이미지가 dist에 빠집니다. 빌드가 끝난 뒤 한 번 더 복사해 보완합니다.
const copyNotionImages = {
  name: 'copy-notion-images',
  hooks: {
    'astro:build:done': ({ dir }) => {
      const src = new URL('./public/notion-images/', import.meta.url);
      if (existsSync(src)) cpSync(fileURLToPath(src), fileURLToPath(new URL('notion-images/', dir)), { recursive: true });
    },
  },
};

// 정적 빌드(기본값). Vercel / Netlify 모두 별도 어댑터 없이 배포 가능합니다.
export default defineConfig({
  // 배포 도메인(canonical, OG, sitemap에 사용). 우선순위: SITE_URL > Vercel 프로덕션 도메인 > placeholder.
  site:
    process.env.SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://example.com'),
  // 404 페이지는 sitemap에서 제외(@astrojs/sitemap 기본 동작)
  integrations: [sitemap(), copyNotionImages],
  vite: { plugins: [tailwindcss()] },
});
