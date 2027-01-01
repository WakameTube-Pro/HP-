import http from "node:http";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { Store } from "./src/worker.js";
import { fileStorage, pgStorage } from "./src/storage.js";

const env = process.env;
if (env.RENDER && !env.DATABASE_URL && !env.DATA_DIR && !env.ALLOW_TEMP_DATA) {
  console.error("DATABASE_URL がありません。このままだと再起動で内容が消えるため、起動を中止します。");
  process.exit(1);
}
let storage;
if (env.DATABASE_URL) {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  pool.on("error", e => console.error("データベースとの接続が切れました", e.message));
  storage = await pgStorage((text, params) => pool.query(text, params));
} else storage = fileStorage(env.DATA_DIR || "./data");

const app = new Store({ storage }, { ADMIN_PASSWORD: env.ADMIN_PASSWORD });
const pub = fileURLToPath(new URL("./public/", import.meta.url));
const types = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8" };

http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, "http://localhost");
    if (!pathname.startsWith("/api/") && !pathname.startsWith("/_blob/")) {
      const name = pathname === "/" ? "index.html" : pathname.slice(1);
      if (!/^[\w-]+\.(html|js)$/.test(name) || !fs.existsSync(pub + name)) return res.writeHead(404).end("Not found");
      res.writeHead(200, { "content-type": types[name.split(".").pop()], "cache-control": "no-cache" });
      return res.end(fs.readFileSync(pub + name));
    }
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      if ((size += c.length) > 8000000) return res.writeHead(413).end();
      chunks.push(c);
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
    // 接続元（投稿間隔の制限に使う）
    headers.set("CF-Connecting-IP", String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress || "local");
    const out = await app.fetch(new Request("http://localhost" + req.url, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) }));
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(env.PORT || 3000, "0.0.0.0", () => console.log("http://localhost:" + (env.PORT || 3000)));
