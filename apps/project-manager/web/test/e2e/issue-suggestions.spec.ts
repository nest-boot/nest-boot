import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";

test("reviews ranked suggestions and confirms the duplicate direction before applying", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Suggestion review");
  const headers = { "x-workspace": workspace.slug };
  type Report = { id: string; title: string; number: number };
  const { report, original } = await graphqlRequest<{
    report: Report;
    original: Report;
  }>(
    page.request,
    `mutation {
    original:issueCreate(input:{title:"Login fails"}){id title number}
    report:issueCreate(input:{title:"Cannot log in"}){id title number}
  }`,
    {},
    headers,
  );
  const similarId = randomUUID();
  const labelId = randomUUID();
  const reasons = [
    {
      text: "Same error after signing in.",
      references: [
        { type: "ISSUE", id: original.id, label: "#1", title: original.title },
      ],
    },
  ];
  const suggestions = [
    {
      id: similarId,
      type: "SIMILAR_ISSUE",
      score: 91,
      suggestedIssue: original,
      suggestedLabel: null,
      suggestedProject: null,
      suggestedAssignee: null,
      reasons,
    },
    {
      id: labelId,
      type: "LABEL",
      score: 72,
      suggestedIssue: null,
      suggestedLabel: { id: randomUUID(), name: "Access" },
      suggestedAssignee: null,
      suggestedProject: null,
      reasons: [],
    },
  ];
  let generated = false;
  let feedback: string | undefined;
  let accepted: string | undefined;
  // Keep the model deterministic in browser tests. The server suite exercises the live suggestion mutations.
  await page.route("**/api/graphql", async (route) => {
    const { operationName, variables } = route.request().postDataJSON() as {
      operationName: string;
      variables: { id: string; dismissalReason: string };
    };
    switch (operationName) {
      case "IssueSuggestionsGenerate":
        generated = true;
        return route.fulfill({
          json: { data: { issueSuggestionsGenerate: { autoApplied: [] } } },
        });
      case "IssueSuggestions":
        return route.fulfill({
          json: {
            data: {
              issue: {
                id: report.id,
                suggestions: {
                  enabledTypes: ["LABEL", "SIMILAR_ISSUE"],
                  autoApplyTypes: [],
                  edges: generated ? suggestions.map((node) => ({ node })) : [],
                },
              },
            },
          },
        });
      case "IssueSuggestionDismiss":
        feedback = variables.dismissalReason;
        suggestions.splice(
          suggestions.findIndex((item) => item.id === variables.id),
          1,
        );
        return route.fulfill({
          json: {
            data: {
              issueSuggestionDismiss: { id: variables.id, status: "DISMISSED" },
            },
          },
        });
      case "IssueSuggestionAccept":
        accepted = variables.id;
        await graphqlRequest(
          page.request,
          `mutation($issueId:ID!,$relatedIssueId:ID!){
          issueRelationCreate(input:{type:DUPLICATE,issueId:$issueId,relatedIssueId:$relatedIssueId}){id}
        }`,
          { issueId: report.id, relatedIssueId: original.id },
          headers,
        );
        suggestions.length = 0;
        return route.fulfill({
          json: {
            data: {
              issueSuggestionAccept: { id: variables.id, status: "ACCEPTED" },
            },
          },
        });
      default:
        return route.continue();
    }
  });
  await page.goto(`/workspaces/${workspace.slug}/issues/${report.id}`);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const card = page.locator('[data-slot="card"]').filter({
    has: page.getByRole("heading", { name: "Triage suggestions", exact: true }),
  });
  const content = card.locator('[data-slot="card-content"]');
  await expect(button("Generate")).toBeEnabled();
  await expect(content).toBeHidden();
  await button("Generate").click();
  await expect(page.getByText("Score 91/100")).toBeVisible();
  await expect(page.getByText(/Same error after signing in/)).toBeVisible();
  const label = page
    .getByRole("listitem")
    .filter({ hasText: "Add label Access" });
  await label.getByRole("button", { name: "Dismiss" }).click();
  await label
    .getByLabel("Reason for dismissal (optional)")
    .fill("  Wrong area  ");
  await button("Confirm dismissal").click();
  await expect(label).toHaveCount(0);
  expect(feedback).toBe("Wrong area");
  await button("Compare issues").click();
  await expect(page.getByText(/Mark #2 as a duplicate of #1/)).toBeVisible();
  await expect(
    page.getByText(/Attachments will move to the original issue/),
  ).toBeVisible();
  await button("Cancel").click();
  expect(accepted).toBeUndefined();
  await button("Compare issues").click();
  await button("Mark as duplicate").click();
  await expect(
    page.getByRole("definition").filter({ hasText: "Duplicate" }),
  ).toBeVisible();
  expect(accepted).toBe(similarId);
  await expect(button("Generate")).toHaveCount(0);
  await button("Remove relation").click();
  await expect(
    page.getByRole("definition").filter({ hasText: "Backlog" }),
  ).toBeVisible();
  await button("Generate").click();
  await expect(button("Generate")).toBeEnabled();
  await expect(content).toBeHidden();
});

test("saves independent triage modes on mobile, previews automatic changes and refreshes the applied labels", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Automatic suggestions");
  const headers = { "x-workspace": workspace.slug };
  const url = `/workspaces/${workspace.slug}`;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url + "/settings/triage");
  const select = (name: string) =>
    page.getByRole("combobox", { name, exact: true });
  const option = (name: string) =>
    page.getByRole("option", { name, exact: true });
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(save).toHaveCount(0);
  for (const name of [
    "Assignee",
    "Project",
    "Labels",
    "Related issues",
    "Duplicate issues",
  ]) {
    await expect(select(name)).toContainText("Suggest only");
    await expect(select(name)).toHaveAccessibleDescription(/\S/);
    await select(name).click();
    await expect(page.getByRole("option")).toHaveText([
      "Disabled",
      "Suggest only",
      "Auto-apply",
    ]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
  }
  await expect(select("Duplicate issues")).toHaveAccessibleDescription(
    /top match as the original issue/,
  );
  const duplicateHint = select("Duplicate issues").getByText(
    /top match as the original issue/,
  );
  await expect(duplicateHint).toBeVisible();
  await duplicateHint.click();
  await expect(page.getByRole("listbox")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await select("Assignee").click();
  await option("Disabled").click();
  await select("Labels").click();
  await option("Auto-apply").click();
  const request = page.waitForRequest(
    (req) =>
      req.url().endsWith("/api/graphql") &&
      req.postDataJSON()?.operationName === "WorkspaceTriageUpdate",
  );
  await save.click();
  expect((await request).postDataJSON().variables.input).toEqual({
    triageIntelligenceAssigneeMode: "DISABLED",
    triageIntelligenceLabelMode: "AUTO_APPLY",
  });
  await expect(page.getByText("Triage settings saved")).toBeVisible();
  await page.reload();
  await expect(select("Labels")).toContainText("Auto-apply");
  await expect(select("Assignee")).toContainText("Disabled");
  await expect(select("Project")).toContainText("Suggest only");
  await expect(select("Duplicate issues")).toContainText("Suggest only");
  const { report, label } = await graphqlRequest<{
    report: { id: string };
    label: { id: string; name: string };
  }>(
    page.request,
    `mutation {
      report:issueCreate(input:{title:"Quarterly billing fails"}){id}
      label:issueLabelCreate(input:{name:"Invoices",color:"#888888"}){id name}
    }`,
    {},
    headers,
  );
  await page.route("**/api/graphql", async (route) => {
    if (
      route.request().postDataJSON().operationName !==
      "IssueSuggestionsGenerate"
    )
      return route.continue();
    await graphqlRequest(
      page.request,
      `mutation($id:ID!,$label:ID!){
      issueUpdate(id:$id,input:{labelIdsToAdd:[$label]}){id}
    }`,
      { id: report.id, label: label.id },
      headers,
    );
    return route.fulfill({
      json: {
        data: {
          issueSuggestionsGenerate: {
            autoApplied: [
              {
                id: randomUUID(),
                type: "LABEL",
                suggestedLabel: label,
                suggestedAssignee: null,
                suggestedProject: null,
                suggestedIssue: null,
              },
            ],
          },
        },
      },
    });
  });
  const detail = url + "/issues/" + report.id;
  await page.goto(detail);
  await expect(
    page.getByText(/automatically applies changes to Labels/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Generate and apply" }).click();
  await expect(page.getByText("Invoices", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Applied automatically in this review"),
  ).toBeVisible();
  await expect(page.getByText("Add label Invoices")).toBeVisible();
  await expect(page.getByText("This review found no suggestions.")).toHaveCount(
    0,
  );
  await page.goto(url + "/settings/triage");
  for (const name of [
    "Project",
    "Labels",
    "Related issues",
    "Duplicate issues",
  ]) {
    await select(name).click();
    await option("Disabled").click();
  }
  await save.click();
  await expect(page.getByText("Triage settings saved")).toBeVisible();
  await page.goto(detail);
  await expect(page.getByText("Invoices", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Triage suggestions" }),
  ).toHaveCount(0);
});

test("auto-applies a duplicate after workspace opt-in and lets the reviewer undo it", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Duplicate detection");
  const headers = { "x-workspace": workspace.slug };
  const url = `/workspaces/${workspace.slug}`;
  await page.goto(url + "/settings/triage");
  const mode = page.getByRole("combobox", {
    name: "Duplicate issues",
    exact: true,
  });
  await mode.click();
  await page.getByRole("option", { name: "Auto-apply" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Triage settings saved")).toBeVisible();
  await page.reload();
  await expect(mode).toContainText("Auto-apply");
  const { report, original } = await graphqlRequest<{
    report: { id: string };
    original: { id: string; number: number; title: string };
  }>(
    page.request,
    `mutation {
    original:issueCreate(input:{title:"Invoice missing"}){id number title}
    report:issueCreate(input:{title:"Invoice not found"}){id}
  }`,
    {},
    headers,
  );
  let acceptedManually = false;
  await page.route("**/api/graphql", async (route) => {
    const { operationName } = route.request().postDataJSON();
    if (operationName === "IssueSuggestionAccept") acceptedManually = true;
    if (operationName !== "IssueSuggestionsGenerate") return route.continue();
    await graphqlRequest(
      page.request,
      `mutation($source:ID!,$target:ID!){
      issueRelationCreate(input:{type:DUPLICATE,issueId:$source,relatedIssueId:$target}){id}
    }`,
      { source: report.id, target: original.id },
      headers,
    );
    return route.fulfill({
      json: {
        data: {
          issueSuggestionsGenerate: {
            autoApplied: [
              {
                id: randomUUID(),
                type: "SIMILAR_ISSUE",
                suggestedIssue: original,
                suggestedLabel: null,
                suggestedAssignee: null,
                suggestedProject: null,
              },
            ],
          },
        },
      },
    });
  });
  await page.goto(url + "/issues/" + report.id);
  await expect(
    page.getByText(
      /attachments will move to the original issue and other suggestions will be skipped/,
    ),
  ).toBeVisible();
  const generate = page.getByRole("button", { name: "Generate and apply" });
  await generate.click();
  await expect(
    page.getByText("Automatically marked #2 as a duplicate of #1"),
  ).toBeVisible();
  await expect(
    page.getByRole("definition").filter({ hasText: "Duplicate" }),
  ).toBeVisible();
  const originalLabel = `#${original.number} · ${original.title}`;
  const duplicateOf = page
    .getByRole("definition")
    .filter({ hasText: originalLabel });
  await expect(duplicateOf).toBeVisible();
  await expect(duplicateOf.getByRole("link")).toHaveCount(0);
  await expect(
    page
      .getByRole("listitem")
      .getByRole("link", { name: originalLabel, exact: true }),
  ).toHaveAttribute("href", url + "/issues/" + original.id);
  await expect(generate).toHaveCount(0);
  expect(acceptedManually).toBe(false);
  await page.getByRole("button", { name: "Remove relation" }).click();
  await expect(
    page.getByRole("definition").filter({ hasText: "Backlog" }),
  ).toBeVisible();
  await expect(generate).toBeVisible();
});
