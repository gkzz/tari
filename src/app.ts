import { headers, internalError, type Operation, send } from "./errors.ts";
import { addFood, catalog, change, editFood } from "./food.ts";
import type { PantryStore } from "./store.ts";
import { render } from "./view.ts";

export { type List, parseList } from "./food.ts";
export type { Household, Member } from "./household.ts";
export type { HouseholdStore, PantryStore } from "./store.ts";

export { send };

function go(location: string) {
  return new Response(null, { status: 303, headers: { ...headers, Location: location } });
}

export async function handle(
  request: Request,
  store: PantryStore,
  asset?: (path: string) => Promise<Response>,
): Promise<Response> {
  let operation: Operation = "request.parse";
  // Record only routes matched below, never a raw URL or an unknown path.
  let route: string | undefined;
  try {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === "GET") {
      if (asset && ["/style.css", "/basket.svg", "/sync.js", "/target.js"].includes(path)) {
        route = path;
        operation = "asset.load";
        const file = await asset(path);
        if (file.status >= 500) return internalError(operation, request.method, route);
        const response = new Response(file.body, file);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
        return response;
      }
      if (!["/", "/list", "/target", "/foods", "/revision"].includes(path))
        return send(404, "ページが見つかりません。");
      route = path;
      operation = "pantry.load";
      const { list, revision } = await store.load();
      if (path === "/revision") return send(200, String(revision));
      const edit = url.searchParams.get("edit");
      if (path === "/foods" && edit !== null && !catalog(list).some((f) => f.id === edit))
        return go("/foods?msg=missing");
      operation = "page.render";
      return send(
        200,
        render(
          path,
          list,
          revision,
          url.searchParams.get("msg"),
          "",
          edit !== null ? new URLSearchParams({ action: "edit", id: edit }) : undefined,
        ),
        "text/html",
      );
    }
    if (path !== "/save" || request.method !== "POST") return send(405, "この操作はできません。");
    route = "/save";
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
    operation = "pantry.load";
    const { list, revision } = await store.load();
    if (form.get("rev") !== String(revision)) return go("/?msg=conflict");
    operation = "form.apply";
    const action = form.get("action");
    const next =
      action === "add"
        ? addFood(list, form)
        : action === "edit"
          ? editFood(list, form)
          : change(list, form);
    if (typeof next === "string")
      return send(400, render("/foods", list, revision, null, next, form), "text/html");
    if (!next && action === "delete") return send(400, "削除する食材が見つかりません。");
    if (!next) return send(400, "数量を確認してから再入力してください。");
    if (action === "edit" && next === list) return go("/foods");
    operation = "pantry.save";
    if (!(await store.save(next, revision))) return go("/?msg=conflict");
    switch (action) {
      case "edit":
        return go("/foods?msg=edited");
      case "add":
        return go("/foods?msg=added");
      case "delete":
        return go("/foods?msg=deleted");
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
    return internalError(operation, request.method, route);
  }
}
