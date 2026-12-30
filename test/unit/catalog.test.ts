import { test } from "node:test";
import assert from "node:assert/strict";
import { foods } from "../../src/food.ts";
import { groups } from "../../src/view.ts";

test("food IDs are unique", () => {
  assert.equal(new Set(foods.map(food => food.id)).size, foods.length);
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
