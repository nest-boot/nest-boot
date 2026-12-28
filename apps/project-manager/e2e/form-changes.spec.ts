import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  registerUserByApi,
  signInAsE2eAdministrator,
  testPassword,
} from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { uniqueSeed } from "./utils/unique";
import { createWorkspaceByApi } from "./utils/workspace";
import type { Page } from "@playwright/test";

async function submitInput(
  page: Page,
  operation: string,
  submit: () => Promise<unknown>,
) {
  const response = page.waitForResponse(
    (response) => response.request().postData()?.includes(operation) === true,
  );
  await submit();
  const saved = await response;
  expect((await saved.json()).errors).toBeUndefined();
  return saved.request().postDataJSON().variables.input;
}

for (const kind of ["profile", "workspace"] as const) {
  test(`${kind} preserves edits made while a name save is pending`, async ({
    page,
  }) => {
    await registerUserByApi(page.request, {
      email: `${uniqueSeed(`pending-${kind}`)}@example.com`,
      name: "Original name",
    });
    const workspace =
      kind === "workspace"
        ? await createWorkspaceByApi(page, "Original workspace")
        : undefined;
    await page.goto(
      workspace
        ? `/workspaces/${workspace.slug}/settings/general`
        : "/user/profile",
    );
    const operation = workspace
      ? "workspaceUpdateFromSettingsRoute"
      : "currentUserUpdateFromUserRoute";
    const formId = workspace ? "workspace-settings-form" : "user-profile-form";
    const draftField = page.getByLabel(workspace ? "Slug" : "Name", {
      exact: true,
    });
    const draft = `pending-${randomUUID().slice(0, 12)}`;
    let release!: () => void;
    let started!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const intercepted = new Promise<void>((resolve) => {
      started = resolve;
    });
    await page.route("**/api/graphql", async (route) => {
      if (!route.request().postData()?.includes(operation))
        return route.continue();
      const response = await route.fetch();
      started();
      await pending;
      await route.fulfill({ response });
    });
    try {
      const name = page.getByLabel("Name", { exact: true });
      const original = await name.inputValue();
      const button = page.locator(`button[form='${formId}']`);
      await name.fill("Temporary edit");
      await expect(button).toBeVisible();
      await name.fill(`  ${original}  `);
      await expect(button).toHaveCount(0);
      await name.fill("Saved name");
      await button.click();
      await intercepted;
      await draftField.fill(draft);
      release();
      await expect(
        page.getByText(workspace ? "Workspace updated" : "Profile updated", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(draftField).toHaveValue(draft);
      await expect(button).toBeEnabled();
      await page.unroute("**/api/graphql");
      expect(await submitInput(page, operation, () => button.click())).toEqual(
        workspace ? { slug: draft } : { name: draft },
      );
      await expect(button).toHaveCount(0);
      await page.reload();
      await expect(draftField).toHaveValue(draft);
    } finally {
      release();
    }
  });
}

test("changing a workspace slug preserves its externally updated name", async ({
  page,
}) => {
  await registerUserByApi(page.request, {
    email: `${uniqueSeed("workspace-diff")}@example.com`,
    name: "Workspace owner",
  });
  const workspace = await createWorkspaceByApi(page, "Original workspace");
  await page.goto(`/workspaces/${workspace.slug}/settings/general`);
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "Original workspace",
  );
  const headers = { "x-workspace": workspace.id };
  await graphqlRequest(
    page.request,
    "mutation($id: ID!, $input: WorkspaceUpdateInput!) { workspaceUpdate(id: $id, input: $input) { id } }",
    { id: workspace.id, input: { name: "Externally renamed workspace" } },
    headers,
  );
  const slug = `changed-${randomUUID().slice(0, 12)}`;
  await page.getByLabel("Slug", { exact: true }).fill(slug);
  expect(
    await submitInput(page, "workspaceUpdateFromSettingsRoute", () =>
      page.locator("button[form='workspace-settings-form']").click(),
    ),
  ).toEqual({ slug });
  const data = await graphqlRequest<{
    workspace: { name: string; slug: string };
  }>(
    page.request,
    "query($id: ID!) { workspace(id: $id) { name slug } }",
    { id: workspace.id },
    headers,
  );
  expect(data.workspace).toEqual({
    name: "Externally renamed workspace",
    slug,
  });
});

test("administrator name edits preserve concurrent email and verification changes", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const seed = uniqueSeed("admin-profile-diff");
  const created = await graphqlRequest<{ userCreate: { id: string } }>(
    page.request,
    "mutation($input: UserCreateInput!) { userCreate(input: $input) { id } }",
    {
      input: {
        name: "Original user",
        email: `${seed}@example.com`,
        password: testPassword,
      },
    },
  );
  const id = created.userCreate.id;
  await page.goto(`/admin/users/${id}`);
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "Original user",
  );
  const email = `${seed}-changed@example.com`;
  await graphqlRequest(
    page.request,
    "mutation($id: ID!, $input: UserUpdateInput!) { userUpdate(id: $id, input: $input) { id } }",
    { id, input: { email, emailVerified: true } },
  );
  await page.getByLabel("Name", { exact: true }).fill("Edited user");
  expect(
    await submitInput(page, "userUpdateFromUserRoute", () =>
      page
        .locator("[data-slot='card']")
        .filter({ has: page.getByLabel("Name", { exact: true }) })
        .getByRole("button", { name: "Save", exact: true })
        .click(),
    ),
  ).toEqual({ name: "Edited user" });
  const data = await graphqlRequest<{
    user: { name: string; email: string; emailVerified: boolean };
  }>(
    page.request,
    "query($id: ID!) { user(id: $id) { name email emailVerified } }",
    { id },
  );
  expect(data.user).toEqual({
    name: "Edited user",
    email,
    emailVerified: true,
  });
});

