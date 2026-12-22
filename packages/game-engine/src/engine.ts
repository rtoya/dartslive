import { isValidThrow } from '@darts/board-core';
import {
  MAX_PLAYERS,
  THROWS_PER_TURN,
  type EngineState,
  type GameEvent,
  type GameModule,
  type GameResult,
  type GameSession,
  type GameSetup,
} from './types';

export class InvalidSetupError extends Error {}

export function validateSetup(setup: GameSetup): void {
  const n = setup.playerNames.length;
  if (n < 1 || n > MAX_PLAYERS) throw new InvalidSetupError(`プレイヤー数は 1〜${MAX_PLAYERS} 人`);
  if (!Number.isInteger(setup.rounds) || setup.rounds < 1) {
    throw new InvalidSetupError('ラウンド数は 1 以上の整数');
  }
  if (!Number.isInteger(setup.seed)) throw new InvalidSetupError('seed は整数');
}

/** そのラウンド・手番位置で投げるプレイヤー。snake は偶数ラウンドが逆順（先攻/後攻の有利不利を相殺）。 */
export function playerAt(setup: GameSetup, round: number, turnPos: number): number {
  const n = setup.playerNames.length;
  return setup.turnOrder === 'snake' && round % 2 === 0 ? n - 1 - turnPos : turnPos;
}

export function createSession<C, G>(module: GameModule<C, G>, setup: GameSetup<C>): GameSession<C, G> {
  validateSetup(setup);
  const normalized: GameSetup<C> = { ...setup, config: module.normalizeConfig(setup.config) };
  const state: EngineState<G> = {
    status: 'playing',
    round: 1,
    turnPos: 0,
    currentPlayer: playerAt(normalized, 1, 0),
    throwsInTurn: [],
    throws: [],
    game: module.init(normalized),
  };
  return { setup: normalized, events: [], state, history: [] };
}

function endTurn<C, G>(module: GameModule<C, G>, setup: GameSetup<C>, s: EngineState<G>): EngineState<G> {
  let game = s.game;
  if (module.onTurnEnd) {
    game = module.onTurnEnd(game, { round: s.round, playerIndex: s.currentPlayer }, setup);
  }
  let round = s.round;
  let turnPos = s.turnPos + 1;
  if (turnPos >= setup.playerNames.length) {
    if (module.onRoundEnd) game = module.onRoundEnd(game, round, setup);
    round += 1;
    turnPos = 0;
  }
  const finished = round > setup.rounds;
  return {
    ...s,
    status: finished ? 'finished' : 'playing',
    round,
    turnPos,
    currentPlayer: finished ? s.currentPlayer : playerAt(setup, round, turnPos),
    throwsInTurn: [],
    game,
  };
}

/**
 * 1 イベントを適用して新しいセッションを返す。純粋関数。
 * 無効な入力（終了後の投球・4 投目・不正データ）は状態を変えずにイベントだけ記録する。
 */
export function dispatch<C, G>(
  module: GameModule<C, G>,
  session: GameSession<C, G>,
  event: GameEvent,
): GameSession<C, G> {
  const { setup, state } = session;
  const events = [...session.events, event];
  const unchanged = { ...session, events };

  if (event.type === 'undo') {
    const prev = session.history[session.history.length - 1];
    if (!prev) return unchanged;
    return { setup, events, state: prev, history: session.history.slice(0, -1) };
  }
  if (state.status === 'finished') return unchanged;

  if (event.type === 'throw') {
    if (!isValidThrow(event.throw) || state.throwsInTurn.length >= THROWS_PER_TURN) return unchanged;
    const throwIndex = state.throwsInTurn.length;
    const turn = { round: state.round, playerIndex: state.currentPlayer, throwIndex };
    const next: EngineState<G> = {
      ...state,
      throwsInTurn: [...state.throwsInTurn, event.throw],
      throws: [...state.throws, { ...turn, throw: event.throw }],
      game: module.onThrow(state.game, event.throw, turn, setup),
    };
    return { setup, events, state: next, history: [...session.history, state] };
  }

  if (event.type === 'endTurn') {
    return { setup, events, state: endTurn(module, setup, state), history: [...session.history, state] };
  }
  return unchanged;
}

/** セットアップとイベント履歴からセッションを再構築する（決定論的）。 */
export function replay<C, G>(
  module: GameModule<C, G>,
  setup: GameSetup<C>,
  events: readonly GameEvent[],
): GameSession<C, G> {
  return events.reduce((s, e) => dispatch(module, s, e), createSession(module, setup));
}

export function currentScores<C, G>(module: GameModule<C, G>, session: GameSession<C, G>): number[] {
  return module.scores(session.state.game, session.setup);
}

export function resultOf<C, G>(module: GameModule<C, G>, session: GameSession<C, G>): GameResult {
  return module.result(session.state.game, session.setup);
}

export function isFinished(session: GameSession<unknown, unknown>): boolean {
  return session.state.status === 'finished';
}

/** 同点を同順位にするランキング生成のヘルパー（降順。tiebreak が大きいほど上位）。 */
export function rankPlayers(scores: number[], tiebreak?: (number | number[])[]): GameResult {
  const key = (i: number): number[] => {
    const t = tiebreak?.[i];
    return [scores[i]!, ...(Array.isArray(t) ? t : t === undefined ? [] : [t])];
  };
  const cmp = (a: number[], b: number[]): number => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const d = (b[i] ?? 0) - (a[i] ?? 0);
      if (d !== 0) return d;
    }
    return 0;
  };
  const order = scores.map((_, i) => i).sort((a, b) => cmp(key(a), key(b)) || a - b);
  const ranking = order.map((playerIndex, pos) => {
    const prev = order[pos - 1];
    const rank =
      pos > 0 && prev !== undefined && cmp(key(prev), key(playerIndex)) === 0
        ? 0 // 後で埋める
        : pos + 1;
    return { playerIndex, rank, score: scores[playerIndex]! };
  });
  for (let i = 1; i < ranking.length; i++) {
    if (ranking[i]!.rank === 0) ranking[i]!.rank = ranking[i - 1]!.rank;
  }
  return { ranking, winners: ranking.filter((r) => r.rank === 1).map((r) => r.playerIndex) };
}
