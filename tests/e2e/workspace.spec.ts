import { test, expect, type Page, type Locator } from "@playwright/test";
import { randomUUID } from "node:crypto";
const password = "A long test-only passphrase";
async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Project boards" }),
  ).toBeVisible();
}
async function register(page: Page, name: string) {
  const email = randomUUID() + "@example.test";
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: false }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/login?registered=1");
  await login(page, email);
  return email;
}
async function createBoard(page: Page, template = "Empty Board") {
  await page.getByRole("button", { name: "Create board" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Board title").fill("Delivery plan");
  await dialog.locator("[name=template]").selectOption(template);
  await dialog.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL("**/boards/*");
  await expect(
    page.getByRole("heading", { name: "Delivery plan" }),
  ).toBeVisible();
  return page.url();
}
function lane(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}
async function addList(page: Page, name: string) {
  const trigger = page.getByText("Add list", { exact: true }),
    form = trigger.locator("..").locator("form");
  if (!(await form.isVisible())) await trigger.click();
  await form.getByLabel("List name").fill(name);
  await form.getByRole("button", { name: "Create list" }).click();
  await expect(lane(page, name)).toBeVisible();
}
async function addCard(page: Page, name: string, list: string) {
  await page.getByRole("button", { name: "New card" }).click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Title", { exact: true }).fill(name);
  await modal.locator("select").selectOption({ label: list });
  await modal.getByRole("button", { name: "Create card" }).click();
  await expect(modal).toHaveCount(0);
  await expect(lane(page, list).getByText(name, { exact: true })).toBeVisible();
}
async function editCard(
  page: Page,
  name: string,
  title: string,
  priority: string,
) {
  await page.getByText(name, { exact: true }).click();
  const modal = page.getByRole("dialog");
  await modal.getByText("Edit card", { exact: true }).click();
  await modal.getByLabel("Title", { exact: true }).fill(title);
  await modal.locator("[name=priority]").selectOption(priority);
  const saved = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" && !!r.request().headers()["next-action"],
  );
  await modal.getByRole("button", { name: "Save card" }).click();
  expect((await saved).ok()).toBe(true);
  await modal.getByRole("button", { name: "Close card" }).click();
  await expect(modal).toHaveCount(0);
}
async function pointerDrop(page: Page, source: string, target: Locator) {
  const h = await page
      .getByRole("button", { name: "Move card " + source, exact: true })
      .boundingBox(),
    dest = await target.boundingBox();
  if (!h || !dest) throw Error("Missing drag handle or drop target");
  const x = h.x + h.width / 2,
    y = h.y + h.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 12, y, { steps: 4 });
  await page.mouse.move(dest.x + 12, dest.y + 5, { steps: 16 });
  const saved = page.waitForResponse(
    (r) =>
      !!r.request().headers()["next-action"] && r.request().method() === "POST",
  );
  await page.mouse.up();
  expect((await saved).ok()).toBe(true);
}
test("owner ships a board through editing, two pointer moves, refresh and a new mobile session", async ({
  page,
}) => {
  const email = await register(page, "Project owner"),
    url = await createBoard(page);
  await addList(page, "To do");
  await addList(page, "Review");
  await addCard(page, "Design", "To do");
  await addCard(page, "Implement", "To do");
  await editCard(page, "Design", "Specification", "HIGH");
  await pointerDrop(
    page,
    "Implement",
    lane(page, "To do").locator("[data-drag-item=card]").first(),
  );
  const titles = (list: string) =>
    lane(page, list).locator("[data-drag-item=card] a > p");
  await page.reload();
  await expect(titles("To do")).toHaveText(["Implement", "Specification"]);
  await pointerDrop(page, "Specification", lane(page, "Review"));
  await page.reload();
  await expect(titles("To do")).toHaveText(["Implement"]);
  await expect(titles("Review")).toHaveText(["Specification"]);
  await page.getByLabel("Board options").click();
  await page
    .getByRole("button", { name: "Archive board", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Archive board", exact: true })
    .click();
  await page.waitForURL("**/");
  await page.goto(url);
  await expect(page.getByRole("button", { name: "New card" })).toHaveCount(0);
  await page.getByLabel("Board options").click();
  await page
    .getByRole("button", { name: "Restore board", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Restore board", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "New card" })).toBeEnabled();
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/login");
  await page.goto(url);
  await page.waitForURL("**/login");
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, email);
  await page.goto(url);
  await expect(titles("To do")).toHaveText(["Implement"]);
  await expect(titles("Review")).toHaveText(["Specification"]);
  const track = page.getByRole("region", { name: "Kanban lists" });
  expect(
    await track.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
      return el.scrollLeft > 0;
    }),
  ).toBe(true);
  await lane(page, "Review").getByText("Specification").click();
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  expect(Math.round((await panel.boundingBox())!.width)).toBe(390);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("invited members can contribute while viewers can read the same work", async ({
  page,
  browser,
  baseURL,
}) => {
  await register(page, "Owner");
  const url = await createBoard(page, "Software Development");
  await expect(
    lane(page, "Done").getByRole("img", { name: "Completed list" }),
  ).toBeVisible();
  for (const role of ["MEMBER", "VIEWER"] as const) {
    const context = await browser.newContext({ baseURL });
    try {
      const collaborator = await context.newPage(),
        email = await register(collaborator, role);
      await page.goto(url + "/members");
      await page.getByLabel("Email address").fill(email);
      await page.locator("select[name=role]").selectOption(role);
      await page
        .getByRole("button", { name: "Create invitation link" })
        .click();
      const link = page.getByLabel("Invitation link", { exact: true });
      await expect(link).toBeVisible();
      await collaborator.goto(await link.inputValue());
      await collaborator
        .getByRole("button", { name: "Accept invitation" })
        .click();
      await collaborator.waitForURL(url);
      if (role === "MEMBER") {
        await addCard(collaborator, "Review the release", "Backlog");
        await collaborator
          .getByText("Review the release", { exact: true })
          .click();
        const card = collaborator.getByRole("dialog");
        await card.getByLabel("Board member").selectOption({ label: "MEMBER" });
        await card
          .getByRole("button", { name: "Assign member", exact: true })
          .click();
        await expect(
          card.getByRole("button", { name: "Unassign", exact: true }),
        ).toBeVisible();
        await card.getByLabel("Checklist item").fill("Review release notes");
        await card.getByRole("button", { name: "Add checklist item" }).click();
        await card
          .getByRole("button", { name: "Complete", exact: true })
          .click();
        await expect(
          card.getByRole("button", { name: "Reopen", exact: true }),
        ).toBeVisible();
        await card
          .getByLabel("Comment", { exact: true })
          .fill("Release notes reviewed.");
        await card.getByRole("button", { name: "Add comment" }).click();
        await expect(
          card.getByText("Release notes reviewed.", { exact: true }),
        ).toBeVisible();
        await card.getByRole("button", { name: "Archive card" }).click();
        await expect(
          card.getByRole("button", { name: "Restore card" }),
        ).toBeVisible();
        await collaborator.reload();
        await card.getByRole("button", { name: "Restore card" }).click();
        await expect(
          card.getByRole("button", { name: "Archive card" }),
        ).toBeVisible();
      } else {
        await expect(
          collaborator.getByText("Review the release", { exact: true }),
        ).toBeVisible();
        await expect(
          collaborator.getByRole("button", { name: "New card" }),
        ).toHaveCount(0);
      }
      if (role === "VIEWER") {
        await collaborator
          .getByText("Review the release", { exact: true })
          .click();
        const card = collaborator.getByRole("dialog");
        await expect(
          card.getByText("Review release notes", { exact: true }),
        ).toHaveClass(/line-through/);
        await expect(
          card.getByText("Release notes reviewed.", { exact: true }),
        ).toBeVisible();
        await expect(
          card
            .getByRole("heading", { name: "Assignees" })
            .locator("..")
            .getByRole("img", { name: "MEMBER", exact: true }),
        ).toBeVisible();
        await expect(
          card.getByRole("button", { name: "Add comment" }),
        ).toHaveCount(0);
      }
      await collaborator.goto(url + "/members");
      await expect(
        collaborator.getByRole("heading", { name: "Board members" }),
      ).toBeVisible();
      await expect(
        collaborator.getByRole("button", { name: "Create invitation link" }),
      ).toHaveCount(0);
    } finally {
      await context.close();
    }
  }
});
test("AI success, cache reuse and provider failure preserve the verified overview and analytics", async ({
  page,
}) => {
  await register(page, "Analyst");
  const url = await createBoard(page, "Software Development");
  await addCard(page, "Release", "Backlog");
  await page.goto(url + "/summary");
  await page.getByRole("button", { name: "Generate AI summary" }).click();
  await expect(page.getByText("AI assessment", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Regenerate" }).click();
  await expect(page.getByText("Reused the saved summary.")).toBeVisible();
  await page.goto(url);
  await editCard(page, "Release", "Release", "URGENT");
  await page.goto(url + "/summary");
  await expect(page.getByText(/Potentially outdated/).first()).toBeVisible();
  await page.getByRole("button", { name: "Regenerate" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "verified summary" }),
  ).toBeVisible();
  await expect(page.getByText("AI assessment", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Standard project overview" }),
  ).toBeVisible();
  await page.goto(url + "/analytics");
  const decorativeChart = page
    .getByRole("heading", { name: "Task status" })
    .locator("..")
    .locator("[aria-hidden=true]")
    .filter({ has: page.locator("svg.recharts-surface") });
  await expect(decorativeChart).toHaveAttribute("inert", "");
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  for (const [name, n] of [
    ["Total tasks", "1"],
    ["Completed tasks", "0"],
    ["Overdue tasks", "0"],
  ]) {
    await expect(
      page
        .getByRole("heading", { name, exact: true })
        .locator("..")
        .locator("p")
        .first(),
    ).toHaveText(n);
  }
});
