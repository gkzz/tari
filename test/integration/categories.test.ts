import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "vitest";
import { catalog, categories, foods, parseList } from "../../src/food.ts";
import { setupPantry } from "../helpers/pantry.ts";

async function post(url: string, fields: Record<string, string>) {
  return fetch(`${url}/save`, {
    method: "POST",
    headers: { Origin: url },
    body: new URLSearchParams(fields),
    redirect: "manual",
  });
}

test("creates, renames, deletes, then recreates an empty category", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  assert.equal(
    (await post(server.url, { rev: "0", action: "add-category", name: "朝食" })).status,
    303,
  );
  let list = parseList(JSON.stringify(snapshot().data));
  const added = categories(list).find((item) => item.name === "朝食");
  assert.ok(added);
  assert.equal(
    (await post(server.url, { rev: "1", action: "edit-category", id: added.id, name: "朝ごはん" }))
      .status,
    303,
  );
  list = parseList(JSON.stringify(snapshot().data));
  assert.equal(categories(list).find((item) => item.id === added.id)?.name, "朝ごはん");
  assert.equal(
    (await post(server.url, { rev: "2", action: "delete-category", id: added.id })).status,
    303,
  );
  assert.equal(
    (await post(server.url, { rev: "3", action: "add-category", name: "朝ごはん" })).status,
    303,
  );
  assert.ok(
    categories(parseList(JSON.stringify(snapshot().data))).some(
      (item) => item.name === "朝ごはん" && item.id !== added.id,
    ),
  );
});

test("rejects invalid, duplicate, nonempty, and stale category changes", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  assert.equal(
    (await post(server.url, { rev: "0", action: "add-category", name: "朝食" })).status,
    303,
  );
  const list = parseList(JSON.stringify(snapshot().data));
  const added = categories(list).find((item) => item.name === "朝食");
  assert.ok(added);
  const before = snapshot();
  const invalid: Record<string, string>[] = [
    { action: "add-category", name: "お肉" },
    { action: "add-category", name: "   " },
    { action: "add-category", name: "あ".repeat(31) },
    { action: "edit-category", id: "meat", name: "朝食" },
    { action: "delete-category", id: "meat" },
  ];
  for (const fields of invalid) {
    assert.equal((await post(server.url, { rev: "1", ...fields })).status, 400);
    assert.deepEqual(snapshot(), before);
  }
  const stale = await post(server.url, { rev: "0", action: "delete-category", id: added.id });
  assert.equal(stale.headers.get("location"), "/?msg=conflict");
  assert.deepEqual(snapshot(), before);
});

test("moves a food with its target and rejects a duplicate in the destination", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  assert.equal(
    (await post(server.url, { rev: "0", action: "add-category", name: "朝食" })).status,
    303,
  );
  const added = categories(parseList(JSON.stringify(snapshot().data))).find(
    (item) => item.name === "朝食",
  );
  assert.ok(added);
  assert.equal(
    (
      await post(server.url, {
        rev: "1",
        action: "add",
        name: "玉ねぎ",
        group: added.id,
        unit: "個",
        base: "2",
        pack: "1",
      })
    ).status,
    303,
  );
  let list = parseList(JSON.stringify(snapshot().data));
  const item = catalog(list).find((food) => food.name === "玉ねぎ" && food.group === added.id);
  assert.ok(item);
  const targets: Record<string, string> = { action: "target", rev: "2" };
  for (const food of catalog(list))
    if (food.rule !== "pantry") targets[food.id] = String(food.base);
  targets[item.id] = "4";
  assert.equal((await post(server.url, targets)).status, 303);

  const before = snapshot();
  assert.equal(
    (
      await post(server.url, {
        rev: "3",
        action: "edit",
        id: item.id,
        group: "vegetables",
        name: "玉ねぎ",
      })
    ).status,
    400,
  );
  assert.deepEqual(snapshot(), before);
  assert.equal(
    (
      await post(server.url, {
        rev: "3",
        action: "edit",
        id: item.id,
        group: "meat",
        name: "朝食玉ねぎ",
      })
    ).status,
    303,
  );
  list = parseList(JSON.stringify(snapshot().data));
  assert.equal(catalog(list).find((food) => food.id === item.id)?.group, "meat");
  assert.equal(list[item.id]?.target, 4);
  assert.equal(
    (await post(server.url, { rev: "4", action: "delete-category", id: added.id })).status,
    303,
  );
  assert.equal(
    (await post(server.url, { rev: "5", action: "edit-category", id: "meat", name: "肉・魚" }))
      .status,
    303,
  );
  assert.equal((await post(server.url, { rev: "6", action: "reset" })).status, 303);
  await server.restart();
  const restored = parseList(JSON.stringify(snapshot().data));
  assert.equal(categories(restored).find((c) => c.id === "meat")?.name, "肉・魚");
  assert.equal(restored[item.id]?.definition?.group, "meat");
  assert.equal(restored[item.id]?.definition?.name, "朝食玉ねぎ");
  assert.equal(restored[item.id]?.target, 4);
});

