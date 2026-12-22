import type { Throw } from '@darts/board-core';

export const THROWS_PER_TURN = 3;
export const MAX_PLAYERS = 4;

export type TurnOrder = 'fixed' | 'snake';

export interface GameSetup<C = unknown> {
  gameId: string;
  playerNames: string[];
  rounds: number;
  /** ランダム性を使うゲームの再現用 seed（32bit 整数）。 */
  seed: number;
  turnOrder: TurnOrder;
  config: C;
}

export interface TurnInfo {
  /** 1 始まり */
  round: number;
  playerIndex: number;
  /** このターンで何投目か（0 始まり） */
  throwIndex: number;
}

export interface RankEntry {
  playerIndex: number;
  /** 1 始まり。同順位は同じ値 */
  rank: number;
  score: number;
}

export interface GameResult {
  ranking: RankEntry[];
  /** 1 位のプレイヤー（引き分けなら複数） */
  winners: number[];
}

/** ゲームモジュール。ゲーム固有のロジックは全てここに閉じ込め、全て純粋関数で書く。 */
export interface GameModule<C = unknown, G = unknown> {
  id: string;
  name: string;
  tagline: string;
  rules: string[];
  defaultConfig: C;
  defaultRounds: number;
  defaultTurnOrder: TurnOrder;
  /** 不完全・不正な設定を補正して返す（例外は投げない）。 */
  normalizeConfig(config: Partial<C> | undefined): C;
  init(setup: GameSetup<C>): G;
  onThrow(game: G, t: Throw, turn: TurnInfo, setup: GameSetup<C>): G;
  onTurnEnd?(game: G, turn: { round: number; playerIndex: number }, setup: GameSetup<C>): G;
  onRoundEnd?(game: G, round: number, setup: GameSetup<C>): G;
  /** プレイヤーごとの見出しスコア（途中経過・最終順位の両方に使う） */
  scores(game: G, setup: GameSetup<C>): number[];
  /** 同点処理を含む最終結果。ゲーム固有のタイブレークはここで定義する。 */
  result(game: G, setup: GameSetup<C>): GameResult;
}

export interface ThrowRecord {
  round: number;
  playerIndex: number;
  throwIndex: number;
  throw: Throw;
}

export interface EngineState<G = unknown> {
  status: 'playing' | 'finished';
  /** 1 始まり。finished のときは rounds + 1 */
  round: number;
  /** ラウンド内の手番位置（0..players-1）。実プレイヤーは turnOrder で決まる */
  turnPos: number;
  currentPlayer: number;
  throwsInTurn: Throw[];
  throws: ThrowRecord[];
  game: G;
}

export type GameEvent =
  | { type: 'throw'; throw: Throw }
  | { type: 'endTurn' }
  | { type: 'undo' };

export interface GameSession<C = unknown, G = unknown> {
  setup: GameSetup<C>;
  /** 受け付けた/却下したものを含む全入力。ここから状態を再構築できる。 */
  events: GameEvent[];
  state: EngineState<G>;
  /** Undo 用。state に至る直前までの状態スタック */
  history: EngineState<G>[];
}

/** 保存用の対局記録（イベントとセットアップから完全に再生できる）。 */
export interface GameRecord {
  id: string;
  finishedAt: number;
  setup: GameSetup;
  events: GameEvent[];
  result: GameResult;
}
