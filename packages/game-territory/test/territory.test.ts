import { hit, type Segment } from '@darts/board-core';
import { createSession, dispatch, resultOf, type GameEvent } from '@darts/game-engine';
import { describe, expect, it } from 'vitest';
import { powerNeeded, territory, targetIndex } from '../src';

const setup = (rounds = 3) => ({
  gameId: 'territory', playerNames: ['A', 'B'], rounds, seed: 1, turnOrder: 'fixed' as const, config: territory.defaultConfig,
});
const T = (n: number): GameEvent => ({ type: 'throw', throw: hit({ kind: 'number', number: n as never, ring: 'triple' }) });
const S = (n: number): GameEvent => ({ type: 'throw', throw: hit({ kind: 'number', number: n as never, ring: 'single-inner' }) });
const END: GameEvent = { type: 'endTurn' };
const play = (events: GameEvent[], rounds = 3) =>
  events.reduce((s, e) => dispatch(territory, s, e), createSession(territory, setup(rounds)));

describe('TERRITORY', () => {
  it('ヒットで占領し、倍率が占領力になる', () => {
    const s = play([T(20)]);
    expect(s.state.game.power[0]![targetIndex(20)]).toBe(3);
    expect(s.state.game.owners[targetIndex(20)]).toBe(0);
  });

  it('同点なら現所有者が守り、上回ると奪取できる', () => {
    const s = play([T(20), END, T(20), END]);
    expect(s.state.game.owners[targetIndex(20)]).toBe(0); // 3 vs 3 → 守る
    expect(powerNeeded(s.state.game, 1, targetIndex(20))).toBe(1);
    const s2 = dispatch(territory, s, S(20));
    // B は次の自分のターンのため endTurn 済み。A のターンなので A が加算されてしまう点に注意
    expect(s2.state.game.power[0]![targetIndex(20)]).toBe(4);
  });

  it('リード上限（leadCap）で占領力が頭打ちになる', () => {
    const s = play([T(20), T(20), T(20)]);
    expect(s.state.game.power[0]![targetIndex(20)]).toBe(4);
  });

  it('BULL は bullWeight 陣地分として数える', () => {
    const bull: Segment = { kind: 'bull', ring: 'inner' };
    const s = play([{ type: 'throw', throw: hit(bull) }]);
    expect(territory.scores(s.state.game, s.setup)).toEqual([2, 0]);
  });

  it('同点時は総占領力で順位を決め、全く同じなら引き分け', () => {
    // A: 20 を T で所有(3)、B: 19 を S で所有(1) → 同数 1 陣地。所有陣地の占領力で A が上
    const s = play([T(20), END, S(19), END]);
    expect(resultOf(territory, s).ranking[0]!.playerIndex).toBe(0);
    const tie = play([S(20), END, S(19), END]);
    expect(resultOf(territory, tie).winners).toEqual([0, 1]);
  });
});
