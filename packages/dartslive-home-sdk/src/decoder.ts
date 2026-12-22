import { hit, type BoardEvent } from '@darts/board-core';
import { decodeSegmentCode } from './segment-map';

export interface RawPacket {
  timestamp: number;
  bytes: number[];
}

export type DecodeResult =
  | { ok: true; event: BoardEvent }
  | { ok: false; reason: 'bad-length' | 'unknown-code' | 'duplicate'; bytes: number[] };

/** 通知 1 件の長さ。公開情報では 5 バイト固定（未検証）。 */
export const PACKET_LENGTH = 5;
/** 同一フレームがこの時間内に再度届いたら重複とみなす（ms。他実装の報告に基づく仮説）。 */
export const DEDUPE_WINDOW_MS = 300;

/** 状態を持つデコーダ。不正データでも例外を投げず、理由付きで ok:false を返す。 */
export class PacketDecoder {
  private last: { key: string; ts: number } | null = null;

  decode(input: ArrayLike<number> | null | undefined, timestamp: number): DecodeResult {
    const bytes = input ? Array.from(input as ArrayLike<number>, (b) => b & 0xff) : [];
    if (bytes.length !== PACKET_LENGTH) return { ok: false, reason: 'bad-length', bytes };

    const key = bytes.join(',');
    if (this.last && this.last.key === key && timestamp - this.last.ts < DEDUPE_WINDOW_MS) {
      return { ok: false, reason: 'duplicate', bytes };
    }
    this.last = { key, ts: timestamp };

    const d = decodeSegmentCode(bytes[2]!);
    if (d.type === 'unknown') return { ok: false, reason: 'unknown-code', bytes };
    if (d.type === 'change') return { ok: true, event: { type: 'change', timestamp, source: 'device' } };
    return { ok: true, event: { type: 'throw', throw: hit(d.segment), timestamp, source: 'device' } };
  }
}
