import { expect, test } from "./fixtures.ts";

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

test("counts selected pantry items on every screen", async ({ page }) => {
  await page.goto("/");
  const initial = Number(await page.locator("header div > b").last().innerText());
  await page.locator('input[name="extra0"]').check();
  await page.getByRole("button", { name: "保存して買い物リストを見る" }).click();

  for (const path of ["/", "/list", "/target"]) {
    await page.goto(path);
    await expect(page.locator("header")).toContainText(`未購入 ${initial + 1} 品`);
  }
});

test("accepts browser-valid decimal and exponent stock values in one save", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[name="pork"]').fill(".5");
  await page.locator('input[name="cabbage"]').fill("1.000");
  await page.locator('input[name="chicken"]').fill("1e2");
  await page.getByRole("button", { name: "保存して買い物リストを見る" }).click();

  await expect(page).toHaveURL(/\/list$/);
  await page.getByRole("link", { name: "残量入力" }).click();
  await expect(page.locator('input[name="pork"]')).toHaveValue("0.5");
  await expect(page.locator('input[name="cabbage"]')).toHaveValue("1");
  await expect(page.locator('input[name="chicken"]')).toHaveValue("100");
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

test("asks before discarding unsaved targets when opening food management", async ({ page }) => {
  await page.goto("/target");
  const pork = page.locator('input[name="pork"]');
  const manage = page.getByRole("link", { name: "食材の管理" });
  await pork.fill("500");
  const messages: string[] = [];
  page.on("dialog", async (dialog) => {
    messages.push(dialog.message());
    if (messages.length === 1) await dialog.dismiss();
    else await dialog.accept();
  });
  await manage.click();
  await expect(pork).toHaveValue("500");
  await manage.click();
  await expect(page).toHaveURL(/\/foods$/);
  await page.getByText("基準量に戻る").click();
  await expect(pork).toHaveValue("400");
  await pork.fill("500");
  await pork.fill("400");
  await manage.click();
  await expect(page).toHaveURL(/\/foods$/);
  expect(messages).toEqual([expect.stringContaining("未保存"), expect.stringContaining("未保存")]);
});

test.describe("mobile", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } });

  test("supports touch navigation and saving stock", async ({ page }) => {
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      375,
    );
    await page.locator('input[name="pork"]').fill("150");
    await page.getByRole("button", { name: "保存して買い物リストを見る" }).tap();

    await expect(page.locator("#row-pork")).toContainText("250g");
    await page.locator("#row-pork").tap();
    await expect(page.locator("#row-pork")).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("opens food management with a native link", async ({ page }) => {
    await page.goto("/target");
    await page.locator('input[name="pork"]').fill("500");
    await page.getByText("食材の管理").click();
    await expect(page).toHaveURL(/\/foods$/);
  });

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

test("adds, checks, cancels deletion and removes a food on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/target");
  await page.getByText("食材の管理").click();
  const name = "牛肉<&>";
  await page.getByLabel("食材名").fill(name);
  await page.getByLabel("基準量").fill("5");
  await page.getByLabel("1パックの内容量").fill("3");
  await page.getByText("追加する").click();
  await expect(page.getByRole("alert")).toHaveText("食材を追加しました。");
  await page.goto("/");
  await page.getByLabel(name).fill("2");
  await page.getByText("保存して買い物リストを見る").click();
  const row = page.getByRole("button", { name: /牛肉/ });
  await expect(row).toContainText("1パック（3個）");
  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await page.goto("/foods");
  const summary = page.locator("summary").filter({ hasText: name });
  await summary.click();
  await expect(page.getByText("「牛肉<&>」を削除しますか？")).toBeVisible();
  await page.getByRole("link", { name: "キャンセル" }).click();
  await page.reload();
  await summary.click();
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page.getByRole("alert")).toHaveText("食材を削除しました。");
  await page.goto("/list");
  await expect(row).toHaveCount(0);
});

test("cancels and saves an escaped food name on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/foods");
  const edit = page.getByRole("link", { name: "豚ロースを編集" });
  const input = page.getByLabel("食材名");
  await edit.click();
  await expect(input).toHaveValue("豚ロース");
  await input.fill("変更前");
  await page.getByRole("link", { name: "キャンセル" }).click();
  await edit.click();
  await expect(input).toHaveValue("豚ロース");
  const name = '豚肉"<b>&';
  await input.fill(name);
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByRole("alert")).toHaveText("食材名を変更しました。");
  await page.getByRole("link", { name: `${name}を編集` }).click();
  await expect(input).toHaveValue(name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
