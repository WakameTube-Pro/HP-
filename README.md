# Cloudflare Workers で公開する手順（ブラウザだけ）

1. このフォルダの中身を、フォルダ構成のまま GitHub にアップロード
2. Cloudflare の Workers & Pages でそのリポジトリを読み込む
   - Project name：zzzzzznn-home（wrangler.jsonc の name と同じにする）
   - Build command：空欄　Deploy command：npx wrangler deploy
   - Protect with Cloudflare Access：オフ
3. デプロイ後、Settings → Variables and Secrets で ADMIN_PASSWORD を「Secret」として追加
