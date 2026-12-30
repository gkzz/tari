import { readFileSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { parseList } from "./food.ts";
import type { PantryStore } from "./store.ts";

export function sqliteStore(db: DatabaseSync): PantryStore {
  db.exec(readFileSync(new URL("./init.sql", import.meta.url), "utf8"));
  const current = db.prepare("SELECT revision, data FROM pantry WHERE id=1");
  const update = db.prepare(
    "UPDATE pantry SET data=?, revision=revision+1 WHERE id=1 AND revision=?",
  );

  return {
    async load() {
      const row = current.get();
      if (!row || typeof row.data !== "string" || typeof row.revision !== "number") {
        throw new Error("Cannot read the pantry record.");
      }
      return { list: parseList(row.data), revision: row.revision };
    },
    async save(list, expectedRevision) {
      return update.run(JSON.stringify(list), expectedRevision).changes === 1;
    },
  };
}
