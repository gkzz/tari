import assert from "node:assert/strict";
import { get } from "node:http";
import { test } from "vitest";
import { startServer } from "../helpers/server.ts";

test("serves the three HTML pages and the current revision", async t => {
  const server = await startServer();
  t.onTestFinished(() => server.close());
  for (const path of ["/", "/list", "/target"]) {
    const response = await fetch(server.url + path);
    assert.equal(response.status, 200, path);
    assert.match(await response.text(), /<!doctype html>/i, path);
  }
  const revision = await fetch(server.url + "/revision");
  assert.equal(revision.status, 200);
  assert.equal(await revision.text(), "0");
});

test("distinguishes unknown routes from unsupported methods", async t => {
  const server = await startServer();
  t.onTestFinished(() => server.close());
  assert.equal((await fetch(server.url + "/missing")).status, 404);
  assert.equal((await fetch(server.url, { method: "POST" })).status, 405);
});

test("rejects an unexpected Host header", async t => {
  const server = await startServer();
  t.onTestFinished(() => server.close());
  // Use node:http to override Host without changing the loopback destination.
  const status = await new Promise<number | undefined>((resolve, reject) => {
    get(server.url, { headers: { Host: "invalid.example" } }, response => {
      response.resume();
      resolve(response.statusCode);
    }).on("error", reject);
  });
  assert.equal(status, 403);
});

test("rejects cross-origin, unsupported and oversized submissions", async t => {
  const server = await startServer();
  t.onTestFinished(() => server.close());
  const save = (body: string | URLSearchParams, origin = server.url) =>
    fetch(server.url + "/save", { method: "POST", headers: { Origin: origin }, body, redirect: "manual" });

  const form = new URLSearchParams({ rev: "0", action: "reset" });
  assert.equal((await save(form, "http://invalid.example")).status, 403);
  assert.equal((await save(form.toString())).status, 415);
  assert.equal((await save(new URLSearchParams({ x: "a".repeat(8191) }))).status, 413);
  assert.equal(await (await fetch(server.url + "/revision")).text(), "0");
});
