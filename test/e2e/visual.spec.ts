import { expect, test } from "./fixtures.ts";

for (const width of [375, 1280]) {
  test.describe(`stock page at ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("viewport with sticky save button", async ({ page }) => {
      await page.goto("/");
      await expect(page).toHaveScreenshot(`stock-viewport-${width}.png`);
    });

    test("full page with all inputs visible", async ({ page }) => {
      await page.goto("/");
      // Set the property directly because the page blocks inline stylesheets.
      const save = page.locator(".save");
      await save.evaluate((button) => {
        button.style.position = "static";
      });
      await expect(save).toHaveCSS("position", "static");
      await expect(page).toHaveScreenshot(`stock-${width}.png`, { fullPage: true });
    });
  });
}
