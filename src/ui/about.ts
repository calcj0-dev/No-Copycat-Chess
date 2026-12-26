// タイトル画面の下の「どんなゲーム？」「遊び方」「よくある質問」（D9・設計書 7章）。
// ビルドで最初の HTML に入れ（tools/seo-plugin.ts）、画面でも同じものを出す。文を直すのは seo.json だけ

export type AboutPage = { intro: { h: string; p: string[] }; rulesH: string; rules: string[]; faqH: string; faq: { q: string; a: string }[] };

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function aboutHtml(pg: AboutPage, figure = ''): string {
  return (
    `<section class="about">` +
    `<h2>${esc(pg.intro.h)}</h2>${pg.intro.p.map((p) => `<p>${esc(p)}</p>`).join('')}` +
    `<h2>${esc(pg.rulesH)}</h2>${figure}<ol>${pg.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>` +
    `<h2>${esc(pg.faqH)}</h2><dl>${pg.faq.map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join('')}</dl>` +
    `</section>`
  );
}
