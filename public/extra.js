// 管理者の「最終ログイン」を表示する
(() => {
  const about = document.getElementById("s-about");
  const out = document.createElement("p");
  out.id = "seen";
  about.before(out);
  const ago = t => {
    const m = Math.floor((Date.now() - t) / 60000);
    return m < 1 ? "たった今" : m < 60 ? m + "分前" : m < 1440 ? Math.floor(m / 60) + "時間前" : Math.floor(m / 1440) + "日前";
  };
  let at = 0, was = false;
  const show = () => { if (at) out.textContent = "● 最終ログイン：" + ago(at); };
  fetch("/api/db/site/seen").then(r => r.json()).then(r => { if (r.data && r.data.at > at) { at = r.data.at; show(); } }).catch(() => {});
  new MutationObserver(async () => {
    const now = document.body.classList.contains("editing");
    if (now && !was) {
      const t = Date.now();
      const r = await fetch("/api/db/site/seen", { method: "PUT", body: JSON.stringify({ at: t }) }).catch(() => null);
      if (r && r.ok) { at = t; show(); }
    }
    was = now;
  }).observe(document.body, { attributeFilter: ["class"] });
  setInterval(show, 60000);
})();
