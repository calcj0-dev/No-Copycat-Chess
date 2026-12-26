// 端末への保存（要件 5章）：音・相手・盤の大きさだけ（言語はページで決まる）。使えない環境でも止まらない
const PREFIX = 'no-copycat-chess.';
export type StorageKey = 'sound' | 'opp' | 'size';

export function load<T>(key: StorageKey, fallback: T): T {
  try {
    const v = localStorage.getItem(PREFIX + key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}
export function save(key: StorageKey, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // 保存できなくても遊べる
  }
}
