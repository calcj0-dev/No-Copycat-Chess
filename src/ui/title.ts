// タイトル画面（F1）
import { sfx } from '../audio';
import { LEVELS } from '../core/cpu';
import { initialBoard, SIZES, type Size } from '../core/rules';
import { portalUrl, seo } from '../data';
import { getLocale, t } from '../i18n';
import type { Mode } from '../share/share';
import { load, save } from '../storage';
import { aboutHtml, esc } from './about';
import { boardSvg } from './art';
import { rulesDialog } from './dialogs';

const MODES: readonly Mode[] = [...LEVELS, 'two'];

export function renderTitle(root: HTMLElement, onStart: (mode: Mode, n: Size) => void): void {
  const pick = <T>(xs: readonly T[], v: T, d: T): T => (xs.includes(v) ? v : d);
  let mode = pick(MODES, load<Mode>('opp', 'normal'), 'normal');
  let n = pick(SIZES, load<Size>('size', 5), 5);
  const seg = (name: string, items: [string, string][]) => `<div class="seg" data-seg="${name}">${items.map(([v, l]) => `<button data-set="${v}">${esc(l)}</button>`).join('')}</div>`;
  root.innerHTML =
    `<main class="screen title-screen"><h1>${esc(t('title'))}</h1><p class="lead">${esc(t('lead'))}</p>` +
    `<div class="hero" aria-hidden="true"></div>` +
    `<section class="panel"><h2 class="label">${esc(t('opponent'))}</h2>${seg('mode', MODES.map((m) => [m, t(m)]))}` +
    `<h2 class="label">${esc(t('size'))}</h2>${seg('size', SIZES.map((s) => [String(s), t(`size${s}`)]))}` +
    `<button class="btn start" id="start">${esc(t('start'))}</button></section>` +
    `<div class="links"><button class="pill" id="rules">${esc(t('rules'))}</button><a href="${esc(portalUrl('title'))}">${esc(t('portal'))}</a></div>` +
    `${aboutHtml(seo.pages[getLocale()])}</main>`;
  const mark = () => {
    root.querySelectorAll<HTMLElement>('[data-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.set === mode || b.dataset.set === String(n))));
    root.querySelector('.hero')!.innerHTML = boardSvg(initialBoard(n), n, 0);
  };
  mark();
  root.querySelector('.panel')!.addEventListener('click', (e) => {
    const v = (e.target as HTMLElement).closest<HTMLElement>('[data-set]')?.dataset.set;
    if (!v) return;
    if (v === '5' || v === '7') save('size', (n = Number(v) as Size));
    else save('opp', (mode = v as Mode));
    sfx.tap();
    mark();
  });
  root.querySelector('#start')!.addEventListener('click', () => {
    sfx.tap();
    onStart(mode, n);
  });
  root.querySelector('#rules')!.addEventListener('click', rulesDialog);
}
