import { expect, test } from "@playwright/test";

import { registerUser } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";

test("sets regional preferences in the user and workspace forms", async ({
  page,
}) => {
  await registerUser(page, {
    name: "Regional settings",
    email: `regional-${crypto.randomUUID()}@example.com`,
  });
  const workspace = await createWorkspaceByApi(page, "Regional settings");
  await page.goto("/user/profile");
  await expect(
    page.getByRole("combobox", { name: "Language", exact: true }),
  ).toContainText("English");
  await page.getByRole("combobox", { name: "Language", exact: true }).click();
  await page.getByRole("option", { name: "日本語", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect
    .poll(async () =>
      graphqlRequest(
        page.request,
        "query { currentUser { language timezone } }",
      ),
    )
    .toEqual({ currentUser: { language: "ja", timezone: "UTC" } });

  await page.goto(`/workspaces/${workspace.slug}/settings/general`);
  await expect(
    page.getByRole("combobox", { name: "Time zone" }),
  ).toHaveAccessibleDescription(/Cycle start and end dates/);
  await expect(page.locator("#slug")).toHaveAccessibleDescription(
    /shared links/,
  );
  await expect(page.getByRole("combobox", { name: "Time zone" })).toContainText(
    "UTC",
  );
  await page.setViewportSize({ width: 320, height: 844 });
  const timezone = page.getByRole("combobox", { name: "Time zone" });
  await timezone.click();
  const longName = "America/Argentina/Rio_Gallegos";
  const option = page.getByRole("option", { name: longName, exact: true });
  await expect(option).toBeVisible();
  expect(await option.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await option.click();
  await expect(timezone).toContainText(longName);
  const selected = timezone.getByText(longName, { exact: true });
  const hint = timezone.getByText(/Cycle start and end dates/);
  await expect(hint).toBeVisible();
  const top = () =>
    selected.evaluate((element) => element.getBoundingClientRect().top);
  const bottom = () =>
    hint.evaluate((element) => element.getBoundingClientRect().bottom);
  expect(await top()).toBeGreaterThanOrEqual(await bottom());
  await page.setViewportSize({ width: 1280, height: 844 });
  expect(await top()).toBeLessThan(await bottom());
  await page.setViewportSize({ width: 320, height: 844 });
  expect(
    await page
      .getByRole("main")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await timezone.click();
  await page
    .getByRole("option", { name: "Asia/Singapore", exact: true })
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect
    .poll(async () =>
      graphqlRequest(
        page.request,
        "query { currentWorkspace { language timezone } }",
        {},
        { "x-workspace": workspace.slug },
      ),
    )
    .toEqual({
      currentWorkspace: { language: "en", timezone: "Asia/Singapore" },
    });
});
