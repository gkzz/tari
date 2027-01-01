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

test("chooses a rule independently of the category and defaults to normal", () => {
  const fields = { name: "牛乳", unit: "本", group: "pantry", base: "1", pack: "1" };
  for (const rule of ["", "frozen", "pantry"]) {
    const form = new URLSearchParams(fields);
    if (rule) form.set("rule", rule);
    const list = addFood({}, form);
    assert.ok(typeof list !== "string");
    assert.equal(catalog(parseList(JSON.stringify(list))).at(-1)?.rule, rule || "normal");
  }
  for (const invalid of [
    { rule: "bad" },
    { rule: "pantry", base: "2" },
    { rule: "frozen", pack: "2" },
  ]) {
    assert.equal(typeof addFood({}, new URLSearchParams({ ...fields, ...invalid })), "string");
  }
});
