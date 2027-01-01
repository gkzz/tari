import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "vitest";
import { catalog, parseList } from "../../src/food.ts";
import { setupPantry } from "../helpers/pantry.ts";

async function post(url: string, fields: Record<string, string>) {
  return fetch(`${url}/save`, {
    method: "POST",
    headers: { Origin: url },
    body: new URLSearchParams(fields),
    redirect: "manual",
  });
}

const custom = {
  action: "add",
  name: "長芋",
  group: "vegetables",
  unit: "g",
  base: "300",
  pack: "1",
};

test("renames an initial food while keeping its ID and saved state", async (t) => {
  const { server, save, snapshot } = await setupPantry(t);
  await save(0, "target", "500");
  await save(1, "stock", "125");
  await save(2, "check");
  const before = parseList(JSON.stringify(snapshot().data));
  const response = await post(server.url, {
    action: "edit",
    id: "pork",
    name: "豚肩ロース",
    rev: "3",
  });
  assert.equal(response.status, 303);
  const after = parseList(JSON.stringify(snapshot().data));
  assert.deepEqual(after.pork, { ...before.pork, name: "豚肩ロース" });
  assert.equal(catalog(after).find((food) => food.id === "pork")?.name, "豚肩ロース");
});

test("renames a user food, preserving its ID and target", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  assert.equal((await post(server.url, { rev: "0", ...custom })).status, 303);
  const original = parseList(JSON.stringify(snapshot().data));
  const food = catalog(original).find((item) => item.name === "長芋");
  assert.ok(food);
  const targets: Record<string, string> = { action: "target", rev: "1" };
  for (const item of catalog(original)) {
    if (item.group !== "pantry") targets[item.id] = String(item.base);
  }
  targets[food.id] = "450";
  assert.equal((await post(server.url, targets)).status, 303);

  assert.equal(
    (
      await post(server.url, {
        action: "edit",
        id: food.id,
        name: "山芋",
        rev: "2",
      })
    ).status,
    303,
  );
  const renamed = parseList(JSON.stringify(snapshot().data));
  assert.equal(catalog(renamed).find((item) => item.id === food.id)?.name, "山芋");
  assert.equal(renamed[food.id]?.target, 450);
});

test("rejects invalid or duplicate names and stale edits without changing the list", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  await post(server.url, { rev: "0", ...custom });
  const before = snapshot();
  const userId = Object.keys(before.data as object).find((id) => id.startsWith("u"));
  assert.ok(userId);
  for (const name of ["", "   ", "玉ねぎ", "あ".repeat(61), "\u200B"]) {
    const response = await post(server.url, {
      action: "edit",
      id: userId,
      name,
      rev: "1",
    });
    assert.equal(response.status, 400);
    assert.deepEqual(snapshot(), before);
  }
  const stale = await post(server.url, {
    action: "edit",
    id: userId,
    name: "山芋",
    rev: "0",
  });
  assert.equal(stale.status, 303);
  assert.equal(stale.headers.get("location"), "/?msg=conflict");
  assert.deepEqual(snapshot(), before);
});

test("keeps renamed catalog entries through delete, reset, and restart", async (t) => {
  const { server, save, snapshot } = await setupPantry(t);
  await save(0, "target", "500");
  assert.equal(
    (
      await post(server.url, {
        action: "edit",
        id: "pork",
        name: "豚肩ロース",
        rev: "1",
      })
    ).status,
    303,
  );
  const renamed = snapshot();
  await server.restart();
  assert.match(await (await fetch(`${server.url}/target`)).text(), /豚肩ロース/);
  assert.deepEqual(snapshot(), renamed);

  assert.equal((await post(server.url, { action: "delete", id: "pork", rev: "2" })).status, 303);
  assert.equal((await post(server.url, { action: "reset", rev: "3" })).status, 303);
  await server.restart();
  const foodsPage = await fetch(`${server.url}/foods`);
  assert.equal(foodsPage.status, 200);
  assert.doesNotMatch(await foodsPage.text(), /豚肩ロース/);
});

test("loads legacy list JSON without catalog metadata", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  const db = new DatabaseSync(server.dbPath);
  try {
    db.prepare("UPDATE pantry SET data = ?, revision = 7 WHERE id = 1").run(
      JSON.stringify({ pork: { target: 500, stock: 125, done: true } }),
    );
  } finally {
    db.close();
  }
  const response = await fetch(`${server.url}/target`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /豚ロース/);
  assert.deepEqual(snapshot(), {
    revision: 7,
    data: { pork: { target: 500, stock: 125, done: true } },
  });
});

test("allows the same name in another group and keeps it across weeks", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  for (const rev of ["0", "1"]) {
    const result = await post(server.url, { action: "edit", id: "pork", name: "玉ねぎ", rev });
    assert.equal(result.status, 303);
  }
  assert.equal(snapshot().revision, 1);
  assert.equal((await post(server.url, { action: "reset", rev: "1" })).status, 303);
  await server.restart();
  assert.deepEqual(snapshot().data, { pork: { name: "玉ねぎ" } });
});

test("redirects stale edit links to food management with a warning", async (t) => {
  const { server, snapshot } = await setupPantry(t);
  assert.equal((await post(server.url, { rev: "0", action: "delete", id: "pork" })).status, 303);
  const page = await fetch(`${server.url}/foods?edit=pork`);
  assert.equal(page.url, `${server.url}/foods?msg=missing`);
  assert.match(
    await page.text(),
    /編集する食材が見つかりません。すでに削除された可能性があります。/,
  );
  assert.equal(snapshot().revision, 1);
});

test("restoring the original name removes only the override and leaves no empty item", async (t) => {
  const { server, save, snapshot } = await setupPantry(t);
  const edit = async (name: string) => {
    const response = await post(server.url, {
      rev: String(snapshot().revision),
      action: "edit",
      id: "pork",
      name,
    });
    assert.equal(response.status, 303);
  };
  await edit("豚肩ロース");
  assert.deepEqual(snapshot().data, { pork: { name: "豚肩ロース" } });
  await edit("豚ロース");
  assert.deepEqual(snapshot().data, {});
  await save(2, "target", "500");
  await save(3, "stock", "125");
  await save(4, "check");
  const before = snapshot().data;
  await edit("豚肩ロース");
  const renamed = snapshot();
  await edit(" 豚肩ロース ");
  assert.deepEqual(snapshot(), renamed);
  await edit("豚ロース");
  assert.deepEqual(snapshot().data, before);
});
