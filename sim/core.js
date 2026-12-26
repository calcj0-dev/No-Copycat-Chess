// IDEA-078 まねっこ禁止将棋 ルールと CPU（sim/rules.py と同じ動き。本番は src/core/*.ts）
// 盤は 5×5 か 8×8。マス = 段×n+筋（段0＝先手の一番手前）。駒 0空き 1先手の駒 2先手の王 3後手の駒 4後手の王。動き 0直進1 1斜め1 2直進2 3桂馬
const Rules = (() => {
  const OFFS = [[[1,0],[-1,0],[0,1],[0,-1]], [[1,1],[1,-1],[-1,1],[-1,-1]], [[2,0],[-2,0],[0,2],[0,-2]], [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]];
  const TG = {};
  function targets(n) { if (!TG[n]) TG[n] = OFFS.map(os => [...Array(n * n).keys()].map(s => { const r = Math.floor(s / n), c = s % n, o = []; for (const [dr, dc] of os) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < n && cc >= 0 && cc < n) o.push(rr * n + cc); } return o; })); return TG[n]; }
  const TARGETS = targets(5);
  const LAYOUT = { 5: ['c1', 'b1', 'd1', 'a2', 'e2'], 8: ['e1', 'b1', 'c1', 'd1', 'f1', 'g1', 'a2', 'h2'] };   // 先手。最初が王。後手は点対称（V1）
  const MAX_PLY = { 5: 200, 8: 300 }, KING_WEIGHT = { 5: 0, 8: 10 }, W = 10000;
  const nof = b => b.length === 64 ? 8 : 5;
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const sideOf = p => p === 1 || p === 2 ? 0 : p === 3 || p === 4 ? 1 : -1;
  const kingOf = s => s === 0 ? 2 : 4;
  const goalRow = (s, n = 5) => s === 0 ? n - 1 : 0;
  function initialBoard(n = 5) { const b = Array(n * n).fill(0); LAYOUT[n].forEach((nm, i) => { const q = (parseInt(nm.slice(1)) - 1) * n + 'abcdefgh'.indexOf(nm[0]); b[q] = i ? 1 : 2; b[n * n - 1 - q] = i ? 3 : 4; }); return b; }
  const key = st => st.board.join('') + '|' + st.turn + '|' + st.last;
  function newGame(seed, firstSide = null, n = 5) {
    const rnd = mulberry32(seed); if (firstSide === null) firstSide = rnd() < 0.5 ? 0 : 1;
    const st = { board: initialBoard(n), n, turn: 0, last: -1, ply: 0, over: false, winner: null, reason: null, seatSide: firstSide, hist: new Map(), log: [], _rnd: rnd, pendingReach: null };
    st.hist.set(key(st), 1); startTurn(st); return st;
  }
  function gen(b, turn, last, ply) {
    const out = [], T = targets(nof(b));
    for (let f = 0; f < b.length; f++) { if (sideOf(b[f]) !== turn) continue;
      for (let y = 0; y < 4; y++) { if (y === last) continue; if (ply === 0 && y !== 0) continue;
        for (const t of T[y][f]) { if (sideOf(b[t]) === turn) continue; out.push([f, t, y]); } } }
    return out;
  }
  function canCaptureKing(b, turn, last) {
    const k = b.indexOf(kingOf(1 - turn)); if (k < 0) return false; const T = targets(nof(b));
    for (let f = 0; f < b.length; f++) { if (sideOf(b[f]) !== turn) continue; for (let y = 0; y < 4; y++) { if (y === last) continue; if (T[y][f].includes(k)) return true; } }
    return false;
  }
  function finish(st, w, r) { st.over = true; st.winner = w; st.reason = r; }
  function startTurn(st) {
    const b = st.board, s = st.turn, ok = kingOf(1 - s), ki = b.indexOf(ok);
    const n = nof(b);
    if (ki >= 0 && Math.floor(ki / n) === goalRow(1 - s, n)) { if (!canCaptureKing(b, s, st.last)) return finish(st, 1 - s, 'reach'); st.pendingReach = 1 - s; }
    else st.pendingReach = null;
    if (!gen(b, s, st.last, st.ply).length) return finish(st, 1 - s, 'nomove');
  }
  const legal = st => st.over ? [] : gen(st.board, st.turn, st.last, st.ply);
  function move(st, m) {
    const [f, t, y] = m;
    if (st.over || !legal(st).some(x => x[0] === f && x[1] === t && x[2] === y)) throw Error('illegal ' + m);
    const b = st.board, s = st.turn, cap = b[t];
    b[t] = b[f]; b[f] = 0; st.log.push([f, t, y, cap]);
    st.ply++; st.last = y; st.turn = 1 - s;
    if (cap === kingOf(1 - s)) return finish(st, s, 'king');
    if (st.pendingReach !== null) return finish(st, st.pendingReach, 'reach');
    const k = key(st), n = (st.hist.get(k) || 0) + 1; st.hist.set(k, n);
    if (n >= 3) return finish(st, null, 'repeat');
    if (st.ply >= MAX_PLY[nof(b)]) return finish(st, null, 'maxply');
    startTurn(st);
  }
  const threatened = (b, side, lastForOpp) => canCaptureKing(b, 1 - side, lastForOpp);
  // ---------- CPU ----------
  function material(b, s) {
    let m = 0; for (const p of b) { const q = sideOf(p); if (q === s) m++; else if (q === 1 - s) m--; }
    let v = 100 * m; const n = nof(b), kw = KING_WEIGHT[n];
    if (kw) { const prog = x => { const r = Math.floor(b.indexOf(kingOf(x)) / n); return x === 0 ? r : n - 1 - r; }; v += kw * (prog(s) - prog(1 - s)); }
    return v;
  }
  const TIMEOUT = {};
  function ab(b, s, last, d, a, beta, ply, ctr) {
    ctr.n++; if (ctr.deadline && (ctr.n & 1023) === 0 && Date.now() > ctr.deadline) throw TIMEOUT;
    if (canCaptureKing(b, s, last)) return W - ply - 1;
    const n = nof(b);
    if (Math.floor(b.indexOf(kingOf(1 - s)) / n) === goalRow(1 - s, n)) return -(W - ply);
    if (d <= 0) return material(b, s);
    const ms = gen(b, s, last, 1); if (!ms.length) return -(W - ply);
    const caps = [], rest = []; for (const m of ms) (sideOf(b[m[1]]) === 1 - s ? caps : rest).push(m);
    let best = -30000;
    for (const [f, t, y] of caps.concat(rest)) {
      const cp = b[t]; b[t] = b[f]; b[f] = 0;
      const v = -ab(b, 1 - s, y, d - 1, -beta, -a, ply + 1, ctr);
      b[f] = b[t]; b[t] = cp;
      if (v > best) best = v; if (v > a) a = v; if (a >= beta) break;
    }
    return best;
  }
  function shuffled(rnd, xs) { xs = xs.slice(); for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; } return xs; }
  function searchRoot(st, ms, depth, ctr) {
    const b = st.board.slice(), s = st.turn; let best = -30000, bm = ms[0];
    for (const [f, t, y] of ms) {
      let v; if (b[t] === kingOf(1 - s)) v = W;
      else { const cp = b[t]; b[t] = b[f]; b[f] = 0; v = -ab(b, 1 - s, y, depth - 1, -30000, -best, 1, ctr); b[f] = b[t]; b[t] = cp; }
      if (v > best) { best = v; bm = [f, t, y]; }
    }
    return [bm, best];
  }
  function pick(st, depth, ms) { return searchRoot(st, shuffled(st._rnd, ms || legal(st)), depth, { n: 0 })[0]; }
  // つよい：1手ずつ深くし、時間が来たら読み終えた深さの手（D4）
  function pickTimed(st, maxDepth, ms, limitMs) {
    ms = shuffled(st._rnd, ms); const ctr = { n: 0, deadline: Date.now() + limitMs }; let bm = ms[0], depth = 0;
    for (let d = 1; d <= maxDepth; d++) {
      try { const [m, v] = searchRoot(st, ms, d, ctr); bm = m; depth = d; if (Math.abs(v) > W - 200) break; } catch (e) { if (e !== TIMEOUT) throw e; break; }
    }
    st.lastSearch = { depth, nodes: ctr.n }; return bm;
  }
  function cpuMove(st, level, limitMs = 1500) {
    const ms = legal(st), rnd = st._rnd, b = st.board, s = st.turn;
    const kills = ms.filter(m => b[m[1]] === kingOf(1 - s)); if (kills.length) return kills[0];
    if (level === 'easy') { if (rnd() < 1 / 3) return ms[Math.floor(rnd() * ms.length)]; return pick(st, 1, ms); }
    if (level === 'normal') return pick(st, 3, ms);
    if (level === 'strong6') return pick(st, 6, ms);      // テスト用：時間の区切りなし
    return pickTimed(st, 6, ms, limitMs);
  }
  function playCpuGame(levels, seed, firstSide = null, n = 5) {
    const st = newGame(seed, firstSide, n);
    while (!st.over) { const seat = st.turn === st.seatSide ? 0 : 1; move(st, cpuMove(st, levels[seat])); }
    return st;
  }
  return { OFFS, TARGETS, targets, LAYOUT, MAX_PLY, mulberry32, sideOf, kingOf, goalRow, initialBoard, newGame, gen, canCaptureKing, legal, move, threatened, cpuMove, playCpuGame, pick };
})();
if (typeof module !== 'undefined') module.exports = Rules;
