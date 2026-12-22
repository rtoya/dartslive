# DARTS PLATFORM

DARTSLIVE HOME と Web Bluetooth で直接つなぎ、公式アプリなしでオリジナルのダーツゲームを遊ぶためのバックエンドレスな Web アプリ。実機がなくてもシミュレーターで遊べる。

## 使い方

```sh
pnpm install
pnpm dev        # http://localhost:5173
pnpm check      # typecheck + lint + test + build
```

実機接続は Mac の Chrome のみ想定。**BLE のセグメント対応表は未検証**（[docs/ble-research.md](docs/ble-research.md)）。

## 構成

| パッケージ | 役割 |
|---|---|
| `board-core` | セグメント/投球の正規化型、盤面ジオメトリ、`DartBoard` 契約 |
| `dartslive-home-sdk` | BLE トランスポート、パケットデコーダ、再接続、Raw ログ |
| `board-simulator` | `DartBoard` のシミュレーター実装（精度付きランダム投球） |
| `game-engine` | イベントソーシング型の進行管理（ターン/ラウンド/Undo/再生） |
| `game-territory` | TERRITORY（陣取り合戦） |
| `ui` | SVG ボード等の共有コンポーネント |
| `apps/web` | アプリ本体 |

設計判断は [docs/adr](docs/adr/0001-architecture.md)、ゲーム追加は [docs/adding-a-game.md](docs/adding-a-game.md)。

## 状況

- Phase 1（基盤）/ Phase 2（TERRITORY MVP）: 実装済み
- Phase 3（実機検証）/ Phase 4（STOCK・BOUNTY・Monte Carlo・効果音・PWA）: 未着手
