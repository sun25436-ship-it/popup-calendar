import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// 정적 빌드(기본값). Vercel / Netlify 모두 별도 어댑터 없이 배포 가능합니다.
export default defineConfig({
  // site: 'https://your-domain.com', // 배포 후 도메인을 넣으면 canonical URL 등에 활용할 수 있어요.
  vite: { plugins: [tailwindcss()] },
});
