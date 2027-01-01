import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "vitest";
import { addFood, change } from "../../src/food.ts";
import { sqliteStore } from "../../src/sqlite.ts";

// Keep the pre-#15 schema independent of the current database initialization.
// https://github.com/gkzz/tari/blob/3ce40ef296fe4db33f08fa607e353557b37d13c0/src/init.sql#L1-L5
const legacySchema = `
  CREATE TABLE IF NOT EXISTS pantry (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    revision INTEGER NOT NULL,
    data TEXT NOT NULL CHECK (json_valid(data))
  );
`;
// Synthetic test data in the pre-#15 format.
const legacyData =
  '{"pork":{"stock":150.25,"target":500,"done":true},"egg":{"target":0},"extra0":{"stock":1,"done":true}}';

test("upgrades a pre-catalog pantry and restores its backup without losing the newer copy", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "tari-rollback-"));
  t.onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const data = join(root, "data");
  const backup = join(root, "before");
  const newer = join(root, "after");
  const path = join(data, "tari.sqlite");
  mkdirSync(data);
  const legacy = new DatabaseSync(path);
  try {
    legacy.exec(legacySchema);
    legacy.prepare("INSERT INTO pantry VALUES (1, 7, ?)").run(legacyData);
  } finally {
    legacy.close();
  }
  cpSync(data, backup, { recursive: true });

  const db = new DatabaseSync(path);
  try {
    const store = sqliteStore(db);
    const { list, revision } = await store.load();
    assert.deepEqual({ list, revision }, { list: JSON.parse(legacyData), revision: 7 });
    const added = addFood(
      list,
      new URLSearchParams({ name: "長芋", group: "vegetables", unit: "g", base: "300", pack: "1" }),
    );
    assert.ok(typeof added !== "string");
    assert.ok(await store.save(added, revision));

    const saved = await store.load();
    assert.equal(saved.revision, revision + 1);
    assert.deepEqual(saved.list, added);

    const removed = change(saved.list, new URLSearchParams({ action: "delete", id: "chicken" }));
    assert.ok(removed);
    assert.ok(await store.save(removed, saved.revision));
  } finally {
    db.close();
  }

  renameSync(data, newer);
  cpSync(backup, data, { recursive: true });
  const restored = new DatabaseSync(path, { readOnly: true });
  try {
    // Check the original row without letting the new adapter initialize or rewrite it.
    const row = restored.prepare("SELECT revision, data FROM pantry WHERE id=1").get();
    assert.equal(row?.revision, 7);
    assert.equal(row?.data, legacyData);
  } finally {
    restored.close();
  }
  const retained = new DatabaseSync(join(newer, "tari.sqlite"));
  try {
    const { list, revision } = await sqliteStore(retained).load();
    assert.equal(revision, 9);
    assert.deepEqual(list.chicken, { deleted: true });
    const custom = Object.keys(list).find((id) => list[id]?.definition?.name === "長芋");
    assert.ok(custom);
    assert.deepEqual(list, {
      ...JSON.parse(legacyData),
      chicken: { deleted: true },
      [custom]: {
        definition: {
          name: "長芋",
          group: "vegetables",
          unit: "g",
          base: 300,
          pack: 1,
          rule: "normal",
        },
      },
    });
  } finally {
    retained.close();
  }
});
