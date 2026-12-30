import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "vitest";
import { setupPantry } from "../helpers/pantry.ts";

test("creates an empty pantry on first startup", async (t) => {
  const { snapshot } = await setupPantry(t);
  assert.deepEqual(snapshot(), { revision: 0, data: {} });
});

test("writes stock to SQLite and restores it after a server restart", async (t) => {
  const { server, save, snapshot } = await setupPantry(t);
  const response = await save(0, "stock", "150.25");
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/list");
  assert.deepEqual(snapshot(), { revision: 1, data: { pork: { stock: 150.25 } } });

  await server.restart();
  assert.equal(await (await fetch(`${server.url}/revision`)).text(), "1");
  const page = await fetch(server.url);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /name="pork"[^>]*value="150\.25"/);
});

test("restores stock, weekly targets, purchase checks and revision after restart", async (t) => {
  const { server, save, snapshot } = await setupPantry(t);
  assert.deepEqual(snapshot(), { revision: 0, data: {} });
  assert.equal((await save(0, "target", "500")).status, 303, "save target");
  assert.equal((await save(1, "stock", "150")).status, 303, "save stock");
  assert.equal((await save(2, "check")).status, 303, "mark pork as purchased");
  const before = snapshot();
  assert.deepEqual(before, {
    revision: 3,
    data: { pork: { target: 500, stock: 150, done: true } },
  });

  await server.restart();
  assert.deepEqual(snapshot(), before);

  async function read(path: string) {
    const response = await fetch(server.url + path, { redirect: "manual" });
    assert.equal(response.status, 200, `GET ${path}`);
    return response.text();
  }

  assert.equal(await read("/revision"), "3");
  assert.match(await read("/"), /<input\b[^>]*name="pork"[^>]*value="150"/, "restored pork stock");
  assert.match(
    await read("/target"),
    /<input\b[^>]*name="pork"[^>]*value="500"/,
    "restored pork target",
  );
  const pork = (await read("/list")).match(/<button\b[^>]*id="row-pork"[^>]*>.*?<\/button>/s);
  assert.ok(pork, "missing pork button on the shopping list");
  assert.match(pork[0], /aria-pressed="true"/, "pork should still be checked");
  assert.match(pork[0], /<strong>350g<\/strong>/, "restored pork purchase quantity");
});

test("rejects invalid input without modifying stock or revision", async (t) => {
  const { snapshot, save } = await setupPantry(t);
  assert.equal((await save(0, "stock", "100")).status, 303);
  const before = snapshot();
  assert.equal((await save(1, "stock", "99999.01")).status, 400);
  assert.equal((await save(1, "target", "1.5")).status, 400);
  assert.deepEqual(snapshot(), before);
});

test("resets stock and purchase checks but keeps weekly targets", async (t) => {
  const { snapshot, save } = await setupPantry(t);
  await save(0, "target", "500");
  await save(1, "stock", "100");
  await save(2, "check");
  assert.deepEqual(snapshot(), {
    revision: 3,
    data: { pork: { target: 500, stock: 100, done: true } },
  });
  assert.equal((await save(3, "reset")).status, 303);
  assert.deepEqual(snapshot(), { revision: 4, data: { pork: { target: 500 } } });
});

test("fails safely on invalid stored data without overwriting it", async (t) => {
  const { server, snapshot, save } = await setupPantry(t);
  const db = new DatabaseSync(server.dbPath);
  try {
    db.prepare("UPDATE pantry SET data = ? WHERE id = 1").run('{"pork":{"stock":-1}}');
  } finally {
    db.close();
  }
  const before = snapshot();
  const response = await fetch(server.url);
  assert.equal(response.status, 500);
  assert.doesNotMatch(await response.text(), /TypeError|Invalid stored|server\.ts/);
  assert.equal((await save(0, "reset")).status, 500);
  assert.deepEqual(snapshot(), before);
});
