# Netlifyで公開する手順（ブラウザだけでできます）

1. GitHubで新しいリポジトリを作り、このフォルダの**中身**を、フォルダ構成のままアップロードする
   （Add file → Upload files に、public・netlify・src と各ファイルをまとめてドラッグ）
2. app.netlify.com で Add new project → Import an existing project → GitHub → そのリポジトリを選ぶ
3. ビルドコマンドは空欄のまま（公開フォルダは netlify.toml で public に指定済み）
4. 環境変数 `ADMIN_PASSWORD` を追加して Deploy
   （後から追加・変更するときは Project configuration → Environment variables。変更後は再デプロイ）

- ドラッグ&ドロップ（Netlify Drop）は使わないでください。サーバー処理の部品が入らないおそれがあります。
- パスワードはコードに書かないでください。
- 同時に大量の操作があると、投稿間隔の制限などが効きにくいことがあります。
