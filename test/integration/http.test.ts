import assert from "node:assert/strict";
import { get } from "node:http";
import { test } from "vitest";
import { setupPantry } from "../helpers/pantry.ts";
import { startServer } from "../helpers/server.ts";

test("serves the three HTML pages and the current revision", async (t) => {
  const server = await startServer();
  t.onTestFinished(() => server.close());
  for (const path of ["/", "/list", "/target"]) {
    const response = await fetch(server.url + path);
    assert.equal(response.status, 200, path);
    assert.match(await response.text(), /<!doctype html>/i, path);
  }
  const revision = await fetch(`${server.url}/revision`);
  assert.equal(revision.status, 200);
  assert.equal(await revision.text(), "0");
});

test("distinguishes unknown routes from unsupported methods", async (t) => {
  const server = await startServer();
  t.onTestFinished(() => server.close());
  assert.equal((await fetch(`${server.url}/missing`)).status, 404);
  assert.equal((await fetch(server.url, { method: "POST" })).status, 405);
});

test("rejects an unexpected Host header", async (t) => {
  const server = await startServer();
  t.onTestFinished(() => server.close());
  // Use node:http to override Host without changing the loopback destination.
  const status = await new Promise<number | undefined>((resolve, reject) => {
    get(server.url, { headers: { Host: "invalid.example" } }, (response) => {
      response.resume();
      resolve(response.statusCode);
    }).on("error", reject);
  });
  assert.equal(status, 403);
});

for (const { header, value, status } of [
  { header: "Origin", value: "http://invalid.example", status: 403 },
  { header: "Content-Type", value: "text/plain", status: 415 },
]) {
  test(`rejects an invalid ${header} without changing the pantry`, async (t) => {
    const { server, save, snapshot } = await setupPantry(t);
    assert.equal((await save(0, "stock", "150")).status, 303);
    const before = snapshot();
    assert.deepEqual(before, { revision: 1, data: { pork: { stock: 150 } } });

    const response = await fetch(`${server.url}/save`, {
      method: "POST",
      headers: { Origin: server.url, [header]: value },
      body: new URLSearchParams({ action: "reset", rev: String(before.revision) }),
      redirect: "manual",
    });
    assert.equal(response.status, status);
    assert.deepEqual(snapshot(), before);
  });
}

for (const { size, status } of [
  { size: 8191, status: 303 },
  { size: 8192, status: 303 },
  { size: 8193, status: 413 },
]) {
  test(`returns ${status} for a reset form of ${size} ASCII characters`, async (t) => {
    const { server, save, snapshot } = await setupPantry(t);
    assert.equal((await save(0, "stock", "150")).status, 303);
    const before = snapshot();
    assert.deepEqual(before, { revision: 1, data: { pork: { stock: 150 } } });

    const body = new URLSearchParams({
      action: "reset",
      rev: String(before.revision),
      padding: "",
    });
    body.set("padding", "a".repeat(size - body.toString().length));
    assert.equal(body.toString().length, size);
    assert.equal(Buffer.byteLength(body.toString()), size);

    const response = await fetch(`${server.url}/save`, {
      method: "POST",
      headers: { Origin: server.url },
      body,
      redirect: "manual",
    });
    assert.equal(response.status, status);
    if (status === 303) {
      assert.equal(response.headers.get("location"), "/?msg=reset");
      assert.deepEqual(snapshot(), { revision: 2, data: {} });
    } else {
      assert.deepEqual(snapshot(), before);
    }
  });
}
