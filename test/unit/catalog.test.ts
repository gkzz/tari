import assert from "node:assert/strict";
import { test } from "vitest";
import { addFood, catalog, change, countRemaining, foods, type List } from "../../src/food.ts";
import { groups, render } from "../../src/view.ts";

test("food IDs are unique", () => {
  assert.equal(new Set(foods.map((food) => food.id)).size, foods.length);
});

test("catalog entries have labels, known groups and positive quantities", () => {
  for (const { id, group, name, unit, base, pack } of foods) {
    for (const value of [id, group, name, unit]) {
      assert.ok(typeof value === "string" && value.trim().length > 0, id);
    }
    assert.ok(Object.hasOwn(groups, group), id);
    assert.ok(Number.isInteger(base) && base > 0, id);
    assert.ok(Number.isInteger(pack) && pack > 0, id);
  }
});

test("an empty catalog stays empty through saves and resets", () => {
  let list: List = {};
  for (const { id } of foods) {
    const next = change(list, new URLSearchParams({ action: "delete", id }));
    assert.ok(next);
    list = next;
  }
  for (const action of ["stock", "target", "reset"]) {
    assert.deepEqual(change(list, new URLSearchParams({ action })), list);
  }
  assert.deepEqual(catalog(list), []);
  assert.equal(countRemaining(list), 0);
  assert.match(render("/list", list, 1, null), /買い足すものはありません/);
});

test("ignores zero-width spaces when validating and storing food names", () => {
  const add = (name: string) =>
    addFood(
      {},
      new URLSearchParams({ name, group: "vegetables", unit: "個", base: "1", pack: "1" }),
    );
  assert.equal(typeof add("\u200B"), "string");
  assert.equal(typeof add("玉ねぎ\u200B"), "string");
  const list = add("長\u200B芋");
  assert.ok(typeof list !== "string");
  assert.ok(catalog(list).some((food) => food.name === "長芋"));
});
