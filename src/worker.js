const enc = new TextEncoder();
const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))].map(x => x.toString(16).padStart(2, "0")).join("");
const json = (v, status = 200, headers = {}) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", ...headers } });
const cookie = (req, k) => (req.headers.get("cookie") || "").match(new RegExp("(?:^|; )" + k + "=([^;]*)"))?.[1] || "";
const setCookie = (k, v, age) => `${k}=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;

export class Store {
  constructor(state, env) { this.s = state.storage; this.env = env; this.last = new Map(); }

  async isAdmin(req) {
    const [exp, sig] = cookie(req, "admin").split(".");
    const pw = String(this.env.ADMIN_PASSWORD || "").normalize("NFKC").replace(/\s/g, "");
    return !!pw && Number(exp) > Date.now() && sig === await sha(exp + "." + pw);
  }
  tooFast(key, ms) {
    if (Date.now() - (this.last.get(key) || 0) < ms) return true;
    this.last.set(key, Date.now());
    return false;
  }

  async key() {
    let k = await this.s.get("secret");
    if (!k) { k = crypto.randomUUID() + crypto.randomUUID(); await this.s.put("secret", k); }
    return k;
  }
  async session(req) {
    const [uid, exp, sig] = cookie(req, "user").split(".");
    if (!(Number(exp) > Date.now()) || sig !== await sha(uid + "." + exp + "." + await this.key())) return null;
    const name = await this.s.get("uid/" + uid);
    return name ? { uid, name } : null;
  }
  async hash(pw, salt) {
    const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, k, 256);
    return btoa(String.fromCharCode(...new Uint8Array(bits)));
  }
  // 登録済みの名前をゲストが使ったら「（ゲスト）」を付ける
  async label(name, account) {
    if (account) return account.name;
    const n = String(name || "").normalize("NFKC").trim().slice(0, 20);
    return n && await this.s.get("user/" + n.toLowerCase()) ? n + "（ゲスト）" : n;
  }

  async fetch(req) {
    const path = new URL(req.url).pathname;
    const ip = req.headers.get("CF-Connecting-IP") || "local";

    if (path === "/api/login" && req.method === "POST") {
      if (this.tooFast("login:" + ip, 1000)) return json({}, 429);
      const pw = String(this.env.ADMIN_PASSWORD || "").normalize("NFKC").replace(/\s/g, "");
      if (!pw) return json({}, 503);
      if (await sha(await req.text()) !== await sha(pw)) return json({}, 401);
      const exp = Date.now() + 86400000;
      return json({}, 200, { "set-cookie": setCookie("admin", exp + "." + await sha(exp + "." + pw), 86400) });
    }

    if (path === "/api/account" && req.method === "POST") {
      let v;
      try { v = JSON.parse((await req.text()).slice(0, 2000)) || {}; } catch { return json({}, 400); }
      if (v.action === "logout") return json({}, 200, { "set-cookie": setCookie("user", "", 0) });
      const name = String(v.name || "").normalize("NFKC").trim(), pw = String(v.password || ""), k = "user/" + name.toLowerCase();
      if (!name || name.length > 20 || pw.length < 8 || pw.length > 200) return json({}, 400);
      if (this.tooFast("acc:" + ip, 3000)) return json({}, 429);
      let u = await this.s.get(k);
      if (v.action === "register") {
        const salt = crypto.randomUUID(), hash = await this.hash(pw, salt);
        if (await this.s.get(k) || /^(管理者|名無し|admin)$/i.test(name)) return json({}, 409);
        u = { uid: crypto.randomUUID().replace(/-/g, "").slice(0, 16), name, salt, hash };
        await this.s.put(k, u);
        await this.s.put("uid/" + u.uid, name);
      } else if (!u || u.hash !== await this.hash(pw, u.salt)) return json({}, 401);
      const exp = Date.now() + 30 * 86400000;
      return json({}, 200, { "set-cookie": setCookie("user", u.uid + "." + exp + "." + await sha(u.uid + "." + exp + "." + await this.key()), 30 * 86400) });
    }

    let secret = cookie(req, "visitor");
    const fresh = !secret;
    if (fresh) secret = crypto.randomUUID();
    const account = await this.session(req);
    const uid = account ? account.uid : (await sha(secret)).slice(0, 16);
    if (path === "/api/me") return json({ id: uid, name: account?.name || "" }, 200, fresh ? { "set-cookie": setCookie("visitor", secret, 31536000) } : {});

    if (path === "/api/upload" && req.method === "POST") {
      if (!await this.isAdmin(req)) return json({}, 403);
      const type = req.headers.get("content-type") || "";
      const body = await req.arrayBuffer();
      if (!/^image\/(jpeg|png|webp|gif)$/.test(type) || body.byteLength > 1500000) return json({}, 400);
      const id = crypto.randomUUID().replace(/-/g, "");
      await this.s.put("blob/" + id, { type, body });
      return json({ id });
    }

    if (path.startsWith("/_blob/")) {
      const blob = await this.s.get("blob/" + path.slice(7));
      return blob
        ? new Response(blob.body, { headers: { "content-type": blob.type, "x-content-type-options": "nosniff" } })
        : new Response("Not found", { status: 404 });
    }

    if (path === "/api/dm" || path.startsWith("/api/dm/")) {
      const admin = await this.isAdmin(req);
      if (req.method === "GET") {
        const all = admin && new URL(req.url).searchParams.has("all");
        const rows = await this.s.list({ prefix: all ? "dm/" : "dm/" + uid + "/" });
        return json([...rows.values()].sort((a, b) => a.at - b.at));
      }
      if (req.method === "DELETE") {
        if (!admin) return json({}, 403);
        await this.s.delete(path.slice(5));
        return json({});
      }
      if (req.method !== "POST") return json({}, 405);
      let v;
      try { v = JSON.parse((await req.text()).slice(0, 10000)); } catch { return json({}, 400); }
      const text = String(v?.text || "").slice(0, 1000).trim();
      if (!text) return json({}, 400);
      const to = admin && /^[0-9a-f]{16}$/.test(v.to) ? v.to : "";
      if (!to && this.tooFast("dm:" + ip, 5000)) return json({}, 429);
      const thread = to || uid, id = Date.now().toString(36) + crypto.randomUUID().slice(0, 8);
      await this.s.put("dm/" + thread + "/" + id, { id, thread, from: to ? "admin" : "user", name: await this.label(v.name, account), text, at: Date.now() });
      return json({}, 200, fresh ? { "set-cookie": setCookie("visitor", secret, 31536000) } : {});
    }

    // バックアップ（管理者のみ）。DMと訪問者アカウントは含めない
    if (path === "/api/backup" || path.startsWith("/api/blob/")) {
      if (!await this.isAdmin(req)) return json({}, 403);
      const colls = ["site", "posts", "comments", "votes"];
      if (path.startsWith("/api/blob/")) {
        const id = path.slice(10), type = req.headers.get("content-type") || "", body = await req.arrayBuffer();
        if (req.method !== "PUT" || !/^[\w-]{1,64}$/.test(id) || !/^image\/(jpeg|png|webp|gif)$/.test(type) || body.byteLength > 1500000) return json({}, 400);
        await this.s.put("blob/" + id, { type, body });
        return json({});
      }
      const current = {};
      for (const c of colls) for (const [k, v] of await this.s.list({ prefix: c + "/" })) current[k] = v;
      if (req.method === "GET") return json({ data: current });
      if (req.method !== "POST") return json({}, 405);
      let data;
      try { data = JSON.parse(await req.text()).data; } catch { return json({}, 400); }
      const valid = data && typeof data === "object" && Object.entries(data).every(([k, v]) => /^(site|posts|comments|votes)\/[\w-]{1,64}$/.test(k) && v && typeof v === "object");
      if (!valid) return json({}, 400);
      for (const [k, v] of Object.entries(data)) await this.s.put(k, v);
      for (const k of Object.keys(current)) if (!(k in data)) await this.s.delete(k);
      return json({});
    }

    const m = path.match(/^\/api\/db\/(site|posts|comments|votes)(?:\/([\w-]{1,64}))?$/);
    if (!m) return json({}, 404);
    const [, coll, id] = m, key = coll + "/" + id;

    if (req.method === "GET") {
      if (!id) return json([...(await this.s.list({ prefix: coll + "/" })).values()]);
      const data = await this.s.get(key);
      return json({ exists: data !== undefined, data });
    }
    if (!id) return json({}, 400);

    const admin = await this.isAdmin(req);
    if (req.method === "DELETE") {
      if (!admin || coll === "votes") return json({}, 403);
      await this.s.delete(key);
      return json({});
    }
    if (req.method !== "PUT") return json({}, 405);

    const text = await req.text();
    if (text.length > 100000) return json({}, 413);
    let v;
    try { v = JSON.parse(text); } catch { return json({}, 400); }
    if (!v || typeof v !== "object") return json({}, 400);

    if (coll === "comments") {
      if (await this.s.get(key) !== undefined) return json({}, 403);
      const str = (x, n) => String(x || "").slice(0, n);
      v = { id, post: str(v.post, 64), parent: str(v.parent, 64), name: str(v.name, 30), text: str(v.text, 500).trim(), at: Date.now() };
      if (!v.text) return json({}, 400);
      v.name = await this.label(v.name, account);
      if (this.tooFast("comment:" + ip, 5000)) return json({}, 429);
    } else if (coll === "votes") {
      if (id !== uid) return json({}, 403);
      v = { u: uid, v: Object.fromEntries(Object.entries(v.v || {}).filter(([, x]) => x === 1 || x === -1).slice(0, 500)) };
    } else if (!admin) {
      return json({}, 403);
    }
    await this.s.put(key, v);
    return json({});
  }
}

export default {
  fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (!path.startsWith("/api/") && !path.startsWith("/_blob/")) return new Response("Not found", { status: 404 });
    return env.STORE.get(env.STORE.idFromName("main")).fetch(req);
  }
};
