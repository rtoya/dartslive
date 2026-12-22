import { ALL_TARGETS, targetLabel, type TargetId } from '@darts/board-core';
import { powerNeeded, targetIndex, type TerritoryState } from '@darts/game-territory';
import { PLAYER_COLORS } from '@darts/ui';

/**
 * ゲームごとのボード可視化。ゲーム追加時はここに 1 エントリ足す（docs/adding-a-game.md）。
 * 盤面の色分け・注記だけを返し、ゲームロジックは持たない。
 */
export interface BoardOverlay {
  colors: Partial<Record<TargetId, string>>;
  notes: Partial<Record<TargetId, string>>;
  /** 手番プレイヤーから見た、各陣地の補足（ヒント表示用） */
  legend?: string;
}

export function territoryOverlay(game: TerritoryState, currentPlayer: number): BoardOverlay {
  const colors: BoardOverlay['colors'] = {};
  const notes: BoardOverlay['notes'] = {};
  for (const t of ALL_TARGETS) {
    const i = targetIndex(t);
    const owner = game.owners[i] ?? null;
    if (owner !== null) colors[t] = PLAYER_COLORS[owner];
    const mine = game.power[currentPlayer]![i]!;
    const top = Math.max(...game.power.map((r) => r[i]!));
    if (top > 0) {
      const need = powerNeeded(game, currentPlayer, i);
      notes[t] = owner === currentPlayer ? `${mine}` : `${mine}/${top} +${need}`;
    }
  }
  return { colors, notes, legend: `各陣地: 自分の力/最大の力 +奪取に必要な力（${targetLabel(20)} など）` };
}

export const overlays: Record<string, (game: never, currentPlayer: number) => BoardOverlay> = {
  territory: territoryOverlay as (game: never, currentPlayer: number) => BoardOverlay,
};
