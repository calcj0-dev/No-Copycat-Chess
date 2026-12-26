// CPU（D4・設計書 4章）。sim/core.js と同じ手を選ぶ。乱数を使う順番を変えると照合が合わなくなる
import config from '../data/config.json' with { type: 'json' };
import { canCaptureKing, gen, goalRow, kingOf, move, newGame, other, sideOf, sizeOf, type Cell, type Last, type Move, type Side, type Size, type State } from './rules.ts';
import { mulberry32, type Rng } from './rng.ts';

export type Level = 'easy' | 'normal' | 'strong';
export const LEVELS: readonly Level[] = ['easy', 'normal', 'strong'];
export type View = Pick<State, 'board' | 'turn' | 'last' | 'ply' | 'rnd'>;
/** depth：何手先まで読んだか（読まずに決めた手は 0） */
export type Thought = { move: Move; depth: number };
export type WorkerRequest = Omit<View, 'rnd'> & { id: number; seed: number };
export type WorkerReply = Thought & { id: number; ms: number };

const W = 10000; // 勝ちの点
const INF = 30000;
const EASY_RANDOM = config.cpu.easy.randomRate === 0.3333 ? 1 / 3 : config.cpu.easy.randomRate; // 0.3333 は「3分の1」
const { maxDepth, timeLimitMs } = config.cpu.strong;
type Counter = { n: number; deadline: number };
class Timeout extends Error {}

/** 形勢：駒の数の差×100。7×7 は王の進み具合の差も足す（V1） */
export function material(b: readonly Cell[], s: Side): number {
  let v = 0;
  for (const p of b) if (p) v += sideOf(p) === s ? 100 : -100;
  const n = sizeOf(b);
  const kw = config.boards[n].kingWeight;
  if (kw) {
    const prog = (x: Side) => {
      const r = Math.floor(b.indexOf(kingOf(x)) / n);
      return x === 0 ? r : n - 1 - r;
    };
    v += kw * (prog(s) - prog(other(s)));
  }
  return v;
}

function ab(b: Cell[], s: Side, last: Last, d: number, a: number, beta: number, ply: number, ctr: Counter): number {
  if ((++ctr.n & 1023) === 0 && Date.now() > ctr.deadline) throw new Timeout();
  if (canCaptureKing(b, s, last)) return W - ply - 1;
  const o = other(s);
  const n = sizeOf(b);
  if (Math.floor(b.indexOf(kingOf(o)) / n) === goalRow(o, n)) return -(W - ply);
  if (d <= 0) return material(b, s);
  const ms = gen(b, s, last, 1);
  if (!ms.length) return -(W - ply);
  const caps: Move[] = [];
  const rest: Move[] = [];
  for (const m of ms) (b[m[1]] ? caps : rest).push(m); // 取る手を先に読む
  let best = -INF;
  for (const [f, t, y] of caps.concat(rest)) {
    const cp = b[t]!;
    b[t] = b[f]!;
    b[f] = 0;
    const v = -ab(b, o, y, d - 1, -beta, -a, ply + 1, ctr);
    b[f] = b[t]!;
    b[t] = cp;
    if (v > best) best = v;
    if (v > a) a = v;
    if (a >= beta) break;
  }
  return best;
}
function shuffled(rnd: Rng, xs: readonly Move[]): Move[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
function searchRoot(view: View, ms: Move[], depth: number, ctr: Counter): [Move, number] {
  const b = view.board.slice();
  let best = -INF;
  let bm = ms[0]!;
  for (const m of ms) {
    const [f, t, y] = m;
    const cp = b[t]!;
    b[t] = b[f]!;
    b[f] = 0;
    const v = -ab(b, other(view.turn), y, depth - 1, -INF, -best, 1, ctr);
    b[f] = b[t]!;
    b[t] = cp;
    if (v > best) [best, bm] = [v, m];
  }
  return [bm, best];
}
/** 決まった深さまで読む（時間の区切りなし） */
function pickDepth(view: View, ms: Move[], depth: number): Thought {
  return { move: searchRoot(view, shuffled(view.rnd, ms), depth, { n: 0, deadline: Infinity })[0], depth };
}
/** つよい：1手ずつ深くし、時間が来たら読み終えた深さの手 */
function pickTimed(view: View, moves: Move[], limitMs: number): Thought {
  const ms = shuffled(view.rnd, moves);
  const ctr: Counter = { n: 0, deadline: Date.now() + limitMs };
  let out: Thought = { move: ms[0]!, depth: 0 };
  for (let d = 1; d <= maxDepth; d++) {
    try {
      const [m, v] = searchRoot(view, ms, d, ctr);
      out = { move: m, depth: d };
      if (Math.abs(v) > W - 200) break; // 勝ち負けが読めた
    } catch (e) {
      if (!(e instanceof Timeout)) throw e;
      break;
    }
  }
  return out;
}

/** strong6 は照合用（時間の区切りなしの6手読み） */
export function cpuMove(view: View, level: Level | 'strong6', limitMs: number = timeLimitMs): Thought {
  const ms = gen(view.board, view.turn, view.last, view.ply);
  const kill = ms.find((m) => view.board[m[1]] === kingOf(other(view.turn)));
  if (kill) return { move: kill, depth: 0 };
  if (level === 'easy') {
    if (view.rnd() < EASY_RANDOM) return { move: ms[Math.floor(view.rnd() * ms.length)]!, depth: 0 };
    return pickDepth(view, ms, config.cpu.easy.depth);
  }
  if (level === 'normal') return pickDepth(view, ms, config.cpu.normal.depth);
  if (level === 'strong6') return pickDepth(view, ms, 6);
  return pickTimed(view, ms, limitMs);
}
export const thinkFor = ({ id, seed, ...view }: WorkerRequest): Thought & { id: number } => ({ id, ...cpuMove({ ...view, rnd: mulberry32(seed) }, 'strong') });

/** CPU どうしの対局（levels[0] が席0） */
export function playCpuGame(levels: readonly (Level | 'strong6')[], seed: number, seatSide: Side | null = null, n: Size = 5, limitMs?: number): State {
  const st = newGame(seed, seatSide, n);
  while (!st.over) move(st, cpuMove(st, levels[st.turn === st.seatSide ? 0 : 1]!, limitMs).move);
  return st;
}
