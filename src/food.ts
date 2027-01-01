import rows from "./foods.json" with { type: "json" };

export const groups = {
  meat: "お肉",
  vegetables: "野菜・きのこ",
  chilled: "豆腐・卵・その他",
  frozen: "冷凍野菜",
  pantry: "常備品・調味料",
};

type Rule = "normal" | "frozen" | "pantry";
type Category = { id: string; name: string };
type Definition = Omit<(typeof foods)[number], "id" | "rule"> & { rule?: Rule };
function legacyRule(group: string): Rule {
  return group === "frozen" || group === "pantry" ? group : "normal";
}

export type Item = {
  stock?: number;
  target?: number;
  done?: boolean;
  definition?: Definition;
  name?: string;
  group?: string;
  categories?: Category[];
  deleted?: true;
};
export type List = Record<string, Item>;
export const maxQuantity = 99999;

function isQuantity(value: unknown, field: "stock" | "target"): value is number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > maxQuantity)
    return false;
  // Compare decimal values directly: multiplying 0.29 by 100 introduces a rounding error.
  return field === "target" ? Number.isInteger(value) : Number(value.toFixed(2)) === value;
}

function readQuantity(raw: string | null, field: "stock" | "target") {
  // Accept decimal and exponent notation from number inputs, but not hex or whitespace.
  if (!raw || !/^-?(?:\d+|\d*\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) return null;
  const value = Number(raw);
  return isQuantity(value, field) ? value : null;
}

function normalizeName(name: string) {
  // Ignore zero-width spaces from pasted text and collapse whitespace as HTML does.
  return name
    .replaceAll("\u200B", "")
    .trim()
    .replace(/[ \t]+/g, " ")
    .normalize();
}

function validText(value: unknown, limit: number) {
  return (
    typeof value === "string" &&
    value.length <= limit &&
    value.trim() === value &&
    value.length > 0 &&
    !/[\r\n]/.test(value)
  );
}

export function categories(list: List): Category[] {
  return list.$categories?.categories ?? Object.entries(groups).map(([id, name]) => ({ id, name }));
}

function validCategories(value: unknown) {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>(),
    names = new Set<string>();
  for (const category of value) {
    const { id, name } = category ?? {};
    if (
      typeof id !== "string" ||
      !(Object.hasOwn(groups, id) || /^c[0-9a-f]{12}$/.test(id)) ||
      !validText(name, 30) ||
      normalizeName(name) !== name ||
      ids.has(id) ||
      names.has(name)
    )
      return false;
    ids.add(id);
    names.add(name);
  }
  return true;
}

export function categoryWarning(count: number) {
  return `このカテゴリには${count}件の食材があります。先に食材を別のカテゴリへ移動してください。`;
}

export function changeCategory(list: List, form: URLSearchParams): List | string {
  const action = form.get("action");
  const entries = categories(list);
  const id = form.get("id");
  const name = normalizeName(form.get("name") ?? "");
  if (action !== "add-category" && !entries.some((c) => c.id === id))
    return "カテゴリが見つかりません。";
  let next: Category[];
  if (action === "delete-category") {
    const count = catalog(list).filter((f) => f.group === id).length;
    if (count) return categoryWarning(count);
    next = entries.filter((c) => c.id !== id);
  } else {
    if (!validText(name, 30)) return "カテゴリ名を1〜30文字で入力してください。";
    if (entries.some((c) => c.name === name && (action !== "edit-category" || c.id !== id)))
      return "同名のカテゴリがあります。";
    if (action === "edit-category" && entries.some((c) => c.id === id && c.name === name))
      return list;
    if (action === "edit-category") next = entries.map((c) => (c.id === id ? { ...c, name } : c));
    else if (action === "add-category") {
      if (entries.length >= 100) return "登録できるカテゴリは100件までです。";
      let key: string;
      do {
        key = `c${crypto.randomUUID().slice(-12)}`;
      } while (entries.some((c) => c.id === key));
      next = [...entries, { id: key, name }];
    } else return "操作を確認してください。";
  }
  return { ...list, $categories: { categories: next } };
}

function isRule(rule: unknown): rule is Rule {
  return rule === "normal" || rule === "frozen" || rule === "pantry";
}

function isDefinition(value: unknown): value is Definition {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    validText(value.name, 60) &&
    "unit" in value &&
    validText(value.unit, 10) &&
    "group" in value &&
    typeof value.group === "string" &&
    ("rule" in value ? isRule(value.rule) : Object.hasOwn(groups, value.group)) &&
    "base" in value &&
    isQuantity(value.base, "target") &&
    "pack" in value &&
    isQuantity(value.pack, "target") &&
    value.pack > 0 &&
    (("rule" in value ? value.rule : legacyRule(value.group)) === "pantry"
      ? value.base === 1 && value.pack === 1
      : ("rule" in value ? value.rule : legacyRule(value.group)) !== "frozen" || value.pack === 1)
  );
}

