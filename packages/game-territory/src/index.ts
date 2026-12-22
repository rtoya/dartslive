import { ALL_TARGETS, BULL_TARGET, multiplier, targetOf, type TargetId, type Throw } from '@darts/board-core';
import { rankPlayers, type GameModule, type GameSetup } from '@darts/game-engine';

export interface TerritoryConfig {
  /** 最強の相手に対する占領力のリード上限。逆転可能性を保つための上限（既定 4）。 */
  leadCap: number;
  /** BULL 陣地を何陣地分として数えるか（既定 2。狙いにくいため）。 */
  bullWeight: number;
}

export interface TerritoryState {
  /** power[player][targetIndex]。targetIndex は ALL_TARGETS の並び（0..19 = 数字、20 = BULL） */
  power: number[][];
  /** owners[targetIndex] = 所有プレイヤー or null */
  owners: (number | null)[];
}

export const targetIndex = (t: TargetId): number => (t === BULL_TARGET ? 20 : t - 1);
export const targetAt = (i: number): TargetId => ALL_TARGETS[i]!;

function weight(i: number, c: TerritoryConfig): number {
  return i === 20 ? c.bullWeight : 1;
}

function maxOther(power: number[][], player: number, ti: number): number {
  let m = 0;
  power.forEach((row, p) => {
    if (p !== player) m = Math.max(m, row[ti]!);
  });
  return m;
}

/** 陣地を奪う/確保するのに必要な追加占領力。既に所有していれば 0。 */
export function powerNeeded(state: TerritoryState, player: number, ti: number): number {
  if (state.owners[ti] === player) return 0;
  const mine = state.power[player]![ti]!;
  return Math.max(maxOther(state.power, player, ti) - mine + 1, 0) || 1;
}

function resolveOwner(power: number[][], prev: number | null, ti: number): number | null {
  const top = Math.max(...power.map((r) => r[ti]!));
  if (top === 0) return null;
  const leaders = power.flatMap((r, p) => (r[ti] === top ? [p] : []));
  if (prev !== null && leaders.includes(prev)) return prev; // 同点なら現所有者が守る
  return leaders.length === 1 ? leaders[0]! : null;
}

export const territory: GameModule<TerritoryConfig, TerritoryState> = {
  id: 'territory',
  name: 'TERRITORY',
  tagline: '陣取り合戦',
  rules: [
    '数字 1〜20 と BULL が陣地。ヒットした陣地に占領力を加算（S=1 / D=2 / T=3、インナーブル=2、アウターブル=1）。',
    '最も占領力が高いプレイヤーがその陣地を所有。同点なら現所有者が守る。',
    '最強の相手へのリードは leadCap まで。リードしすぎて逆転不能になるのを防ぐ。',
    'BULL は bullWeight 陣地分として数える。',
    '最終ラウンド終了時の所有陣地数で勝敗を決める。同点は総占領力、それも同じなら引き分け。',
    '偶数ラウンドは手番を逆順にして先攻・後攻の有利不利を相殺する（snake）。',
  ],
  defaultConfig: { leadCap: 4, bullWeight: 2 },
  defaultRounds: 8,
  defaultTurnOrder: 'snake',
  normalizeConfig(c) {
    const d = territory.defaultConfig;
    const int = (v: unknown, min: number, max: number, fb: number): number =>
      typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fb;
    return { leadCap: int(c?.leadCap, 1, 20, d.leadCap), bullWeight: int(c?.bullWeight, 1, 5, d.bullWeight) };
  },
  init(setup: GameSetup<TerritoryConfig>) {
    return {
      power: setup.playerNames.map(() => new Array<number>(21).fill(0)),
      owners: new Array<number | null>(21).fill(null),
    };
  },
  onThrow(g, t: Throw, turn, setup) {
    if (t.kind !== 'hit') return g;
    const ti = targetIndex(targetOf(t.segment));
    const p = turn.playerIndex;
    const power = g.power.map((r) => [...r]);
    const cap = maxOther(power, p, ti) + setup.config.leadCap;
    power[p]![ti] = Math.min(power[p]![ti]! + multiplier(t.segment), cap);
    const owners = [...g.owners];
    owners[ti] = resolveOwner(power, g.owners[ti]!, ti);
    return { power, owners };
  },
  scores(g, setup) {
    return setup.playerNames.map((_, p) =>
      g.owners.reduce<number>((sum, o, i) => (o === p ? sum + weight(i, setup.config) : sum), 0),
    );
  },
  result(g, setup) {
    const owned = (p: number): number =>
      g.owners.reduce<number>((s, o, i) => (o === p ? s + g.power[p]![i]! : s), 0);
    const total = (p: number): number => g.power[p]!.reduce((a, b) => a + b, 0);
    const scores = territory.scores(g, setup);
    return rankPlayers(
      scores,
      scores.map((_, p) => [owned(p), total(p)]),
    );
  },
};
