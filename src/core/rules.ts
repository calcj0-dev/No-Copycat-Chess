// ルール（設計書 3章）。sim/rules.py・sim/core.js と同じ動き。画面のことは知らない。
// マス = 段×n + 筋（段0＝先手の一番手前）。並びと手数の上限は data/config.json の boards
import config from '../data/config.json' with { type: 'json' };
import { mulberry32, type Rng } from './rng.ts';

export type Size = 5 | 8;
export type Side = 0 | 1; // 0 先手、1 後手
export type Kind = 0 | 1 | 2 | 3; // 動き：0 直進1、1 斜め1、2 直進2、3 桂馬
export type Cell = 0 | 1 | 2 | 3 | 4; // 0 空き、1 先手の駒、2 先手の王、3 後手の駒、4 後手の王
export type Last = -1 | Kind; // 相手が直前に使った動き（＝この番で使えない動き）
export type Move = [from: number, to: number, kind: Kind];
export type Reason = 'king' | 'reach' | 'nomove' | 'repeat' | 'maxply';
export type State = {
  n: Size;
  board: Cell[];
  turn: Side;
  last: Last;
  ply: number;
  seatSide: Side; // 席0（あなた／1人目）の側
  pendingReach: Side | null; // 奥の段に着いた王の側（この番で取らなければその側の勝ち）
  hist: Map<string, number>;
  over: boolean;
  winner: Side | null;
  reason: Reason | null;
  log: [from: number, to: number, kind: Kind, captured: Cell][];
  rnd: Rng;
};

export const SIZES: readonly Size[] = [5, 8];
export const KINDS: readonly Kind[] = [0, 1, 2, 3];
const OFFS: [number, number][][] = [
  [[1, 0], [-1, 0], [0, 1], [0, -1]],
  [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  [[2, 0], [-2, 0], [0, 2], [0, -2]],
  [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]],
];
const makeTargets = (n: number): number[][][] =>
  OFFS.map((os) =>
    Array.from({ length: n * n }, (_, s) =>
      os.map(([dr, dc]) => [Math.floor(s / n) + dr, (s % n) + dc] as const)
        .filter(([r, c]) => r >= 0 && r < n && c >= 0 && c < n)
        .map(([r, c]) => r * n + c),
    ),
  );
const TARGETS: Record<Size, number[][][]> = { 5: makeTargets(5), 8: makeTargets(8) };
/** targets(n)[動き][マス] ＝ 行き先の一覧 */
export const targets = (n: Size): number[][][] => TARGETS[n];

export const sizeOf = (b: readonly Cell[]): Size => (b.length === 64 ? 8 : 5);
export const sideOf = (p: Cell): Side | -1 => (p === 0 ? -1 : p < 3 ? 0 : 1);
export const kingOf = (s: Side): Cell => (s === 0 ? 2 : 4);
export const other = (s: Side): Side => (s === 0 ? 1 : 0);
export const goalRow = (s: Side, n: Size): number => (s === 0 ? n - 1 : 0);
export const maxPly = (n: Size): number => config.boards[n].maxPly;
/** 「c3」→ マス番号 */
export const squareOf = (name: string, n: Size): number => (Number(name.slice(1)) - 1) * n + 'abcdefgh'.indexOf(name[0]!);
export const squareName = (s: number, n: Size): string => 'abcdefgh'[s % n]! + (Math.floor(s / n) + 1);
/** 画面の i 番目（左上から）のマス。席0 の側が下（後手なら盤を180度回す） */
export const squareAt = (i: number, n: Size, seat: Side): number => {
  const r = Math.floor(i / n);
  const c = i % n;
  return seat === 0 ? (n - 1 - r) * n + c : r * n + (n - 1 - c);
};

export function initialBoard(n: Size): Cell[] {
  const b = Array<Cell>(n * n).fill(0);
  config.boards[n].layout.forEach((name, i) => {
    const q = squareOf(name, n);
    b[q] = i ? 1 : 2;
    b[n * n - 1 - q] = i ? 3 : 4;
  });
  return b;
}
export const positionKey = (st: Pick<State, 'board' | 'turn' | 'last'>): string => `${st.board.join('')}|${st.turn}|${st.last}`;

