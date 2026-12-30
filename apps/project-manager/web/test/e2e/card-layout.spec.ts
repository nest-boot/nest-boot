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
    "settings/agent-skills",
    "settings/issue-labels",
    "settings/project-labels",
    "settings/issue-statuses",
    "settings/project-statuses",
    "settings/members",
    "settings/api-keys",
    "settings/general",
    "settings/triage",
    "settings/estimates",
    "settings",
  ]) {
    await test.step(route, async () => {
      await page.goto(`/workspaces/${workspace.slug}/${route}`);
      await expect(cards.first()).toBeVisible();
      if (
        ["issues", "projects", "files", "settings/agent-skills"].includes(route)
      ) {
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
        await main.getByRole("button", { name: "Create", exact: true }).click();
        const dialog = page.getByRole("dialog", { name: "New issue" });
        await expect(dialog.locator('[data-slot="card"]')).toHaveCount(0);
        await expect(
          dialog.getByRole("textbox", { name: "Description" }),
        ).toHaveCSS("min-height", "96px");
        await expect(
          dialog.getByRole("region", { name: "Properties" }),
        ).toBeVisible();
        await expect(
          dialog.getByRole("button", { name: "Attach file" }),
        ).toBeVisible();
        await expect(dialog.locator('[data-slot="data-filter"]')).toHaveCount(
          0,
        );
        await dialog
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
      }
      await expect(cards.locator('[data-slot="card"]')).toHaveCount(0);
    });
  }
});

test("workspace danger actions keep their explanations visible in separate cards", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Danger cards");
  await page.goto(`/workspaces/${workspace.slug}/settings/general`);
  const cards = page.getByRole("main").locator('[data-slot="card"]');
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ["Leave workspace", "Delete Workspace"]) {
      const button = page.getByRole("button", { name, exact: true });
      const card = cards.filter({ has: button });
      await expect(card.getByRole("button")).toHaveCount(1);
      await expect(card.locator('[data-slot="card-footer"]')).toBeVisible();
      const description = card.locator('[data-slot="card-description"]');
      await expect(description).toBeVisible();
      expect(
        await description.evaluate(
          (el) =>
            el.scrollHeight <= el.clientHeight &&
            el.scrollWidth <= el.clientWidth,
        ),
      ).toBe(true);
    }
  }
});
