import {
  buy,
  catalog,
  categories,
  categoryWarning,
  countRemaining,
  groups,
  type List,
  maxQuantity,
} from "./food.ts";

export { groups };

const notices = {
  "add-category": "カテゴリを追加しました。",
  "edit-category": "カテゴリ名を変更しました。",
  "delete-category": "カテゴリを削除しました。",
  moved: "食材の登録内容を変更しました。",
  missing: "編集する食材が見つかりません。すでに削除された可能性があります。",
  "missing-category": "編集するカテゴリが見つかりません。すでに削除された可能性があります。",
  edited: "食材名を変更しました。",
  added: "食材を追加しました。",
  deleted: "食材を削除しました。",
  conflict:
    "別の更新があったため、直前の操作は保存されませんでした。最新の内容を確認し、もう一度操作してください。",
  saved: "基準量を保存しました。",
  reset: "基準量を残して、新しい週に切り替えました。",
};

function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function fields(list: List, values: URLSearchParams, food?: ReturnType<typeof catalog>[number]) {
  const value = (key: string, fallback = "") => escapeHtml(values.get(key) ?? fallback);
  const nameField = `<label>食材名<input name="name" required maxlength="60" value="${value("name", food?.name)}"></label>`;
  const entries = categories(list);
  if (!entries.length) return "<p>カテゴリの管理からカテゴリを追加してください。</p>";
  const options = entries
    .map(
      ({ id, name }) =>
        `<option value="${id}" ${(values.get("group") ?? food?.group) === id ? "selected" : ""}>${escapeHtml(name)}</option>`,
    )
    .join("");
  const common = `${nameField}<label>カテゴリ<select name="group">${options}</select></label>`;
  const rules = { normal: "通常", frozen: "冷凍品", pantry: "常備品" };
  if (food)
    return `<section class="add"><h2>食材を編集</h2>
    <input type="hidden" name="id" value="${food.id}">${common}
    <p>購入ルール（${rules[food.rule]}）は移動しても変わりません。</p>
    <div class="actions"><a data-cancel href="/foods">キャンセル</a><button>保存する</button></div></section>`;
  return `<section class="add"><h2>食材を追加</h2>
    ${common}
    <label>購入ルール<select name="rule">${Object.entries(rules)
      .map(
        ([id, title]) =>
          `<option value="${id}" ${(values.get("rule") ?? "normal") === id ? "selected" : ""}>${title}</option>`,
      )
      .join("")}</select></label>
    <label>単位<input name="unit" required maxlength="10" value="${value("unit", "個")}"></label>
    <label>基準量<input name="base" type="number" inputmode="numeric" required min="0" max="${maxQuantity}" value="${value("base", "1")}"></label>
    <label>1パックの内容量<input name="pack" type="number" inputmode="numeric" required min="1" max="${maxQuantity}" value="${value("pack", "1")}"></label>
    <p>3個入りなら単位は「個」、内容量は3です。ばら売り・冷凍品・常備品の内容量は1にしてください。冷凍品の基準量は1袋分、常備品は選択式のため1です。</p>
    <button class="save">追加する</button></section>`;
}

