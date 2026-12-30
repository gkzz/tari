import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./test/e2e",
  projects: [
    { name: "e2e", outputDir: "test-results/e2e", testIgnore: /visual\.spec\.ts$/ },
    { name: "visual", testMatch: /visual\.spec\.ts$/, outputDir: "test-results/visual" },
  ],
  updateSnapshots: "none",
  snapshotPathTemplate: "{testDir}/snapshots/{arg}{ext}",
  forbidOnly: !!process.env.CI,
  use: {
    browserName: "chromium",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
