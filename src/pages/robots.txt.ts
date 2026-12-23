import type { APIRoute } from 'astro';

// site 설정에 맞춰 sitemap 주소를 넣기 위해 정적 파일 대신 엔드포인트로 생성합니다.
export const GET: APIRoute = ({ site }) => {
  const lines = ['User-agent: *', 'Allow: /'];
  if (site) lines.push('', `Sitemap: ${new URL('sitemap-index.xml', site).href}`);
  return new Response(lines.join('\n') + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
