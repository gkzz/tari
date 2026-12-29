// 買い物中だけ他端末の変更を確認。JavaScript無効時は手動で再読み込み。
const statusLine = document.querySelector("#status");
const initialText = statusLine.textContent;
async function sync() {
  if (document.hidden) return;
  try {
    const r = await fetch("/revision", {redirect:"error", cache:"no-store"});
    const rev = await r.text();
    if (!r.ok || !/^\d+$/.test(rev)) throw Error();
    if (rev !== document.body.dataset.rev) location.reload();
    else statusLine.textContent = initialText;
  } catch {
    statusLine.textContent = "同期できません。サーバーの起動状態を確認してください。";
  }
}
setInterval(sync, 5000);
document.addEventListener("visibilitychange", sync);
