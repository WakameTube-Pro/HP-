// Netlify版の入口。処理は src/worker.js、保存は Netlify Blobs
import { getStore } from "@netlify/blobs";
import { Store } from "../../src/worker.js";

const blobs = () => getStore({ name: "site", consistency: "strong" });

const storage = {
  async get(key) {
    if (key.startsWith("blob/")) {
      const r = await blobs().getWithMetadata(key, { type: "arrayBuffer" });
      return r ? { type: r.metadata.type, body: r.data } : undefined;
    }
    return (await blobs().get(key, { type: "json" })) ?? undefined;
  },
  async put(key, value) {
    if (key.startsWith("blob/")) await blobs().set(key, value.body, { metadata: { type: value.type } });
    else await blobs().setJSON(key, value);
  },
  delete: key => blobs().delete(key),
  async list({ prefix }) {
    const { blobs: items } = await blobs().list({ prefix });
    const rows = await Promise.all(items.map(async b => [b.key, await storage.get(b.key)]));
    return new Map(rows.filter(r => r[1] !== undefined));
  }
};

let app;
export default async (req, context) => {
  app ??= new Store({ storage }, { ADMIN_PASSWORD: Netlify.env.get("ADMIN_PASSWORD") });
  const headers = new Headers(req.headers);
  headers.set("CF-Connecting-IP", context.ip || "local"); // 接続元はNetlifyの値で上書き
  return app.fetch(new Request(req.url, {
    method: req.method,
    headers,
    body: ["GET", "HEAD"].includes(req.method) ? undefined : await req.arrayBuffer()
  }));
};

export const config = { path: ["/api/*", "/_blob/*"] };
