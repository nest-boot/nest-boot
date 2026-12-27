# Agents, `@MastraAuthorize` Tools, Streaming Chat & MikroORM Memory

## 1. Domain-Service-Backed Tool (`src/app/issue/tools/create-issue.tool.ts`)

Derive strict Zod tool inputs from your `@nest-boot/validator` DTOs and delegate execution to the owning domain Service:

```ts
import { Workspace } from "@nest-boot/auth";
import { BaseTool, MastraAuthorize } from "@nest-boot/mastra";
import { RequestContext } from "@nest-boot/request-context";
import { toZodSchema } from "@nest-boot/validator";
import { Injectable } from "@nestjs/common";
import { z } from "zod";

import { IssueCreateInput } from "../dtos/issue-create.input.js";
import { Issue } from "../entities/issue.entity.js";
import { IssueService } from "../services/issue.service.js";

const inputSchema = toZodSchema(IssueCreateInput).strict();
const outputSchema = z.object({
  id: z.uuid(),
  number: z.int(),
  title: z.string(),
});

@MastraAuthorize("create", Issue)
@Injectable()
export class CreateIssueTool extends BaseTool({
  description: "Create an issue in the current workspace.",
  inputSchema,
  outputSchema,
}) {
  constructor(private readonly issueService: IssueService) {
    super();
  }

  async execute(input: z.infer<typeof inputSchema>) {
    const workspace = RequestContext.current().get(Workspace) ?? null;
    const issue = await this.issueService.createIssue(workspace, input);
    return {
      id: issue.id,
      number: issue.number,
      title: issue.title,
    };
  }
}
```

## 2. Main Agent (`src/app/agent/agents/main.agent.ts`)

In this example, `IssueModule` registers and exports `CreateIssueTool`. `AgentModule` imports `IssueModule` for the tool and `MastraModule` for the `Mastra` instance used by `streamChat`. `MainAgent` receives the same tool singleton that Studio can run independently.

```ts
import { handleChatStream } from "@mastra/ai-sdk";
import { Mastra } from "@mastra/core/mastra";
import { createSkill } from "@mastra/core/skills";
import { ConfigService } from "@nest-boot/config";
import { BaseAgent } from "@nest-boot/mastra";
import { Injectable } from "@nestjs/common";

import { AgentSkillService } from "@/app/agent-skill/services/agent-skill.service.js";
import { CreateIssueTool } from "@/app/issue/tools/create-issue.tool.js";

@Injectable()
export class MainAgent extends BaseAgent({
  name: "Workspace Assistant",
}) {
  constructor(
    configService: ConfigService,
    private readonly mastra: Mastra,
    createIssueTool: CreateIssueTool,
    agentSkillService: AgentSkillService,
  ) {
    super({
      instructions: "Help members inspect and manage workspace resources.",
      model: configService.get("AGENT_MODEL", "google/gemini-4-hydrogen"),
      tools: [createIssueTool],
      skills: async () => {
        const visible = await agentSkillService.listForAgent();
        return visible.map((s) =>
          createSkill({
            name: s.name,
            description: s.description,
            instructions: s.instructions,
          }),
        );
      },
    });
  }

  async streamChat(options: {
    message: {
      id: string;
      role: "user";
      parts: [{ type: "text"; text: string }];
    };
    threadId: string;
    resourceId: string;
    abortSignal: AbortSignal;
  }) {
    return await handleChatStream({
      mastra: this.mastra,
      agentId: this.id,
      version: "v7",
      params: {
        messages: [options.message],
        abortSignal: options.abortSignal,
        maxSteps: 5,
        memory: {
          thread: options.threadId,
          resource: options.resourceId,
        },
      },
    });
  }
}
```

In Project Manager, `MainAgent` delegates through `ReviewTriageTool`. Its `TriageAgent` runs with a bounded step count, the caller’s read tools and no conversation memory. This keeps the review out of the UUID-backed thread store that automatic Mastra delegation can inherit. Forward the abort signal. Keep writes on a separate authorized tool that calls the domain service.

### Structured reviews

In Project Manager, `TriageSuggestionsResolver` requests data from the same read-only agent used for chat. Configure `structuredOutput` per call so `ReviewTriageTool` can still return prose. Use the existing domain schema for the complete output, including the discriminated union of suggestion types.

```ts
import { issueSuggestionsSchema } from "@/app/issue/schemas/issue-suggestion.schema.js";

import type { TriageAgent } from "../agents/triage.agent.js";

export async function generateSuggestions(
  agent: TriageAgent,
  prompt: string,
  abortSignal: AbortSignal,
) {
  const result = await agent.generate(prompt, {
    structuredOutput: {
      schema: issueSuggestionsSchema,
      errorStrategy: "strict",
    },
    abortSignal,
  });
  return result.object.suggestions;
}
```

Read the revision before generation. Only publish after generation succeeds. The service checks the revision, workspace, permissions and target IDs inside its transaction. A successful empty array clears the reviewed suggestions. A model failure must preserve them. Never substitute an empty array for a failed review.

In the regression test, give the agent a valid `object` and unrelated `text`. Verify that the caller passes the Zod schema to Mastra and publishes the returned suggestions. Exercise malformed output through the model fixture so the real Mastra validator runs.

## 3. Workflow Construction Invariant (`workflows/*.workflow.ts`)

When composing `BaseStep` classes inside a `BaseWorkflow`, always finalize the graph with `this.commit()` in `constructor`:

```ts
import { BaseWorkflow } from "@nest-boot/mastra";
import { Injectable } from "@nestjs/common";
import { z } from "zod";

import { ClassifyStep } from "../steps/classify.step.js";

@Injectable()
export class TriageWorkflow extends BaseWorkflow({
  id: "triage-workflow",
  inputSchema: z.object({ issueId: z.uuid() }),
  outputSchema: z.object({ routed: z.boolean() }),
}) {
  constructor(classifyStep: ClassifyStep) {
    super();
    this.then(classifyStep).commit();
  }
}
```

## 4. Streaming Controller Hygiene (`controllers/agent.controller.ts`)

- Combine `res.once("close")` (`!res.writableEnded`) with `AbortSignal.timeout(60_000)` via `AbortSignal.any([...])` so dropped browser tabs immediately cancel in-flight LLM token generation and tool calls.
- Set `res.setHeader("X-Accel-Buffering", "no")` and return `X-Agent-Thread-Id` before piping via `pipeUIMessageStreamToResponse({ response: res, stream })`.
- Note on database privileges: Mastra's built-in Postgres observability exporter uses schema `"mastra"` (`DatabaseModule` already ignores `"mastra"` in `schemaGenerator.ignoreSchema` so MikroORM migrations do not drop Mastra's internal tables).
