// 絵（すべて自作の SVG のコード。AI 画像なし。V2・D1・D2）：将棋の駒・動きのマーク・行けるマスの印・盤
// 文字は、どの端末でも同じ形になるようフォントを使わず線で描く
import config from '../data/config.json' with { type: 'json' };
import { goalRow, sideOf, squareAt, type Cell, type Kind, type Side, type Size } from '../core/rules.ts';

const GLYPH = {
  king: 'M27 31H73 M30 53H70 M22 78H78 M50 31V78', // 王
  jewel: 'M27 31H73 M30 53H70 M22 78H78 M50 31V78 M62 61L69 69', // 玉
  soldier: 'M64 24Q50 30 34 32 M35 31V63 M35 46H72 M58 46V63 M18 63H82 M40 70Q34 80 23 86 M60 70Q67 80 78 86', // 兵
};
const SHAPE = 'M50 7 L80 20 L89 93 L11 93 L20 20Z';

/** 駒の中身（100×100）。up：とがった方が上 */
export function pieceBody(p: Cell, up: boolean): string {
  const side = sideOf(p) as Side;
  const king = p === 2 || p === 4;
  const edge = config.sides[side]!.color;
  const glyph = king ? (side === 0 ? GLYPH.king : GLYPH.jewel) : GLYPH.soldier;
  const s = king ? 1 : 0.86;
  return (
    `<g transform="rotate(${up ? 0 : 180} 50 50) translate(50 52) scale(${s}) translate(-50 -52)">` +
    `<path d="${SHAPE}" fill="#5a3712" opacity=".35" transform="translate(${up ? '1 4' : '-1 -4'})"/>` +
    `<path d="${SHAPE}" fill="#efcd92" stroke="#84541f" stroke-width="2.5" stroke-linejoin="round"/>` +
    `<path d="M50 11 L77 22.5 L78 30 L50 18 L22 30 L23 22.5Z" fill="#fff3d3" opacity=".75"/>` +
    `<path d="M12.6 82 H87.4 L88.6 92 H11.4Z" fill="${edge}"/>` +
    `<path d="${glyph}" transform="translate(50 50) scale(.66 .72) translate(-50 -56)" fill="none" stroke="#2b1a0c" stroke-width="${king ? 9 : 7.5}" stroke-linecap="round" stroke-linejoin="round"/></g>`
  );
}
export const pieceSvg = (p: Cell, up: boolean): string => `<svg class="piece" viewBox="0 0 100 100" aria-hidden="true">${pieceBody(p, up)}</svg>`;

const SPOT = [
  (c: string) => `<circle cx="50" cy="50" r="36" fill="${c}"/>`,
  (c: string) => `<path d="M50 8 L92 50 L50 92 L8 50Z" fill="${c}"/>`,
  (c: string) => `<rect x="16" y="16" width="68" height="68" rx="6" fill="${c}"/>`,
  (c: string) => `<path d="M50 8 L94 88 L6 88Z" fill="${c}"/>`,
];
const GREY = '#8d867b';
/** 行けるマスの印：● ◆ ■ ▲ */
export const spotSvg = (y: Kind, off = false): string => `<svg class="spot" viewBox="0 0 100 100" aria-hidden="true">${SPOT[y]!(off ? GREY : config.moves[y]!.color)}</svg>`;

function arrow(x: number, y: number, c: string, w: number): string {
  const a = Math.atan2(y - 50, x - 50);
  const at = (da: number) => `${(x - 11 * Math.cos(a + da)).toFixed(1)} ${(y - 11 * Math.sin(a + da)).toFixed(1)}`;
  return `<path d="M50 50 L${(x - 7 * Math.cos(a)).toFixed(1)} ${(y - 7 * Math.sin(a)).toFixed(1)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/><path d="M${x} ${y} L${at(-0.55)} L${at(0.55)}Z" fill="${c}"/>`;
}
const around = (pts: [number, number][], c: string, w: number) => pts.map(([x, y]) => arrow(x, y, c, w)).join('');
const MARK = [
  (c: string) => around([[50, 21], [50, 79], [21, 50], [79, 50]], c, 7),
  (c: string) => around([[28, 28], [72, 28], [28, 72], [72, 72]], c, 7),
  (c: string) => around([[50, 4], [50, 96], [4, 50], [96, 50]], c, 5) + [[50, 29], [50, 71], [29, 50], [71, 50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${c}"/>`).join(''),
  (c: string) => `<path d="M34 82 V32 H62" stroke="${c}" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M80 32 L62 20 V44Z" fill="${c}"/>`,
];
/** 動きのマーク（矢印）。小さなマス目の図にはしない（P4②） */
export function markSvg(y: Kind, state: 'on' | 'off' | 'dim' = 'on'): string {
  const c = state === 'on' ? config.moves[y]!.color : state === 'off' ? '#4f473c' : GREY;
  const [x, cy] = y === 3 ? [34, 82] : [50, 50];
  // 使えない動きは、×の上に矢印を重ねて、どの動きかも見えるようにする
  const cross = state === 'off' ? '<path d="M12 12 L88 88 M88 12 L12 88" stroke="#d93a3a" stroke-width="15" stroke-linecap="round"/>' : '';
  return `<svg class="mark" viewBox="0 0 100 100" aria-hidden="true">${cross}${MARK[y]!(c)}<circle cx="${x}" cy="${cy}" r="8" fill="${state === 'on' ? '#2e2418' : c}"/></svg>`;
}

/** 盤の絵 500×500（タイトル・シェア画像・og.png）。last：最後に動いた先 */
export function boardSvg(b: readonly Cell[], n: Size, seat: Side, last = -1, px = 0): string {
  const cz = 476 / n;
  const gap = n === 8 ? 4 : 7;
  const cells = b.map((_, i) => {
    const s = squareAt(i, n, seat);
    const p = b[s]!;
    const x = 12 + (i % n) * cz + gap / 2;
    const y = 12 + Math.floor(i / n) * cz + gap / 2;
    const w = cz - gap;
    const row = Math.floor(s / n);
    const fill = s === last ? '#a9ccf2' : row === goalRow(0, n) ? '#f4cfc6' : row === goalRow(1, n) ? '#cfdbef' : '#f3deb6';
    return `<rect x="${x}" y="${y}" width="${w}" height="${w}" rx="${n === 8 ? 5 : 8}" fill="${fill}"/>` + (p ? `<g transform="translate(${x + w * 0.04} ${y + w * 0.04}) scale(${(w * 0.92) / 100})">${pieceBody(p, sideOf(p) === seat)}</g>` : '');
  });
  const size = px ? ` xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"` : '';
  return `<svg class="board-art"${size} viewBox="0 0 500 500" aria-hidden="true"><rect width="500" height="500" rx="24" fill="#a8713a"/><rect x="5" y="5" width="490" height="490" rx="20" fill="#c08b50"/>${cells.join('')}</svg>`;
}
