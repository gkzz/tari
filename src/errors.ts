export const headers = {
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

const categories = {
  "request.parse": "request_error",
  "pantry.load": "storage_error",
  "pantry.save": "storage_error",
  "page.render": "render_error",
  "form.apply": "application_error",
  "asset.load": "asset_error",
  "response.send": "response_error",
};

export type Operation = keyof typeof categories;

export function internalError(operation: Operation, method?: string, route?: string) {
  console.error({
    level: "error",
    operation,
    method: method === "GET" || method === "POST" ? method : "unknown",
    route: route ?? "unknown",
    category: categories[operation],
  });
  return send(500, "処理中にエラーが発生しました。時間をおいて再度お試しください。");
}
