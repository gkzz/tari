# tari ローカル版

Linux（WSL を含む）で [mise](https://mise.jdx.dev/getting-started.html) を利用します。mise が Node.js と pnpm を管理します。Node.js 24 以上が必要です。アプリの起動とテストはリポジトリのタスクから実行できます。

Linux または WSL の Bash では、次のコマンドで mise をインストールできます。

```bash
curl https://mise.run | sh
export PATH="$HOME/.local/bin:$PATH"
```

リポジトリのルートで `mise.toml` のツールとタスクを確認します。内容を信頼できる場合に `mise trust` を実行し、`mise install` でツールを導入します。起動とテストには `node_modules` は不要です。

```bash
cat mise.toml
mise trust
mise install
```

## 起動

リポジトリのルートで次を実行します。

```bash
mise run dev
```

ブラウザで http://localhost:8787 を開いてください。接続できない場合は http://127.0.0.1:8787 も使えます。終了はターミナルで Ctrl+C です。再開は同じフォルダで再度 `mise run dev` を実行します。

- 既に8787が使われていれば、`PORT=8888 mise run dev` で起動し http://localhost:8888 を開きます。
- このPCのブラウザ専用です。他の端末には公開されません。同じPCではブラウザを変えても同じ内容を参照できます。ログイン機能はありません。
- 初回起動で data/tari.sqlite を自動作成します。保存先はリポジトリ内なので、書き込み可能な場所で使ってください。バックアップはサーバーを終了して data フォルダごとコピーします。

## 使い方

1. 残量入力で家にある量を入力し、下の「保存して買い物リストを見る」を押します。豚ロースなら初期基準400g、残量150gで250gの購入です。
2. 品名を押すたびに購入チェックが保存されます。購入量は在庫へ自動加算されません。
3. 「基準量」では週の目標を変更して保存できます。0は購入対象外です。冷凍野菜は残り1/3以下で1袋補充、常備品は選んだものだけ表示します。
4. 「次の週へ」を開いてリセットすると、基準量だけを残して残量とチェックを消します。

入力中の残量・基準量は保存ボタンで確定します。保存前にページを移ると入力は破棄されます。買い物リストは同じPCのほかの画面で保存された変更を約5秒ごとに確認します。古い画面での保存は拒否するので、最新の内容を確認して入力し直してください。

## 開発

開発用依存関係は次のタスクでインストールできます。

```bash
mise run install
```

このタスクは `pnpm install --frozen-lockfile --ignore-scripts` を実行します。型チェックに必要な依存関係がまだインストールされていない場合は、`mise run typecheck` がインストールタスクを先に実行します。

テスト、型チェック、両方の確認は次のタスクで実行します。

```bash
mise run test
mise run typecheck
mise run check
```

`tsconfig.json` は TypeScript の型チェック設定です。`src/` と `test/` を対象に、Node.js の型定義を使いながら strict モードで検査します。`noEmit` により JavaScript を生成しません。

サーバーとテストは Node.js 24 以上のネイティブ TypeScript 実行機能で `.ts` を直接動かします。変換用の実行時依存やビルド工程はありません。ブラウザで直接読み込む `public/sync.js` はブラウザ向けの JavaScript としてそのまま残しています。TypeScript 化にはブラウザ用の変換工程が必要になるためです。

## ソース

- src/foods.json は順にID、分類、食材名、単位、基準量、販売単位です。
- src/food.ts に計算、src/view.ts に画面、src/server.ts にHTTPとSQLiteの処理があります。
