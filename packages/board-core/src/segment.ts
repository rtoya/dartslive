/**
 * ダーツボードのセグメントと投球の正規化モデル。
 * BLE の UUID やバイナリ形式には一切依存しない。
 */

export type NumberRing = 'single-inner' | 'triple' | 'single-outer' | 'double';
export type BullRing = 'inner' | 'outer';

export type SectorNumber =
  | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
  | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20;

export type NumberSegment = { kind: 'number'; number: SectorNumber; ring: NumberRing };
export type BullSegment = { kind: 'bull'; ring: BullRing };
export type Segment = NumberSegment | BullSegment;

/** 陣地・ターゲットの識別子。1〜20 は数字、25 は BULL（アウター/インナー合算）。 */
export type TargetId = SectorNumber | 25;
export const BULL_TARGET = 25 as const;

/** 時計回り、真上(20)から始まる並び。 */
export const BOARD_ORDER: readonly SectorNumber[] = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
];

export const SECTOR_NUMBERS: readonly SectorNumber[] = Array.from(
  { length: 20 },
  (_, i) => (i + 1) as SectorNumber,
);

export const ALL_TARGETS: readonly TargetId[] = [...SECTOR_NUMBERS, BULL_TARGET];

const NUMBER_RINGS: readonly NumberRing[] = ['single-inner', 'triple', 'single-outer', 'double'];

export const ALL_SEGMENTS: readonly Segment[] = [
  ...SECTOR_NUMBERS.flatMap((number) =>
    NUMBER_RINGS.map((ring): Segment => ({ kind: 'number', number, ring })),
  ),
  { kind: 'bull', ring: 'outer' },
  { kind: 'bull', ring: 'inner' },
];

export function isSectorNumber(n: unknown): n is SectorNumber {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 20;
}

export function isValidSegment(s: unknown): s is Segment {
  if (typeof s !== 'object' || s === null) return false;
  const o = s as Record<string, unknown>;
  if (o.kind === 'number') {
    return isSectorNumber(o.number) && NUMBER_RINGS.includes(o.ring as NumberRing);
  }
  if (o.kind === 'bull') return o.ring === 'inner' || o.ring === 'outer';
  return false;
}

/** ダーツの倍率（シングル=1, ダブル=2, トリプル=3, アウターブル=1, インナーブル=2）。 */
export function multiplier(s: Segment): 1 | 2 | 3 {
  if (s.kind === 'bull') return s.ring === 'inner' ? 2 : 1;
  if (s.ring === 'triple') return 3;
  if (s.ring === 'double') return 2;
  return 1;
}

/** セグメントの素点（01 ゲームの得点。トリプル20 = 60、インナーブル = 50）。 */
export function points(s: Segment): number {
  return s.kind === 'bull' ? (s.ring === 'inner' ? 50 : 25) : s.number * multiplier(s);
}

export function targetOf(s: Segment): TargetId {
  return s.kind === 'bull' ? BULL_TARGET : s.number;
}

export function segmentKey(s: Segment): string {
  return s.kind === 'bull' ? `B-${s.ring}` : `${s.number}-${s.ring}`;
}

export function segmentLabel(s: Segment): string {
  if (s.kind === 'bull') return s.ring === 'inner' ? 'D-BULL' : 'BULL';
  const prefix = s.ring === 'triple' ? 'T' : s.ring === 'double' ? 'D' : 'S';
  return `${prefix}${s.number}`;
}

export function targetLabel(t: TargetId): string {
  return t === BULL_TARGET ? 'BULL' : String(t);
}
