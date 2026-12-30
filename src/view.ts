import { buy, countRemaining, foods, type List, maxQuantity } from "./food.ts";

export const groups = {
  meat: "お肉",
  vegetables: "野菜・きのこ",
  chilled: "豆腐・卵・その他",
  frozen: "冷凍野菜",
  pantry: "常備品・調味料",
};
const notices = {
  conflict:
    "別の更新があったため、直前の操作は保存されませんでした。最新の内容を確認し、もう一度操作してください。",
  saved: "基準量を保存しました。",
  reset: "基準量を残して、新しい週に切り替えました。",
};

// Render only catalog entries, fixed labels, and validated numbers in HTML.
export function render(path: string, list: List, rev: number, msg: string | null) {
  const shopping = path === "/list",
    target = path === "/target";
  const note = msg && Object.hasOwn(notices, msg) ? notices[msg as keyof typeof notices] : "";
  const form = (action: string) => `<form method="post" action="/save">
    <input type="hidden" name="rev" value="${rev}"><input type="hidden" name="action" value="${action}">`;
  const left = countRemaining(list);
  let content = "";
  for (const [group, title] of Object.entries(groups)) {
    if (target && group === "pantry") continue;
    let rows = "";
    for (const f of foods.filter((f) => f.group === group)) {
      const { id, name, base, pack, unit } = f;
      const item = list[id] ?? {},
        goal = item.target ?? base,
        qty = buy(f, item);
      if (shopping) {
        if (!qty) continue;
        const amount =
          group === "frozen"
            ? `1袋（${qty}g）`
            : pack > 1
              ? `${qty / pack}パック（${qty}個）`
              : qty + unit;
        rows += `${form("check")}<button id="row-${id}" name="id" value="${id}" aria-pressed="${!!item.done}">
          <span>${item.done ? "☑" : "☐"}　${name}</span><strong>${amount}</strong></button></form>`;
      } else if (group === "pantry") {
        rows += `<label>${name}<input type="checkbox" name="${id}" ${item.stock ? "checked" : ""}></label>`;
      } else {
        rows += `<label><span>${name}<small>${target ? "初期値" : "基準"} ${target ? base : goal}${unit}</small></span>
          <span><input type="number" required min="0" max="${maxQuantity}" name="${id}" inputmode="${target ? "numeric" : "decimal"}"
            step="${target ? 1 : 0.01}" value="${target ? goal : (item.stock ?? 0)}"> ${unit}</span></label>`;
      }
    }
    if (rows) content += `<section><h2>${title}</h2>${rows}</section>`;
  }
  const tips = shopping
    ? "品名を押すと購入チェックが切り替わり、すぐに保存されます。"
    : target
      ? "1週間分の基準量を整数で指定します。冷凍品は1袋の重さです。0にすると購入対象から外れます。"
      : "家にある量を入力して保存します。冷凍品は残りが1/3以下で1袋補充。常備品は買うものだけチェックしてください。";

  return `<!doctype html><html lang="ja"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>tari ｜ ふたりの買いもの</title><link rel="stylesheet" href="/style.css"></head>
    <body data-rev="${rev}"><header><div><b>tari</b>　ふたりの買いもの
    <h1>今週の買い足し</h1>未購入 <b>${left}</b> 品</div><img src="/basket.svg" alt=""></header>
    <nav><a href="/" aria-current="${path === "/"}">残量入力</a>
    <a href="/list" aria-current="${shopping}">買い物リスト</a>
    <a href="/target" aria-current="${target}">基準量</a></nav>
    ${note ? `<p role="alert">${note}</p>` : ""}<p>${tips}</p>
    ${
      shopping
        ? `<p id="status" role="status">${left ? "" : "買い足すものはありません。"}</p>
      <script defer src="/sync.js"></script>${content}`
        : form(target ? "target" : "stock") +
          content +
          `<button class="save">${target ? "基準量を保存" : "保存して買い物リストを見る"}</button></form>`
    }
    <details><summary>次の週へ</summary><p>二人の残量と購入チェックが消えます。</p>
    ${form("reset")}<button>基準量だけ残してリセット</button></form></details></body></html>`;
}
