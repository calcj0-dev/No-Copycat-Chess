import { describe, expect, it } from 'vitest';
import type { Reason, Side } from '../src/core/rules';
import { config, dataErrors, messages, portalUrl, seo, validateData } from '../src/data';
import { endText, shareText, type Outcome } from '../src/share/share';
import { markSvg, pieceSvg } from '../src/ui/art';

const end = (winner: Side | null, reason: Reason, o: Partial<Outcome> = {}): Outcome => ({ winner, reason, ply: 19, n: 5, seatSide: 0, last: 3, ...o });

describe('data', () => {
  it('中身に問題がない', () => expect(dataErrors()).toEqual([]));
  it('こわれた data を見つける', () => {
    expect(validateData({ ...config, moves: config.moves.slice(1) }, messages, seo)).not.toEqual([]);
    expect(validateData({ ...config, boards: { ...config.boards, 5: { ...config.boards[5], layout: ['c1', 'c1', 'd1', 'a2', 'e2'] } } }, messages, seo)).toEqual(['config.boards.5 の並びがおかしい']);
    expect(validateData(config, { ja: messages.ja, en: { ...messages.en, start: '' } }, seo)).toContain('i18n.en.start が空');
    const { start: _, ...rest } = messages.en;
    expect(validateData(config, { ja: messages.ja, en: rest }, seo)).toContain('i18n.en に start が無い');
  });
  it('まとめサイトのリンク', () => expect(portalUrl('title')).toBe('https://app-lab-rust.vercel.app/?utm_source=no-copycat-chess&utm_medium=referral&utm_campaign=title'));
  it('日英で差しこむ印がそろっている', () => {
    const marks = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    for (const k of Object.keys(messages.ja) as (keyof typeof messages.ja)[]) expect(marks(messages.en[k]), k).toEqual(marks(messages.ja[k]));
  });
});

describe('シェアの文（D7）', () => {
  it.each([
    ['strong', end(0, 'king'), 'まねっこ禁止将棋で「つよい」CPU に19手で勝った！ 決め手は桂馬で王取り（先手） #まねっこ禁止将棋'],
    ['easy', end(1, 'reach', { seatSide: 1 }), 'まねっこ禁止将棋で「やさしい」CPU に19手で勝った！ 王が奥の段まで逃げきった（後手） #まねっこ禁止将棋'],
    ['normal', end(1, 'king'), 'まねっこ禁止将棋で「ふつう」CPU に19手で負けた…最後は桂馬で王を取られた #まねっこ禁止将棋'],
    ['normal', end(1, 'reach'), 'まねっこ禁止将棋で「ふつう」CPU に19手で負けた…王に奥の段まで逃げきられた #まねっこ禁止将棋'],
    ['normal', end(null, 'repeat'), 'まねっこ禁止将棋で「ふつう」CPU と19手、同じ形が3回で引き分け #まねっこ禁止将棋'],
    ['normal', end(null, 'maxply', { n: 8, ply: 300 }), '【8×8】まねっこ禁止将棋で「ふつう」CPU と300手まで戦って引き分け #まねっこ禁止将棋'],
    ['two', end(1, 'king', { n: 8 }), '【8×8】まねっこ禁止将棋で2人対戦。19手で後手の勝ち（桂馬で王取り） #まねっこ禁止将棋'],
    ['two', end(null, 'maxply', { ply: 200 }), 'まねっこ禁止将棋で2人対戦。200手まで戦って引き分け #まねっこ禁止将棋'],
  ] as const)('%s', (mode, st, want) => expect(shareText(st, mode, 'ja')).toBe(want));
  it('英語はハッシュタグなし', () => expect(shareText(end(0, 'king'), 'strong', 'en')).toBe('Beat the Strong CPU at No Copycat Chess in 19 moves! Took the king with Knight (First)'));
  it('手数の上限の引き分けは、実際の手数を出す', () => expect(endText({ reason: 'maxply', ply: 300 })).toBe('300手まで進んで引き分け'));
});

describe('絵', () => {
  it('4種類の駒と、マークの3つの状態がすべて違う', () => {
    expect(new Set(([1, 2, 3, 4] as const).map((p) => pieceSvg(p, true))).size).toBe(4);
    expect(new Set((['on', 'off', 'dim'] as const).flatMap((s) => ([0, 1, 2, 3] as const).map((y) => markSvg(y, s)))).size).toBe(12);
  });
});
