import assert from "node:assert/strict";
import { handle, type PantryStore } from "tari";
import { afterEach, test, vi } from "vitest";

const origin = "https://tari.example";

afterEach(() => {
  vi.restoreAllMocks();
});

function reset() {
  return new Request(`${origin}/save`, {
    method: "POST",
    headers: { Origin: origin },
    body: new URLSearchParams({ action: "reset", rev: "7" }),
  });
}

test("passes the loaded revision to the store and reports a lost update", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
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
  assert.equal(log.mock.calls.length, 0);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/?msg=conflict");
});

test("serves static files without loading the pantry", async () => {
  const store: PantryStore = {
    async load() {
      throw new Error("Internal storage details");
    },
    async save() {
      throw new Error("Unexpected write");
    },
  };
  const asset = await handle(new Request(`${origin}/style.css`), store, async (path) => {
    assert.equal(path, "/style.css");
    return new Response("body {}", { headers: { "Content-Type": "text/css" } });
  });
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get("content-type"), "text/css");
  assert.equal(asset.headers.get("x-content-type-options"), "nosniff");
  assert.equal(await asset.text(), "body {}");
});

const secret = "synthetic-secret";
const details = `SELECT data FROM pantry WHERE token='${secret}' at /private/example.sqlite`;

for (const [operation, method, route, category] of [
  ["pantry.load", "GET", "/", "storage_error"],
  ["pantry.save", "POST", "/save", "storage_error"],
  ["asset.load", "GET", "/style.css", "asset_error"],
] as const) {
  test(`logs ${operation} failures once without exposing sensitive data`, async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const store: PantryStore = {
      async load() {
        if (operation === "pantry.load") throw new Error(details);
        return { list: {}, revision: 7 };
      },
      async save() {
        throw new Error(details);
      },
    };
    const request = new Request(`${origin}${route}?token=${secret}`, {
      method,
      headers: { Origin: origin, Cookie: `session=${secret}`, Authorization: `Bearer ${secret}` },
      body:
        method === "POST"
          ? new URLSearchParams({ action: "reset", rev: "7", token: secret })
          : undefined,
    });
    const response = await handle(request, store, async () => {
      throw new Error(details);
    });
    assert.equal(response.status, 500);
    assert.equal(
      await response.text(),
      "処理中にエラーが発生しました。時間をおいて再度お試しください。",
    );
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(
      response.headers.get("content-security-policy"),
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );
    assert.deepEqual(log.mock.calls, [[{ level: "error", operation, method, route, category }]]);
  });
}

test("expected HTTP errors and stale forms do not log server errors", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const store: PantryStore = {
    async load() {
      return { list: {}, revision: 8 };
    },
    async save() {
      throw new Error("Unexpected write");
    },
  };
  const post = (body: string | URLSearchParams, from = origin) =>
    new Request(`${origin}/save`, { method: "POST", headers: { Origin: from }, body });
  const form = new URLSearchParams({ action: "stock", rev: "8", pork: "-1" });
  for (const [request, status] of [
    [post(form), 400],
    [post(form, "https://other.example"), 403],
    [new Request(`${origin}/missing`), 404],
    [new Request(origin, { method: "POST" }), 405],
    [post(new URLSearchParams({ padding: "a".repeat(8193) })), 413],
    [post("text"), 415],
  ] as const) {
    assert.equal((await handle(request, store)).status, status);
  }
  const stale = await handle(reset(), store);
  assert.equal(stale.status, 303);
  assert.equal(stale.headers.get("location"), "/?msg=conflict");
  assert.equal(log.mock.calls.length, 0);
});