function isItem([id, value]: [string, unknown]): boolean {
  if (id === "$categories")
    return (
      typeof value === "object" &&
      value !== null &&
      Object.keys(value).length === 1 &&
      "categories" in value &&
      validCategories(value.categories)
    );
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !("categories" in value) &&
    (!("group" in value) || (foods.some((f) => f.id === id) && typeof value.group === "string")) &&
    (!("deleted" in value) ||
      (value.deleted === true &&
        foods.some((f) => f.id === id) &&
        Object.keys(value).length === 1)) &&
    (!("name" in value) || (foods.some((f) => f.id === id) && validText(value.name, 60))) &&
    (!("definition" in value) || (/^u[0-9a-f]{12}$/.test(id) && isDefinition(value.definition))) &&
    (!("stock" in value) || isQuantity(value.stock, "stock")) &&
    (!("target" in value) || isQuantity(value.target, "target")) &&
    (!("done" in value) || typeof value.done === "boolean")
  );
}

function isList(value: unknown): value is List {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.entries(value).every(isItem)
  );
}

export function parseList(data: string): List {
  const value: unknown = JSON.parse(data);
  if (!isList(value)) throw new TypeError("Invalid stored grocery data.");
  const ids = new Set(categories(value).map((c) => c.id));
  if (catalog(value).some((f) => !ids.has(f.group)))
    throw new TypeError("Invalid stored category.");
  return value;
}

export const foods = rows.map((row) => {
  const [id, group, name, unit, base, pack, rule] = row as [
    string,
    string,
    string,
    string,
    number,
    number,
    Rule,
  ];
  return { id, group, name, unit, base, pack, rule };
});

export function catalog(list: List) {
  const ids = new Set(categories(list).map((c) => c.id));
  // Skip future defaults in removed categories. Stored entries still need validation.
  const active = foods
    .filter((f) => !list[f.id]?.deleted && (Object.hasOwn(list, f.id) || ids.has(f.group)))
    .map((f) => ({ ...f, group: list[f.id]?.group ?? f.group, name: list[f.id]?.name ?? f.name }));
  for (const [id, item] of Object.entries(list)) {
    if (item.definition)
      active.push({
        ...item.definition,
        rule: item.definition.rule ?? legacyRule(item.definition.group),
        id,
      });
  }
  return active;
}

function nameError(active: typeof foods, name: string, group: string, except?: string) {
  if (!validText(name, 60)) return "食材名を1〜60文字で入力してください。";
  if (active.some((f) => f.id !== except && f.group === group && normalizeName(f.name) === name))
    return "同じカテゴリに同名の食材があります。";
}

export function editFood(list: List, form: URLSearchParams): List | string {
  const active = catalog(list);
  const food = active.find((f) => f.id === form.get("id"));
  if (!food) return "編集する食材が見つかりません。";
  const { id } = food;
  const group = form.get("group") ?? food.group;
  if (!categories(list).some((c) => c.id === group)) return "カテゴリを選んでください。";
  const name = normalizeName(form.get("name") ?? "");
  const error = nameError(active, name, group, id);
  if (error) return error;
  if (name === normalizeName(food.name) && group === food.group) return list;
  const item = { ...list[id] };
  if (item.definition) item.definition = { ...item.definition, name, group, rule: food.rule };
  else {
    const original = foods.find((f) => f.id === id);
    if (original?.name === name) delete item.name;
    else item.name = name;
    if (original?.group === group) delete item.group;
    else item.group = group;
  }
  const next = { ...list };
  if (Object.keys(item).length) next[id] = item;
  else delete next[id];
  return next;
}

