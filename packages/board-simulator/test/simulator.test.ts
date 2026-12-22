import { ALL_SEGMENTS, collectAndCheck, segmentAt, segmentCenter, segmentKey } from '@darts/board-core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SimulatedBoard } from '../src';

describe('geometry', () => {
  it('各セグメントの代表点はそのセグメントに着弾する', () => {
    for (const s of ALL_SEGMENTS) {
      const c = segmentCenter(s);
      const r = segmentAt(c.x, c.y);
      expect(r && segmentKey(r)).toBe(segmentKey(s));
    }
  });
  it('盤外は null', () => expect(segmentAt(200, 0)).toBeNull());
});

describe('SimulatedBoard', () => {
  it('どんな操作列でも DartBoard 契約を満たす', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.constantFrom('aim', 'rand', 'miss', 'change', 'click'), { maxLength: 60 }), fc.integer(), async (ops, seed) => {
        const b = new SimulatedBoard({ seed });
        await b.connect();
        const { problems } = await collectAndCheck(b, () => {
          for (const op of ops) {
            if (op === 'aim') b.throwAimed({ kind: 'number', number: 20, ring: 'triple' });
            else if (op === 'rand') b.throwRandom();
            else if (op === 'miss') b.submitMiss();
            else if (op === 'change') b.submitChange();
            else b.throwAt({ kind: 'bull', ring: 'inner' });
          }
        });
        expect(problems).toEqual([]);
      }),
    );
  });
  it('未接続・不正入力ではイベントを出さない', async () => {
    const b = new SimulatedBoard();
    const { events } = await collectAndCheck(b, () => b.submitMiss());
    expect(events).toEqual([]);
    await b.connect();
    const r = await collectAndCheck(b, () => b.throwAt({ kind: 'number', number: 99 } as never));
    expect(r.events).toEqual([]);
  });
  it('精度が高いほど狙いに当たりやすい', async () => {
    const hits = async (sigma: number) => {
      const b = new SimulatedBoard({ seed: 7, sigmaMm: sigma });
      await b.connect();
      const { events } = await collectAndCheck(b, () => { for (let i = 0; i < 300; i++) b.throwAimed({ kind: 'number', number: 20, ring: 'triple' }); });
      return events.filter((e) => e.type === 'throw' && e.throw.kind === 'hit' && segmentKey(e.throw.segment) === '20-triple').length;
    };
    expect(await hits(5)).toBeGreaterThan(await hits(60));
  });
});
