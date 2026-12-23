import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// 정적 빌드(기본값). Vercel / Netlify 모두 별도 어댑터 없이 배포 가능합니다.
export default defineConfig({
  // 배포 도메인. 환경변수 SITE_URL로 덮어쓸 수 있고(canonical, sitemap 등에 사용), 없으면 placeholder.
  site: process.env.SITE_URL ?? 'https://example.com',
  vite: { plugins: [tailwindcss()] },
});
