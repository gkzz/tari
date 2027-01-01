import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "vitest";
import { catalog, foods, parseList } from "../../src/food.ts";
import { setupPantry } from "../helpers/pantry.ts";

const valid = {
  action: "add",
  name: "長芋",
  group: "vegetables",
  unit: "g",
  base: "300",
  pack: "1",
};

async function post(url: string, fields: Record<string, string>) {
  return fetch(`${url}/save`, {
    method: "POST",
    headers: { Origin: url },
    body: new URLSearchParams(fields),
    redirect: "manual",
  });
}

async function page(url: string, path: string) {
  const response = await fetch(`${url}${path}`);
  assert.equal(response.status, 200);
  return response.text();
}

test("adds a food and includes it in target and shopping pages", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  const response = await post(server.url, { rev: "0", ...valid });
  assert.equal(response.status, 303);

  const list = parseList(JSON.stringify(snapshot().data));
  const custom = catalog(list).find((f) => f.name === valid.name);
  assert.ok(custom);
  assert.match(await page(server.url, "/target"), /長芋/);
  const targetFields: Record<string, string> = { rev: "1", action: "target" };
  for (const food of catalog(list)) {
    if (food.group !== "pantry") targetFields[food.id] = String(food.base);
  }
  targetFields[custom.id] = "350";
  assert.equal((await post(server.url, targetFields)).status, 303);
  assert.match(await page(server.url, "/list"), /長芋.*350g/);
});

test("accepts integer number input syntax and rejects visually identical names", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  const fields = { ...valid, name: " 青  ねぎ ", base: "1e2", pack: "5.00" };
  assert.equal((await post(server.url, { ...fields, rev: "0" })).status, 303);
  assert.match(await page(server.url, "/list"), /青 ねぎ.*20パック（100g）/);
  const before = snapshot();
  const duplicate = { ...valid, name: "青 ねぎ", rev: "1" };
  assert.equal((await post(server.url, duplicate)).status, 400);
  assert.deepEqual(snapshot(), before);
  assert.equal((await post(server.url, { ...duplicate, group: "chilled" })).status, 303);
});

test("deleting an initial or added food removes it and allows the name again", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  const initial = await post(server.url, { rev: "0", action: "delete", id: "pork" });
  assert.equal(initial.status, 303);
  assert.doesNotMatch(await page(server.url, "/"), /name="pork"/);

  const added = await post(server.url, { rev: String(snapshot().revision), ...valid });
  assert.equal(added.status, 303);
  const list = parseList(JSON.stringify(snapshot().data));
  const custom = catalog(list).find((f) => f.name === valid.name);
  assert.ok(custom);
  assert.equal(
    (await post(server.url, { rev: String(snapshot().revision), action: "delete", id: custom.id }))
      .status,
    303,
  );
  assert.doesNotMatch(await page(server.url, "/target"), /長芋/);

  assert.equal(
    (await post(server.url, { rev: String(snapshot().revision), ...valid })).status,
    303,
  );
  assert.match(await page(server.url, "/target"), /長芋/);
});

test("rejects invalid and duplicate food definitions without changing data", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  assert.equal((await post(server.url, { rev: "0", ...valid })).status, 303);
  const before = snapshot();
  for (const fields of [
    { ...valid, name: "" },
    { ...valid, name: "   " },
    { ...valid, name: " 玉ねぎ " },
    { ...valid, unit: " " },
    { ...valid, base: "-1" },
    { ...valid, base: "1.5" },
    { ...valid, pack: "0" },
    { ...valid, group: "unknown" },
    valid,
  ]) {
    const response = await post(server.url, { rev: String(before.revision), ...fields });
    assert.equal(response.status, 400);
    assert.deepEqual(snapshot(), before);
  }
});

test("catalog changes survive a restart and weekly reset while existing data remains", async (t) => {
  const { server, save, snapshot } = await setupPantry(t);
  await save(0, "target", "500");
  await save(1, "stock", "125");
  await save(2, "check");
  assert.equal((await post(server.url, { rev: "3", ...valid })).status, 303);
  const stale = await post(server.url, { rev: "3", action: "delete", id: "egg" });
  assert.equal(stale.headers.get("location"), "/?msg=conflict");
  assert.equal((await post(server.url, { rev: "4", action: "delete", id: "egg" })).status, 303);
  assert.deepEqual(parseList(JSON.stringify(snapshot().data)).pork, {
    stock: 125,
    target: 500,
    done: true,
  });
  const beforeReset = snapshot();
  await server.restart();
  assert.doesNotMatch(await page(server.url, "/"), /name="egg"/);
  assert.match(await page(server.url, "/target"), /長芋/);
  assert.deepEqual(snapshot(), beforeReset);

  const reset = await post(server.url, { rev: String(snapshot().revision), action: "reset" });
  assert.equal(reset.status, 303);
  const afterReset = snapshot();
  assert.match(await page(server.url, "/target"), /長芋/);
  assert.deepEqual(parseList(JSON.stringify(afterReset.data)).pork, { target: 500 });
  await server.restart();
  assert.doesNotMatch(await page(server.url, "/"), /name="egg"/);
  assert.match(await page(server.url, "/target"), /長芋/);
});

test("enforces the 300-food limit and keeps stock forms within the request limit", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  const db = new DatabaseSync(server.dbPath);
  try {
    const seeded: Record<string, unknown> = {};
    for (let index = 0; index < 299 - foods.length; index++) {
      const id = `u${index.toString(16).padStart(12, "0")}`;
      seeded[id] = {
        definition: {
          name: `保存済み野菜${index}`,
          group: "vegetables",
          unit: "g",
          base: 1,
          pack: 1,
        },
      };
    }
    db.prepare("UPDATE pantry SET data = ? WHERE id = 1").run(JSON.stringify(seeded));
  } finally {
    db.close();
  }

  assert.equal(snapshot().revision, 0);
  assert.equal(catalog(parseList(JSON.stringify(snapshot().data))).length, 299);
  assert.equal((await post(server.url, { rev: "0", ...valid })).status, 303);
  const atLimit = parseList(JSON.stringify(snapshot().data));
  assert.equal(catalog(atLimit).length, 300);

  const extra = { ...valid, name: "上限超過", rev: "1" };
  assert.equal((await post(server.url, extra)).status, 400);
  assert.equal(catalog(parseList(JSON.stringify(snapshot().data))).length, 300);

  const stockFields: Record<string, string> = { action: "stock", rev: "1" };
  for (const food of catalog(atLimit)) {
    stockFields[food.id] = food.group === "pantry" ? "1" : "99998.99";
  }
  assert.equal((await post(server.url, stockFields)).status, 303);
  const savedStock = parseList(JSON.stringify(snapshot().data));
  assert.equal(catalog(savedStock).length, 300);
  assert.equal(Object.keys(savedStock).filter((id) => savedStock[id]?.stock).length, 300);
  assert.equal(savedStock.pork?.stock, 99998.99);
  assert.equal(savedStock.extra0?.stock, 1);

  assert.equal((await post(server.url, { action: "delete", id: "pork", rev: "2" })).status, 303);
  assert.equal(catalog(parseList(JSON.stringify(snapshot().data))).length, 299);
  assert.equal((await post(server.url, { ...extra, rev: "3" })).status, 303);
  assert.equal(catalog(parseList(JSON.stringify(snapshot().data))).length, 300);
});
