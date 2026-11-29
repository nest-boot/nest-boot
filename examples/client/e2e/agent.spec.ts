import { randomUUID } from "node:crypto";
import { v7 as uuidv7 } from "uuid";
import { expect, test } from "@playwright/test";

import { signInAsE2eAdministrator } from "./utils/auth";
import { createWorkspaceByApi } from "./utils/workspace";
import type { UIMessage } from "ai";

const uuidV7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type StoredMessage = UIMessage<
  unknown,
  {
    "project-created": { id: string; name: string };
  }
>;

test("keeps conversations across reloads and separates workspaces", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const first = await createWorkspaceByApi(page, "Agent workspace one");
  const second = await createWorkspaceByApi(
    page,
    "Agent " + randomUUID().slice(0, 8),
  );
  const projectId = uuidv7();
  const threads = new Map<
    string,
    {
      workspace: string;
      title: string | null;
      messages: Array<StoredMessage>;
    }
  >();
  await page.route("**/api/graphql", async (route) => {
    const request = route.request();
    const workspace = request.headers()["x-workspace"];
    const { operationName, variables } = request.postDataJSON() as {
      operationName: string;
      variables?: { id?: string; before?: string };
    };

    if (operationName === "WorkspaceAgentConversations") {
      const edges = [...threads]
        .filter(([, thread]) => thread.workspace === workspace)
        .map(([id, { title }]) => ({ node: { id, title } }));
      await route.fulfill({
        json: {
          data: {
            agentConversations: {
              edges,
              pageInfo: { hasNextPage: false, endCursor: null },
            },
          },
        },
      });
      return;
    }

    if (operationName === "CreateAgentConversation") {
      const id = uuidv7();
      threads.set(id, { workspace, title: null, messages: [] });
      await route.fulfill({
        json: { data: { createAgentConversation: { id } } },
      });
      return;
    }

    if (operationName === "AgentConversationHistory") {
      const id = variables?.id ?? "";
      const thread = threads.get(id);
      const older = variables?.before === "older";
      const messages = older
        ? Array.from({ length: 16 }, (_, index) => ({
            id: uuidv7(),
            role: "assistant",
            parts: [{ type: "text", text: `Earlier message ${index + 1}` }],
          }))
        : (thread?.messages ?? []);
      await route.fulfill({
        json: {
          data: {
            agentConversation:
              thread && thread.workspace === workspace
                ? {
                    id,
                    messages: {
                      edges: messages.map((node) => ({ node })),
                      pageInfo: {
                        startCursor: !older && messages.length ? "older" : null,
                        hasPreviousPage: !older && messages.length > 0,
                      },
                    },
                  }
                : null,
          },
        },
      });
      return;
    }

    await route.fallback();
  });

  await page.route("**/api/agent/chat", async (route) => {
    const request = route.request();
    const workspace = request.headers()["x-workspace"];
    const { memory, messages } = request.postDataJSON() as {
      memory: { thread: string };
      messages: [{ parts: [{ text: string }] }];
    };
    const threadId = memory.thread;
    const message = messages[0].parts[0].text;
    const thread = threads.get(threadId);
    if (!thread || thread.workspace !== workspace) {
      await route.fulfill({ status: 404 });
      return;
    }

    const assistantId = uuidv7();
    const confirmation = {
      type: "data-project-created",
      data: { id: projectId, name: "Launch" },
    } as const;
    const answer = "The project is ready.";
    thread.title ??= message;
    thread.messages.push(
      {
        id: uuidv7(),
        role: "user",
        parts: [{ type: "text", text: message }],
      },
      {
        id: assistantId,
        role: "assistant",
        parts: [{ type: "text", text: answer }, confirmation],
      },
    );
    const frames = [
      { type: "start", messageId: assistantId },
      { type: "text-start", id: "text" },
      { type: "text-delta", id: "text", delta: answer },
      { type: "text-end", id: "text" },
      confirmation,
      { type: "finish" },
    ];
    await route.fulfill({
      contentType: "text/event-stream",
      headers: { "x-vercel-ai-ui-message-stream": "v1" },
      body:
        frames
          .map((frame) => "data: " + JSON.stringify(frame) + "\n\n")
          .join("") + "data: [DONE]\n\n",
    });
  });

  await page.goto("/workspaces/" + first.slug);
  await page.getByRole("link", { name: "Workspace assistant" }).click();
  await page.getByRole("button", { name: "New conversation" }).click();
  const prompt = "Create the Launch project.";
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill(prompt);
  const firstThreadId = new URL(page.url()).searchParams.get("thread");
  expect(firstThreadId).toMatch(uuidV7);
  const [request] = await Promise.all([
    page.waitForRequest("**/api/agent/chat"),
    page.getByRole("button", { name: "Send", exact: true }).click(),
  ]);
  expect(request.headers()["x-workspace"]).toBe(first.slug);
  expect(request.postDataJSON()).toEqual({
    id: firstThreadId,
    trigger: "submit-message",
    memory: { thread: firstThreadId },
    messages: [
      {
        id: expect.stringMatching(uuidV7),
        role: "user",
        parts: [{ type: "text", text: prompt }],
      },
    ],
  });
  await expect(page.getByText("The project is ready.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Created project Launch" }),
  ).toHaveAttribute(
    "href",
    "/workspaces/" + first.slug + "/projects/" + projectId,
  );

  await page.getByRole("button", { name: "New conversation" }).click();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("thread"))
    .not.toBe(firstThreadId);
  await expect(page.getByRole("log")).toHaveCount(0);
  await page.getByRole("button", { name: prompt, exact: true }).click();
  await expect(page.getByRole("log")).toContainText(prompt);
  await page.reload();
  await expect(page.getByRole("log")).toContainText("The project is ready.");
  await expect(
    page.getByRole("link", { name: "Created project Launch" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Load older messages" }).click();
  await expect(page.getByRole("log")).toContainText("Earlier message 1");
  await expect(
    page.getByText("The project is ready.", { exact: true }),
  ).toBeInViewport();

  await page.getByRole("button", { name: /^Workspace and account:/ }).click();
  await page
    .getByRole("menuitemradio", { name: second.name, exact: true })
    .click();
  await expect(page).toHaveURL(
    new RegExp("/workspaces/" + second.slug + "/?$"),
  );
  const assistant = page.getByRole("link", { name: "Workspace assistant" });
  await expect(assistant).toHaveAttribute(
    "href",
    "/workspaces/" + second.slug + "/agent",
  );
  await assistant.click();
  await expect(
    page.getByRole("button", { name: prompt, exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("log")).toHaveCount(0);

  await page.evaluate(() => localStorage.setItem("i18nextLng", "zh"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "工作区助手" })).toBeVisible();
  await page.getByRole("button", { name: "新建会话" }).click();
  const followUp = "为平台团队创建一个名为发布准备的项目。";
  await page.getByRole("textbox", { name: "消息", exact: true }).fill(followUp);
  const secondThreadId = new URL(page.url()).searchParams.get("thread");
  expect(secondThreadId).toMatch(uuidV7);
  const [switchedRequest] = await Promise.all([
    page.waitForRequest("**/api/agent/chat"),
    page.getByRole("button", { name: "发送", exact: true }).click(),
  ]);
  expect(switchedRequest.headers()["x-workspace"]).toBe(second.slug);
  expect(switchedRequest.postDataJSON()).toEqual({
    id: secondThreadId,
    trigger: "submit-message",
    memory: { thread: secondThreadId },
    messages: [
      {
        id: expect.stringMatching(uuidV7),
        role: "user",
        parts: [{ type: "text", text: followUp }],
      },
    ],
  });
  await expect(
    page.getByRole("link", { name: "已创建项目 Launch" }),
  ).toBeVisible();
});
