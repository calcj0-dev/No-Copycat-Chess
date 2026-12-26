// シェアしたときの絵 public/og.png（1200×630）とアイコンを作る。絵は src/ui/art.ts（自作の SVG。AI 画像なし）
// 使い方：node tools/og/build.mjs （画面なしの Edge を使う）
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { squareOf } from '../../src/core/rules.ts';
import { boardSvg, markSvg, pieceBody } from '../../src/ui/art.ts';
import { launch } from '../browser.mjs';

const root = new URL('../../', import.meta.url);
const pub = new URL('public/', root);
mkdirSync(pub, { recursive: true });
const title = (l) => JSON.parse(readFileSync(new URL(`src/data/i18n/${l}.json`, root), 'utf-8')).title;

// アイコン：先手の王の駒
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="26" fill="#2b4c7e"/><g transform="translate(9 8) scale(1.02)">${pieceBody(2, true)}</g></svg>`;
writeFileSync(new URL('favicon.svg', pub), icon + '\n');

// 盤：対局の途中。後手が桂馬を使ったあと
const board = Array(25).fill(0);
for (const [s, p] of Object.entries({ c1: 2, b2: 1, d1: 1, a3: 1, e2: 1, c5: 4, b5: 3, d4: 3, c3: 3 })) board[squareOf(s, 5)] = p;
const og = `<!doctype html><html lang="ja"><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Kaisei+Decol:wght@700&display=swap" rel="stylesheet"><style>
body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;font-family:'Kaisei Decol',serif;font-weight:700;color:#2e2418;background:linear-gradient(105deg,#fbf6ea 0 58%,#ecdcbf 58%)}
h1{position:absolute;left:52px;top:112px;margin:0;font-size:62px;line-height:1.2;white-space:nowrap}
p{position:absolute;left:56px;top:212px;margin:0;font-size:38px;color:#8a531c;white-space:nowrap}
.m{position:absolute;left:52px;top:340px;display:flex;gap:16px}.m div{width:112px;height:112px;box-sizing:border-box;padding:9px;border:4px solid #d8c3a0;border-radius:20px;background:#fff}.m .x{border-color:#c62f2f;background:#ece8e1}
.b{position:absolute;right:42px;top:43px;width:544px;filter:drop-shadow(0 14px 18px rgba(46,36,24,.4))}svg{display:block;width:100%;height:auto}
</style><h1>${title('ja')}</h1><p>${title('en')}</p>
<div class="m">${[0, 1, 2, 3].map((y) => `<div class="${y === 3 ? 'x' : ''}">${markSvg(y, y === 3 ? 'off' : 'on')}</div>`).join('')}</div><div class="b">${boardSvg(board, 5, 0, squareOf('c3', 5))}</div></html>`;
const iconPage = (px) => `<!doctype html><style>body{margin:0;background:#2b4c7e}svg{display:block;width:${px}px;height:${px}px}</style>${icon}`;
const tmp = mkdtempSync(join(tmpdir(), 'no-copycat-chess-og-'));
const page = await launch(9353);
try {
  for (const [name, html, w, h] of [['og.png', og, 1200, 630], ['apple-touch-icon.png', iconPage(180), 180, 180]]) {
    const file = join(tmp, `${name}.html`);
    writeFileSync(file, html);
    await page.size(w, h);
    await page.goto(pathToFileURL(file).href);
    await page.eval('document.fonts.ready.then(() => new Promise((r) => setTimeout(() => r(true), 300)))');
    writeFileSync(new URL(name, pub), await page.shot(false));
    console.log(`書き出し：public/${name}`);
  }
} finally {
  page.close();
}
