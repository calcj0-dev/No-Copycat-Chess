# まねっこ禁止将棋（No Copycat Chess）

相手が直前に使った動き方は、次の自分の番に使えない、小さな将棋。5×5 と 7×7 の盤で、CPU 対戦（3段階）と、1台で向かい合う2人対戦ができるブラウザゲーム。

- 日本語：`/`　英語：`/en/`
- まとめサイト：https://app-lab-rust.vercel.app

## 開発

```sh
npm install
npm run dev        # 手元で動かす
npm test           # ルール・照合・CPU・自動対戦・data・SEO・使ってはいけない言葉
npm run build      # dist/ に日英2ページを作る
node tools/screens.mjs [写真のフォルダ]   # 画面のテスト（ビルドのあと。最後まで遊ぶ）
node tools/og/build.mjs                  # og.png とアイコンを作り直す
node sim/balance.mjs 400 4 d1,b1,c1,e1,f1,a2,g2:10   # 7×7 の並びの釣り合いを調べる
python sim/make_fixtures.py              # 照合の答えを作り直す（sim/rules.py を直したとき）
```

- ルールの正しさの基準は `sim/rules.py`。直すときは先にこれとテストを直し、照合が 0 件になってから `src/core/` に移す
- 並びやルールは釣り合いを確かめて決めたもの。変えるときは自動対戦で確かめ直す
- 版は `package.json` だけに書く
- 画面の言葉は `src/data/i18n/`、題名・説明文・遊び方は `src/data/seo.json`、並び・手数の上限・CPU の数字は `src/data/config.json`
- 絵はすべて SVG のコードで描いている（`src/ui/art.ts`）。AI で作った画像は使っていない
- URL に `?time` を付けると、対局画面に「つよい」が考えた時間と読んだ深さが出る（スマホで測る用）
- Windows で、小文字の `c:` のフォルダからテストを動かすと起動に失敗することがある。`C:` で開き直す
- 進み具合は [docs/ロードマップ.md](docs/ロードマップ.md)
