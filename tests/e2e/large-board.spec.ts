import { test, expect } from "@playwright/test";
test("a 600-card board mounts previews in batches, searches hidden cards and preserves page-boundary drops", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("scale@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("large-board-fixture");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Scale fixture" }).click();
  const first = page.getByRole("region", { name: "Lane 1", exact: true });
  await expect(page.locator('[data-drag-item="card"]')).toHaveCount(90);
  await expect(first.getByText("200 cards", { exact: true })).toBeVisible();
  const input = page.getByRole("searchbox", { name: "Search board cards" });
  await input.fill("Description 599");
  await expect(page.getByText("Task 599", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear all" }).click();
  const handle = first.getByRole("button", {
    name: "Move card Task 29",
    exact: true,
  });
  await handle.focus();
  await handle.press("Space");
  await expect(
    page.getByText("Lane 1, before Task 30", { exact: true }),
  ).toBeAttached();
  // KeyboardSensor installs its document listener after the activation event.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByText("Lane 1, before Task 31", { exact: true }),
  ).toBeAttached();
  const saved = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" && !!r.request().headers()["next-action"],
  );
  await page.keyboard.press("Space");
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await first.getByRole("button", { name: /Show more cards/ }).click();
  const titles = first.locator('[data-drag-item="card"] a > p');
  await expect(titles).toHaveCount(60);
  expect((await titles.allTextContents()).slice(27, 31)).toEqual([
    "Task 28",
    "Task 30",
    "Task 29",
    "Task 31",
  ]);
});
