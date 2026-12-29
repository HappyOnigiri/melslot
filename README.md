# スロットめるちゃも ～ここから、セッション！～

## 概要

「スロットめるちゃも ～ここから、セッション！～」は、スマートフォンと PC に対応したブラウザゲームです。

## 開発手順

Node.js 24、Python 3、非公開素材リポジトリへのアクセス権が必要です。

1. 本体と同じ親ディレクトリに `melslot-private-assets` をクローンします。
2. 本体のルートで `python3 tools/private-assets.py` を実行し、画像・動画・音源を準備します。
3. `npm ci` で依存関係をインストールします。
4. `npm run dev` で開発サーバーを起動します。
5. ブラウザで [http://127.0.0.1:5173/](http://127.0.0.1:5173/) を開きます。

詳しくは [非公開素材の準備](/docs/testing.md#非公開素材の準備)と [ビルドとテスト](/docs/game.md#ビルドとテスト)を参照してください。

## 本番の遊技レポート

Turso CLI でログインしてから `make dashboard` を実行すると、ブラウザで集計を確認できます。
[集計方法と起動手順](/docs/game.md#本番の遊技レポート)を参照してください。

## ライセンス

本プロジェクトのソースコードは [MIT License](/LICENSE) で公開しています。

- `public/fonts/` のフォントには SIL Open Font License 1.1 が適用されます。著作権表示と利用条件は [OFL.txt](/public/fonts/OFL.txt)、[KitDela](/public/fonts/KitDela-OFL.txt)、[KitDot](/public/fonts/KitDot-OFL.txt)、[KitRock](/public/fonts/KitRock-OFL.txt) を参照してください。
- キャラクター、イラスト、画像（SVG を含む）、動画、楽曲、効果音、ボイスは MIT ライセンスの対象外です。権利は各権利者に帰属します。
- 第三者のライブラリにはそれぞれのライセンスが適用されます。

資料中の画像は、非公開素材を復元したローカル環境で参照できます。
