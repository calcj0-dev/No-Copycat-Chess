"""IDEA-078 まねっこ禁止将棋 ルールと CPU の参照実装（正しさの基準）。sim/core.js と同じ動き。
盤は 5×5 か 8×8（V1）。マス番号 = 段×n + 筋。段 0 が先手の一番手前（1段）、段 n-1 が後手の一番手前。
駒：0 空き、1 先手の駒、2 先手の王、3 後手の駒、4 後手の王。手番 0＝先手、1＝後手。
動き：0 直進1、1 斜め1、2 直進2、3 桂馬。
"""
OFFS = [
    [(1, 0), (-1, 0), (0, 1), (0, -1)],
    [(1, 1), (1, -1), (-1, 1), (-1, -1)],
    [(2, 0), (-2, 0), (0, 2), (0, -2)],
    [(1, 2), (2, 1), (-1, 2), (-2, 1), (1, -2), (2, -1), (-1, -2), (-2, -1)],
]
MOVE_NAMES = ['straight1', 'diagonal1', 'straight2', 'knight']
_TG = {}
def targets(n):
    """TARGETS[動き][マス] ＝ 行き先の一覧（盤の大きさ n ごとに作って覚えておく）"""
    if n not in _TG:
        T = [[[] for _ in range(n * n)] for _ in range(4)]
        for y in range(4):
            for s in range(n * n):
                r, c = divmod(s, n)
                for dr, dc in OFFS[y]:
                    rr, cc = r + dr, c + dc
                    if 0 <= rr < n and 0 <= cc < n: T[y][s].append(rr * n + cc)
        _TG[n] = T
    return _TG[n]
TARGETS = targets(5)
LAYOUT = {5: ['c1', 'b1', 'd1', 'a2', 'e2'], 8: ['e1', 'b1', 'c1', 'd1', 'f1', 'g1', 'a2', 'h2']}   # 先手。最初が王。後手は点対称
MAX_PLY = {5: 200, 8: 300}   # 安全のための上限（仮 K）。超えたら引き分け
KING_WEIGHT = {5: 0, 8: 10}  # CPU の形勢判断：王の進み具合の重み（8×8 だけ）

def mulberry32(a):
    a &= 0xffffffff
    def rnd():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xffffffff
        t = a
        t = ((t ^ (t >> 15)) * (1 | t)) & 0xffffffff
        t = (t + (((t ^ (t >> 7)) * (61 | t)) & 0xffffffff) ^ t) & 0xffffffff
        return ((t ^ (t >> 14)) & 0xffffffff) / 4294967296
    return rnd

def side_of(p): return 0 if p in (1, 2) else 1 if p in (3, 4) else -1
def king_of(side): return 2 if side == 0 else 4
def goal_row(side, n=5): return n - 1 if side == 0 else 0
def nof(b): return 8 if len(b) == 64 else 5

def initial_board(n=5):
    b = [0] * (n * n)
    for i, name in enumerate(LAYOUT[n]):
        q = (int(name[1:]) - 1) * n + 'abcdefgh'.index(name[0])
        b[q] = 2 if i == 0 else 1
        b[n * n - 1 - q] = 4 if i == 0 else 3
    return b

def new_game(seed, first_side=None, n=5):
    """first_side：人（席0）が先手なら 0、後手なら 1。指定がなければ乱数で決める（D5）。n：盤の大きさ 5 か 8"""
    rnd = mulberry32(seed)
    if first_side is None: first_side = 0 if rnd() < 0.5 else 1
    st = {'board': initial_board(n), 'n': n, 'turn': 0, 'last': -1, 'ply': 0, 'over': False, 'winner': None, 'reason': None,
          'seat_side': first_side, 'hist': {}, 'log': [], '_rnd': rnd, 'pending_reach': None}
    st['hist'][key(st)] = 1
    start_turn(st)
    return st

def key(st): return (tuple(st['board']), st['turn'], st['last'])

def gen(board, turn, last, ply):
    """動かせる手 (from, to, 動き) の一覧。順番は from 小→大、動き 0→3、行き先は TARGETS の順"""
    out = []; TG = targets(nof(board))
    for f in range(len(board)):
        if side_of(board[f]) != turn: continue
        for y in range(4):
            if y == last: continue
            if ply == 0 and y != 0: continue        # 先手の最初の一手は直進1だけ
            for t in TG[y][f]:
                if side_of(board[t]) == turn: continue
                out.append((f, t, y))
    return out

def can_capture_king(board, turn, last):
    """手番の側が、相手の王をこの番で取れるか（使えない動きは使えない）"""
    k = board.index(king_of(1 - turn)) if king_of(1 - turn) in board else -1
    if k < 0: return False
    TG = targets(nof(board))
    for f in range(len(board)):
        if side_of(board[f]) != turn: continue
        for y in range(4):
            if y == last: continue
            if k in TG[y][f]: return True
    return False

