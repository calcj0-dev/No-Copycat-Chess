// 照合（設計書 5章）：sim/crosscheck.py と同じ 230局を回し、sim/rules.py の答えと比べる
import { describe, expect, it } from 'vitest';
import { playCpuGame, type Level } from '../src/core/cpu';
import type { Size } from '../src/core/rules';
import cases from './fixtures/crosscheck-230.json';

describe('照合：rules.py と同じ結果', () => {
  it('230局：指した手・勝った側・終わり方・先手後手の食い違いが 0 件', { timeout: 60000 }, () => {
    expect(cases).toHaveLength(230);
    const bad = cases.filter((c) => {
      const st = playCpuGame(c.lv as (Level | 'strong6')[], c.seed, null, c.n as Size);
      return JSON.stringify([st.log, st.winner, st.reason, st.seatSide]) !== JSON.stringify([c.log, c.winner, c.reason, c.seat]);
    });
    expect(bad.map((c) => c.seed)).toEqual([]);
  });
});
