import { test } from "node:test";
import assert from "node:assert/strict";
import { foods, buy, change, parseList } from "../src/food.ts";

test("保存データの空リストと省略可能な項目を読み込める", () => {
  assert.deepEqual(parseList("{}"), {});
  const list = { pork: { stock: 0.5, done: false }, egg: { target: 0 } };
  assert.deepEqual(parseList(JSON.stringify(list)), list);
});

test("保存データの構造や項目の型が不正なら拒否する", () => {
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
test("食材IDが重複しない", () => {
  assert.equal(new Set(foods.map(f => f.id)).size, foods.length);
});
test("不足量と販売単位", () => {
  for (const [id, stock, expected] of [
    ["pork",150,250], ["chicken",700,0], ["egg",4,10], ["cabbage",.5,1],
    ["natto",2,6], ["shiitake",100,300], ["shiitake",101,0], ["extra0",1,1]
  ] as const) assert.equal(buy(find(id),{ stock }),expected,id);
  assert.equal(buy(find("egg"), {target:0}),0);
});
test("残量は99999まで受け付け、小数でも上限を超えたら拒否する", () => {
  const form = new URLSearchParams({ action: "stock" });
  for (const { id, group } of foods) {
    if (group !== "pantry") form.set(id, "0");
  }
  for (const value of ["99998.99", "99999"]) {
    form.set("pork", value);
    assert.equal(change({}, form)?.pork.stock, Number(value));
  }
  for (const value of ["99999.01", "99999.99"]) {
    form.set("pork", value);
    assert.equal(change({}, form), null);
  }
});
test("余分なキーを保存せず不正な残量は拒否", () => {
  assert.equal(change({},new URLSearchParams("action=stock&pork=-1")),null);
  assert.equal(change({},new URLSearchParams("action=check&id=unknown")),null);
  assert.deepEqual(change({egg:{stock:3,done:true,target:6}},new URLSearchParams("action=reset")), {egg:{target:6}});
});
