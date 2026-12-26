// 「つよい」の1手は 1.5 秒で区切る（D4）
import { expect, it } from 'vitest';
import { cpuMove } from '../../src/core/cpu';
import { move, newGame } from '../../src/core/rules';

it.each([5, 7] as const)('%s×%s：つよいの1手が 1.5 秒ほどで終わる', { timeout: 30000 }, (n) => {
  const st = newGame(3, 0, n);
  for (let i = 0; i < 8 && !st.over; i++) {
    const t = Date.now();
    const r = cpuMove(st, 'strong');
    expect(Date.now() - t).toBeLessThan(1700);
    move(st, r.move);
  }
});
