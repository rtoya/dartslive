import { ALL_SEGMENTS, MISS, hit, type Throw } from '@darts/board-core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { territory } from '../src';
import {
  createSession,
  dispatch,
  replay,
  type GameEvent,
  type GameSession,
  type GameSetup,
} from '@darts/game-engine';
import type { TerritoryConfig, TerritoryState } from '../src';

const throwArb: fc.Arbitrary<Throw> = fc.oneof(
  fc.constant(MISS),
  fc.constantFrom(...ALL_SEGMENTS).map(hit),
);

const eventArb: fc.Arbitrary<GameEvent> = fc.oneof(
  { weight: 6, arbitrary: throwArb.map((t): GameEvent => ({ type: 'throw', throw: t })) },
  { weight: 3, arbitrary: fc.constant<GameEvent>({ type: 'endTurn' }) },
  { weight: 1, arbitrary: fc.constant<GameEvent>({ type: 'undo' }) },
);

const setupArb: fc.Arbitrary<GameSetup<TerritoryConfig>> = fc.record({
  gameId: fc.constant('territory'),
  playerNames: fc.integer({ min: 1, max: 4 }).map((n) => Array.from({ length: n }, (_, i) => `P${i + 1}`)),
  rounds: fc.integer({ min: 1, max: 10 }),
  seed: fc.integer(),
  turnOrder: fc.constantFrom('fixed' as const, 'snake' as const),
  config: fc.constant(territory.defaultConfig),
});

type S = GameSession<TerritoryConfig, TerritoryState>;
const run = (setup: GameSetup<TerritoryConfig>, events: GameEvent[]): S => replay(territory, setup, events);

/** 規定通りのプレイ（3 投して endTurn）を最後まで流す。 */
function fullGame(setup: GameSetup<TerritoryConfig>, throws: Throw[]): S {
  let s = createSession(territory, setup);
  let i = 0;
  let guard = 0;
  while (s.state.status === 'playing' && guard++ < 10_000) {
    for (let k = 0; k < 3; k++) s = dispatch(territory, s, { type: 'throw', throw: throws[i++ % throws.length]! });
    s = dispatch(territory, s, { type: 'endTurn' });
  }
  return s;
}

describe('game-engine invariants', () => {
  it('任意の投球パターンで必ず N ラウンドで終了する', () => {
    fc.assert(
      fc.property(setupArb, fc.array(throwArb, { minLength: 1, maxLength: 30 }), (setup, throws) => {
        const s = fullGame(setup, throws);
        expect(s.state.status).toBe('finished');
        expect(s.state.round).toBe(setup.rounds + 1);
        // 全員が N ラウンド分ターンを持った: 投球は 3 * players * rounds ちょうど
        expect(s.state.throws.length).toBe(3 * setup.playerNames.length * setup.rounds);
      }),
    );
  });

  it('1 ターンの投球数は 3 を超えず、任意のイベント列でも状態が不変条件を保つ', () => {
    fc.assert(
      fc.property(setupArb, fc.array(eventArb, { maxLength: 200 }), (setup, events) => {
        let s = createSession(territory, setup);
        for (const e of events) {
          s = dispatch(territory, s, e);
          expect(s.state.throwsInTurn.length).toBeLessThanOrEqual(3);
          expect(s.state.round).toBeGreaterThanOrEqual(1);
          expect(s.state.round).toBeLessThanOrEqual(setup.rounds + 1);
          expect(s.state.currentPlayer).toBeGreaterThanOrEqual(0);
          expect(s.state.currentPlayer).toBeLessThan(setup.playerNames.length);
        }
      }),
    );
  });

  it('ターンが不正にスキップされない（endTurn のたびに手番が 1 つ進む）', () => {
    fc.assert(
      fc.property(setupArb, (setup) => {
        let s = createSession(territory, setup);
        const seen: string[] = [];
        while (s.state.status === 'playing') {
          seen.push(`${s.state.round}:${s.state.currentPlayer}`);
          s = dispatch(territory, s, { type: 'endTurn' });
        }
        // 各ラウンドに全プレイヤーがちょうど 1 回ずつ登場
        for (let r = 1; r <= setup.rounds; r++) {
          const players = seen.filter((x) => x.startsWith(`${r}:`)).map((x) => Number(x.split(':')[1]));
          expect([...players].sort()).toEqual(setup.playerNames.map((_, i) => i));
        }
      }),
    );
  });

  it('終了後の投球・endTurn で状態が変化しない', () => {
    fc.assert(
      fc.property(setupArb, fc.array(throwArb, { minLength: 1, maxLength: 10 }), fc.array(eventArb, { maxLength: 20 }), (setup, throws, extra) => {
        const done = fullGame(setup, throws);
        let s = done;
        for (const e of extra.filter((e) => e.type !== 'undo')) s = dispatch(territory, s, e);
        expect(s.state).toEqual(done.state);
      }),
    );
  });

  it('同一の初期状態とイベント履歴から同一結果になる（再現性）', () => {
    fc.assert(
      fc.property(setupArb, fc.array(eventArb, { maxLength: 150 }), (setup, events) => {
        const a = run(setup, events);
        const b = run(setup, events);
        expect(b.state).toEqual(a.state);
      }),
    );
  });

  it('Undo で直前の状態に正しく復元される', () => {
    fc.assert(
      fc.property(setupArb, fc.array(eventArb.filter((e) => e.type !== 'undo'), { maxLength: 100 }), (setup, events) => {
        const before = run(setup, events);
        for (const e of [{ type: 'throw', throw: MISS }, { type: 'endTurn' }] as GameEvent[]) {
          const after = dispatch(territory, before, e);
          const undone = dispatch(territory, after, { type: 'undo' });
          // 受理された操作のみ巻き戻る。却下された操作の後の undo は 1 つ前に戻るので、受理時のみ検証
          if (after.history.length > before.history.length) expect(undone.state).toEqual(before.state);
        }
      }),
    );
  });

  it('不正な Throw は無視される', () => {
    const setup = { gameId: 'territory', playerNames: ['A', 'B'], rounds: 2, seed: 1, turnOrder: 'fixed' as const, config: territory.defaultConfig };
    const s0 = createSession(territory, setup);
    const bad = { type: 'throw', throw: { kind: 'hit', segment: { kind: 'number', number: 99, ring: 'x' } } } as unknown as GameEvent;
    expect(dispatch(territory, s0, bad).state).toEqual(s0.state);
  });

  it('snake では偶数ラウンドの手番が逆順になる', () => {
    const setup = { gameId: 'territory', playerNames: ['A', 'B', 'C'], rounds: 2, seed: 1, turnOrder: 'snake' as const, config: territory.defaultConfig };
    let s = createSession(territory, setup);
    const order: number[] = [];
    while (s.state.status === 'playing') {
      order.push(s.state.currentPlayer);
      s = dispatch(territory, s, { type: 'endTurn' });
    }
    expect(order).toEqual([0, 1, 2, 2, 1, 0]);
  });
});
