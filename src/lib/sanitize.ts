/**
 * 상세 본문 HTML 정제 (허용 목록 방식). marked 출력은 마크다운 안의 raw HTML을 그대로 통과시키므로,
 * Notion 편집 권한이 있는 누구나 스크립트를 넣을 수 없도록 빌드 시점에 걸러냅니다.
 */
import sanitizeHtml from 'sanitize-html';

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'blockquote', 'pre', 'code',
    'ul', 'ol', 'li', 'em', 'strong', 'del', 's', 'a', 'img',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    code: ['class'], // 코드 블록 언어 표시(language-xxx)
    th: ['align'],
    td: ['align'],
    ol: ['start'],
  },
  // javascript:, data:, vbscript: 등은 제외. 상대 경로(/notion-images/...)는 허용
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowProtocolRelative: false,
  allowedClasses: { code: [/^language-[\w-]+$/] },
  // <script>, <style> 등은 태그뿐 아니라 내용까지 제거
  disallowedTagsMode: 'discard',
  transformTags: {
    a: (tagName, attribs) => {
      const external = /^https?:\/\//i.test(attribs.href ?? '');
      return {
        tagName,
        attribs: external ? { ...attribs, target: '_blank', rel: 'noopener noreferrer' } : { ...attribs, target: '', rel: '' },
      };
    },
    // alt가 없으면 빈 alt(장식 이미지)로 — 접근성 검사에서 누락으로 잡히지 않게 함
    img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, alt: attribs.alt ?? '', loading: 'lazy' } }),
  },
};

export function sanitizeBodyHtml(html: string): string {
  return sanitizeHtml(html, OPTIONS);
}
