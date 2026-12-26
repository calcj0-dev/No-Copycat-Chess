// テストケース.md 12章：自動対戦の表と同じ数字になるか（sim/strength.js と同じ種・順番）。
// 組み合わせごとにファイルを分け、同時に動かして時間を縮めている
import { expect, it } from 'vitest';
import { playCpuGame, type Level } from '../../src/core/cpu';
import type { Side, Size } from '../../src/core/rules';

export function battle(a: Level, b: Level, n: Size, from: number, games: number, limitMs?: number): [a: number, b: number, draw: number] {
  const got: [number, number, number] = [0, 0, 0];
  for (let i = from; i < from + games; i++) {
    const st = playCpuGame([a, b], 500 + i, (i % 2) as Side, n, limitMs);
    got[st.winner === null ? 2 : st.winner === st.seatSide ? 0 : 1]++;
  }
  return got;
}
/** 5×5 は時間で区切られないので、毎回同じ数字になる（区切りは 1分にのばす） */
export const exact = (a: Level, b: Level, n: Size, games: number, want: [number, number, number], from = 0) =>
  it(`${n}×${n} ${from}〜の${games}局 ${a} 対 ${b}`, { timeout: 120000 }, () => expect(battle(a, b, n, from, games, 60000)).toEqual(want));
/** 7×7 の「つよい」は時間で区切るので、勝ち越しだけ確かめる（テストでは1手 0.15秒） */
export const mostly = (from: number) =>
  it(`7×7 つよいはふつうに勝ち越す（${from}〜）`, { timeout: 120000 }, () => expect(battle('strong', 'normal', 7, from, 5, 150)[0]).toBeGreaterThanOrEqual(3));
