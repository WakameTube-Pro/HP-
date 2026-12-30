// ページのデータ操作を、自分のサーバー（src/worker.js）につなぐ
(() => {
  const subs = new Set();
  const api = async (path, opt) => {
    const r = await fetch(path, opt);
    if (!r.ok) throw new Error(r.status);
    return r.json();
  };
  const write = async (path, method, v) => {
    await api("/api/db/" + path, { method, body: v && JSON.stringify(v) });
    subs.forEach(f => f());
  };
  const db = {
    doc: p => ({
      get: async () => { const r = await api("/api/db/" + p); return { exists: r.exists, data: () => r.data }; },
      set: v => write(p, "PUT", v),
      delete: () => write(p, "DELETE")
    }),
    collection: n => ({
      onSnapshot(ok, fail) {
        let last;
        const load = async () => {
          try {
            const rows = await api("/api/db/" + n), j = JSON.stringify(rows);
            if (j !== last) { last = j; ok({ docs: rows.map(d => ({ data: () => d })) }); }
          } catch (e) { if (last === undefined && fail) fail(e); }
        };
        subs.add(load);
        load();
      }
    })
  };
  const user = { id: async () => (await api("/api/me")).id };
  const assets = { upload: b => api("/api/upload", { method: "POST", headers: { "content-type": b.type }, body: b }) };
  window.claude = { use: async n => ({ db, user, assets })[n] };
  setInterval(() => document.hidden || subs.forEach(f => f()), 20000);
})();