export function addFood(list: List, form: URLSearchParams): List | string {
  const name = normalizeName(form.get("name") ?? "");
  const unit = form.get("unit")?.trim() ?? "";
  const group = form.get("group") ?? "";
  const active = catalog(list);
  const error = nameError(active, name, group);
  if (error) return error;
  if (!validText(unit, 10)) return "単位を1〜10文字で入力してください。";
  if (!categories(list).some((c) => c.id === group)) return "カテゴリを選んでください。";
  // Keep full stock submissions within the 8192-character request limit.
  if (active.length >= 300) return "登録できる食材は300件までです。";
  const rule = form.get("rule") ?? legacyRule(group);
  if (!isRule(rule)) return "購入ルールを選んでください。";
  const base = readQuantity(form.get("base"), "target");
  const pack = readQuantity(form.get("pack"), "target");
  if (base === null) return "基準量は0〜99999の整数で入力してください。";
  if (pack === null || pack < 1) return "パックの内容量は1〜99999の整数で入力してください。";
  if ((rule === "frozen" || rule === "pantry") && pack !== 1)
    return "冷凍品と常備品のパックの内容量は1にしてください。";
  if (rule === "pantry" && base !== 1) return "常備品は選択式です。基準量は1にしてください。";
  let id: string;
  do {
    id = `u${crypto.randomUUID().slice(-12)}`;
  } while (Object.hasOwn(list, id));
  return {
    ...list,
    [id]: { definition: { name, unit, group, base, pack, rule } },
  };
}

// Restock frozen items at one-third of the target or less. Buy pantry items only when selected.
export function buy(food: (typeof foods)[number], item: Item = {}) {
  const target = item.target ?? food.base;
  const stock = item.stock ?? 0;
  if (food.rule === "pantry") return stock;
  if (food.rule === "frozen") return stock * 3 <= target ? target : 0;
  return Math.max(0, Math.ceil((target - stock) / food.pack) * food.pack);
}

export function countRemaining(list: List) {
  return catalog(list).filter((food) => buy(food, list[food.id]) > 0 && !list[food.id]?.done)
    .length;
}

// Keep only overrides and reject invalid input before writing to the database.
export function change(list: List, form: URLSearchParams): List | null {
  const action = form.get("action");
  const next: List = {};
  const active = catalog(list);
  if (action === "delete") {
    const id = form.get("id");
    if (!id || !active.some((f) => f.id === id)) return null;
    const updated = { ...list };
    if (list[id]?.definition) delete updated[id];
    else updated[id] = { deleted: true };
    return updated;
  }
  if (action === "check") {
    const food = active.find((f) => f.id === form.get("id"));
    if (!food || !buy(food, list[food.id])) return null;
  } else if (action !== "reset" && action !== "stock" && action !== "target") return null;

  for (const [id, item] of Object.entries(list)) {
    if (item.deleted || item.categories) next[id] = item;
  }
  for (const { id, rule, base } of active) {
    const old = list[id] ?? {};
    const item: Item = { ...old };
    if (action === "reset") {
      delete item.stock;
      delete item.done;
    } else if (action === "check") {
      if (id === form.get("id")) item.done = !old.done;
    } else if (rule === "pantry") {
      if (action === "stock") item.stock = Number(form.has(id));
    } else {
      const value = readQuantity(form.get(id), action);
      if (value === null) return null;
      if (action === "target") {
        item.target = value === base ? undefined : value;
      } else item.stock = value;
    }
    if (!item.stock) delete item.stock;
    if (!item.done || item.stock !== old.stock || item.target !== old.target) delete item.done;
    if (
      item.group ||
      item.name ||
      item.definition ||
      item.stock ||
      item.target !== undefined ||
      item.done
    )
      next[id] = item;
  }
  return next;
}
