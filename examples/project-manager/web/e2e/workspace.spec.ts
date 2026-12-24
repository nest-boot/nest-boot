import { expect, test } from "@playwright/test";

import { registerUser, registerUserByApi } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import {
  addWorkspaceMemberByApi,
  createFirstWorkspace,
  createWorkspaceByApi,
} from "./utils/workspace";
import { uniqueSeed } from "./utils/unique";
import type { Page } from "@playwright/test";

test.describe("workspace management", () => {
  test("generates a workspace slug during creation and lets its owner rename it later", async ({
    page,
  }) => {
    const seed = uniqueSeed("generated-workspace");
    await registerUser(page, {
      email: `${seed}@example.com`,
      name: "Workspace owner",
    });
    const { id, slug: generatedSlug } = await createFirstWorkspace(page, seed);
    await page.goto(`/workspaces/${generatedSlug}/settings`);
    const slug = page.getByLabel("Workspace slug", { exact: true });
    await expect(slug).toHaveValue(/^[a-z][a-z0-9]{29}$/);
    const nextSlug = `workspace-${Date.now()}`;
    await slug.fill(nextSlug);
    await page.locator("button[form='workspace-settings-form']").click();
    await expect(
      page.getByText("Workspace updated", { exact: true }),
    ).toBeVisible();
    await expect(page).toHaveURL(
      new RegExp(`/workspaces/${nextSlug}/settings$`),
    );
    await page.reload();
    await expect(slug).toHaveValue(nextSlug);
    const result = await graphqlRequest<{
      selectedWorkspace: { id: string; slug: string };
    }>(
      page.request,
      "query { selectedWorkspace { id slug } }",
      {},
      { "x-workspace": nextSlug },
    );
    expect(result.selectedWorkspace).toEqual({ id, slug: nextSlug });
    await page.evaluate(() => localStorage.setItem("i18nextLng", "zh"));
    await page.reload();
    await expect(
      page.getByLabel("工作空间网址标识", { exact: true }),
    ).toHaveValue(nextSlug);
  });

  test("prevents disabling the current member in the UI and through GraphQL", async ({
    page,
  }) => {
    const seed = uniqueSeed("self-disable-member");
    await registerUserByApi(page.request, {
      email: `${seed}@example.com`,
      name: "Workspace owner",
    });
    const workspace = await createWorkspaceByApi(page, seed);
    const headers = { "x-workspace": workspace.id };
    const { currentWorkspaceMember } = await graphqlRequest<{
      currentWorkspaceMember: { id: string };
    }>(page.request, "query { currentWorkspaceMember { id } }", {}, headers);
    await page.goto(
      `/workspaces/${workspace.slug}/members/${currentWorkspaceMember.id}`,
    );
    await expect(
      page.getByRole("heading", { name: "Workspace owner", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Disable", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "More actions", exact: true }),
    ).toHaveCount(0);
    const response = await page.request.post("/api/graphql", {
      headers,
      data: {
        query:
          "mutation($id: ID!, $input: WorkspaceMemberUpdateInput!) { workspaceMemberUpdate(id: $id, input: $input) { id } }",
        variables: {
          id: currentWorkspaceMember.id,
          input: { status: "DISABLED", name: "Should not be saved" },
        },
      },
    });
    const body = await response.json();
    expect(body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: "You are not allowed to write this resource",
        }),
      ]),
    );
    const result = await graphqlRequest<{
      currentWorkspaceMember: { name: string; status: string };
    }>(
      page.request,
      "query { currentWorkspaceMember { name status } }",
      {},
      headers,
    );
    expect(result.currentWorkspaceMember).toMatchObject({
      name: "Workspace owner",
      status: "ACTIVE",
    });
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Workspace owner", exact: true }),
    ).toBeVisible();
  });

  test("supports multiple owners through member roles and lets an owner leave", async ({
    browser,
    page,
  }) => {
    const seed = uniqueSeed("workspace-ownership");
    const ownerEmail = `${seed}-owner@example.com`;
    const memberEmail = `${seed}-member@example.com`;
    const workspaceName = `所有权工作空间 ${seed}`;
    const memberName = `New Owner ${seed}`;
    const memberContext = await browser.newContext({
      locale: "en-US",
      timezoneId: "UTC",
    });
    const memberPage = await memberContext.newPage();

    try {
      await registerUserByApi(memberPage.request, {
        email: memberEmail,
        name: memberName,
      });
      await registerUser(page, {
        email: ownerEmail,
        name: `Previous Owner ${seed}`,
      });
      const { slug: workspaceSlug } = await createFirstWorkspace(
        page,
        workspaceName,
      );
      const memberId = await addWorkspaceMemberByApi(
        page,
        workspaceSlug,
        memberEmail,
      );
      await page.goto(`/workspaces/${workspaceSlug}/members/${memberId}`);
      await page.getByRole("checkbox", { name: "Owner", exact: true }).click();
      await page.getByRole("checkbox", { name: "Member", exact: true }).click();
      const saveRoles = page
        .locator('[data-slot="card"]')
        .filter({
          has: page.getByRole("group", { name: "Roles", exact: true }),
        })
        .getByRole("button", { name: "Save", exact: true });
      const [updatedRoles] = await Promise.all([
        page.waitForResponse(
          (response) =>
            response.url().endsWith("/api/graphql") &&
            response.request().postDataJSON()?.operationName ===
              "workspaceMemberRolesSetFromWorkspaceMemberRoute",
        ),
        saveRoles.click(),
      ]);
      expect((await updatedRoles.json()).errors).toBeUndefined();

      const { selectedWorkspace } = await graphqlRequest<{
        selectedWorkspace: {
          members: { edges: Array<{ node: { roles: Array<string> } }> };
        };
      }>(
        page.request,
        "query { selectedWorkspace { members(first: 10) { edges { node { roles } } } } }",
        {},
        { "x-workspace": workspaceSlug },
      );
      expect(
        selectedWorkspace.members.edges.filter(({ node }) =>
          node.roles.includes("OWNER"),
        ),
      ).toHaveLength(2);

      await memberPage.goto(`/workspaces/${workspaceSlug}/settings`);
      await expect(
        memberPage.getByRole("button", {
          name: "Transfer ownership",
          exact: true,
        }),
      ).toHaveCount(0);
      await expect(
        memberPage.getByRole("button", {
          name: "Leave workspace",
          exact: true,
        }),
      ).toBeVisible();

      await page.goto(`/workspaces/${workspaceSlug}/settings`);
      await expect(
        page.getByRole("button", { name: "Transfer ownership", exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Leave workspace", exact: true }),
      ).toBeVisible();

      // Prime the switcher so leaving must replace a previously cached connection.
      await page
        .getByRole("button", {
          name: /^(Account:|Workspace and account:|账号：|工作空间与账号：)/,
        })
        .click();
      await expect(
        page.getByRole("menuitemradio", { name: workspaceName, exact: true }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);

      await page
        .getByRole("button", { name: "Leave workspace", exact: true })
        .click();
      const leaveResponse = page.waitForResponse(
        (response) =>
          response.url().includes("/api/graphql") &&
          response
            .request()
            .postData()
            ?.includes("workspaceLeaveFromSettingsRoute") === true,
      );
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Leave workspace", exact: true })
        .click();
      const leaveResult = await (await leaveResponse).json();
      expect(leaveResult.errors).toBeUndefined();
      expect(leaveResult.data.workspaceLeave).toEqual({
        __typename: "WorkspaceLeavePayload",
        memberId: expect.any(String),
      });
      await expect(page).toHaveURL(/\/user\/workspaces(?:\?.*)?$/);
      await expect(page.getByText("You left the workspace")).toBeVisible();
      await page
        .getByRole("button", {
          name: /^(Account:|Workspace and account:|账号：|工作空间与账号：)/,
        })
        .click();
      await expect(
        page.getByText("Loading workspaces…", { exact: true }),
      ).toHaveCount(0);
      await expect(page.getByRole("menuitemradio")).toHaveCount(0);

      await expect(memberPage.getByLabel("Name", { exact: true })).toHaveValue(
        workspaceName,
      );
    } finally {
      await memberContext.close();
    }
  });

  test("creates, renames, and deletes a workspace from the UI", async ({
    page,
  }) => {
    const seed = uniqueSeed("workspace");
    const workspaceName = `前端工作空间 ${seed}`;
    const renamedWorkspaceName = `重命名工作空间 ${seed}`;

    await registerUser(page, {
      email: `${seed}@example.com`,
      name: "Workspace Owner",
    });

    await createFirstWorkspace(page, workspaceName);

    await page.getByRole("link", { name: "Settings", exact: true }).click();
    const nameInput = page.getByLabel("Name", { exact: true });
    await expect(nameInput).toHaveValue(workspaceName);

    await nameInput.fill(renamedWorkspaceName);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(nameInput).toHaveValue(renamedWorkspaceName);

    // The normalized Workspace cache must refresh without a page reload.
    await expect(
      page.getByRole("button", {
        name: /^(Account:|Workspace and account:|账号：|工作空间与账号：)/,
      }),
    ).toContainText(renamedWorkspaceName);

    await page.reload();
    await expect(nameInput).toHaveValue(renamedWorkspaceName);

    await page
      .getByRole("button", { name: "Delete Workspace", exact: true })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete", exact: true })
      .click();

    await expect(page).toHaveURL(/\/user\/workspaces(?:\?.*)?$/);
    await expect(
      page.getByRole("heading", { name: "Workspaces", exact: true }),
    ).toBeVisible();
  });

  test("loads and switches workspaces and opens workspace management", async ({
    page,
  }) => {
    const seed = uniqueSeed("workspace-switcher");
    await registerUser(page, {
      email: `${seed}@example.com`,
      name: "Workspace Switcher Owner",
    });
    const { id: firstWorkspaceId, slug: firstWorkspaceSlug } =
      await createFirstWorkspace(page, `Switcher Workspace 0 ${seed}`);
    const workspaces: Array<{ id: string; name: string; slug: string }> = [];
    for (let index = 1; index <= 10; index += 1) {
      workspaces.push(
        await createWorkspaceByApi(
          page,
          `Switcher Workspace ${String(index)} ${seed}`,
        ),
      );
    }

    const firstPage = await listWorkspaces(page, { first: 10 });
    expect(firstPage.edges).toHaveLength(10);
    expect(firstPage.pageInfo.hasNextPage).toBe(true);
    const secondPage = await listWorkspaces(page, {
      after: firstPage.pageInfo.endCursor!,
      first: 10,
    });
    expect(secondPage.edges).toHaveLength(1);

    await page.goto(`/workspaces/${firstWorkspaceSlug}/settings`);
    await page
      .getByRole("button", {
        name: /^(Account:|Workspace and account:|账号：|工作空间与账号：)/,
      })
      .click();
    // The selected workspace is pinned even when it is outside the first page.
    const visibleIds = new Set([
      firstWorkspaceId,
      ...firstPage.edges.map(({ node }) => node.id),
    ]);
    await expect(page.getByRole("menuitemradio")).toHaveCount(visibleIds.size);
    await page
      .getByRole("menuitem", { name: "Load more", exact: true })
      .click();
    await expect(page.getByRole("menuitemradio")).toHaveCount(11);

    const target = workspaces.at(-1)!;
    await page
      .getByRole("menuitemradio", { name: target.name, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/workspaces/${target.slug}$`));

    await page
      .getByRole("button", {
        name: /^(Account:|Workspace and account:|账号：|工作空间与账号：)/,
      })
      .click();
    await expect(
      page.getByText("Recent workspaces", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("menuitem", { name: "Create workspace", exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("menuitem", { name: "Manage workspaces", exact: true })
      .click();
    await expect(page).toHaveURL(/\/user\/workspaces(?:\?.*)?$/);
    await page.getByRole("link", { name: "Create", exact: true }).click();
    await expect(page).toHaveURL(/\/user\/workspaces\/create$/);
    await expect(
      page.getByRole("button", { name: "Create", exact: true }),
    ).toBeVisible();
  });
});

async function listWorkspaces(
  page: Page,
  variables: { after?: string; first: number },
) {
  const data = await graphqlRequest<{
    currentUser: {
      workspaces: {
        edges: Array<{ node: { id: string; name: string } }>;
        pageInfo: { endCursor?: string | null; hasNextPage: boolean };
      };
    };
  }>(
    page.request,
    /* GraphQL */ `
      query ListWorkspaces($after: String, $first: Int) {
        currentUser {
          workspaces(after: $after, first: $first) {
            edges {
              node {
                id
                name
              }
            }
            pageInfo {
              endCursor
              hasNextPage
            }
          }
        }
      }
    `,
    variables,
  );

  return data.currentUser?.workspaces;
}
