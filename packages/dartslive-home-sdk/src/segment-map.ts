import { isSectorNumber, type Segment } from '@darts/board-core';

/**
 * ⚠ 未検証（実機確認が必要）。
 * 公開情報（非公式ブログ記事・複数の個人実装）で一致していた対応表を、仕様の事実として
 * 独自に実装したもの。コードは流用していない。実機での検証項目は docs/ble-research.md を参照。
 *
 * byte[2] のコード:
 *   0x01–0x14 インナーシングル（コード=数字）
 *   0x15–0x28 アウターシングル（コード=20+数字）
 *   0x29–0x3c ダブル（40+数字）
 *   0x3d–0x50 トリプル（60+数字）
 *   0x51 BULL（アウターブル仮定）/ 0x52 D-BULL（インナーブル仮定）/ 0x54 CHANGE
 */
export const CODE_CHANGE = 0x54;

export type DecodedCode =
  | { type: 'segment'; segment: Segment }
  | { type: 'change' }
  | { type: 'unknown'; code: number };

const RING_BASES = [
  [0, 'single-inner'],
  [20, 'single-outer'],
  [40, 'double'],
  [60, 'triple'],
] as const;

export function decodeSegmentCode(code: number): DecodedCode {
  if (code === CODE_CHANGE) return { type: 'change' };
  if (code === 0x51) return { type: 'segment', segment: { kind: 'bull', ring: 'outer' } };
  if (code === 0x52) return { type: 'segment', segment: { kind: 'bull', ring: 'inner' } };
  for (const [base, ring] of RING_BASES) {
    const number = code - base;
    if (number >= 1 && number <= 20 && isSectorNumber(number)) {
      return { type: 'segment', segment: { kind: 'number', number, ring } };
    }
  }
  return { type: 'unknown', code };
}
