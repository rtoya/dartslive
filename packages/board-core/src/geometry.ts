import { BOARD_ORDER, type Segment } from './segment';

/**
 * 標準ダーツボードの寸法（mm、BDO/WDF 規格）。SVG 描画と投球座標→セグメント変換で共用する。
 */
export const RADII = {
  innerBull: 6.35,
  outerBull: 15.9,
  tripleInner: 99,
  tripleOuter: 107,
  doubleInner: 162,
  doubleOuter: 170,
} as const;

export const SECTOR_ANGLE = (2 * Math.PI) / 20;

/** 各数字セクターの中心角（真上=0、時計回りラジアン）。 */
export function sectorCenterAngle(number: number): number {
  const idx = BOARD_ORDER.indexOf(number as never);
  return idx * SECTOR_ANGLE;
}

/** 盤面座標（mm、中心原点、x 右・y 下）から着弾セグメントを求める。盤外は null（=MISS）。 */
export function segmentAt(x: number, y: number): Segment | null {
  const r = Math.hypot(x, y);
  if (r > RADII.doubleOuter) return null;
  if (r <= RADII.innerBull) return { kind: 'bull', ring: 'inner' };
  if (r <= RADII.outerBull) return { kind: 'bull', ring: 'outer' };

  // 真上を 0 とし時計回りの角度。x 右・y 下なので atan2(x, -y)。
  let angle = Math.atan2(x, -y);
  if (angle < 0) angle += 2 * Math.PI;
  const idx = Math.floor((angle + SECTOR_ANGLE / 2) / SECTOR_ANGLE) % 20;
  const number = BOARD_ORDER[idx]!;

  if (r <= RADII.tripleInner) return { kind: 'number', number, ring: 'single-inner' };
  if (r <= RADII.tripleOuter) return { kind: 'number', number, ring: 'triple' };
  if (r <= RADII.doubleInner) return { kind: 'number', number, ring: 'single-outer' };
  return { kind: 'number', number, ring: 'double' };
}

/** セグメントの代表点（リング中央・セクター中心）。シミュレーターの狙い点に使う。 */
export function segmentCenter(s: Segment): { x: number; y: number } {
  if (s.kind === 'bull') {
    // インナーは中心、アウターはリング中央（真上方向）
    return s.ring === 'inner' ? { x: 0, y: 0 } : { x: 0, y: -(RADII.innerBull + RADII.outerBull) / 2 };
  }
  const rMid = {
    'single-inner': (RADII.outerBull + RADII.tripleInner) / 2,
    triple: (RADII.tripleInner + RADII.tripleOuter) / 2,
    'single-outer': (RADII.tripleOuter + RADII.doubleInner) / 2,
    double: (RADII.doubleInner + RADII.doubleOuter) / 2,
  }[s.ring];
  const a = sectorCenterAngle(s.number);
  return { x: rMid * Math.sin(a), y: -rMid * Math.cos(a) };
}
