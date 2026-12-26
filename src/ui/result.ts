// 結果（F9）：勝ち負け・勝ち方と手数・シェア・もう一度
import type { State } from '../core/rules';
import { pageUrl, portalUrl } from '../data';
import { getLocale, t } from '../i18n';
import { resultImage } from '../share/image';
import { canShareImage, endText, shareText, shareWithImage, xIntentUrl, type Mode } from '../share/share';
import { esc } from './about';
import { button, openDialog } from './dialogs';

export type ResultAction = 'again' | 'board' | 'title';

export async function showResult(st: State, mode: Mode, heading: string): Promise<ResultAction> {
  const sub = endText(st, mode !== 'two' && st.winner !== st.seatSide);
  const html =
    `<h2>${esc(heading)}</h2><p class="sub">${esc(`${sub} ${t('plies', { n: st.ply })}`)}</p><img class="res-img" width="1200" height="630" alt="${esc(t('imageAlt'))}">` +
    `<textarea aria-label="${esc(t('shareText'))}">${esc(shareText(st, mode))}</textarea>` +
    `<div class="row share"><button class="btn gold" id="r-share" hidden>${esc(t('shareImage'))}</button><a class="btn black" id="r-x" target="_blank" rel="noopener">${esc(t('post'))}</a><button class="btn plain" id="r-copy">${esc(t('copy'))}</button></div>` +
    `<div class="row">${button('again', t('again'), 'wide')}${button('board', t('seeBoard'), 'plain')}${button('title', t('toTitle'), 'plain')}</div>` +
    `<p class="portal"><a href="${esc(portalUrl('result'))}">${esc(t('portal'))}</a></p>`;
  const v = await openDialog(html, 'result', (d) => {
    const area = d.querySelector('textarea')!;
    const x = d.querySelector<HTMLAnchorElement>('#r-x')!;
    const copy = d.querySelector<HTMLButtonElement>('#r-copy')!;
    const share = d.querySelector<HTMLButtonElement>('#r-share')!;
    const img = d.querySelector('img')!;
    const link = () => (x.href = xIntentUrl(area.value));
    link();
    area.addEventListener('input', link);
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(`${area.value} ${pageUrl(getLocale())}`);
        copy.textContent = t('copied');
        setTimeout(() => (copy.textContent = t('copy')), 1500);
      } catch {
        area.select(); // コピーできない環境では、文を選んだ状態にする
      }
    });
    resultImage(st, heading, sub).then(
      (blob) => {
        const url = URL.createObjectURL(blob);
        img.src = url;
        d.addEventListener('close', () => URL.revokeObjectURL(url));
        if (!canShareImage(blob)) return;
        share.hidden = false;
        share.addEventListener('click', () => void shareWithImage(area.value, blob));
      },
      () => img.remove(),
    );
  });
  return v === 'again' || v === 'title' ? v : 'board';
}
