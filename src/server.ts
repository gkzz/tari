import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { change, parseList } from "./food.ts";
import { render } from "./view.ts";

let port = Number(process.env.PORT || 8787);
const folder = new URL("../data/", import.meta.url);
mkdirSync(folder, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(fileURLToPath(new URL("tari.sqlite", folder)));
db.exec(readFileSync(new URL("./init.sql", import.meta.url), "utf8"));
const current = db.prepare("SELECT revision, data FROM pantry WHERE id=1");
const update = db.prepare(
  "UPDATE pantry SET data=?, revision=revision+1 WHERE id=1 AND revision=?",
);

function readPantry() {
  const row = current.get();
  if (!row || typeof row.data !== "string" || typeof row.revision !== "number") {
    throw new Error("Cannot read the pantry record.");
  }
  return { data: row.data, revision: row.revision };
}

const assets = new Map<string, [string, Buffer]>();
for (const [name, type] of Object.entries({
  "style.css": "text/css",
  "basket.svg": "image/svg+xml",
  "sync.js": "text/javascript",
}))
  assets.set(`/${name}`, [type, readFileSync(new URL(`../public/${name}`, import.meta.url))]);

const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  );
  function send(code: number, body: string | Buffer, type = "text/plain") {
    res.writeHead(code, { "Content-Type": `${type}; charset=utf-8` });
    res.end(body);
  }
  function go(path: string) {
    res.writeHead(303, { Location: path });
    res.end();
  }
  try {
    const host = req.headers.host;
    if (!host || ![`localhost:${port}`, `127.0.0.1:${port}`].includes(host))
      return send(403, "アクセスが拒否されました。");
    const origin = `http://${host}`;
    if (!req.url) return send(400, "URLが正しくありません。");
    const url = new URL(req.url, origin);
    const path = url.pathname;
    if (req.method === "GET") {
      const asset = assets.get(path);
      if (asset) {
        const [type, bytes] = asset;
        return send(200, bytes, type);
      }
      if (!["/", "/list", "/target", "/revision"].includes(path))
        return send(404, "ページが見つかりません。");
      const { data, revision } = readPantry();
      if (path === "/revision") return send(200, String(revision));
      return send(
        200,
        render(path, parseList(data), revision, url.searchParams.get("msg")),
        "text/html",
      );
    }
    if (path !== "/save" || req.method !== "POST") return send(405, "この操作はできません。");
    if (req.headers.origin !== origin) return send(403, "アクセスが拒否されました。");
    if (req.headers["content-type"]?.split(";")[0] !== "application/x-www-form-urlencoded")
      return send(415, "送信形式が正しくありません。");
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 8192) return send(413, "送信するデータが大きすぎます。");
    }
    const form = new URLSearchParams(body);
    const { data, revision } = readPantry();
    if (form.get("rev") !== String(revision)) return go("/?msg=conflict");
    const next = change(parseList(data), form);
    if (!next) return send(400, "数量を確認してから再入力してください。");
    if (!update.run(JSON.stringify(next), revision).changes) return go("/?msg=conflict");
    switch (form.get("action")) {
      case "target":
        return go("/target?msg=saved");
      case "reset":
        return go("/?msg=reset");
      case "check":
        return go(`/list#row-${encodeURIComponent(form.get("id") ?? "")}`);
      default:
        return go("/list");
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    send(500, "保存先の空き容量やアクセス権を確認してください。");
  }
});
server.on("error", (e) => {
  console.error(
    "code" in e && e.code === "EADDRINUSE" ? "Port in use. Try PORT=8888 mise run dev." : e.message,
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
