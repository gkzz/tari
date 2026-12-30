import { test as base } from "@playwright/test";
import { startServer } from "../helpers/server.ts";

export { expect } from "@playwright/test";

export const test = base.extend({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires destructuring even with no fixture dependencies.
  baseURL: async ({}, use) => {
    const server = await startServer();
    try {
      await use(server.url);
    } finally {
      await server.close();
    }
  },
});
