// 7×7 の釣り合い：同じ深さの CPU どうし。使い方：node sim/balance.mjs 400 4 d1,b1,c1,e1,f1,a2,g2:10 （局数 深さ 並び:王の進み具合の重み。並びはいくつでも）
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
const N = 7;
if (isMainThread) {
  const [games, depth, ...cfg] = process.argv.slice(2); const jobs = [], res = {};
  for (let g = 0; g < +games; g++) for (const c of cfg) jobs.push({ g, depth: +depth, c });
  const t = Date.now(); let i = 0;
  await Promise.all(Array.from({ length: 10 }, () => new Promise((ok) => { const w = new Worker(fileURLToPath(import.meta.url));
    const next = () => (i < jobs.length ? w.postMessage(jobs[i++]) : (w.terminate(), ok()));
    w.on('message', (r) => { const x = (res[r.c] ??= { sente: 0, gote: 0, draw: 0, ply: 0, short: 0, reach: 0, n: 0 }); x.n++; x.ply += r.ply; x[r.winner === null ? 'draw' : r.winner ? 'gote' : 'sente']++; if (r.ply < 10) x.short++; if (r.reason === 'reach') x.reach++; next(); }); next(); })));
  for (const c of cfg) { const x = res[c]; console.log(`深さ${depth} ${c}：先手 ${(x.sente / x.n * 100).toFixed(1)}% 後手 ${(x.gote / x.n * 100).toFixed(1)}% 引分 ${(x.draw / x.n * 100).toFixed(1)}% 平均 ${(x.ply / x.n).toFixed(1)}手 10手未満 ${x.short} 奥の段勝ち ${x.reach}（${x.n}局）`); }
  console.log(`${((Date.now() - t) / 1000).toFixed(0)}秒`);
} else {
  const { mulberry32 } = await import('../src/core/rng.ts');
  const O = [[[1,0],[-1,0],[0,1],[0,-1]], [[1,1],[1,-1],[-1,1],[-1,-1]], [[2,0],[-2,0],[0,2],[0,-2]], [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]];
  const T = O.map((os) => Array.from({ length: N * N }, (_, s) => os.map(([a, b]) => [(s / N | 0) + a, s % N + b]).filter(([r, c]) => r >= 0 && r < N && c >= 0 && c < N).map(([r, c]) => r * N + c)));
  const side = [-1, 0, 0, 1, 1]; const row = (q) => (q / N) | 0;
  let b, K, mat, kw;
  const kills = (s, last) => { const k = K[1 - s]; for (let y = 0; y < 4; y++) if (y !== last) for (const f of T[y][k]) if (side[b[f]] === s) return true; return false; };
  const gen = (s, last, first) => { const caps = [], rest = []; for (let f = 0; f < N * N; f++) if (side[b[f]] === s) for (let y = 0; y < 4; y++) { if (y === last || (first && y)) continue; for (const t of T[y][f]) { const p = side[b[t]]; if (p !== s) (p < 0 ? rest : caps).push(f | t << 6 | y << 12); } } return caps.concat(rest); };
  const far = (s) => row(K[s]) === (s ? 0 : N - 1);
  const ev = (s) => { const v = 100 * mat + kw * (row(K[0]) - (N - 1 - row(K[1]))); return s ? -v : v; };
  const doM = (m, s) => { const f = m & 63, t = m >> 6 & 63, c = b[t]; b[t] = b[f]; b[f] = 0; if (K[s] === f) K[s] = t; if (c) mat += s ? -1 : 1; return c; };
  const undo = (m, s, c) => { const f = m & 63, t = m >> 6 & 63; b[f] = b[t]; b[t] = c; if (K[s] === t) K[s] = f; if (c) mat -= s ? -1 : 1; };
  const ab = (s, last, d, a, B, ply) => { if (kills(s, last)) return 9999 - ply; if (far(1 - s)) return ply - 10000; if (d <= 0) return ev(s); let best = -30000; for (const m of gen(s, last, false)) { const c = doM(m, s); const v = -ab(1 - s, m >> 12, d - 1, -B, -a, ply + 1); undo(m, s, c); if (v > best) best = v; if (v > a) a = v; if (a >= B) break; } return best; };
  parentPort.on('message', ({ g, depth, c }) => {
    const [lay, w] = c.split(':'); kw = +w; mat = 0; b = Array(N * N).fill(0); K = [0, 0];
    lay.split(',').forEach((q, i) => { const s = (q[1] - 1) * N + 'abcdefg'.indexOf(q[0]); b[s] = i ? 1 : 2; b[N * N - 1 - s] = i ? 3 : 4; if (!i) K = [s, N * N - 1 - s]; });
    const rnd = mulberry32(7000 + g), hist = new Map(); let s = 0, last = -1, ply = 0, winner = null, reason = 'draw';
    for (;;) {
      if (kills(s, last)) { ply++; winner = s; reason = 'king'; break; }
      if (far(1 - s)) { winner = 1 - s; reason = 'reach'; break; }
      const ms = gen(s, last, ply === 0); for (let i = ms.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ms[i], ms[j]] = [ms[j], ms[i]]; }
      let best = -30000, bm = ms[0]; for (const m of ms) { const cp = doM(m, s); const v = -ab(1 - s, m >> 12, depth - 1, -30000, -best, 1); undo(m, s, cp); if (v > best) { best = v; bm = m; } }
      doM(bm, s); last = bm >> 12; s = 1 - s; ply++; const k = b.join('') + s + last, n = (hist.get(k) ?? 0) + 1; hist.set(k, n); if (n >= 3 || ply >= 300) break;
    }
    parentPort.postMessage({ c, winner, reason, ply });
  });
}
