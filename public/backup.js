// 編集中だけ：サイトの状態をファイルに保存／読み込み
(() => {
  const el = (t, p) => Object.assign(document.createElement(t), p);
  const box = el("div", { hidden: true }), msg = el("p");
  const say = t => { msg.textContent = t; };
  const check = async r => { if (!r.ok) throw new Error(r.status); return r; };

  async function save() {
    say("保存ファイルを作っています…");
    try {
      const { data } = await (await check(await fetch("/api/backup"))).json();
      const images = {};
      for (const [, id] of JSON.stringify(data).matchAll(/(?:\/_blob\/|"img":")([\w-]{8,64})/g)) {
        if (images[id]) continue;
        const r = await fetch("/_blob/" + id);
        if (!r.ok) continue;
        const blob = await r.blob();
        images[id] = await new Promise(done => { const f = new FileReader(); f.onload = () => done(f.result); f.readAsDataURL(blob); });
      }
      const file = new Blob([JSON.stringify({ app: "zz-home", saved: new Date().toISOString(), data, images })], { type: "application/json" });
      const a = el("a", { href: URL.createObjectURL(file), download: "homepage_" + new Date().toISOString().slice(0, 10) + ".json" });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      say("保存しました。");
    } catch { say("保存できませんでした。解錠し直してください。"); }
  }

  async function restore(backup) {
    say("読み込んでいます…");
    try {
      for (const [id, url] of Object.entries(backup.images || {})) {
        const blob = await (await fetch(url)).blob();
        await check(await fetch("/api/blob/" + id, { method: "PUT", headers: { "content-type": blob.type }, body: blob }));
      }
      await check(await fetch("/api/backup", { method: "POST", body: JSON.stringify({ data: backup.data }) }));
      location.reload();
    } catch { say("読み込めませんでした。ファイルと解錠の状態を確認してください。"); }
  }

  const go = el("button", { type: "button", textContent: "今の内容を置き換える", hidden: true });
  const pick = el("input", { type: "file", accept: ".json,application/json", hidden: true });
  pick.onchange = async () => {
    go.hidden = true;
    const f = pick.files[0];
    pick.value = "";
    if (!f) return;
    try {
      const backup = JSON.parse(await f.text());
      if (backup.app !== "zz-home" || !backup.data) throw new Error();
      say(f.name + " を読み込むと、今の内容・記事・コメントは置き換わります。");
      go.hidden = false;
      go.onclick = () => { go.hidden = true; restore(backup); };
    } catch { say("このサイトの保存ファイルではありません。"); }
  };
  box.append(
    el("h2", { textContent: "バックアップ" }),
    el("p", { textContent: "先に下の「保存」で変更を反映してから、ファイルに保存してください。DMとアカウントは含まれません。" }),
    el("button", { type: "button", textContent: "ファイルに保存", onclick: save }),
    el("button", { type: "button", textContent: "ファイルから読み込む", onclick: () => pick.click() }),
    pick, go, msg);
  const main = document.querySelector("main");
  main.insertBefore(box, main.querySelector("footer"));
  new MutationObserver(() => { box.hidden = !document.body.classList.contains("editing"); }).observe(document.body, { attributeFilter: ["class"] });
})();
