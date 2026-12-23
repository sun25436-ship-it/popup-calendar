import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// 정적 빌드(기본값). Vercel / Netlify 모두 별도 어댑터 없이 배포 가능합니다.
export default defineConfig({
  // 배포 도메인(canonical, OG, sitemap에 사용). 우선순위: SITE_URL > Vercel 프로덕션 도메인 > placeholder.
  site:
    process.env.SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://example.com'),
  // 404 페이지는 sitemap에서 제외(@astrojs/sitemap 기본 동작)
  integrations: [sitemap()],
  vite: { plugins: [tailwindcss()] },
});
