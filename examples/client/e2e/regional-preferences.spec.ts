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

  await page.goto(`/workspaces/${workspace.slug}/settings`);
  await expect(page.getByRole("combobox", { name: "Time zone" })).toContainText(
    "UTC",
  );
  await page.getByRole("combobox", { name: "Time zone" }).click();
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
