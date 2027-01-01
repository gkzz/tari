import { mkdirSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { handle, send } from "./app.ts";
import { internalError } from "./errors.ts";
import { sqliteStore } from "./sqlite.ts";

function start() {
  let port = Number(process.env.PORT || 8787);
  const folder = new URL("../data/", import.meta.url);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(fileURLToPath(new URL("tari.sqlite", folder)));
  const store = sqliteStore(db);

  const assets = new Map<string, [string, Buffer]>();
  for (const [name, type] of Object.entries({
    "style.css": "text/css",
    "basket.svg": "image/svg+xml",
    "sync.js": "text/javascript",
    "target.js": "text/javascript",
  }))
    assets.set(`/${name}`, [type, readFileSync(new URL(`../public/${name}`, import.meta.url))]);

  async function respond(req: IncomingMessage) {
    const host = req.headers.host;
    if (!host || ![`localhost:${port}`, `127.0.0.1:${port}`].includes(host))
      return send(403, "アクセスが拒否されました。");
    if (!req.url?.startsWith("/")) return send(400, "URLが正しくありません。");
    if (req.method !== "GET" && req.method !== "POST") return send(405, "この操作はできません。");
    const request = new Request(`http://${host}${req.url}`, {
      method: req.method,
      headers: {
        origin: req.headers.origin ?? "",
        "content-type": req.headers["content-type"] ?? "",
      },
      body: req.method === "POST" ? req : undefined,
      duplex: "half",
    });
    return handle(request, store, async (path) => {
      const asset = assets.get(path);
      if (!asset) return send(404, "ページが見つかりません。");
      return new Response(asset[1], { headers: { "Content-Type": `${asset[0]}; charset=utf-8` } });
    });
  }

  const server = createServer(async (req, res) => {
    let operation: "request.parse" | "response.send" = "request.parse";
    try {
      const response = await respond(req);
      operation = "response.send";
      const body = Buffer.from(await response.arrayBuffer());
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(body);
    } catch {
      const failure = internalError(operation, req.method);
      if (res.headersSent) return res.destroy();
      res.writeHead(failure.status, Object.fromEntries(failure.headers));
      res.end(await failure.text());
    }
  });
  server.on("error", (e) => {
    console.error(
      "code" in e && e.code === "EADDRINUSE"
        ? "Port in use. Try PORT=8888 mise run dev."
        : "Server error.",
    );
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () => {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing TCP address");
    port = address.port;
    process.send?.(port);
    console.log(`tari  http://localhost:${port}  (Press Ctrl+C to stop)`);
  });
}

try {
  start();
} catch {
  console.error({ level: "error", operation: "server.start", category: "startup_error" });
  process.exitCode = 1;
}
