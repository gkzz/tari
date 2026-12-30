import { fork } from "node:child_process";
import { once } from "node:events";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

async function launch(dir: string) {
  const child = fork("src/server.ts", [], {
    cwd: dir,
    env: { ...process.env, PORT: "0" },
  });
  const exited = once(child, "exit");
  async function stop(signal: NodeJS.Signals = "SIGTERM") {
    child.kill(signal);
    await exited;
  }

  const timeout = AbortSignal.timeout(10_000);
  try {
    const [port] = await Promise.race([
      once(child, "message", { signal: timeout }),
      exited.then(() => {
        throw new Error("Server exited before listening");
      }),
    ]);
    if (typeof port !== "number") throw new Error("Invalid server port");
    return { url: `http://127.0.0.1:${port}`, stop };
  } catch (error) {
    if (timeout.aborted) {
      await stop("SIGKILL");
      throw new Error("Test server did not start within 10 seconds", { cause: error });
    }
    await stop();
    throw error;
  }
}

export async function startServer() {
  // Keep the same isolated database across restarts, never copy the live data directory.
  const dir = await mkdtemp(join(tmpdir(), "tari-test-"));
  const cleanup = () => rm(dir, { recursive: true, force: true });
  try {
    for (const name of ["src", "public", "package.json"]) {
      await cp(name, join(dir, name), { recursive: true });
    }
    let server = await launch(dir);
    return {
      get url() {
        return server.url;
      },
      dbPath: join(dir, "data", "tari.sqlite"),
      async restart() {
        await server.stop();
        server = await launch(dir);
      },
      async close() {
        try {
          await server.stop();
        } finally {
          await cleanup();
        }
      },
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
