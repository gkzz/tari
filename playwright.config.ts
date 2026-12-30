import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./test/e2e",
  forbidOnly: !!process.env.CI,
  use: {
    browserName: "chromium",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
