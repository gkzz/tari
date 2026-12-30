import { expect, test } from "./fixtures.ts";

test("refreshes the shopping list after a purchase in another tab", async ({ page, context }) => {
  const other = await context.newPage();
  await page.goto("/list");
  await other.goto("/list");
  await other.locator("#row-pork").click();
  await expect(other.locator("#row-pork")).toHaveAttribute("aria-pressed", "true");
  await page.bringToFront();
  await expect(page.locator("#row-pork")).toHaveAttribute("aria-pressed", "true", {
    timeout: 12000,
  });
});

test("rejects a stale form without overwriting newer stock", async ({ page, context }) => {
  const other = await context.newPage();
  await page.goto("/");
  await other.goto("/");
  await page.locator('[name="pork"]').fill("150");
  await page.locator(".save").click();
  await expect(page).toHaveURL(/\/list$/);
  await other.locator('[name="pork"]').fill("300");
  await other.locator(".save").click();
  await expect(other.getByRole("alert")).toContainText("保存されませんでした");
  await expect(other.locator('[name="pork"]')).toHaveValue("150");
});

test("accepts exactly one of two concurrent saves at the same revision", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  const tabs = [page, other];
  await Promise.all(tabs.map((tab) => tab.goto("/")));
  await page.locator('[name="pork"]').fill("100");
  await other.locator('[name="pork"]').fill("200");
  // Hold the first request until both tabs have submitted the same revision.
  const ready = Promise.withResolvers<void>();
  let submitted = 0;
  await context.route("**/save", async (route) => {
    if (++submitted === 2) ready.resolve();
    await ready.promise;
    await route.continue();
  });
  await Promise.all(tabs.map((tab) => tab.locator(".save").click()));
  await Promise.all(tabs.map((tab) => tab.waitForURL(/(\/list|\?msg=conflict)$/)));
  expect(tabs.filter((tab) => tab.url().endsWith("/list"))).toHaveLength(1);
  const winner = page.url().endsWith("/list") ? "100" : "200";
  await page.goto("/");
  await expect(page.locator('[name="pork"]')).toHaveValue(winner);
  await expect(page.locator("body")).toHaveAttribute("data-rev", "1");
});