test("can reach zero categories and keeps that state through reset and restart", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  const db = new DatabaseSync(server.dbPath);
  try {
    const deleted = Object.fromEntries(foods.map((food) => [food.id, { deleted: true }]));
    db.prepare("UPDATE pantry SET data = ? WHERE id = 1").run(JSON.stringify(deleted));
  } finally {
    db.close();
  }
  let rev = 0;
  for (const category of categories(parseList(JSON.stringify(snapshot().data)))) {
    assert.equal(
      (await post(server.url, { rev: String(rev), action: "delete-category", id: category.id }))
        .status,
      303,
    );
    rev++;
  }
  assert.equal(categories(parseList(JSON.stringify(snapshot().data))).length, 0);
  assert.equal(catalog(parseList(JSON.stringify(snapshot().data))).length, 0);
  assert.equal((await post(server.url, { rev: String(rev), action: "reset" })).status, 303);
  await server.restart();
  const empty = parseList(JSON.stringify(snapshot().data));
  assert.equal(categories(empty).length, 0);
  assert.equal(catalog(empty).length, 0);
});

test("rejects duplicate additions and skips normalized unchanged category edits", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  assert.equal(
    (await post(server.url, { rev: "0", action: "add-category", name: "朝  食" })).status,
    303,
  );
  const before = snapshot();
  const response = await post(server.url, {
    rev: "1",
    action: "add-category",
    name: "朝 食",
  });
  assert.equal(response.status, 400);
  assert.match(await response.text(), /カテゴリ/);
  const added = categories(parseList(JSON.stringify(before.data))).at(-1);
  assert.ok(added);
  const unchanged = await post(server.url, {
    rev: "1",
    action: "edit-category",
    id: added.id,
    name: " 朝  食 ",
  });
  assert.equal(unchanged.status, 303);
  assert.equal(unchanged.headers.get("location"), "/categories");
  assert.deepEqual(snapshot(), before);
});

test("accepts the 100th category, rejects the 101st, then permits a replacement", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  const seeded = categories(parseList(JSON.stringify(snapshot().data)));
  for (let index = seeded.length; index < 99; index++) {
    seeded.push({ id: `c${index.toString(16).padStart(12, "0")}`, name: `カテゴリ${index}` });
  }
  const db = new DatabaseSync(server.dbPath);
  try {
    db.prepare("UPDATE pantry SET data = ? WHERE id = 1").run(
      JSON.stringify({ $categories: { categories: seeded } }),
    );
  } finally {
    db.close();
  }
  assert.equal(categories(parseList(JSON.stringify(snapshot().data))).length, 99);

  assert.equal(
    (await post(server.url, { rev: "0", action: "add-category", name: "100件目" })).status,
    303,
  );
  const beforeRejectedAdd = snapshot();
  assert.equal(
    (await post(server.url, { rev: "1", action: "add-category", name: "101件目" })).status,
    400,
  );
  assert.deepEqual(snapshot(), beforeRejectedAdd);

  const hundredth = categories(parseList(JSON.stringify(snapshot().data))).find(
    (item) => item.name === "100件目",
  );
  assert.ok(hundredth);
  assert.equal(
    (await post(server.url, { rev: "1", action: "delete-category", id: hundredth.id })).status,
    303,
  );
  assert.equal(
    (await post(server.url, { rev: "2", action: "add-category", name: "101件目" })).status,
    303,
  );
  assert.equal(categories(parseList(JSON.stringify(snapshot().data))).length, 100);
});
