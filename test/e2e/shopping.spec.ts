import { test, expect } from "./fixtures.ts";

test("saves stock and purchase checks across reloads", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[name="pork"]').fill("150");
  await page.getByRole("button", { name: "保存して買い物リストを見る" }).click();

  await expect(page).toHaveURL(/\/list$/);
  const pork = page.locator("#row-pork");
  await expect(pork).toContainText("250g");
  await pork.click();
  await expect(page.locator("#row-pork")).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await expect(page.locator("#row-pork")).toHaveAttribute("aria-pressed", "true");
});

test("saves weekly targets and preserves them when starting a new week", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[name="pork"]').fill("150");
  await page.getByRole("button", { name: "保存して買い物リストを見る" }).click();
  await page.getByRole("link", { name: "基準量" }).click();
  await page.locator('input[name="pork"]').fill("500");
  await page.getByRole("button", { name: "基準量を保存" }).click();

  await expect(page.getByRole("alert")).toHaveText("基準量を保存しました。");
  await page.locator("summary").click();
  await page.locator("details").getByRole("button").click();

  await expect(page).toHaveURL(/\/\?msg=reset$/);
  await expect(page.locator('input[name="pork"]')).toHaveValue("0");
  await page.getByRole("link", { name: "基準量" }).click();
  await expect(page.locator('input[name="pork"]')).toHaveValue("500");
});

test.describe("mobile", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } });

  test("supports touch navigation and saving stock", async ({ page }) => {
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.locator('input[name="pork"]').fill("150");
    await page.getByRole("button", { name: "保存して買い物リストを見る" }).tap();

    await expect(page.locator("#row-pork")).toContainText("250g");
    await page.locator("#row-pork").tap();
    await expect(page.locator("#row-pork")).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("saves stock and navigates with native form submissions", async ({ page }) => {
    await page.goto("/");
    await page.locator('input[name="pork"]').fill("150");
    await page.getByRole("button", { name: "保存して買い物リストを見る" }).click();

    await expect(page).toHaveURL(/\/list$/);
    await expect(page.locator("#row-pork")).toContainText("250g");
    await page.locator("#row-pork").click();
    await expect(page.locator("#row-pork")).toHaveAttribute("aria-pressed", "true");
  });
});
