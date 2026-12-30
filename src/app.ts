import { change } from "./food.ts";
import type { PantryStore } from "./store.ts";
import { render } from "./view.ts";

export { type List, parseList } from "./food.ts";
export type { PantryStore } from "./store.ts";

const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy":
    "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};

export function send(status: number, body: string, type = "text/plain") {
  return new Response(body, {
    status,
    headers: { ...headers, "Content-Type": `${type}; charset=utf-8` },
  });
}

function go(location: string) {
  return new Response(null, { status: 303, headers: { ...headers, Location: location } });
}

export async function handle(
  request: Request,
  store: PantryStore,
  asset?: (path: string) => Promise<Response>,
): Promise<Response> {
  try {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === "GET") {
      if (asset && ["/style.css", "/basket.svg", "/sync.js"].includes(path)) {
        const file = await asset(path);
        const response = new Response(file.body, file);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
        return response;
      }
      if (!["/", "/list", "/target", "/revision"].includes(path))
        return send(404, "ページが見つかりません。");
      const { list, revision } = await store.load();
      if (path === "/revision") return send(200, String(revision));
      return send(200, render(path, list, revision, url.searchParams.get("msg")), "text/html");
    }
    if (path !== "/save" || request.method !== "POST") return send(405, "この操作はできません。");
    if (request.headers.get("origin") !== url.origin)
      return send(403, "アクセスが拒否されました。");
    if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded")
      return send(415, "送信形式が正しくありません。");

    let body = "";
    const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
    if (request.body) {
      for await (const chunk of request.body) {
        body += decoder.decode(chunk, { stream: true });
        if (body.length > 8192) return send(413, "送信するデータが大きすぎます。");
      }
    }
    body += decoder.decode();
    if (body.length > 8192) return send(413, "送信するデータが大きすぎます。");
    const form = new URLSearchParams(body);
    const { list, revision } = await store.load();
    if (form.get("rev") !== String(revision)) return go("/?msg=conflict");
    const next = change(list, form);
    if (!next) return send(400, "数量を確認してから再入力してください。");
    if (!(await store.save(next, revision))) return go("/?msg=conflict");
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
  } catch {
    return send(500, "保存先の空き容量やアクセス権を確認してください。");
  }
}
