import type { DartBoard } from './board';
import { isValidBoardEvent, type BoardEvent } from './events';

/**
 * DartBoard 実装が従うべき契約の検証ヘルパー。実機デコーダ経由・シミュレーター経由のどちらにも
 * 同じ検査を適用するために board-core に置く。違反があれば説明文字列の配列を返す。
 */
export function checkEventStream(events: readonly BoardEvent[]): string[] {
  const problems: string[] = [];
  let last = -Infinity;
  events.forEach((e, i) => {
    if (!isValidBoardEvent(e)) problems.push(`#${i}: 不正なイベント ${JSON.stringify(e)}`);
    else {
      if (e.timestamp < last) problems.push(`#${i}: timestamp が逆行している`);
      last = e.timestamp;
    }
  });
  return problems;
}

/** ボードを購読し、fn 実行中に流れたイベントを集めて契約違反を返す。 */
export async function collectAndCheck(
  board: DartBoard,
  fn: () => void | Promise<void>,
): Promise<{ events: BoardEvent[]; problems: string[] }> {
  const events: BoardEvent[] = [];
  const off = board.subscribe((e) => events.push(e));
  try {
    await fn();
  } finally {
    off();
  }
  return { events, problems: checkEventStream(events) };
}
