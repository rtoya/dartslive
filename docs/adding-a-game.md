# ゲームの追加方法

1. `packages/game-<name>/` を作る（`package.json` は `@darts/board-core` と `@darts/game-engine` のみに依存）
2. `GameModule<Config, State>` を実装して export する。全て純粋関数で書くこと
   - `init` / `onThrow` / `onTurnEnd?` / `onRoundEnd?`（STOCK の価格更新や BOUNTY の持ち越しはここ）
   - `scores`（途中経過）と `result`（同点処理を含む最終順位。`rankPlayers` が使える）
   - 乱数が必要なら `setup.seed` から `nextRandom` / `sample` で状態に持つ（再現性のため `Math.random` 禁止）
3. `apps/web/src/store.ts` の `registry` に `.register(yourGame)` を足す
4. 盤面の色分けが必要なら `apps/web/src/gameViews.ts` の `overlays` に追加
5. テストを書く: `packages/game-territory/test/engine-invariants.test.ts` を参考に、
   Nラウンドで終了 / 3 投上限 / 再現性 / Undo をプロパティテストで確認する
6. `pnpm check` を通す

エンジンやシミュレーター、SDK を変更する必要があれば設計の見直しサイン。まず ADR を確認すること。
