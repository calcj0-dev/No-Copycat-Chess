"""試作のルールと CPU（core.js）が rules.py と同じかを照合。5×5 と 7×7、やさしい・ふつうの CPU 対局で、指した手・勝ち負け・終わり方まで比べる。
「つよい」は時間で区切るので照合しない（時間の区切りなしの 6手読みは、少ない局数で比べる）。使い方：python3 crosscheck.py（node が必要）"""
import json, os, random, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
from rules import *
rr = random.Random(78); cases = []
for g in range(230):
    n = 7 if g >= 200 else 5
    lv = [rr.choice(['easy', 'normal']), rr.choice(['easy', 'normal'])]
    if g < 6: lv = [rr.choice(['easy', 'normal']), 'strong']
    seed = rr.randrange(1, 10**9); st = play_cpu_game(lv, seed, n=n)
    cases.append({'n': n, 'lv': [x if x != 'strong' else 'strong6' for x in lv], 'seed': seed, 'log': [list(x) for x in st['log']], 'winner': st['winner'], 'reason': st['reason'], 'seat': st['seat_side']})
js = r"""const R=require(process.argv[1]+'/core.js');let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const cs=JSON.parse(s);let bad=0,first='',reasons={};
for(const c of cs){const st=R.playCpuGame(c.lv,c.seed,null,c.n);reasons[st.reason]=(reasons[st.reason]||0)+1;const got={log:st.log,winner:st.winner,reason:st.reason,seat:st.seatSide};
for(const k of ['log','winner','reason','seat'])if(JSON.stringify(got[k])!==JSON.stringify(c[k])){bad++;if(!first)first=k+' seed '+c.seed;}}
console.log(`照合 ${cs.length}局（5×5：やさしい・ふつうの組み合わせ194局＋時間の区切りなしのつよい6局、7×7：やさしい・ふつう30局）：指した手・勝った側・終わり方・先手後手、食い違い ${bad}件 ${first} 終わり方の内訳 ${JSON.stringify(reasons)}`)})"""
p = subprocess.run(['node', '-e', js, here], input=json.dumps(cases), capture_output=True, text=True)
print(p.stdout.strip() or p.stderr[:800])
