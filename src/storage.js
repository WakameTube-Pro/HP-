// 保存先：DATABASE_URL があれば PostgreSQL、なければ DATA_DIR のファイル
import fs from "node:fs";
import path from "node:path";

export async function pgStorage(query) {
  await query("CREATE TABLE IF NOT EXISTS kv (key text PRIMARY KEY, value text, type text, blob bytea)");
  const decode = r => r.blob ? { type: r.type, body: Uint8Array.from(r.blob).buffer } : JSON.parse(r.value);
  return {
    async get(key) {
      const { rows } = await query("SELECT value, type, blob FROM kv WHERE key = $1", [key]);
      return rows[0] ? decode(rows[0]) : undefined;
    },
    async put(key, v) {
      const blob = v?.body instanceof ArrayBuffer;
      await query("INSERT INTO kv (key, value, type, blob) VALUES ($1,$2,$3,$4) ON CONFLICT (key) DO UPDATE SET value = $2, type = $3, blob = $4",
        [key, blob ? null : JSON.stringify(v), blob ? v.type : null, blob ? Buffer.from(v.body) : null]);
    },
    async delete(key) { await query("DELETE FROM kv WHERE key = $1", [key]); },
    async list({ prefix }) {
      const { rows } = await query("SELECT key, value, type, blob FROM kv WHERE starts_with(key, $1) ORDER BY key", [prefix]);
      return new Map(rows.map(r => [r.key, decode(r)]));
    }
  };
}

export function fileStorage(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "data.json");
  const map = new Map(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8"), (k, v) => v?.b64 !== undefined ? { type: v.type, body: Uint8Array.from(Buffer.from(v.b64, "base64")).buffer } : v) : []);
  const flush = () => {
    const text = JSON.stringify([...map], (k, v) => v?.body instanceof ArrayBuffer ? { type: v.type, b64: Buffer.from(v.body).toString("base64") } : v);
    fs.writeFileSync(file + ".tmp", text);
    fs.renameSync(file + ".tmp", file);
  };
  return {
    get: async k => map.get(k),
    put: async (k, v) => { map.set(k, v); flush(); },
    delete: async k => { map.delete(k); flush(); },
    list: async ({ prefix }) => new Map([...map].filter(([k]) => k.startsWith(prefix)))
  };
}