export function render(
  path: string,
  list: List,
  rev: number,
  msg: string | null,
  error = "",
  values = new URLSearchParams(),
) {
  const categoryPage = path === "/categories";
  const manage = path === "/foods";
  const editId = ["edit", "edit-category"].includes(values.get("action") ?? "")
    ? values.get("id")
    : null;
  const foods = catalog(list);
  const editing = foods.find((f) => f.id === editId);
  const shopping = path === "/list",
    target = path === "/target";
  const note = msg && Object.hasOwn(notices, msg) ? notices[msg as keyof typeof notices] : "";
  const form = (action: string) => `<form method="post" action="/save">
    <input type="hidden" name="rev" value="${rev}"><input type="hidden" name="action" value="${action}">`;
  const left = countRemaining(list);
  let content = "";
  const entries = categories(list);
  for (const { id: group, name: title } of entries) {
    const members = foods.filter((f) => f.group === group);
    if (categoryPage) {
      const name = escapeHtml(title);
      const count = members.length;
      content += `<div class="entry"><a href="/categories?edit=${group}" aria-label="${name}を編集">編集</a>
        <details class="remove"><summary>${name}（${count}件）<span>削除</span></summary>
        ${
          count
            ? `<p>${categoryWarning(count)}</p>`
            : `<p>「${name}」を削除しますか？</p>
        ${form("delete-category")}<a href="/categories">キャンセル</a><button name="id" value="${group}">削除する</button></form>`
        }</details></div>`;
      continue;
    }
    let rows = "";
    for (const f of members) {
      if (target && f.rule === "pantry") continue;
      const { id, base, pack } = f;
      const name = escapeHtml(f.name);
      const unit = escapeHtml(f.unit);
      if (manage) {
        rows += `<div class="entry"><a href="/foods?edit=${id}" aria-label="${name}を編集">編集</a><details class="remove"><summary>${name}<span>削除</span></summary>
          <p>「${name}」を削除しますか？ 残量・基準量・購入チェックも消えます。</p>
          ${form("delete")}<a href="/foods">キャンセル</a><button name="id" value="${id}">削除する</button></form></details></div>`;
        continue;
      }
      const item = list[id] ?? {},
        goal = item.target ?? base,
        qty = buy(f, item);
      if (shopping) {
        if (!qty) continue;
        const amount =
          f.rule === "frozen"
            ? `1袋（${qty}${unit}）`
            : pack > 1
              ? `${qty / pack}パック（${qty}${unit}）`
              : qty + unit;
        rows += `${form("check")}<button id="row-${id}" name="id" value="${id}" aria-pressed="${!!item.done}">
          <span>${item.done ? "☑" : "☐"}　${name}</span><strong>${amount}</strong></button></form>`;
      } else if (f.rule === "pantry") {
        rows += `<label>${name}<input type="checkbox" name="${id}" ${item.stock ? "checked" : ""}></label>`;
      } else {
        rows += `<label><span>${name}<small>${target ? "初期値" : "基準"} ${target ? base : goal}${unit}</small></span>
          <span><input type="number" required min="0" max="${maxQuantity}" name="${id}" inputmode="${target ? "numeric" : "decimal"}"
            step="${target ? 1 : 0.01}" value="${target ? goal : (item.stock ?? 0)}"> ${unit}</span></label>`;
      }
    }
    if (rows) content += `<section><h2>${escapeHtml(title)}</h2>${rows}</section>`;
  }
  if (categoryPage) {
    const category = entries.find((c) => c.id === editId);
    content = `${form(category ? "edit-category" : "add-category")}<section class="add"><h2>カテゴリを${category ? "編集" : "追加"}</h2>
      <label>カテゴリ名<input name="name" required maxlength="30" value="${escapeHtml(values.get("name") ?? category?.name ?? "")}"></label>
      ${category ? `<input type="hidden" name="id" value="${category.id}"><div class="actions"><a data-cancel href="/categories">キャンセル</a><button>保存する</button></div>` : '<button class="save">追加する</button>'}</section></form>
      <section><h2>登録済みのカテゴリ</h2>${content || "<p>カテゴリはありません。</p>"}</section>`;
  } else if (manage) {
    content = `${form(editing ? "edit" : "add")}${fields(list, values, editing)}</form><h2>登録済みの食材</h2>${content || "<p>登録された食材はありません。</p>"}`;
  }
  const links = `<script defer src="/target.js"></script><div class="management">
    ${target ? "" : '<a class="manage" href="/target">基準量に戻る</a>'}
    ${manage ? "" : '<a class="manage" href="/foods">食材の管理</a>'}
    ${categoryPage ? "" : '<a class="manage" href="/categories">カテゴリの管理</a>'}</div>`;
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
    <a href="/target" aria-current="${target || manage || categoryPage}">基準量</a></nav>
    ${note ? `<p role="alert">${note}</p>` : ""}${
      manage || categoryPage
        ? `${links}${error ? `<p role="alert">${escapeHtml(error)}</p>` : ""}${content}`
        : `<p>${tips}</p>${target ? links : ""}
    ${
      shopping
        ? `<p id="status" role="status">${left ? "" : "買い足すものはありません。"}</p>
      <script defer src="/sync.js"></script>${content}`
        : form(target ? "target" : "stock") +
          content +
          `<button class="save">${target ? "基準量を保存" : "保存して買い物リストを見る"}</button></form>`
    }
    `
    }
    <details><summary>次の週へ</summary><p>二人の残量と購入チェックが消えます。</p>
    ${form("reset")}<button>基準量だけ残してリセット</button></form></details></body></html>`;
}
