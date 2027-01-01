import assert from "node:assert/strict";
import { test } from "vitest";
import { addFood, buy, catalog, editFood, parseList } from "../../src/food.ts";
import { render } from "../../src/view.ts";

test("keeps legacy purchase rules and state when moving to a different category", () => {
  const legacy = parseList(`{
 "u000000000001":{"definition":{"name":"冷凍餃子","group":"frozen","unit":"個","base":12,"pack":1},"stock":4,"done":true},
 "u000000000002":{"definition":{"name":"酢","group":"pantry","unit":"本","base":1,"pack":1},"stock":1},
 "tofu":{"stock":1,"target":8,"done":true}
 }`);
  for (const [id, group, rule, qty] of [
    ["u000000000001", "meat", "frozen", 12],
    ["u000000000002", "frozen", "pantry", 1],
    ["tofu", "pantry", "normal", 9],
    ["shiitake", "pantry", "frozen", 300],
    ["extra0", "meat", "pantry", 0],
  ] as const) {
    const original = catalog(legacy).find((f) => f.id === id);
    assert.ok(original);
    const moved = editFood(
      legacy,
      new URLSearchParams({ id, group, name: original.name, rule: "invalid" }),
    );
    assert.ok(typeof moved !== "string");
    const saved = parseList(JSON.stringify(moved));
    const food = catalog(saved).find((f) => f.id === id);
    assert.deepEqual(food, { ...original, rule, group });
    assert.ok(food);
    for (const key of ["stock", "target", "done"] as const)
      assert.equal(saved[id]?.[key], legacy[id]?.[key]);
    assert.equal(buy(food, saved[id]), qty);
    assert.equal(render("/target", saved, 1, null).includes(`name="${id}"`), rule !== "pantry");
    assert.equal(
      render("/", saved, 1, null).includes(`type="checkbox" name="${id}"`),
      rule === "pantry",
    );
  }
});

test("chooses a rule independently of the category and selects normal in new forms", () => {
  const fields = { name: "牛乳", unit: "本", group: "pantry", base: "1", pack: "1" };
  assert.match(render("/foods", {}, 0, null), /<option value="normal" selected>通常/);
  for (const rule of ["normal", "frozen", "pantry"]) {
    const form = new URLSearchParams(fields);
    form.set("rule", rule);
    const list = addFood({}, form);
    assert.ok(typeof list !== "string");
    assert.equal(catalog(parseList(JSON.stringify(list))).at(-1)?.rule, rule);
  }
  for (const invalid of [
    { rule: "bad" },
    { rule: "pantry", base: "2" },
    { rule: "frozen", pack: "2" },
  ]) {
    assert.equal(typeof addFood({}, new URLSearchParams({ ...fields, ...invalid })), "string");
  }
});

test("restores the original purchase rule for forms opened before the upgrade", () => {
  for (const [group, rule] of [
    ["meat", "normal"],
    ["frozen", "frozen"],
    ["pantry", "pantry"],
  ] as const) {
    const form = new URLSearchParams({ name: "牛乳", group, unit: "本", base: "1", pack: "1" });
    const list = addFood({}, form);
    assert.ok(typeof list !== "string");
    assert.equal(Object.values(list)[0]?.definition?.rule, rule);
    form.set("rule", "");
    assert.equal(typeof addFood({}, form), "string");
  }
});

test("skips new defaults in a removed category without hiding invalid stored references", () => {
  // This snapshot predates pork. The other two meat items were moved or removed.
  const data = {
    $categories: {
      categories: [
        { id: "vegetables", name: "野菜" },
        { id: "chilled", name: "冷蔵" },
        { id: "pantry", name: "常備品" },
        { id: "frozen", name: "冷凍" },
      ],
    },
    chicken: { group: "vegetables", stock: 125 },
    sliced: { deleted: true },
  };
  const list = parseList(JSON.stringify(data));
  assert.deepEqual(list, data);
  assert.ok(!catalog(list).some((f) => f.id === "pork"));
  assert.equal(catalog(list).find((f) => f.id === "chicken")?.group, "vegetables");
  assert.doesNotMatch(render("/list", list, 1, null), /row-pork/);
  assert.throws(
    () => parseList(JSON.stringify({ ...data, pork: { group: "missing" } })),
    TypeError,
  );
});