def start_turn(st):
    """番のはじめの判定：①相手の王が奥の段にいて取れなければ相手の勝ち（取れるなら、この番で取らなければ相手の勝ち）②動かせる手がなければ負け"""
    b, s = st['board'], st['turn']
    ok = king_of(1 - s)
    n = nof(b)
    if ok in b and b.index(ok) // n == goal_row(1 - s, n):
        if not can_capture_king(b, s, st['last']):
            return finish(st, 1 - s, 'reach')
        st['pending_reach'] = 1 - s
    else:
        st['pending_reach'] = None
    if not gen(b, s, st['last'], st['ply']):
        return finish(st, 1 - s, 'nomove')

def finish(st, winner, reason):
    st['over'] = True; st['winner'] = winner; st['reason'] = reason

def legal(st): return [] if st['over'] else gen(st['board'], st['turn'], st['last'], st['ply'])

def move(st, m):
    f, t, y = m
    assert not st['over'] and m in legal(st), m
    b, s = st['board'], st['turn']
    captured = b[t]
    b[t] = b[f]; b[f] = 0
    st['log'].append((f, t, y, captured))
    st['ply'] += 1; st['last'] = y; st['turn'] = 1 - s
    if captured == king_of(1 - s):
        return finish(st, s, 'king')
    if st['pending_reach'] is not None:      # 奥の段の王を取らなかった
        return finish(st, st['pending_reach'], 'reach')
    k = key(st); st['hist'][k] = st['hist'].get(k, 0) + 1
    if st['hist'][k] >= 3:
        return finish(st, None, 'repeat')
    if st['ply'] >= MAX_PLY[nof(b)]:
        return finish(st, None, 'maxply')
    start_turn(st)

def threatened(board, side, last_for_opp):
    """side の王が、相手の次の番で取られる状態か（王の「！」表示に使う）"""
    return can_capture_king(board, 1 - side, last_for_opp)

# ---------- CPU（sim/shogi.c の考え方と同じ） ----------
W = 10000

def material(b, s):
    """形勢：駒の数の差×100（8×8 は王の進み具合の差×10 も足す。V1）"""
    mine = sum(1 for p in b if side_of(p) == s); theirs = sum(1 for p in b if side_of(p) == 1 - s)
    v = 100 * (mine - theirs); n = nof(b); kw = KING_WEIGHT[n]
    if kw:
        def prog(x):
            r = b.index(king_of(x)) // n
            return r if x == 0 else n - 1 - r
        v += kw * (prog(s) - prog(1 - s))
    return v

def ab(b, s, last, d, a, beta, ply, ctr):
    ctr[0] += 1
    if can_capture_king(b, s, last): return W - ply - 1
    ok = king_of(1 - s)
    n = nof(b)
    if b.index(ok) // n == goal_row(1 - s, n): return -(W - ply)
    if d <= 0: return material(b, s)
    ms = gen(b, s, last, 1)
    if not ms: return -(W - ply)
    ms.sort(key=lambda m: 0 if side_of(b[m[1]]) == 1 - s else 1)   # 取る手を先に
    best = -30000
    for f, t, y in ms:
        cap = b[t]; b[t] = b[f]; b[f] = 0
        v = -ab(b, 1 - s, y, d - 1, -beta, -a, ply + 1, ctr)
        b[f] = b[t]; b[t] = cap
        if v > best: best = v
        if v > a: a = v
        if a >= beta: break
    return best

def shuffled(rnd, xs):
    xs = list(xs)
    for i in range(len(xs) - 1, 0, -1):
        j = int(rnd() * (i + 1)); xs[i], xs[j] = xs[j], xs[i]
    return xs

def pick(st, depth, ms=None, ctr=None):
    """手を並べかえ（乱数）、depth 手読みでいちばん良い手。同じ値なら並べかえた順で先のもの"""
    b, s = list(st['board']), st['turn']
    ms = shuffled(st['_rnd'], ms if ms is not None else legal(st))
    ctr = ctr or [0]
    best, bm = -30000, ms[0]
    for f, t, y in ms:
        if b[t] == king_of(1 - s): v = W
        else:
            cap = b[t]; b[t] = b[f]; b[f] = 0
            v = -ab(b, 1 - s, y, depth - 1, -30000, -best, 1, ctr)
            b[f] = b[t]; b[t] = cap
        if v > best: best, bm = v, (f, t, y)
    return bm

def cpu_move(st, level):
    ms = legal(st); rnd = st['_rnd']; b, s = st['board'], st['turn']
    kills = [m for m in ms if b[m[1]] == king_of(1 - s)]
    if kills: return kills[0]
    if level == 'easy':
        if rnd() < 1/3: return ms[int(rnd() * len(ms))]
        return pick(st, 1, ms)
    if level == 'normal': return pick(st, 3, ms)
    return pick(st, 6, ms)    # つよい（時間の区切りなし。本番は 1.5 秒で区切る）

def play_cpu_game(levels, seed, first_side=None, n=5):
    """levels[0]＝席0（人の席）、levels[1]＝席1。席0 の側は seat_side"""
    st = new_game(seed, first_side, n)
    while not st['over']:
        seat = 0 if st['turn'] == st['seat_side'] else 1
        move(st, cpu_move(st, levels[seat]))
    return st
