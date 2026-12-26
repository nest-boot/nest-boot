import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { createWorkspaceByApi } from "./utils/workspace.js";

test("workspace lists, setup and settings group each work area on its own surface", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Card layout");
  const main = page.getByRole("main");
  const cards = main.locator('[data-slot="card"]');
  for (const route of [
    "issues",
    "projects",
    "files",
    "triage",
    "cycles",
    "agent-skills",
    "issue-labels",
    "project-labels",
    "issue-statuses",
    "project-statuses",
    "members",
    "api-keys",
    "settings",
  ]) {
    await test.step(route, async () => {
      await page.goto(`/workspaces/${workspace.slug}/${route}`);
      await expect(cards.first()).toBeVisible();
      if (["issues", "projects", "files"].includes(route)) {
        await expect(
          cards.filter({ has: page.locator('[data-slot="data-filter"]') }),
        ).toHaveCount(1);
      }
      if (route === "issues") {
        const surface = cards.first();
        const background = (element: Element) =>
          getComputedStyle(element).backgroundColor;
        const color = await surface.evaluate(background);
        expect(color).not.toBe("rgba(0, 0, 0, 0)");
        expect(color).not.toBe(await main.evaluate(background));
        await main
          .getByRole("button", { name: "New issue", exact: true })
          .click();
        const editor = cards.filter({
          has: page.getByRole("button", { name: "Cancel", exact: true }),
        });
        await expect(editor).toBeVisible();
        await expect(editor.locator('[data-slot="data-filter"]')).toHaveCount(
          0,
        );
      }
      await expect(cards.locator('[data-slot="card"]')).toHaveCount(0);
    });
  }
});
