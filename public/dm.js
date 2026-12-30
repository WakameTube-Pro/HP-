// DM：訪問者と管理者だけが読めるメッセージ
(() => {
  const el = (t, p) => Object.assign(document.createElement(t), p);
  const $ = i => document.getElementById(i);
  const sec = el("section", { id: "s-dm" });
  sec.innerHTML = '<h2>DM</h2><p>管理者だけに届きます。ログインすると、別の端末でも返事を読めます。</p><div id="dmform"><input id="dmname" maxlength="30" placeholder="名前（空なら「名無し」）" aria-label="名前" style="display:block;width:100%;box-sizing:border-box"><textarea id="dmtext" rows="3" maxlength="1000" placeholder="メッセージ" aria-label="メッセージ" style="display:block;width:100%;box-sizing:border-box"></textarea><button type="button" id="dmsend">送る</button></div><p id="dmmsg" role="status"></p><div id="dmlist"></div>';
  const main = document.querySelector("main");
  main.insertBefore(sec, main.querySelector("footer"));
  document.querySelector("nav").append(el("a", { href: "#s-dm", textContent: "DM" }));
  const drafts = {};
  let last;
  const say = t => { $("dmmsg").textContent = t; };
  const isAdmin = () => document.body.classList.contains("editing");

  async function call(path, opt) {
    const r = await fetch(path, opt);
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }
  async function send(body) {
    try { await call("/api/dm", { method: "POST", body: JSON.stringify(body) }); say("送りました。"); await load(); return true; }
    catch { say("送れませんでした。少し待ってから試してください。"); return false; }
  }
  function message(m, admin) {
    const box = el("div"), who = m.from === "admin" ? "管理者" : admin ? m.name || "名無し" : "自分";
    const p = el("p", { textContent: who + "（" + new Date(m.at).toLocaleString("ja-JP") + "）\n" + m.text });
    p.style.whiteSpace = "pre-wrap";
    box.append(p);
    if (admin) {
      const x = el("button", { type: "button", textContent: "削除" });
      x.onclick = async () => {
        if (x.textContent === "削除") { x.textContent = "本当に削除する"; return; }
        try { await call("/api/dm/" + m.thread + "/" + m.id, { method: "DELETE" }); await load(); } catch { say("削除できませんでした。"); }
      };
      box.append(x);
    }
    return box;
  }
  async function load() {
    const admin = isAdmin();
    $("dmform").hidden = admin;
    let rows;
    try { rows = await call("/api/dm" + (admin ? "?all=1" : "")); } catch { return; }
    const key = admin + JSON.stringify(rows);
    if (key === last) return;
    last = key;
    const threads = new Map();
    for (const m of rows) threads.set(m.thread, [...(threads.get(m.thread) || []), m]);
    $("dmlist").replaceChildren(...[...threads].map(([id, list]) => {
      const t = el("div");
      t.style.borderBottom = "1px solid var(--line)";
      t.append(...list.map(m => message(m, admin)));
      if (admin) {
        const input = el("textarea", { rows: 2, maxLength: 1000, placeholder: "返信", value: drafts[id] || "" });
        input.oninput = () => { drafts[id] = input.value; };
        t.append(input, el("button", { type: "button", textContent: "返信する", onclick: async () => {
          const text = input.value;
          drafts[id] = "";
          if (!await send({ to: id, text })) drafts[id] = text;
        } }));
      }
      return t;
    }));
  }
  $("dmsend").onclick = async () => {
    if ($("dmtext").value.trim() && await send({ name: $("dmname").value, text: $("dmtext").value })) $("dmtext").value = "";
  };
  new MutationObserver(load).observe(document.body, { attributeFilter: ["class"] });
  setInterval(() => document.hidden || load(), 20000);
  load();
})();
