import rows from "./foods.json" with { type: "json" };

export type Item = { stock?: number; target?: number; done?: boolean };
export type List = Record<string, Item>;
export const maxQuantity = 99999;

function isQuantity(value: unknown): value is number {
  return typeof value === "number" && value >= 0 && value <= maxQuantity;
}

function isItem(value: unknown): value is Item {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    && (!("stock" in value) || isQuantity(value.stock))
    && (!("target" in value) || isQuantity(value.target))
    && (!("done" in value) || typeof value.done === "boolean");
}

function isList(value: unknown): value is List {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    && Object.values(value).every(isItem);
}

export function parseList(data: string): List {
  const value: unknown = JSON.parse(data);
  if (!isList(value)) throw new TypeError("Invalid stored grocery data.");
  return value;
}

export const foods = rows.map(row => {
  const [id, group, name, unit, base, pack] = row as [string,string,string,string,number,number];
  return { id, group, name, unit, base, pack };
});

// Restock frozen items at one-third of the target or less. Buy pantry items only when selected.
export function buy(food: typeof foods[number], item: Item = {}) {
  const target = item.target ?? food.base;
  const stock = item.stock ?? 0;
  if (food.group === "pantry") return stock;
  if (food.group === "frozen") return stock * 3 <= target ? target : 0;
  return Math.max(0, Math.ceil((target - stock) / food.pack) * food.pack);
}

// Keep only overrides and reject invalid input before writing to the database.
export function change(list: List, form: URLSearchParams): List | null {
  const action = form.get("action");
  const next: List = {};
  if (action === "check") {
    const food = foods.find(f => f.id === form.get("id"));
    if (!food || !buy(food, list[food.id])) return null;
  } else if (!["reset", "stock", "target"].includes(action ?? "")) return null;

  for (const { id, group, base } of foods) {
    const old = list[id] ?? {};
    const item: Item = { ...old };
    if (action === "reset") {
      delete item.stock;
      delete item.done;
    } else if (action === "check") {
      if (id === form.get("id")) item.done = !old.done;
    } else if (group === "pantry") {
      if (action === "stock") item.stock = Number(form.has(id));
    } else {
      const raw = form.get(id);
      if (!raw || !/^\d{1,5}(\.\d{1,2})?$/.test(raw)) return null;
      const value = Number(raw);
      if (value > maxQuantity) return null;
      if (action === "target") {
        if (!Number.isInteger(value)) return null;
        item.target = value === base ? undefined : value;
      } else item.stock = value;
    }
    if (!item.stock) delete item.stock;
    if (!item.done || item.stock !== old.stock || item.target !== old.target) delete item.done;
    if (item.stock || item.target !== undefined || item.done) next[id] = item;
  }
  return next;
}
