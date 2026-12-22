import { ALL_SEGMENTS, checkEventStream, collectAndCheck, isValidBoardEvent, segmentKey, type BoardEvent } from '@darts/board-core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DartsliveHomeBoard, PacketDecoder, decodeSegmentCode, type BleTransport } from '../src';

class FakeTransport implements BleTransport {
  notify: ((b: ArrayLike<number>) => void) | null = null;
  drop: (() => void) | null = null;
  connects = 0;
  failNext = 0;
  async connect(n: (b: ArrayLike<number>) => void, d: () => void) {
    this.connects++;
    if (this.failNext > 0) { this.failNext--; throw new Error('fail'); }
    this.notify = n;
    this.drop = d;
  }
  async disconnect() { this.notify = null; }
}

describe('decoder', () => {
  it('全セグメントコードが一意で、重複なくデコードされる', () => {
    const keys = new Set<string>();
    for (let c = 0x01; c <= 0x52; c++) {
      const d = decodeSegmentCode(c);
      if (d.type === 'segment') keys.add(segmentKey(d.segment));
    }
    expect(keys.size).toBe(ALL_SEGMENTS.length);
    expect(decodeSegmentCode(0x54).type).toBe('change');
    expect(decodeSegmentCode(0x3c)).toEqual({ type: 'segment', segment: { kind: 'number', number: 20, ring: 'double' } });
  });

  it('任意のバイト列でクラッシュせず、成功時は常に有効なイベントを返す', () => {
    fc.assert(
      fc.property(fc.array(fc.array(fc.integer({ min: -5, max: 300 }), { maxLength: 12 }), { maxLength: 50 }), (packets) => {
        const dec = new PacketDecoder();
        packets.forEach((p, i) => {
          const r = dec.decode(p, i * 1000);
          if (r.ok) expect(isValidBoardEvent(r.event)).toBe(true);
        });
      }),
    );
    const dec = new PacketDecoder();
    expect(dec.decode(null, 0).ok).toBe(false);
    expect(dec.decode(undefined, 0).ok).toBe(false);
  });

  it('300ms 以内の同一フレームは重複として除外する', () => {
    const dec = new PacketDecoder();
    const p = [0xa1, 0x03, 0x3c, 0, 0];
    expect(dec.decode(p, 0).ok).toBe(true);
    expect(dec.decode(p, 100).ok).toBe(false);
    expect(dec.decode(p, 1000).ok).toBe(true);
  });
});

describe('DartsliveHomeBoard', () => {
  it('不正データ混じりの通知列でも契約を満たすイベントだけを流す', async () => {
    const tr = new FakeTransport();
    let t = 0;
    const board = new DartsliveHomeBoard({ transport: tr, now: () => (t += 500) });
    await board.connect();
    const { events, problems } = await collectAndCheck(board, () => {
      for (const p of [[0xa1, 3, 0x3c, 0, 0], [1, 2], [0xa1, 3, 0xff, 0, 0], [0xa1, 3, 0x54, 0, 0]]) tr.notify!(p);
      board.submitMiss();
    });
    expect(problems).toEqual([]);
    expect(events.map((e: BoardEvent) => e.type)).toEqual(['throw', 'change', 'throw']);
    expect(board.getRawLog().length).toBe(4);
  });

  it('切断時に再接続を試み、接続状態が遷移する', async () => {
    const tr = new FakeTransport();
    const board = new DartsliveHomeBoard({ transport: tr, reconnectDelayMs: () => 1 });
    const states: string[] = [];
    board.onStateChange((s) => states.push(s.status));
    await board.connect();
    tr.failNext = 1;
    tr.drop!();
    await new Promise((r) => setTimeout(r, 50));
    expect(states).toEqual(['connecting', 'connected', 'reconnecting', 'reconnecting', 'connected']);
    expect(checkEventStream([])).toEqual([]);
  });

  it('接続失敗は error 状態になり例外を投げない', async () => {
    const tr = new FakeTransport();
    tr.failNext = 1;
    const board = new DartsliveHomeBoard({ transport: tr });
    await board.connect();
    expect(board.state.status).toBe('error');
  });
});
