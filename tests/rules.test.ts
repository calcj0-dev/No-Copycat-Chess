// テストケース.md 1〜11・13章
import { describe, expect, it } from 'vitest';
import { cpuMove, material } from '../src/core/cpu';
import { mulberry32 } from '../src/core/rng';
import { canCaptureKing, gen, initialBoard, legal, maxPly, move, newGame, positionKey, squareAt, squareOf, stateFrom, targets, threatKinds, type Cell, type Kind, type Last, type Side, type Size, type State } from '../src/core/rules';

const [S1, D1, S2, KN] = [0, 1, 2, 3] as const;
const sq = (s: string, n: Size = 5) => squareOf(s, n);
function pos(pieces: Record<string, Cell>, turn: Side = 0, last: Last = -1, n: Size = 5, ply = 5): State {
  const board = Array<Cell>(n * n).fill(0);
  for (const [k, p] of Object.entries(pieces)) board[sq(k, n)] = p;
  return stateFrom({ board, turn, last, ply, seatSide: 0, rnd: mulberry32(1) });
}
const has = (st: State, a: string, b: string, y?: Kind) => legal(st).some((m) => m[0] === sq(a) && m[1] === sq(b) && (y === undefined || m[2] === y));
const go = (st: State, a: string, b: string, y: Kind) => move(st, [sq(a, st.n), sq(b, st.n), y]);
const end = (st: State) => [st.over, st.winner, st.reason];

describe('1 はじめ・2 最初の一手', () => {
  it('並び・手番・使えない動きはまだない', () => {
    const st = newGame(1, 0);
    expect(st.board).toEqual(pos({ c1: 2, b1: 1, d1: 1, a2: 1, e2: 1, c5: 4, b5: 3, d5: 3, a4: 3, e4: 3 }).board);
    expect([st.turn, st.last]).toEqual([0, -1]);
  });
  it('先手・後手はランダム（D5）', () => {
    const c = Array.from({ length: 1000 }, (_, i) => newGame(i + 1).seatSide as number).reduce((a, b) => a + b, 0);
    expect(c).toBe(496); // 参照実装と同じ
  });
  it('先手の最初の一手は直進1だけ、後手は直進1以外の3つ', () => {
    const st = newGame(1, 0);
    expect(legal(st)).toHaveLength(11);
    expect(legal(st).every((m) => m[2] === S1)).toBe(true);
    go(st, 'a2', 'a3', S1);
    expect(new Set(legal(st).map((m) => m[2]))).toEqual(new Set([D1, S2, KN]));
  });
});

describe('3 動き・4 とびこえ', () => {
  it('真ん中は20マス、隅は7マス', () => {
    const to = legal(pos({ c3: 1, a1: 2, e5: 4 })).filter((m) => m[0] === sq('c3')).map((m) => m[1]);
    expect(new Set(to)).toEqual(new Set('c4 c2 b3 d3 b4 d4 b2 d2 c5 c1 a3 e3 b5 d5 a4 e4 b1 d1 a2 e2'.split(' ').map((s) => sq(s))));
    expect(legal(pos({ a1: 1, e1: 2, e5: 4 })).filter((m) => m[0] === sq('a1'))).toHaveLength(7);
  });
  it('自分の駒のマスには行けない', () => expect(has(pos({ c3: 1, c4: 1, a1: 2, e5: 4 }), 'c3', 'c4')).toBe(false));
  it('直進2は相手の駒も自分の駒もとびこす', () => {
    for (const p of [1, 3] as const) expect(has(pos({ c1: 1, c2: p, a1: 2, e5: 4 }), 'c1', 'c3', S2)).toBe(true);
  });
  it('桂馬はまわりが埋まっていてもとびこす', () => {
    const st = pos({ b1: 1, b2: 3, c2: 3, a2: 1, a1: 2, e5: 4 });
    expect(has(st, 'b1', 'c3', KN) && has(st, 'b1', 'a3', KN)).toBe(true);
  });
  it('とびこした駒は取られず、行き先の駒だけ取る', () => {
    const st = pos({ c1: 1, c2: 3, c3: 3, a1: 2, e5: 4 });
    go(st, 'c1', 'c3', S2);
    expect([st.board[sq('c2')], st.board[sq('c3')]]).toEqual([3, 1]);
  });
});

