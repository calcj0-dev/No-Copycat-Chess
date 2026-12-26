"""TS のテスト用の答えを作る（crosscheck.py と同じ 230 局を、並列で）。使い方：python sim/make_fixtures.py → tests/fixtures/crosscheck-230.json"""
import json, os, random
from multiprocessing import Pool
from rules import *
here = os.path.dirname(os.path.abspath(__file__))

def play(c):
    st = play_cpu_game(c['lv'], c['seed'], n=c['n'])
    return {**c, 'lv': ['strong6' if x == 'strong' else x for x in c['lv']], 'log': [list(x) for x in st['log']], 'winner': st['winner'], 'reason': st['reason'], 'seat': st['seat_side']}

if __name__ == '__main__':
    rr = random.Random(78); cases = []
    for g in range(230):
        lv = [rr.choice(['easy', 'normal']), rr.choice(['easy', 'normal'])]
        if g < 6: lv = [rr.choice(['easy', 'normal']), 'strong']
        cases.append({'n': 8 if g >= 200 else 5, 'lv': lv, 'seed': rr.randrange(1, 10**9)})
    with Pool(max(2, (os.cpu_count() or 4) // 2)) as pool: out = pool.map(play, cases, chunksize=1)
    with open(os.path.join(here, '..', 'tests', 'fixtures', 'crosscheck-230.json'), 'w', encoding='utf-8') as f: json.dump(out, f, separators=(',', ':'))
    print(f'{len(out)} games')
