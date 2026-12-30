import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "vitest";
import { sqliteStore } from "../../src/sqlite.ts";

test("rejects a second SQLite write against the same snapshot", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.onTestFinished(() => db.close());
  const store = sqliteStore(db);
  const { revision } = await store.load();
  const list = { pork: { stock: 150 } };
  assert.equal(await store.save(list, revision), true);
  assert.equal(await store.save({}, revision), false);
  assert.deepEqual(await store.load(), { list, revision: revision + 1 });
});
