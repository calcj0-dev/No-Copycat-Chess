// シェア画像 1200×630（設計書 6章）：左に名前・結果・勝ち方・手数・URL、右に最後の盤面
import type { State } from '../core/rules';
import { pageUrl } from '../data';
import { getLocale, t } from '../i18n';
import { boardSvg } from '../ui/art';

const loadSvg = (svg: string): Promise<HTMLImageElement> =>
  new Promise((ok, ng) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = ng;
    im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, lh: number): number {
  // 日本語は「が」「（」の前後などで改行する。それでも長いときは1文字ずつ
  const parts = getLocale() === 'ja' ? text.split(/(?<=[がで、])|(?=（)/).flatMap((s) => (g.measureText(s).width > w ? [...s] : [s])) : text.split(/(?<= )/);
  let line = '';
  for (const s of parts) {
    if (line && g.measureText(line + s).width > w) {
      g.fillText(line, x, y);
      y += lh;
      line = '';
    }
    line += s;
  }
  g.fillText(line, x, y);
  return y;
}

export async function resultImage(st: State, heading: string, sub: string): Promise<Blob> {
  const board = await loadSvg(boardSvg(st.board, st.n, st.seatSide, st.log.at(-1)?.[1], 552));
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 630;
  const g = c.getContext('2d')!;
  const head = (s: number) => `700 ${s}px "Kaisei Decol","Yu Mincho",serif`;
  const body = (s: number) => `700 ${s}px "Zen Maru Gothic","Hiragino Maru Gothic ProN",sans-serif`;
  g.fillStyle = '#f6f1e7';
  g.fillRect(0, 0, 1200, 630);
  g.fillStyle = '#d6453d';
  g.fillRect(0, 0, 18, 315);
  g.fillStyle = '#2b4c7e';
  g.fillRect(0, 315, 18, 315);
  g.fillStyle = '#7a4a1d';
  g.font = head(46);
  g.fillText(t('title'), 62, 108);
  g.fillStyle = '#2e2418';
  g.font = head(64);
  let y = wrap(g, heading, 62, 232, 530, 76);
  g.font = body(34);
  y = wrap(g, sub, 62, y + 76, 520, 48);
  g.fillStyle = '#6f604c';
  g.fillText(`${st.n === 7 ? '7×7  ' : ''}${t('plies', { n: st.ply })}`, 62, y + 56);
  g.font = body(25);
  g.fillText(pageUrl(getLocale()).replace(/^https:\/\/|\/$/g, ''), 62, 576);
  g.drawImage(board, 618, 39, 552, 552);
  return new Promise((ok, ng) => c.toBlob((b) => (b ? ok(b) : ng(new Error('画像を作れませんでした'))), 'image/png'));
}
