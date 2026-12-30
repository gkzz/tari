import { test } from "node:test";
import assert from "node:assert/strict";
import { foods, buy, change, parseList } from "../src/food.ts";

test("parses empty lists and optional item fields", () => {
  assert.deepEqual(parseList("{}"), {});
  const list = { pork: { stock: 0.5, done: false }, egg: { target: 0 } };
  assert.deepEqual(parseList(JSON.stringify(list)), list);
});

test("accepts saved stock and targets only from 0 through 99999", () => {
  for (const field of ["stock", "target"]) {
    for (const value of [0, 99999]) {
      const list = { pork: { [field]: value } };
      assert.deepEqual(parseList(JSON.stringify(list)), list);
    }
    for (const value of [-1, -0.01, 99999.01, 100000]) {
      const data = JSON.stringify({ pork: { [field]: value } });
      assert.throws(() => parseList(data), TypeError, data);
    }
  }
});

test("rejects invalid saved data structures and field types", () => {
  for (const data of [
    "null", "[]", "1", '{"egg":null}', '{"egg":[]}', '{"egg":1}',
    '{"egg":{"stock":"3"}}', '{"egg":{"target":null}}', '{"egg":{"done":1}}',
    '{"egg":{"stock":1e400}}'
  ]) {
    assert.throws(() => parseList(data), TypeError, data);
  }
});

function find(id: string) {
  const food = foods.find(f => f.id === id);
  assert.ok(food, id);
  return food;
}
test("food IDs are unique", () => {
  assert.equal(new Set(foods.map(f => f.id)).size, foods.length);
});
test("calculates shortages and rounds to package sizes", () => {
  for (const [id, stock, expected] of [
    ["pork",150,250], ["chicken",700,0], ["egg",4,10], ["cabbage",.5,1],
    ["natto",2,6], ["shiitake",100,300], ["shiitake",101,0], ["extra0",1,1]
  ] as const) assert.equal(buy(find(id),{ stock }),expected,id);
  assert.equal(buy(find("egg"), {target:0}),0);
});
test("accepts stock up to 99999 and rejects larger decimal values", () => {
  const form = new URLSearchParams({ action: "stock" });
  for (const { id, group } of foods) {
    if (group !== "pantry") form.set(id, "0");
  }
  for (const value of ["99998.99", "99999"]) {
    form.set("pork", value);
    assert.equal(change({}, form)?.pork?.stock, Number(value));
  }
  for (const value of ["99999.01", "99999.99"]) {
    form.set("pork", value);
    assert.equal(change({}, form), null);
  }
});
test("drops extra keys and rejects invalid stock values", () => {
  assert.equal(change({},new URLSearchParams("action=stock&pork=-1")),null);
  assert.equal(change({},new URLSearchParams("action=check&id=unknown")),null);
  assert.deepEqual(change({egg:{stock:3,done:true,target:6}},new URLSearchParams("action=reset")), {egg:{target:6}});
});
