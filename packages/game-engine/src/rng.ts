/**
 * 純粋関数の乱数（mulberry32）。状態は number 1 つなのでゲーム状態に含めて再現できる。
 * 戻り値は [0,1) の値と次の状態。
 */
export function nextRandom(state: number): [value: number, next: number] {
  const s = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}

/** [0, n) の整数。 */
export function nextInt(state: number, n: number): [value: number, next: number] {
  const [v, next] = nextRandom(state);
  return [Math.floor(v * n), next];
}

/** 配列から重複なく k 個選ぶ（Fisher–Yates の部分シャッフル）。 */
export function sample<T>(state: number, items: readonly T[], k: number): [T[], number] {
  const pool = [...items];
  const out: T[] = [];
  let s = state;
  for (let i = 0; i < Math.min(k, pool.length); i++) {
    const [j, next] = nextInt(s, pool.length);
    s = next;
    out.push(pool.splice(j, 1)[0]!);
  }
  return [out, s];
}