describe('5 使えない動き・6 取る', () => {
  it('相手が直前に使った動きは使えない（20 → 12 マス）', () => {
    const st = pos({ c3: 1, a1: 2, e5: 4 }, 0, KN);
    expect(legal(st).every((m) => m[2] !== KN)).toBe(true);
    expect(legal(st).filter((m) => m[0] === sq('c3'))).toHaveLength(12);
  });
  it('禁止された動きでは王を取れない。別の動きが禁止なら取れる', () => {
    const p = { c3: 1, a1: 2, b5: 4, e5: 3 } as const;
    const no = pos(p, 0, KN);
    expect(has(no, 'c3', 'b5') || canCaptureKing(no.board, 0, KN)).toBe(false);
    expect(() => go(no, 'c3', 'b5', KN)).toThrow();
    const ok = pos(p, 0, S1);
    expect(has(ok, 'c3', 'b5', KN) && canCaptureKing(ok.board, 0, S1)).toBe(true);
  });
  it('自分が使った動きが、次の相手の番で使えなくなる', () => {
    const st = pos({ c3: 1, a1: 2, e5: 4, e4: 3 }, 0, KN);
    go(st, 'c3', 'c4', S1);
    expect(st.last).toBe(S1);
    expect(legal(st).every((m) => m[2] !== S1)).toBe(true);
  });
  it('駒を取る・王を取れば勝ち', () => {
    const a = pos({ c3: 1, c4: 3, a1: 2, e5: 4, a5: 3 });
    go(a, 'c3', 'c4', S1);
    expect([a.board.filter((p) => p === 3).length, a.over]).toEqual([1, false]);
    const b = pos({ c3: 1, c4: 4, a1: 2, a5: 3 });
    go(b, 'c3', 'c4', S1);
    expect(end(b)).toEqual([true, 0, 'king']);
  });
});

describe('7 奥の段', () => {
  it('相手が取れなければすぐ勝ち', () => {
    const st = pos({ c4: 2, a1: 1, e2: 4, e1: 3 });
    go(st, 'c4', 'c5', S1);
    expect(end(st)).toEqual([true, 0, 'reach']);
  });
  it('取られれば負け、取らなければ勝ち', () => {
    const make = () => {
      const st = pos({ c4: 2, a1: 1, e5: 4, d4: 3 });
      go(st, 'c4', 'c5', S1);
      expect([st.over, st.pendingReach]).toEqual([false, 0]);
      return st;
    };
    const a = make();
    go(a, 'd4', 'c5', D1);
    expect(end(a)).toEqual([true, 1, 'king']);
    const b = make();
    move(b, legal(b).find((m) => m[1] !== sq('c5'))!);
    expect(end(b)).toEqual([true, 0, 'reach']);
  });
  it('取れる動きがちょうど使えない動きなら、王の側の勝ち', () => {
    const st = pos({ c4: 2, a1: 1, e3: 4, b5: 3 });
    go(st, 'c4', 'c5', S1);
    expect(end(st)).toEqual([true, 0, 'reach']);
  });
  it('後手の奥は1段', () => {
    const st = pos({ c2: 4, a5: 3, e3: 2, e5: 1 }, 1);
    go(st, 'c2', 'c1', S1);
    expect(end(st)).toEqual([true, 1, 'reach']);
  });
});

