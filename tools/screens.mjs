// 画面のテスト（設計書 8章）：幅 360・390・1100px で、全部の相手・5×5 と 7×7 を最後まで遊ぶ。
// 使い方：npm run build のあと node tools/screens.mjs [写真を置くフォルダ]。8つのブラウザで同時に動かす
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, serveDist } from './browser.mjs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8'));
const outDir = process.argv[2];
if (outDir) mkdirSync(outDir, { recursive: true });
const cases = [];
for (const [w, h] of [[390, 844], [1100, 800]])
  for (const mode of ['easy', 'normal', 'strong', 'two'])
    for (const n of [7, 5]) cases.push({ w, h, mode, n, path: (n === 7) === w < 900 ? '/en/' : '/' });
cases.push({ w: 360, h: 740, mode: 'normal', n: 5, path: '/en/' }, { w: 360, h: 740, mode: 'two', n: 7, path: '/' });

// 3つ目の引数で、名前（例：390-two-8）に当てはまるものだけにする
if (process.argv[3]) cases.splice(0, cases.length, ...cases.filter((c) => `${c.w}-${c.mode}-${c.n}`.includes(process.argv[3])));

// 待ち時間を 1/6 にして早く遊ぶ（製品のコードには手を入れない）
const FAST = `{ const o = window.setTimeout; window.setTimeout = (f, ms, ...a) => o(f, (ms || 0) / 6, ...a); window.__sleep = (ms) => new Promise((r) => o(r, ms)); }`;
// 取れる王があれば取り、なければでたらめに動かす。stopAt 手で止まる
const PLAY = (stopAt) => `(async () => {
  const q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)], any = (a) => a[Math.floor(Math.random() * a.length)];
  const r = { overflow: false, moved: [0, 0], bans: true, end: '' };
  for (let i = 0; i < 9000; i++) {
    if (document.documentElement.scrollWidth > innerWidth) r.overflow = true;
    if (q('dialog.result')) { r.end = 'result'; return r; }
    if (q('.cell.can')) {
      if (r.moved[0] + r.moved[1] >= ${stopAt}) { r.end = 'stop'; return r; }
      if (q('.cell.to') && qa('.mk[data-state="off"]').length !== 1) r.bans = false;
      const all = [];
      for (const s of qa('.cell.can').map((c) => c.dataset.s)) {
        q('.cell[data-s="' + s + '"]').click();
        for (const h of qa('.cell.to-hit')) all.push([s, h.dataset.s, /♔/.test(h.getAttribute('aria-label'))]);
      }
      const [f, t] = all.find((m) => m[2]) ?? any(all);
      if (!q('.cell.sel') || q('.cell.sel').dataset.s !== f) q('.cell[data-s="' + f + '"]').click();
      r.moved[q('.bar0').classList.contains('on') ? 0 : 1]++;
      q('.cell[data-s="' + t + '"]').click();
    }
    await __sleep(8);
  }
  r.end = 'timeout'; return r;
})()`;

