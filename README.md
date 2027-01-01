# 公開手順（Render など、Node.js が動くサーバー）

## Render
1. 外部の PostgreSQL（Neon の無料プランなど）を作り、接続URL（postgresql://…）をコピー
2. このフォルダの中身を、フォルダ構成のまま GitHub にアップロード
3. Render で New → Web Service → そのリポジトリ。Build: `npm install`、Start: `npm start`
4. Environment に `ADMIN_PASSWORD`（パスワード）と `DATABASE_URL`（1のURL）を追加してデプロイ

無料の Web Service は、ファイルが再起動で消え、しばらくアクセスがないと停止します（最初の表示に約1分）。
Render の無料 PostgreSQL は作成から30日で期限切れになるので、長く使うなら避けてください。

## ほかのサーバー
`npm install` のあと `ADMIN_PASSWORD=… npm start`。`DATABASE_URL` がなければ `data/`（`DATA_DIR` で変更可）に保存します。
公開するときは https が必要です（ログインに使う Cookie のため）。
