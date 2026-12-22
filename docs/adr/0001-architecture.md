# ADR 0001: アーキテクチャと主要な設計判断

## 依存方向（循環禁止。`tools/deps.test.ts` で検証）

```
board-core ← dartslive-home-sdk
           ← board-simulator
           ← game-engine ← game-territory (/ 今後の game-*)
           ← ui
apps/web → 全て
```

- `game-*` 同士は依存しない。`game-engine` は board-core 以外に依存しない
- ゲームはハードウェアを知らず、`Throw`（正規化済み投球）だけを受け取る

## 判断

1. **共通型は board-core に集約**。`DartBoard` インターフェースを実機とシミュレーターが実装し、契約検証ヘルパー（`checkEventStream`）を共有する
2. **エンジンはイベントソーシング**。`GameSession = setup + events`、`replay` で再構築可能。`dispatch` は純粋関数。Undo は状態スタックで実装。無効な入力は状態を変えない
3. **ターン終了は明示的な `endTurn`（= CHANGE）**。実機は 3 投後にダーツを抜く操作が必要なため、3 投で自動進行すると次のプレイヤーの CHANGE を誤って消費する。3 投後の投球は却下される
4. **snake 手番**（偶数ラウンド逆順）を `turnOrder` としてエンジンで提供し、先攻後攻の有利を相殺
5. **乱数は seed + 純粋関数**（`nextRandom`）。状態に含めて再現可能にする
6. **パッケージはソースを直接公開**（`exports: ./src/index.ts`）。ビルド手順を増やさず Vite/Vitest/tsc がそのまま解決
7. **XState は不採用**。エンジン自体が小さな reducer で、状態機械ライブラリを足す利点が薄い（「過剰な抽象化を避ける」方針）。Playwright は Phase 2 範囲外のため未導入（後続で追加）
8. **ゲーム固有の盤面可視化は web 側の `gameViews.ts`**。ロジックと表示を分離
9. **SDK のコード→セグメント表は `segment-map.ts` に分離**し、未検証である旨を明記。デコーダは例外を投げず理由付きで失敗を返す
10. **ライセンス不明/AGPL のコードは流用しない**。仕様事実のみ参照（docs/ble-research.md）

## TERRITORY のルール判断

- 同点: 現所有者が守る（奪うには strictly 上回る）
- BULL: 陣地として扱い、`bullWeight`（既定 2）陣地分でカウント。インナー=2、アウター=1 の占領力
- **`leadCap`（既定 4）**: 最強の相手に対するリードを制限。無制限だと積み上げた陣地が奪えず逆転性が失われるため
- 最終順位: 所有陣地数 → 所有陣地の占領力合計 → 総占領力 → 引き分け
- 公平性: 既定は snake 手番
- 上記の数値は仮置き。Monte Carlo によるバランス検証は Phase 4
