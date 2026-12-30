# tari

- Node.js 24 以上を使い、起動は `mise run dev`、テストは `mise run test` で行う。
- ツールとタスクは `mise.toml` で管理する。型チェックは `mise run typecheck`、テストと型チェックの一括実行は `mise run check` を使う。
- サーバーはループバックアドレスだけで待ち受ける。実データのある `data/` はテストに使わない。
