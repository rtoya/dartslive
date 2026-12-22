# CLAUDE.md

DARTSLIVE HOME 向けゲームプラットフォーム（pnpm workspace / TypeScript strict / React + Vite）。

## コマンド

- `pnpm check` — typecheck → lint → test → build（変更後は必ず通す）
- `pnpm test` — Vitest（fast-check によるプロパティテスト含む）
- `pnpm dev` — apps/web の開発サーバー

## ルール

- 依存方向は docs/adr/0001-architecture.md。循環禁止（`tools/deps.test.ts` が検査）。`game-*` はハードウェア・UI・他ゲームに依存しない
- ゲームロジックは純粋関数のみ。`Math.random` / `Date.now` 禁止（乱数は seed 経由）
- 未検証の BLE 仕様を事実として書かない。SDK の対応表は未検証と明記し、検証項目は docs/ble-research.md に集約
- ライセンス不明/AGPL の外部コードは流用しない
- パッケージは `src/index.ts` を直接 export（ビルド不要）
- ゲーム追加手順は docs/adding-a-game.md
- pnpm 実行は単発コマンドで（パイプ・リダイレクトで包まない）
