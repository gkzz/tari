import assert from "node:assert/strict";
import { test } from "vitest";
import { setupPantry } from "../helpers/pantry.ts";

test("rejects a stale revision without overwriting a newer save", async (t) => {
  const { save, snapshot } = await setupPantry(t);
  await save(0, "stock", "150");
  const stale = await save(0, "stock", "300");
  assert.equal(stale.status, 303);
  assert.equal(stale.headers.get("location"), "/?msg=conflict");
  assert.deepEqual(snapshot(), { revision: 1, data: { pork: { stock: 150 } } });
});

test("commits exactly one concurrent write to the same revision", async (t) => {
  const { save, snapshot } = await setupPantry(t);
  const responses = await Promise.all([save(0, "stock", "100"), save(0, "stock", "200")]);
  for (const response of responses) assert.equal(response.status, 303);
  const paths = responses.map((response) => response.headers.get("location"));
  assert.deepEqual([...paths].sort(), ["/?msg=conflict", "/list"]);
  const stock = paths[0] === "/list" ? 100 : 200;
  assert.deepEqual(snapshot(), { revision: 1, data: { pork: { stock } } });
});
