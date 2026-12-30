import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import type { TestContext } from "vitest";
import { foods } from "../../src/food.ts";
import { startServer } from "./server.ts";

export async function setupPantry(t: TestContext) {
  const server = await startServer();
  t.onTestFinished(() => server.close());

  function snapshot() {
    const db = new DatabaseSync(server.dbPath, { readOnly: true });
    try {
      const row = db.prepare("SELECT revision, data FROM pantry WHERE id = 1").get();
      assert.ok(row && typeof row.data === "string");
      const data: unknown = JSON.parse(row.data);
      return { revision: row.revision, data };
    } finally {
      db.close();
    }
  }

  function save(rev: number, action: "stock" | "target" | "check" | "reset", pork?: string) {
    const body = new URLSearchParams({ action, rev: String(rev) });
    if (action === "check") body.set("id", "pork");
    if (action === "stock" || action === "target") {
      for (const { id, group, base } of foods) {
        if (group !== "pantry") body.set(id, action === "target" ? String(base) : "0");
      }
      if (pork !== undefined) body.set("pork", pork);
    }
    return fetch(`${server.url}/save`, {
      method: "POST",
      headers: { Origin: server.url },
      body,
      redirect: "manual",
    });
  }

  return { server, snapshot, save };
}
