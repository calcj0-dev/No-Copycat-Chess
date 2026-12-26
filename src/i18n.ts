// 画面の言葉（D9）。言語はページで決まる：/ が日本語、/en/ が英語（<html lang> をビルドで入れる）
import type { Kind, Side } from './core/rules';
import { config, messages, type Locale, type Messages } from './data';

export type MsgKey = keyof Messages;
let locale: Locale = 'ja';

export function initLocale(lang = globalThis.document?.documentElement.lang): void {
  locale = lang === 'en' ? 'en' : 'ja';
}
export const getLocale = (): Locale => locale;

export function t(key: MsgKey, vars: Record<string, string | number> = {}, loc: Locale = locale): string {
  let s = messages[loc][key];
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
export const kindName = (y: Kind, loc: Locale = locale): string => config.moves[y]!.name[loc];
export const kindNames = (ys: readonly Kind[], loc: Locale = locale): string => ys.map((y) => kindName(y, loc)).join(loc === 'ja' ? '・' : ', ');
export const sideName = (s: Side, loc: Locale = locale): string => config.sides[s]!.name[loc];
