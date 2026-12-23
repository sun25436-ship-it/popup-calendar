import { marked } from 'marked';
import { describe, expect, it } from 'vitest';
import { sanitizeBodyHtml } from './sanitize';

const render = async (md: string) => sanitizeBodyHtml(await marked.parse(md));

describe('sanitizeBodyHtml: 일반 마크다운은 유지', () => {
  it('제목·강조·목록·표·코드', async () => {
    const html = await render('## 소개\n\n**굵게** _기울임_\n\n- 항목\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nlet x = 1;\n```');
    expect(html).toContain('<h2>소개</h2>');
    expect(html).toContain('<strong>굵게</strong>');
    expect(html).toContain('<li>항목</li>');
    expect(html).toContain('<table>');
    expect(html).toContain('<code class="language-js">');
  });
  it('로컬 이미지는 유지하고 lazy 로딩 지정', async () => {
    const html = await render('![포스터](/notion-images/abc.png)');
    expect(html).toContain('src="/notion-images/abc.png"');
    expect(html).toContain('alt="포스터"');
    expect(html).toContain('loading="lazy"');
  });
});

describe('sanitizeBodyHtml: 위험 요소 제거', () => {
  it('<script> 태그와 내용 제거', async () => {
    const html = await render('안녕\n\n<script>alert(1)</script>\n\n끝');
    expect(html).not.toMatch(/script/i);
    expect(html).not.toContain('alert(1)');
    expect(html).toContain('안녕');
    expect(html).toContain('끝');
  });
  it('on* 이벤트 속성 제거', () => {
    const html = sanitizeBodyHtml('<img src="/a.png" onerror="alert(1)"><p onclick="x()">t</p>');
    expect(html).not.toMatch(/onerror|onclick/i);
    expect(html).toContain('<p>t</p>');
  });
  it('javascript: / data: 링크·이미지 제거', () => {
    const html = sanitizeBodyHtml('<a href="javascript:alert(1)">x</a><img src="data:image/svg+xml;base64,AAAA"><a href="  JaVaScRiPt:alert(1)">y</a>');
    expect(html).not.toMatch(/javascript:/i);
    expect(html).not.toContain('data:');
  });
  it('iframe·object·embed·form·style·svg 제거', () => {
    const html = sanitizeBodyHtml('<iframe src="https://evil.example"></iframe><object data="x"></object><embed src="x"><form action="/x"><input></form><style>body{display:none}</style><svg onload="x()"></svg>');
    expect(html).not.toMatch(/<(iframe|object|embed|form|input|style|svg)/i);
    expect(html).not.toContain('display:none');
  });
  it('style 속성 제거', () => {
    expect(sanitizeBodyHtml('<p style="position:fixed">x</p>')).toBe('<p>x</p>');
  });
});

describe('sanitizeBodyHtml: 링크 처리', () => {
  it('외부 링크는 새 탭 + noopener', () => {
    const html = sanitizeBodyHtml('<a href="https://example.com">x</a>');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });
  it('mailto·tel 허용', () => {
    expect(sanitizeBodyHtml('<a href="mailto:a@b.co">m</a>')).toContain('href="mailto:a@b.co"');
    expect(sanitizeBodyHtml('<a href="tel:0212345678">t</a>')).toContain('href="tel:0212345678"');
  });
  it('내부 링크는 새 탭으로 열지 않음', () => {
    const html = sanitizeBodyHtml('<a href="/popup/abc">x</a>');
    expect(html).not.toContain('target=');
  });

  it('alt가 없는 이미지에는 빈 alt를 넣고, 있는 alt는 유지한다', () => {
    expect(sanitizeBodyHtml('<img src="https://a.test/a.png">')).toContain('alt=""');
    expect(sanitizeBodyHtml('<img src="https://a.test/a.png" alt="설명">')).toContain('alt="설명"');
  });
});