test("member name edits preserve a concurrent contact email change", async ({
  page,
}) => {
  await registerUserByApi(page.request, {
    email: `${uniqueSeed("member-diff")}@example.com`,
    name: "Original member",
  });
  const workspace = await createWorkspaceByApi(page, "Member workspace");
  const headers = { "x-workspace": workspace.id };
  const { currentWorkspaceMember } = await graphqlRequest<{
    currentWorkspaceMember: { id: string };
  }>(page.request, "query { currentWorkspaceMember { id } }", {}, headers);
  const id = currentWorkspaceMember.id;
  await page.goto(`/workspaces/${workspace.slug}/settings/members/${id}`);
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    "Original member",
  );
  const email = `${uniqueSeed("contact")}@example.com`;
  await graphqlRequest(
    page.request,
    "mutation($id: ID!, $input: WorkspaceMemberUpdateInput!) { workspaceMemberUpdate(id: $id, input: $input) { id } }",
    { id, input: { email } },
    headers,
  );
  await page.getByLabel("Name", { exact: true }).fill("Edited member");
  expect(
    await submitInput(
      page,
      "workspaceMemberUpdateFromWorkspaceMemberRoute",
      () =>
        page
          .locator("[data-slot='card']")
          .filter({ has: page.getByLabel("Name", { exact: true }) })
          .getByRole("button", { name: "Save", exact: true })
          .click(),
    ),
  ).toEqual({ name: "Edited member" });
  const data = await graphqlRequest<{
    workspaceMember: { name: string; email: string };
  }>(
    page.request,
    "query($id: ID!) { workspaceMember(id: $id) { name email } }",
    { id },
    headers,
  );
  expect(data.workspaceMember).toEqual({ name: "Edited member", email });
});

test("TanStack validation blocks whitespace-only profile and workspace names", async ({
  page,
}) => {
  await registerUserByApi(page.request, {
    email: `${uniqueSeed("form-validation")}@example.com`,
    name: "Validation user",
  });
  let writes = 0;
  page.on("request", (request) => {
    if (
      /currentUserUpdateFromUserRoute|workspaceCreateFromCreateWorkspaceRoute|workspaceUpdateFromSettingsRoute/.test(
        request.postData() ?? "",
      )
    )
      writes++;
  });
  await page.goto("/user/profile");
  await page.getByLabel("Name", { exact: true }).fill("   ");
  await page.locator("button[form='user-profile-form']").click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(writes).toBe(0);
  await page.goto("/user/workspaces/create");
  await page.getByLabel("Name", { exact: true }).fill("   ");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByText("Workspace name is required", { exact: true }),
  ).toBeVisible();
  expect(writes).toBe(0);
});
