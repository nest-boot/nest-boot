import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { sortList } from "./utils/data-filter.js";
import { createWorkspaceByApi } from "./utils/workspace.js";

for (const [path, operation] of [
  ["/admin/system-accounts", "managedSystemAccounts"],
  ["/user/workspaces", "getWorkspacesFromUserWorkspacesRoute"],
  [
    "/workspaces/:slug/settings/members",
    "getWorkspaceMembersFromWorkspaceMembersRoute",
  ],
  ["/admin/api-keys", "systemApiKeys"],
  ["/user/api-keys", "getUserApiKeys"],
  ["/workspaces/:slug/settings/api-keys", "getWorkspaceApiKeys"],
] as const) {
  test(`applies the selected sort to ${path} and restores it on reload`, async ({
    page,
  }) => {
    await signInAsE2eAdministrator(page);
    const url = path.includes(":slug")
      ? path.replace(
          ":slug",
          (await createWorkspaceByApi(page, "List sorting")).slug,
        )
      : path;
    await page.goto(url);
    const keys = path.endsWith("api-keys");
    const field = keys ? "LAST_USED_AT" : "CREATED_AT";
    const label = keys
      ? "Last used"
      : path.endsWith("/members")
        ? "Joined"
        : "Created at";
    const sorted = page.waitForRequest((request) => {
      if (
        request.method() !== "POST" ||
        !request.url().endsWith("/api/graphql")
      )
        return false;
      const { operationName, variables } = request.postDataJSON();
      return (
        operationName === operation &&
        variables.orderBy?.field === field &&
        variables.orderBy.direction === "ASC"
      );
    });
    await sortList(page, label, "Ascending");
    await sorted;
    await page.reload();
    await page.getByRole("button", { name: "Sort", exact: true }).click();
    await expect(
      page.getByRole("radio", { name: label, exact: true }),
    ).toBeChecked();
    await expect(
      page.getByRole("button", { name: "Ascending", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  });
}
