// 訪問者のログイン
(() => {
  const el = (t, p) => Object.assign(document.createElement(t), p);
  const $ = i => document.getElementById(i);
  const field = p => { const i = el("input", p); i.style.cssText = "display:block;width:100%;box-sizing:border-box;margin:.4rem 0"; i.setAttribute("aria-label", p.placeholder); return i; };
  const call = (path, method, body) => fetch(path, { method, body: body && JSON.stringify(body) });
  const main = document.querySelector("main");

  // ログイン欄
  const sec = el("section", { id: "s-account" }), msg = el("p"), title = el("h2", { textContent: "ログイン" });
  const id = field({ maxLength: 20, placeholder: "名前（ID）", autocomplete: "username" });
  const pw = field({ type: "password", maxLength: 200, placeholder: "パスワード（8文字以上）", autocomplete: "current-password" });
  async function account(action) {
    const r = await call("/api/account", "POST", { action, name: id.value, password: pw.value }).catch(() => null);
    if (r && r.ok) { location.hash = "s-account"; location.reload(); return; }
    msg.textContent = { 400: "名前は20文字まで、パスワードは8文字以上にしてください。", 401: "名前かパスワードが違います。", 409: "その名前は使えません。", 429: "少し待ってから試してください。" }[r?.status] || "つながりません。";
  }
  const button = (textContent, action) => el("button", { type: "button", textContent, onclick: () => account(action) });
  const form = el("div"), out = button("ログアウト", "logout");
  out.hidden = true;
  form.append(id, pw, button("ログイン", "login"), button("新規登録", "register"), el("p", { textContent: "ほかのサイトで使っているパスワードは使わないでください。" }));
  sec.append(title, form, out, msg);
  main.insertBefore(sec, $("s-dm"));
  document.querySelector("nav").append(el("a", { href: "#s-account", textContent: "ログイン" }));
  fetch("/api/me").then(r => r.json()).then(me => {
    if (!me.name) return;
    form.hidden = true; out.hidden = false;
    msg.textContent = me.name + " でログイン中です。";
    for (const i of ["cname", "pname", "dmname"]) if ($(i)) { $(i).value = me.name; $(i).readOnly = true; }
  });
  if (location.hash === "#s-account") sec.scrollIntoView?.();

})();