export function newGame(seed: number, seatSide: Side | null = null, n: Size = 5): State {
  const rnd = mulberry32(seed);
  const seat = seatSide ?? (rnd() < 0.5 ? 0 : 1);
  return stateFrom({ board: initialBoard(n), turn: 0, last: -1, ply: 0, seatSide: seat, rnd });
}
/** 途中の局面から始める（テストでも使う） */
export function stateFrom(p: Pick<State, 'board' | 'turn' | 'last' | 'ply' | 'seatSide' | 'rnd'>): State {
  const st: State = { ...p, n: sizeOf(p.board), pendingReach: null, hist: new Map(), over: false, winner: null, reason: null, log: [] };
  st.hist.set(positionKey(st), 1);
  startTurn(st);
  return st;
}

/** 動かせる手の一覧（使えない動きと、先手の最初の一手の制限を除く） */
export function gen(b: readonly Cell[], turn: Side, last: Last, ply: number): Move[] {
  const out: Move[] = [];
  const T = TARGETS[sizeOf(b)];
  for (let f = 0; f < b.length; f++) {
    if (sideOf(b[f]!) !== turn) continue;
    for (const y of KINDS) {
      if (y === last || (ply === 0 && y !== 0)) continue;
      for (const t of T[y]![f]!) if (sideOf(b[t]!) !== turn) out.push([f, t, y]);
    }
  }
  return out;
}
/** この番で相手の王を取れるか（使えない動きは使えない） */
export function canCaptureKing(b: readonly Cell[], turn: Side, last: Last): boolean {
  const k = b.indexOf(kingOf(other(turn)));
  if (k < 0) return false;
  const T = TARGETS[sizeOf(b)];
  // 動きはどれも逆向きにも行けるので、王のマスから逆にたどる
  for (const y of KINDS) if (y !== last) for (const f of T[y]![k]!) if (sideOf(b[f]!) === turn) return true;
  return false;
}
/** 今の盤で、相手の駒が side の王に届く動き（王の「！」。相手が次に使えない動きはまだ決まっていないので、4つとも数える） */
export function threatKinds(b: readonly Cell[], side: Side): Kind[] {
  const k = b.indexOf(kingOf(side));
  return k < 0 ? [] : KINDS.filter((y) => TARGETS[sizeOf(b)][y]![k]!.some((f) => sideOf(b[f]!) === other(side)));
}
export const legal = (st: State): Move[] => (st.over ? [] : gen(st.board, st.turn, st.last, st.ply));

function finish(st: State, winner: Side | null, reason: Reason): void {
  st.over = true;
  st.winner = winner;
  st.reason = reason;
}
/** 番のはじめの判定：①奥の段の王を取れなければ相手の勝ち ②動かせる手がなければ負け */
function startTurn(st: State): void {
  const s = st.turn;
  const o = other(s);
  const k = st.board.indexOf(kingOf(o));
  st.pendingReach = null;
  if (k >= 0 && Math.floor(k / st.n) === goalRow(o, st.n)) {
    if (!canCaptureKing(st.board, s, st.last)) return finish(st, o, 'reach');
    st.pendingReach = o;
  }
  if (!gen(st.board, s, st.last, st.ply).length) finish(st, o, 'nomove');
}
export function move(st: State, [f, t, y]: Move): void {
  if (!legal(st).some((m) => m[0] === f && m[1] === t && m[2] === y)) throw new Error(`動かせない手：${f},${t},${y}`);
  const s = st.turn;
  const cap = st.board[t]!;
  st.board[t] = st.board[f]!;
  st.board[f] = 0;
  st.log.push([f, t, y, cap]);
  st.ply++;
  st.last = y;
  st.turn = other(s);
  if (cap === kingOf(st.turn)) return finish(st, s, 'king');
  if (st.pendingReach !== null) return finish(st, st.pendingReach, 'reach');
  const k = positionKey(st);
  const times = (st.hist.get(k) ?? 0) + 1;
  st.hist.set(k, times);
  if (times >= 3) return finish(st, null, 'repeat');
  if (st.ply >= maxPly(st.n)) return finish(st, null, 'maxply');
  startTurn(st);
}