describe('8 同じ局面・9 動かせる手がない・10 王の印・11 CPU', () => {
  it('同じ局面3回で引き分け（9手目）。使えない動きが違えば別の局面', () => {
    const st = pos({ a1: 2, b1: 1, e5: 4, d5: 3 });
    const seq = [['b1', 'b2', S1], ['d5', 'd3', S2], ['b2', 'b1', S1], ['d3', 'd5', S2]] as const;
    let n = 0;
    while (!st.over && n < 20) {
      const [a, b, y] = seq[n++ % 4]!;
      go(st, a, b, y);
    };
    expect([n, ...end(st)]).toEqual([9, true, null, 'repeat']);
    const b = initialBoard(5);
    expect(positionKey({ board: b, turn: 0, last: 0 })).not.toBe(positionKey({ board: b, turn: 0, last: 1 }));
  });
  it('動かせる手がなければ負け（駒が無い側の番で確かめる）。実際の対局では起きない', () => {
    expect(end(pos({ e5: 4, d5: 3 }, 0))).toEqual([true, 1, 'nomove']);
    const corner = targets(5).map((t) => t[0]!.length);
    expect(corner.reduce((a, b) => a + b)).toBe(7);
    expect(7 - Math.max(...corner)).toBeGreaterThanOrEqual(5);
  });
  it('王に届く動き', () => {
    const b = pos({ c1: 2, c3: 3, a5: 4, e5: 1 }).board;
    expect(threatKinds(b, 0)).toEqual([S2]);
    expect(canCaptureKing(b, 1, S1)).toBe(true);
    expect(canCaptureKing(b, 1, S2)).toBe(false);
  });
  it('どの強さでも王を取れれば取る', () => {
    for (const lv of ['easy', 'normal', 'strong'] as const) for (let s = 1; s < 5; s++) expect(cpuMove({ ...pos({ c3: 1, c4: 4, a1: 2, a5: 3 }), rnd: mulberry32(s) }, lv).move).toEqual([sq('c3'), sq('c4'), S1]);
  });
  it('ふつうは、王をねらう駒を取って守る', () => {
    for (let s = 1; s < 6; s++) expect(cpuMove({ ...pos({ a1: 2, b1: 1, b2: 3, e5: 4 }), rnd: mulberry32(s) }, 'normal').move[1]).toBe(sq('b2'));
  });
});

describe('13 8×8版・盤の向き', () => {
  it('並び（点対称）と最初の一手', () => {
    const p: Record<string, Cell> = { e1: 2, d8: 4 };
    for (const s of 'b1 c1 d1 f1 g1 a2 h2'.split(' ')) p[s] = 1;
    for (const s of 'g8 f8 e8 c8 b8 h7 a7'.split(' ')) p[s] = 3;
    expect(initialBoard(8)).toEqual(pos(p, 0, -1, 8).board);
    expect(legal(newGame(1, 0, 8)).every((m) => m[2] === S1)).toBe(true);
  });
  it('8段が先手の奥の段', () => {
    const st = pos({ d7: 2, a1: 1, h3: 4, h2: 3 }, 0, -1, 8);
    go(st, 'd7', 'd8', S1);
    expect(end(st)).toEqual([true, 0, 'reach']);
  });
  it('形勢は 8×8 だけ王の進み具合も見る', () => {
    expect(material(initialBoard(8), 0)).toBe(0);
    expect(material(pos({ a3: 2, h8: 4 }, 0, -1, 8).board, 0)).toBe(20);
    expect(material(pos({ a3: 2, e5: 4 }).board, 0)).toBe(0);
  });
  it.each([[5, 200], [8, 300]] as const)('%s×%s：手数の上限で引き分け', (n, max) => {
    expect(maxPly(n)).toBe(max);
    const st = pos({ a1: 2, b1: 1, e5: 4, d5: 3 }, 0, -1, n, max - 1);
    move(st, [sq('b1', n), sq('b2', n), S1]);
    expect(end(st)).toEqual([true, null, 'maxply']);
  });
  it('自分の側が下（後手なら180度回る）', () => {
    expect([squareAt(0, 5, 0), squareAt(24, 5, 0), squareAt(0, 5, 1), squareAt(24, 5, 1)]).toEqual([sq('a5'), sq('e1'), sq('e1'), sq('a5')]);
    expect(gen(initialBoard(5), 1, 0, 1).length).toBeGreaterThan(0);
  });
});
