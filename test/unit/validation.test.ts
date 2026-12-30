import { test } from "node:test";
import assert from "node:assert/strict";
import { change, foods, maxQuantity, parseList, type List } from "../../src/food.ts";

function quantityForm(action: "stock" | "target", value: string) {
  const form = new URLSearchParams({ action });
  for (const food of foods) {
    if (food.group !== "pantry") {
      form.set(food.id, food.id === "pork" ? value : "0");
    }
  }
  return form;
}

test("parses empty lists and optional item fields", () => {
  assert.deepEqual(parseList("{}"), {});
  const list = { pork: { stock: 0.5, done: false }, egg: { target: 0 } };
  assert.deepEqual(parseList(JSON.stringify(list)), list);
});

test("accepts saved stock and targets at their boundaries", () => {
  for (const field of ["stock", "target"] as const) {
    for (const value of [0, maxQuantity]) {
      const list = { pork: { [field]: value } };
      assert.deepEqual(parseList(JSON.stringify(list)), list);
    }
  }
});

test("rejects saved stock and targets outside the allowed range", () => {
  for (const field of ["stock", "target"]) {
    for (const value of [-1, -0.01, maxQuantity + 0.01, maxQuantity + 1]) {
      const data = JSON.stringify({ pork: { [field]: value } });
      assert.throws(() => parseList(data), TypeError, data);
    }
  }
});

test("rejects invalid saved data structures and field types", () => {
  for (const data of [
    "null",
    "[]",
    "1",
    '{"egg":null}',
    '{"egg":[]}',
    '{"egg":1}',
    '{"egg":{"stock":"3"}}',
    '{"egg":{"target":null}}',
    '{"egg":{"done":1}}',
    '{"egg":{"stock":1e400}}',
  ]) {
    assert.throws(() => parseList(data), TypeError, data);
  }
});

test("accepts browser number syntax and valid hundredths", () => {
  for (const raw of [".5", "1.000", "1e2", "29e-2", "0.29", "99998.99"]) {
    assert.equal(change({}, quantityForm("stock", raw))?.pork?.stock, Number(raw), raw);
  }
  assert.equal(change({}, quantityForm("target", "1e2"))?.pork?.target, 100);
});

test("rejects blank, nondecimal and nonfinite form input", () => {
  for (const raw of ["", " ", "0x10", "NaN", "Infinity", "1e999", "-1"]) {
    assert.equal(change({}, quantityForm("stock", raw)), null, raw);
  }
});

test("applies matching precision limits to form input and saved data", () => {
  for (const [field, raw] of [
    ["stock", "0.001"],
    ["stock", "1e-3"],
    ["target", "1.5"],
  ] as const) {
    assert.equal(change({}, quantityForm(field, raw)), null);
    assert.throws(() => parseList(JSON.stringify({ pork: { [field]: Number(raw) } })), TypeError);
  }
});

test("accepts stock through 99999 and rejects larger values", () => {
  for (const raw of ["99998.99", "99999"]) {
    assert.equal(change({}, quantityForm("stock", raw))?.pork?.stock, Number(raw));
  }
  for (const raw of ["99999.01", "99999.99"]) {
    assert.equal(change({}, quantityForm("stock", raw)), null);
  }
});

test("preserves a purchase check when stock is unchanged and clears it when changed", () => {
  const checked: List = { pork: { stock: 150, done: true } };
  assert.deepEqual(change(checked, quantityForm("stock", "150")), checked);
  assert.deepEqual(change(checked, quantityForm("stock", "151")), { pork: { stock: 151 } });
});

test("ignores unknown fields in a valid stock submission", () => {
  const form = quantityForm("stock", "150");
  form.set("unknown", "999");
  assert.deepEqual(change({}, form), { pork: { stock: 150 } });
});

test("rejects invalid stock and unknown items and resets weekly stock", () => {
  assert.equal(change({}, new URLSearchParams("action=stock&pork=-1")), null);
  assert.equal(change({}, new URLSearchParams("action=check&id=unknown")), null);
  assert.deepEqual(
    change({ egg: { stock: 3, done: true, target: 6 } }, new URLSearchParams("action=reset")),
    { egg: { target: 6 } },
  );
});
