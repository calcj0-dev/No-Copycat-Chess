// 強さと考える時間の確認：CPU どうしの自動対戦。使い方：node strength.js [局数] [盤 5|7]
const R = require('./core.js'); const N = +process.argv[2] || 100, BN = +process.argv[3] || 5;
const J = { easy: 'やさしい', normal: 'ふつう', strong: 'つよい' };
const pairs = [['normal', 'easy'], ['strong', 'easy'], ['strong', 'normal']];
const out = []; let worst = 0, depths = {};
for (const [a, b] of pairs) {
  let wa = 0, wb = 0, d = 0, plies = 0;
  for (let i = 0; i < N; i++) {
    const st = R.newGame(500 + i, i % 2, BN); const lv = [a, b];
    while (!st.over) { const seat = st.turn === st.seatSide ? 0 : 1; const t = Date.now(); const m = R.cpuMove(st, lv[seat]); const ms = Date.now() - t;
      if (lv[seat] === 'strong') { worst = Math.max(worst, ms); depths[st.lastSearch ? st.lastSearch.depth : 'k'] = (depths[st.lastSearch ? st.lastSearch.depth : 'k'] || 0) + 1; st.lastSearch = null; }
      R.move(st, m); }
    plies += st.ply; if (st.winner === null) d++; else if (st.winner === st.seatSide) wa++; else wb++;
  }
  out.push({ a: J[a], b: J[b], wa, wb, d, avgPly: +(plies / N).toFixed(1) });
}
// 先手・後手の釣り合い（つよい同士）
let s0 = 0, s1 = 0, dr = 0;
for (let i = 0; i < Math.min(N, BN === 7 ? 0 : 60); i++) { const st = R.playCpuGame(['strong', 'strong'], 900 + i, 0, BN); if (st.winner === 0) s0++; else if (st.winner === 1) s1++; else dr++; }
console.log(JSON.stringify({ N, out, board: BN, strongVsStrong: { games: Math.min(N, BN === 7 ? 0 : 60), senteWins: s0, goteWins: s1, draws: dr }, worstStrongMoveMs: worst, depthReached: depths }));
