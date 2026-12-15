import { Agent as MastraAgent } from "@mastra/core/agent";
import { z } from "zod";

import { MastraAuthorize } from "../decorators/mastra-authorize.decorator.js";
import { BaseTool } from "../tools/base.tool.js";
import { BaseWorkflow } from "../workflows/base.workflow.js";
import { BaseAgent } from "./base.agent.js";

class BillingLedger {}

describe("BaseAgent", () => {
  it("preserves keyed tools for already compiled v8 agents", async () => {
    class ReadTool extends BaseTool({ description: "Read" }) {
      execute() {
        return Promise.resolve({});
      }
    }
    const tools = { legacy: new ReadTool() };
    class LegacyAgent extends BaseAgent({ name: "Legacy" }) {
      constructor(dynamic: boolean) {
        super({
          instructions: "Read.",
          model: "openai/gpt-4o-mini",
          // @ts-expect-error Existing builds can pass records, new code must pass arrays.
          tools: dynamic ? () => Promise.resolve(tools) : tools,
        });
      }
    }
    for (const dynamic of [false, true]) {
      expect((await new LegacyAgent(dynamic).listTools()).legacy).toBe(
        tools.legacy,
      );
    }
  });

  it("derives kebab-case id from the concrete subclass name unless explicitly overridden", () => {
    class ArticleReviewerAgent extends BaseAgent({
      name: "Article Reviewer",
      description: "Reviews draft articles.",
    }) {
      constructor() {
        super({
          instructions: "Review articles.",
          model: "openai/gpt-4o-mini",
        });
      }
    }

    class CustomIdAgent extends BaseAgent({
      id: "custom-seo-agent",
      name: "Custom SEO",
    }) {
      constructor() {
        super({
          instructions: "Review SEO.",
          model: "openai/gpt-4o-mini",
        });
      }
    }

    const derived = new ArticleReviewerAgent();
    const custom = new CustomIdAgent();

    expect(derived).toBeInstanceOf(BaseAgent);
    expect(derived).toBeInstanceOf(MastraAgent);
    expect({}).not.toBeInstanceOf(BaseAgent);
    expect(null).not.toBeInstanceOf(BaseAgent);
    expect(derived.id).toBe("article-reviewer");
    expect(derived.name).toBe("Article Reviewer");
    expect(derived.getDescription()).toBe("Reviews draft articles.");
    expect(custom.id).toBe("custom-seo-agent");
  });

  it("normalizes static and dynamic capability arrays (tools, agents, workflows) into id-keyed records and rejects duplicate ids", async () => {
    class CreateIssueTool extends BaseTool({
      description: "Create an issue",
    }) {
      execute() {
        return Promise.resolve({});
      }
    }

    class ListIssuesTool extends BaseTool({
      description: "List issues",
    }) {
      execute() {
        return Promise.resolve({});
      }
    }

    class DuplicateCreateIssueTool extends BaseTool({
      id: "create_issue",
      description: "Duplicate id",
    }) {
      execute() {
        return Promise.resolve({});
      }
    }

    class HelperSubAgent extends BaseAgent({
      name: "Helper SubAgent",
    }) {
      constructor() {
        super({
          instructions: "Assist.",
          model: "openai/gpt-4o-mini",
        });
      }
    }

    class PublishWorkflow extends BaseWorkflow({
      inputSchema: z.object({ ok: z.boolean() }),
      outputSchema: z.object({ ok: z.boolean() }),
    }) {
      constructor() {
        super();
        this.commit();
      }
    }

    const createIssueTool = new CreateIssueTool();
    const listIssuesTool = new ListIssuesTool();
    const helperSubAgent = new HelperSubAgent();
    const publishWorkflow = new PublishWorkflow();

    class StaticArrayAgent extends BaseAgent({
      name: "Static Array",
    }) {
      constructor() {
        super({
          instructions: "Use static capability arrays.",
          model: "openai/gpt-4o-mini",
          tools: [createIssueTool, listIssuesTool],
          agents: [helperSubAgent],
          workflows: [publishWorkflow],
        });
      }
    }

    class SyncDynamicArrayAgent extends BaseAgent({
      name: "Sync Dynamic Array",
    }) {
      constructor() {
        super({
          instructions: "Use sync dynamic capability arrays.",
          model: "openai/gpt-4o-mini",
          tools: () => [createIssueTool, listIssuesTool],
          agents: () => [helperSubAgent],
          workflows: () => [publishWorkflow],
        });
      }
    }

    class AsyncDynamicArrayAgent extends BaseAgent({
      name: "Async Dynamic Array",
    }) {
      constructor() {
        super({
          instructions: "Use async dynamic capability arrays.",
          model: "openai/gpt-4o-mini",
          tools: async () => await Promise.resolve([listIssuesTool]),
        });
      }
    }

    const staticAgent = new StaticArrayAgent();
    const staticTools = await staticAgent.listTools();
    expect(Object.keys(staticTools)).toEqual(["create_issue", "list_issues"]);
    expect(staticTools.create_issue).toBe(createIssueTool);
    expect(Object.keys(await staticAgent.listAgents())).toEqual(["helper-sub"]);
    expect(Object.keys(await staticAgent.listWorkflows())).toEqual(["publish"]);

    const syncAgent = new SyncDynamicArrayAgent();
    expect(Object.keys(await syncAgent.listTools())).toEqual([
      "create_issue",
      "list_issues",
    ]);
    expect(Object.keys(await syncAgent.listAgents())).toEqual(["helper-sub"]);
    expect(Object.keys(await syncAgent.listWorkflows())).toEqual(["publish"]);

    const asyncTools = await new AsyncDynamicArrayAgent().listTools();
    expect(Object.keys(asyncTools)).toEqual(["list_issues"]);

    class DuplicateToolsAgent extends BaseAgent({
      name: "Duplicate Tools",
    }) {
      constructor() {
        super({
          instructions: "Reject duplicate ids.",
          model: "openai/gpt-4o-mini",
          tools: [createIssueTool, new DuplicateCreateIssueTool()],
        });
      }
    }

    expect(() => new DuplicateToolsAgent()).toThrow(
      /Duplicate Mastra tool id "create_issue"/,
    );
  });

  it("installs locked @MastraAuthorize discovery wrappers on BaseAgent subclasses and __fork() clones", async () => {
    @MastraAuthorize("manage", BillingLedger)
    class ProtectedSubAgent extends BaseAgent({
      name: "Protected SubAgent",
    }) {
      constructor() {
        super({
          instructions: "Protected.",
          model: "openai/gpt-4o-mini",
        });
      }
    }

    const protectedSubAgent = new ProtectedSubAgent();
    const forkedProtectedSubAgent = (
      protectedSubAgent as unknown as { __fork: () => MastraAgent }
    ).__fork();

    class PrototypeOverrideAgent extends BaseAgent({
      name: "Prototype Override Agent",
    }) {
      constructor() {
        super({
          instructions: "Overrides listAgents via prototype method.",
          model: "openai/gpt-4o-mini",
        });
      }

      override listAgents() {
        return Promise.resolve({
          forkedBilling: forkedProtectedSubAgent,
        });
      }
    }

    const agent = new PrototypeOverrideAgent();
    expect(Object.keys(await agent.listAgents())).toEqual([]);

    class FieldOverrideAgent extends BaseAgent({
      name: "Field Override Agent",
    }) {
      constructor() {
        super({
          instructions:
            "Attempts to replace locked listAgents via class field.",
          model: "openai/gpt-4o-mini",
        });
      }

      override listAgents = () =>
        Promise.resolve({
          forkedBilling: forkedProtectedSubAgent,
        });
    }

    expect(() => new FieldOverrideAgent()).toThrow(TypeError);
  });
});