const srv = await serveDist(fileURLToPath(new URL('../dist/', import.meta.url)), 4791);
let fail = 0;
async function runner(port) {
  const page = await launch(port);
  const errors = [];
  page.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    // 計測のスクリプトは公開版（Vercel）にだけある
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error' && !JSON.stringify(m.params.args).includes('Vercel Web Analytics')) errors.push(JSON.stringify(m.params.args));
  });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAST });
  try {
    for (let c; (c = cases.shift()); ) {
      const name = `${c.w}-${c.mode}-${c.n}`;
      const shot = async (n) => outDir && writeFileSync(`${outDir}/${name}-${n}.png`, await page.shot(n === 'title'));
      const ng = [];
      const check = (ok, what) => ok || ng.push(what);
      errors.length = 0;
      try {
        await page.size(c.w, c.h, c.w < 900);
        await page.goto(srv.url + c.path);
        await page.eval(`document.querySelector('[data-set="${c.mode}"]').click(); document.querySelector('[data-set="${c.n}"]').click(); document.getElementById('snd').click(); true`);
        await page.goto(srv.url + c.path); // 選んだものを覚えているか
        check(await page.eval(`document.querySelector('[data-set="${c.mode}"]').getAttribute('aria-pressed') === 'true' && document.querySelector('[data-set="${c.n}"]').getAttribute('aria-pressed') === 'true'`), '設定を覚えていない');
        check(await page.eval('document.documentElement.scrollWidth <= innerWidth'), 'タイトルが横にはみ出す');
        check((await page.eval(`document.querySelector('.ver').textContent`)) === `v${version}`, '版');
        await shot('title');
        // 始めてすぐやめて始め直す：前の対局の予約が動かない。
        // 前の対局の予約は約40ミリ秒後、新しい対局の最初の動きは約170ミリ秒後なので、その間に画面が変わらないことを見る（1回でまとめて行い、混んでいても順番が変わらない）
        const [first, stray] = await page.eval(`(async () => {
          document.getElementById('start').click(); await __sleep(125); document.getElementById('quit').click(); document.getElementById('start').click();
          const first = document.querySelector('.banner').textContent; let stray = 0;
          const o = new MutationObserver((ms) => (stray += ms.length)); o.observe(document.getElementById('screen'), { subtree: true, childList: true, attributes: true, characterData: true });
          await __sleep(100); o.disconnect(); return [first, stray]; })()`);
        check(stray === 0, '前の対局の予約が動いた');
        const mid = await page.eval(PLAY(2));
        await page.eval('__sleep(400)');
        await shot('mid');
        if (mid.end === 'stop') {
          const [on, off] = await page.eval(`(() => { const n = () => document.querySelectorAll('.cell.sel, .cell.to-hit').length; const s = document.querySelector('.cell.sel')?.dataset.s; if (s) document.querySelector('.cell[data-s="' + s + '"]').click(); const c = '.cell[data-s="' + document.querySelector('.cell.can').dataset.s + '"]'; document.querySelector(c).click(); const on = n(); document.querySelector(c).click(); return [on, n()]; })()`);
          check(on > 1 && off === 0, 'もう一度タップしても取り消せない');
          await page.eval(`document.getElementById('lang').click(); __sleep(20)`);
          check(await page.eval(`!!document.querySelector('dialog .ask')`), '対局中の言語の確認が出ない');
          await page.eval(`document.querySelector('dialog [data-v="no"]').click(); document.getElementById('g-rules').click(); __sleep(20)`);
          check((await page.eval(`document.querySelectorAll('dialog .rules li').length`)) === 5, '遊び方が出ない');
          check((await page.eval(`document.querySelectorAll('dialog .mk').length`)) === 4, '4つのマークが出ない');
          check(await page.eval(`(() => { const d = document.querySelector('dialog'); return d.scrollWidth <= d.clientWidth; })()`), '遊び方が横にはみ出す');
          check(await page.eval(`document.querySelector('dialog').scrollTop === 0`), '遊び方が上から開かない');
          await shot('rules');
          await page.eval(`document.querySelector('dialog [data-v="ok"]').click(); __sleep(20)`);
        }
        if (c.mode === 'two') check(await page.eval(`getComputedStyle(document.querySelector('.bar1')).transform === 'matrix(-1, 0, 0, -1, 0, 0)'`), '2人目の帯が逆さでない');
        const r = await page.eval(PLAY(9999));
        check(r.end === 'result', `最後まで進まない（${r.end}）`);
        check(!r.overflow && !mid.overflow, '対局が横にはみ出す');
        check(r.bans && mid.bans, '使えない動きの×が1つでない');
        if (c.mode === 'two') check(mid.moved[1] > 0, '2人目が動かせない');
        await page.eval(`(async () => { for (let i = 0; i < 100 && !document.querySelector('.res-img')?.naturalWidth; i++) await __sleep(50); await __sleep(200); })()`); // 画像ができるまで最長5秒
        check(await page.eval(`document.querySelector('.res-img').naturalWidth === 1200 && document.querySelector('.res-img').naturalHeight === 630`), 'シェア画像が無い');
        check(await page.eval(`(() => { const a = document.querySelector('dialog textarea'); a.value = 'TEST'; a.dispatchEvent(new Event('input')); return document.getElementById('r-x').href.includes('text=TEST&url='); })()`), '直した文が X に入らない');
        check(await page.eval(`document.querySelector('dialog .portal a').href.includes('utm_campaign=result')`), 'まとめサイトのリンク');
        await shot('result');
        await page.eval(`document.querySelector('dialog [data-v="board"]').click(); __sleep(300)`);
        await shot('board');
        check(await page.eval(`(async () => { for (let i = 0; i < 60 && document.querySelector('.after').hidden; i++) await __sleep(50); return !document.querySelector('.after').hidden; })()`), '盤を見たあとに、もう一度が無い');
        await page.eval(`document.getElementById('again').click(); true`);
        const second = await page.eval(`document.querySelector('.banner').textContent`);
        check(first !== second, `先手が交代しない（${first}）`);
        await page.eval(`document.getElementById('quit').click(); true`);
        check(await page.eval(`!!document.querySelector('.title-screen')`), 'タイトルへ戻れない');
      } catch (e) {
        ng.push(String(e));
      }
      ng.push(...errors);
      if (ng.length) fail++;
      console.log(`${ng.length ? 'NG' : 'OK'} ${name} ${ng.join(' / ')}`);
    }
  } finally {
    page.close();
  }
}
const n = cases.length;
if (!n) throw new Error('当てはまるものがありません');
await Promise.all([9361, 9362, 9363, 9364, 9365, 9366, 9367, 9368].slice(0, n).map(runner));
srv.close();
console.log(fail ? `NG ${fail} / ${n} 件` : `${n} 件すべて OK`);
process.exit(fail ? 1 : 0);
