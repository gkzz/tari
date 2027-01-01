import { expect, test } from "./fixtures.ts";

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });

  test("creates a category, cancels editing, and assigns it to a food", async ({ page }) => {
    const category = "季節の食材";
    await page.goto("/target");
    await page.getByRole("link", { name: "カテゴリの管理" }).click();
    await expect(page).toHaveURL(/\/categories$/);
    await page.getByLabel("カテゴリ名").fill(category);
    await page.getByRole("button", { name: "追加する" }).click();
    await expect(page.getByRole("link", { name: `${category}を編集` })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      375,
    );

    await page.getByRole("link", { name: `${category}を編集` }).click();
    await expect(page.getByLabel("カテゴリ名")).toHaveValue(category);
    await page.getByRole("link", { name: "キャンセル" }).click();
    await expect(page).toHaveURL(/\/categories$/);
    await expect(page.getByRole("link", { name: `${category}を編集` })).toBeVisible();

    await page.getByRole("link", { name: "食材の管理" }).click();
    await expect(page).toHaveURL(/\/foods$/);
    await page.getByRole("link", { name: "豚ロースを編集" }).click();
    const group = page.getByLabel("カテゴリ");
    await group.selectOption({ label: category });
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(page.getByRole("heading", { name: category })).toBeVisible();
    await expect(page.getByRole("link", { name: "豚ロースを編集" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      375,
    );
  });
});

test("asks before leaving targets with unsaved changes for category management", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/target");
  const target = page.locator('input[name="pork"]');
  await target.fill("500");
  const decisions: string[] = [];
  page.on("dialog", async (dialog) => {
    decisions.push(dialog.message());
    if (decisions.length === 1) await dialog.dismiss();
    else await dialog.accept();
  });

  const manage = page.getByRole("link", { name: "カテゴリの管理" });
  await manage.click();
  await expect(target).toHaveValue("500");
  await manage.click();
  await expect(page).toHaveURL(/\/categories$/);
  expect(decisions).toHaveLength(2);
  expect(decisions.every((message) => message.includes("未保存"))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
