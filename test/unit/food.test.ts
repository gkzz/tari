import assert from "node:assert/strict";
import { test } from "vitest";
import { buy, countRemaining, foods } from "../../src/food.ts";

test("calculates shortages and rounds up to package sizes", () => {
  const cases = [
    ["pork", 150, 250],
    ["chicken", 700, 0],
    ["egg", 4, 10],
    ["cabbage", 0.5, 1],
    ["natto", 2, 6],
    ["extra0", 1, 1],
  ] as const;
  for (const [id, stock, expected] of cases) {
    const food = foods.find((item) => item.id === id);
    assert.ok(food, id);
    assert.equal(buy(food, { stock }), expected, id);
  }
});

test("returns no purchase when the target is zero or stock exceeds the target", () => {
  const egg = foods.find((food) => food.id === "egg");
  assert.ok(egg);
  assert.equal(buy(egg, { target: 0 }), 0);

  const pork = foods.find((food) => food.id === "pork");
  assert.ok(pork);
  assert.equal(buy(pork, { stock: 401 }), 0);
});

test("restocks frozen items at exactly one-third remaining", () => {
  const frozen = foods.find((food) => food.id === "shiitake");
  assert.ok(frozen);
  assert.equal(buy(frozen, { stock: 100 }), 300);
  assert.equal(buy(frozen, { stock: 101 }), 0);
});

test("counts selected pantry items and excludes checked purchases", () => {
  const initial = countRemaining({});
  assert.equal(countRemaining({ extra0: { stock: 1 } }), initial + 1);
  assert.equal(countRemaining({ extra0: { stock: 1, done: true } }), initial);
  assert.equal(countRemaining({ pork: { done: true } }), initial - 1);
});
