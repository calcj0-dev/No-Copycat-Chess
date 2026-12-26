// 対局（F2〜F8）。ルールの状態（State）と画面の状態を分ける
import { sfx } from '../audio';
import { KINDS, goalRow, kingOf, legal, move, newGame, other, sideOf, squareAt, squareName, threatKinds, type Kind, type Move, type Side, type Size } from '../core/rules';
import { config } from '../data';
import { getLocale, kindName, kindNames, sideName, t } from '../i18n';
import { endText, type Mode } from '../share/share';
import { esc } from './about';
import { markSvg, pieceSvg, spotSvg } from './art';
import { rulesDialog } from './dialogs';
import { showResult } from './result';
import { strongStats, think } from './thinker';

export type GameHandle = { stop: () => void };
type Seat = 0 | 1; // 0 あなた／1人目（下）、1 CPU／2人目（上）
const INTRO = 1000;
const RESULT_DELAY = 1600;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function startGame(root: HTMLElement, mode: Mode, n: Size, seatSide: Side | null, on: { again: (seatSide: Side) => void; title: () => void }): GameHandle {
  const st = newGame((Date.now() % 2147483647) || 7, seatSide, n);
  let alive = true; // この対局が続いているか。やめた対局の予約はここで止まる（設計書 3章）
  let ready = false; // 「先手は…」を見せ終わったか
  let sel = -1;
  let resultOpen = false;
  let shownBan = -1;

  const seatOf = (s: Side): Seat => (s === st.seatSide ? 0 : 1);
  const sideAt = (k: Seat): Side => (k === 0 ? st.seatSide : other(st.seatSide));
  const isCpu = (s: Side) => mode !== 'two' && seatOf(s) === 1;
  const nameOf = (s: Side) => (mode === 'two' ? t(seatOf(s) === 0 ? 'p1' : 'p2') : seatOf(s) === 0 ? t('you') : t('cpu', { lv: t(mode) }));
  const paren = (s: string) => (getLocale() === 'ja' ? `（${s}）` : ` (${s})`);
  const bar = (k: Seat) => {
    const s = sideAt(k);
    return `<div class="bar bar${k}${mode === 'two' && k === 1 ? ' flip' : ''}"><div class="chip">${pieceSvg(kingOf(s), true)}</div><div class="msg"><div class="who">${esc(nameOf(s) + paren(sideName(s)))}</div><div class="say"></div></div></div>`;
  };
  root.innerHTML =
    `<main class="screen game${mode === 'two' ? ' two' : ''}">${bar(1)}` +
    `<div class="marks">${KINDS.map((y) => `<div class="mk k${y}" data-k="${y}"></div>`).join('')}</div>` +
    `<div class="board b${n}" role="group" aria-label="${esc(t('boardLabel'))}">${Array.from({ length: n * n }, (_, i) => `<button class="cell" data-s="${squareAt(i, n, st.seatSide)}"></button>`).join('')}</div>` +
    `<div class="banner" aria-live="polite">${esc(t('firstIs', { name: nameOf(0) }))}</div>${bar(0)}` +
    `<div class="after" hidden><button class="btn" id="again">${esc(t('again'))}</button><button class="btn plain" id="to-title">${esc(t('toTitle'))}</button></div>` +
    `<div class="links"><button class="pill" id="g-rules">${esc(t('rules'))}</button><button class="pill" id="quit">${esc(t('quit'))}</button><span class="think" hidden></span></div></main>`;
  const $ = <T extends HTMLElement = HTMLElement>(s: string): T => root.querySelector<T>(s)!;
  const cells = [...root.querySelectorAll<HTMLButtonElement>('.cell')];
  const marks = [...root.querySelectorAll<HTMLElement>('.mk')];
  const banner = $('.banner');
  const showTime = new URLSearchParams(location.search).has('time');

  const human = () => alive && ready && !st.over && !isCpu(st.turn);

  function render(): void {
    const moves = human() ? legal(st) : [];
    const movable = new Set(moves.map((m) => m[0]));
    const hits = new Map(moves.filter((m) => m[0] === sel).map((m) => [m[1], m[2]]));
    const threats = st.over ? [] : threatKinds(st.board, st.turn);
    const danger = threats.length ? st.board.indexOf(kingOf(st.turn)) : -1;
    const last = st.log.at(-1);
    for (const b of cells) {
      const s = Number(b.dataset.s);
      const p = st.board[s]!;
      const y = hits.get(s);
      const row = Math.floor(s / n);
      const html = (p ? pieceSvg(p, sideOf(p) === st.seatSide) : '') + (y === undefined ? '' : `<span class="hit">${spotSvg(y)}</span>`) + (s === danger ? '<span class="bang">!</span>' : '');
      if (b.dataset.h !== html) {
        b.dataset.h = html;
        b.innerHTML = html;
      }
      b.className = ['cell', row === goalRow(0, n) && 'goal0', row === goalRow(1, n) && 'goal1', movable.has(s) && 'can', y !== undefined && 'to-hit', y !== undefined && p && 'cap', s === sel && 'sel', last?.[0] === s && 'from', last?.[1] === s && 'to'].filter(Boolean).join(' ');
      b.tabIndex = movable.has(s) || y !== undefined ? 0 : -1;
      const what = p ? `${sideName(sideOf(p) as Side)}${p === 2 || p === 4 ? ' ♔' : ''}` : '';
      b.setAttribute('aria-label', [squareName(s, n), what, y === undefined ? '' : kindName(y)].filter(Boolean).join(' '));
    }
    marks.forEach((el, i) => {
      const y = i as Kind;
      const state = st.last === y ? 'off' : st.ply === 0 && y !== 0 ? 'dim' : 'on';
      if (el.dataset.state === state) return;
      el.dataset.state = state;
      el.innerHTML = `${markSvg(y, state)}<div class="nm">${spotSvg(y, state !== 'on')}${esc(kindName(y))}</div><div class="ng">${state === 'off' ? esc(t('banned')) : ''}</div>`;
    });
    if (shownBan !== st.last) {
      if (shownBan >= 0) marks[shownBan]!.classList.remove('shake');
      shownBan = st.last;
      marks[shownBan]!.classList.add('shake');
    }
    for (const k of [0, 1] as const) {
      const s = sideAt(k);
      const turn = !st.over && st.turn === s;
      const el = $(`.bar${k}`);
      el.classList.toggle('on', turn);
      el.classList.toggle('won', st.winner === s);
      const lines: [string, boolean][] = [];
      if (st.over) lines.push([st.winner === null ? t('draw') : st.winner === s ? endText(st) : '', false]);
      else if (!turn) lines.push([t('waiting'), false]);
      else if (isCpu(s)) lines.push([t('thinking'), false]);
      else {
        if (st.pendingReach !== null) lines.push([t('mustTake'), true]);
        else if (threats.length) lines.push([t('kingDanger', { moves: kindNames(threats) }), true]);
        lines.push([t(sel >= 0 ? 'pickTarget' : st.ply === 0 ? 'firstMoveOnly' : 'pickPiece'), false]);
      }
      $(`.bar${k} .say`).innerHTML = lines.map(([x, warn]) => `<div${warn ? ' class="warn"' : ''}>${esc(x)}</div>`).join('');
    }
    $('.after').hidden = !st.over || resultOpen;
    if (showTime) {
      $('.think').hidden = false;
      $('.think').textContent = t('thinkTime', { ms: strongStats.ms, d: strongStats.depth });
    }
  }

  function doMove(m: Move): void {
    const cap = st.board[m[1]] !== 0;
    move(st, m);
    sel = -1;
    if (cap) sfx.capture();
    else sfx.move();
    banner.textContent = '';
    render();
    if (st.over) return void finish();
    sfx.ban();
    void cpuTurn();
  }
  async function cpuTurn(): Promise<void> {
    if (st.over || !isCpu(st.turn)) return;
    const [m] = await Promise.all([think(st, mode as Exclude<Mode, 'two'>), wait(config.cpuDelayMs)]);
    if (alive) doMove(m);
  }

  async function finish(): Promise<void> {
    const w = st.winner;
    const lost = mode !== 'two' && w !== null && w !== st.seatSide;
    banner.textContent = endText(st, lost);
    if (w === null) sfx.draw();
    else if (lost) sfx.lose();
    else sfx.win();
    await wait(RESULT_DELAY);
    if (!alive) return;
    const heading = w === null ? t('draw') : mode === 'two' ? t('sideWins', { side: sideName(w), name: nameOf(w) }) : t(lost ? 'youLose' : 'youWin');
    resultOpen = true;
    render();
    const act = await showResult(st, mode, heading);
    resultOpen = false;
    if (!alive) return;
    if (act === 'again') again();
    else if (act === 'title') leave();
    else render();
  }
  const again = () => {
    alive = false;
    sfx.tap();
    on.again(other(st.seatSide)); // 先手・後手を交代（D5）
  };
  const leave = () => {
    alive = false;
    sfx.tap();
    on.title();
  };

  $('.board').addEventListener('click', (e) => {
    if (!human()) return;
    const b = (e.target as HTMLElement).closest<HTMLElement>('.cell');
    const s = b ? Number(b.dataset.s) : -1;
    const moves = legal(st);
    const m = moves.find((x) => x[0] === sel && x[1] === s);
    if (m) return doMove(m);
    const next = s !== sel && moves.some((x) => x[0] === s) ? s : -1; // もう一度タップすると選ぶのをやめる
    if (next >= 0) sfx.tap();
    else if (sel >= 0) sfx.cancel();
    sel = next;
    render();
  });
  $('#again').addEventListener('click', again);
  $('#to-title').addEventListener('click', leave);
  $('#quit').addEventListener('click', leave);
  $('#g-rules').addEventListener('click', rulesDialog);

  render();
  void wait(INTRO).then(() => {
    if (!alive) return;
    ready = true;
    render();
    void cpuTurn();
  });
  return { stop: () => void (alive = false) };
}
