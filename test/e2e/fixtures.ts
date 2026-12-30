import { fork } from "node:child_process";
import { once } from "node:events";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base } from "@playwright/test";

export { expect } from "@playwright/test";

export const test = base.extend({
  baseURL: async ({}, use) => {
    // The server resolves data/ relative to its source, so copy only runtime files.
    const dir = await mkdtemp(join(tmpdir(), "tari-e2e-"));
    try {
      for (const name of ["src", "public", "package.json"]) {
        await cp(name, join(dir, name), { recursive: true });
      }
      const server = fork("src/server.ts", [], {
        cwd: dir,
        env: { ...process.env, PORT: "0" },
      });
      const exited = once(server, "exit");
      try {
        const [port] = await Promise.race([
          once(server, "message"),
          exited.then(() => { throw new Error("Server exited before listening"); }),
        ]);
        if (typeof port !== "number") throw new Error("Invalid server port");
        await use(`http://127.0.0.1:${port}`);
      } finally {
        server.kill();
        await exited;
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
});
