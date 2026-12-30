import assert from "node:assert/strict";
import { handle, type PantryStore } from "tari";
import { test } from "vitest";

const origin = "https://tari.example";

function reset() {
  return new Request(`${origin}/save`, {
    method: "POST",
    headers: { Origin: origin },
    body: new URLSearchParams({ action: "reset", rev: "7" }),
  });
}

test("passes the loaded revision to the store and reports a lost update", async () => {
  let attempted = false;
  const store: PantryStore = {
    async load() {
      return { list: { pork: { target: 500, stock: 150 } }, revision: 7 };
    },
    async save(list, revision) {
      assert.deepEqual(list, { pork: { target: 500 } });
      assert.equal(revision, 7);
      attempted = true;
      return false;
    },
  };
  const response = await handle(reset(), store);
  assert.ok(attempted);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/?msg=conflict");
});

test("keeps store errors private and serves static files without loading the pantry", async () => {
  const store: PantryStore = {
    async load() {
      throw new Error("Internal storage details");
    },
    async save() {
      throw new Error("Unexpected write");
    },
  };
  const failure = await handle(reset(), store);
  assert.equal(failure.status, 500);
  assert.doesNotMatch(await failure.text(), /Internal storage details/);

  const asset = await handle(new Request(`${origin}/style.css`), store, async (path) => {
    assert.equal(path, "/style.css");
    return new Response("body {}", { headers: { "Content-Type": "text/css" } });
  });
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get("content-type"), "text/css");
  assert.equal(asset.headers.get("x-content-type-options"), "nosniff");
  assert.equal(await asset.text(), "body {}");
});
