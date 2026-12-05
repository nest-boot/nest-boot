import { Agent as MastraAgent } from "@mastra/core/agent";
import { RequestContext as MastraRequestContext } from "@mastra/core/request-context";
import { createTool } from "@mastra/core/tools";
import { AuthAbility, type AuthPredicateContext } from "@nest-boot/auth";
import { RequestContext } from "@nest-boot/request-context";
import { type ExecutionContext, Injectable } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { z } from "zod";

import {
  BaseAgent,
  BaseStep,
  BaseTool,
  BaseWorkflow,
  MastraAuthorize,
  MastraManager,
  MastraModule,
} from "../../src/index.js";

class Article {
  constructor(
    readonly id: string,
    readonly tenant: string,
  ) {}
}

class BillingLedger {}
class RefundOrder {}

interface MockModelToolDef {
  name: string;
}

/**
 * Creates an in-memory AI SDK V2 mock language model that records exposed tool names.
 * @param recordedToolNames - Destination list receiving exposed tool names per call
 * @returns LanguageModelV2 compatible mock
 */
function createRecordingMockModel(recordedToolNames: string[][]) {
  return {
    specificationVersion: "v2" as const,
    provider: "mock-provider",
    modelId: "mock-model",
    supportedUrls: {},
    doGenerate: (opts: { tools?: MockModelToolDef[] }) => {
      recordedToolNames.push((opts.tools ?? []).map((t) => t.name));
      return Promise.resolve({
        content: [{ type: "text" as const, text: "done" }],
        finishReason: "stop" as const,
        usage: { inputTokens: 5, outputTokens: 2, totalTokens: 7 },
        warnings: [],
      });
    },
    doStream: () => {
      throw new Error("Streaming not used in E2E test");
    },
  };
}

/**
 * Builds an `AuthAbility` matching the test permission grants.
 * @param permissions - Effective permission grants for the caller
 * @returns Configured `AuthAbility` instance
 */
function buildTestAbility(permissions: string[]): AuthAbility {
  const rules: ConstructorParameters<typeof AuthAbility>[0] = [];
  if (permissions.includes("article:read")) {
    rules.push({
      action: "read",
      subject: Article,
      conditions: { tenant: "acme" },
    });
  }
  if (permissions.includes("article:update")) {
    rules.push({ action: "update", subject: Article });
  }
  if (permissions.includes("billing:manage")) {
    rules.push({ action: "manage", subject: BillingLedger });
  }
  if (permissions.includes("refund:create")) {
    rules.push({ action: "create", subject: RefundOrder });
  }
  return new AuthAbility(rules);
}

/**
 * Runs an async callback inside a real `RequestContext` initialized with the supplied identity.
 * @param identity - Optional user ID and permission grants (`null` for anonymous HTTP caller)
 * @param fn - Callback executed inside the request context
 * @returns Resolved callback value
 */
async function runWithIdentity<T>(
  identity: { userId: string; permissions: string[] } | null,
  fn: () => Promise<T>,
): Promise<T> {
  return await RequestContext.run(
    () => {
      if (identity) {
        RequestContext.set(AuthAbility, buildTestAbility(identity.permissions));
      }
      return fn();
    },
    { type: "http" },
  );
}

const ORIGINAL_ENV = {
  DATABASE_URL: process.env.DATABASE_URL,
  MASTRA_DATABASE_URL: process.env.MASTRA_DATABASE_URL,
  MASTRA_CLICKHOUSE_URL: process.env.MASTRA_CLICKHOUSE_URL,
};

describe("Agent @MastraAuthorize discovery filtering (e2e)", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
    delete process.env.MASTRA_DATABASE_URL;
    delete process.env.MASTRA_CLICKHOUSE_URL;
  });

  afterEach(() => {
    for (const [key, val] of Object.entries(ORIGINAL_ENV)) {
      if (val === undefined) {
        Reflect.deleteProperty(process.env, key);
      } else {
        process.env[key] = val;
      }
    }
  });

  it("filters @MastraAuthorize-protected tools, toolsets, clientTools, sub-agents, and workflows while keeping unannotated primitives and direct NestJS calls unrestricted", async () => {
    const recordedSupervisorTools: string[][] = [];
    const recordedSubAgentTools: string[][] = [];
    const dynamicCallbackSpy = vi.fn();

    @Injectable()
    class TenantDirectoryService {
      readonly circularSelf: TenantDirectoryService = this;

      resolveArticle(tenant: string): Article {
        return new Article("art-1", tenant);
      }
    }

    @Injectable()
    class PublicEchoTool extends BaseTool({
      description: "Echoes text for any caller including background jobs",
      inputSchema: z.object({ text: z.string() }),
      outputSchema: z.object({ echoed: z.string() }),
    }) {
      constructor(readonly tenantDirectoryService: TenantDirectoryService) {
        super();
      }

      execute(input: { text: string }) {
        return Promise.resolve({ echoed: input.text });
      }
    }

    @MastraAuthorize("read", Article)
    @MastraAuthorize("update", Article)
    @Injectable()
    class PublishArticleTool extends BaseTool({
      description: "Requires both article:read and article:update",
      inputSchema: z.object({ title: z.string() }),
      outputSchema: z.object({ published: z.string() }),
    }) {
      execute(input: { title: string }) {
        return Promise.resolve({ published: input.title });
      }
    }

    @MastraAuthorize(
      (
        { ability, instance }: AuthPredicateContext<TenantScopedArticleTool>,
        options?: { requestContext?: MastraRequestContext },
      ) => {
        const tenant = String(
          options?.requestContext?.get("tenant") ?? "other",
        );
        dynamicCallbackSpy(tenant);
        return ability.can(
          "read",
          instance.tenantDirectoryService.resolveArticle(tenant),
        );
      },
    )
    @Injectable()
    class TenantScopedArticleTool extends BaseTool({
      description: "Reads tenant-scoped articles",
      outputSchema: z.object({ ok: z.boolean() }),
    }) {
      constructor(readonly tenantDirectoryService: TenantDirectoryService) {
        super();
      }

      execute() {
        return Promise.resolve({ ok: true });
      }
    }

    @Injectable()
    class GeneralHelperAgent extends BaseAgent {
      constructor() {
        super({
          name: "General Helper",
          instructions: "Unrestricted sub-agent.",
          model: createRecordingMockModel(recordedSubAgentTools),
        });
      }
    }

    @MastraAuthorize("manage", BillingLedger)
    @Injectable()
    class BillingSpecialistAgent extends BaseAgent {
      constructor(
        publicEchoTool: PublicEchoTool,
        publishArticleTool: PublishArticleTool,
      ) {
        super({
          name: "Billing Specialist",
          instructions: "Handles billing tasks.",
          model: createRecordingMockModel(recordedSubAgentTools),
          tools: {
            publicEcho: publicEchoTool,
            publishArticle: publishArticleTool,
          },
        });
      }
    }

    @Injectable()
    class FormatStep extends BaseStep({
      inputSchema: z.object({ amount: z.number() }),
      outputSchema: z.object({ refunded: z.number() }),
    }) {
      execute({ inputData }: { inputData: { amount: number } }) {
        return Promise.resolve({ refunded: inputData.amount });
      }
    }

    @Injectable()
    class SummaryWorkflow extends BaseWorkflow({
      inputSchema: z.object({ amount: z.number() }),
      outputSchema: z.object({ refunded: z.number() }),
    }) {
      constructor(formatStep: FormatStep) {
        super();
        this.then(formatStep).commit();
      }
    }

    @MastraAuthorize("create", RefundOrder)
    @Injectable()
    class RefundWorkflow extends BaseWorkflow({
      inputSchema: z.object({ amount: z.number() }),
      outputSchema: z.object({ refunded: z.number() }),
    }) {
      constructor(formatStep: FormatStep) {
        super();
        this.then(formatStep).commit();
      }
    }

    const plainFunctionalTool = createTool({
      id: "plain-calc",
      description: "Plain functional tool",
      execute: () => Promise.resolve({ sum: 2 }),
    });

    @Injectable()
    class SupervisorAgent extends BaseAgent {
      constructor(
        publicEchoTool: PublicEchoTool,
        publishArticleTool: PublishArticleTool,
        tenantScopedArticleTool: TenantScopedArticleTool,
        generalHelperAgent: GeneralHelperAgent,
        billingSpecialistAgent: BillingSpecialistAgent,
        summaryWorkflow: SummaryWorkflow,
        refundWorkflow: RefundWorkflow,
      ) {
        super({
          name: "Supervisor Agent",
          instructions: "Coordinate tools, sub-agents, and workflows.",
          model: createRecordingMockModel(recordedSupervisorTools),
          tools: {
            publicEcho: publicEchoTool,
            publishArticle: publishArticleTool,
            tenantArticle: tenantScopedArticleTool,
            plainCalc: plainFunctionalTool,
          },
          agents: {
            generalHelper: generalHelperAgent,
            billingSpecialist: billingSpecialistAgent,
          },
          workflows: {
            summaryWorkflow,
            refundWorkflow,
          },
        });
      }
    }

    const moduleRef = await Test.createTestingModule({
      imports: [MastraModule],
      providers: [
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (ctx: ExecutionContext) =>
              Boolean(
                ctx.switchToHttp().getRequest<{ headers: object }>().headers,
              ),
          },
        },
        TenantDirectoryService,
        PublicEchoTool,
        PublishArticleTool,
        TenantScopedArticleTool,
        GeneralHelperAgent,
        BillingSpecialistAgent,
        FormatStep,
        SummaryWorkflow,
        RefundWorkflow,
        SupervisorAgent,
      ],
    }).compile();

    await moduleRef.init();

    try {
      const manager = moduleRef.get(MastraManager);
      const supervisor = moduleRef.get(SupervisorAgent);
      const billingAgent = moduleRef.get(BillingSpecialistAgent);
      const publicEchoTool = moduleRef.get(PublicEchoTool);
      const publishArticleTool = moduleRef.get(PublishArticleTool);
      const refundWorkflow = moduleRef.get(RefundWorkflow);

      expect(manager.getTools()).toEqual(
        expect.arrayContaining([publicEchoTool, publishArticleTool]),
      );
      expect(() => JSON.stringify({ ...publicEchoTool })).not.toThrow();

      // Outside RequestContext: unannotated visible, @MastraAuthorize hidden, direct programmatic calls succeed
      const syncAgents = supervisor.listAgents();
      expect(syncAgents).not.toBeInstanceOf(Promise);
      expect(Object.keys(syncAgents)).toEqual(["generalHelper"]);
      expect(Object.keys(await supervisor.listTools())).toEqual([
        "publicEcho",
        "plainCalc",
      ]);
      expect(Object.keys(await supervisor.listWorkflows())).toEqual([
        "summaryWorkflow",
      ]);
      expect(dynamicCallbackSpy).not.toHaveBeenCalled();

      expect(await publishArticleTool.execute({ title: "Internal" })).toEqual({
        published: "Internal",
      });
      const run = await refundWorkflow.createRun();
      const wfResult = await run.start({ inputData: { amount: 50 } });
      expect(wfResult.status).toBe("success");

      // Anonymous HTTP RequestContext
      await runWithIdentity(null, async () => {
        recordedSupervisorTools.length = 0;
        await supervisor.generate("What can you do?", {
          toolsets: {
            extraToolset: {
              extraProtected: publishArticleTool,
              extraPublic: publicEchoTool,
            },
          },
          clientTools: {
            clientProtected: publishArticleTool,
            clientPublic: publicEchoTool,
          },
        });
        expect(recordedSupervisorTools[0]).toEqual(
          expect.arrayContaining([
            "publicEcho",
            "plainCalc",
            "extraPublic",
            "clientPublic",
            "agent-generalHelper",
            "workflow-summaryWorkflow",
          ]),
        );
        expect(recordedSupervisorTools[0]).not.toContain("publishArticle");
        expect(recordedSupervisorTools[0]).not.toContain("extraProtected");
        expect(recordedSupervisorTools[0]).not.toContain("clientProtected");
        expect(recordedSupervisorTools[0]).not.toContain("tenantArticle");
        expect(recordedSupervisorTools[0]).not.toContain(
          "agent-billingSpecialist",
        );
        expect(recordedSupervisorTools[0]).not.toContain(
          "workflow-refundWorkflow",
        );
        expect(dynamicCallbackSpy).not.toHaveBeenCalled();
      });

      // Reader in tenant "acme"
      await runWithIdentity(
        { userId: "reader-1", permissions: ["article:read"] },
        async () => {
          const acmeCtx = new MastraRequestContext();
          acmeCtx.set("tenant", "acme");
          expect(
            Object.keys(
              await supervisor.listTools({ requestContext: acmeCtx }),
            ),
          ).toEqual(["publicEcho", "tenantArticle", "plainCalc"]);
          expect(dynamicCallbackSpy).toHaveBeenCalledWith("acme");

          const wrongTenantCtx = new MastraRequestContext();
          wrongTenantCtx.set("tenant", "other-tenant");
          const filteredTools = await supervisor.listTools({
            requestContext: wrongTenantCtx,
          });
          expect(Object.keys(filteredTools)).toEqual([
            "publicEcho",
            "plainCalc",
          ]);
          expect(Object.getPrototypeOf(filteredTools)).toBeNull();
          expect("toString" in filteredTools).toBe(false);
        },
      );

      // Admin with all permissions
      await runWithIdentity(
        {
          userId: "admin-1",
          permissions: [
            "article:read",
            "article:update",
            "billing:manage",
            "refund:create",
          ],
        },
        async () => {
          const acmeCtx = new MastraRequestContext();
          acmeCtx.set("tenant", "acme");

          recordedSupervisorTools.length = 0;
          await supervisor.generate("Run full suite", {
            requestContext: acmeCtx,
            toolsets: {
              extraToolset: { extraProtected: publishArticleTool },
            },
            clientTools: {
              clientProtected: publishArticleTool,
            },
          });
          expect(recordedSupervisorTools[0]).toEqual(
            expect.arrayContaining([
              "publicEcho",
              "publishArticle",
              "tenantArticle",
              "plainCalc",
              "extraProtected",
              "clientProtected",
              "agent-generalHelper",
              "agent-billingSpecialist",
              "workflow-summaryWorkflow",
              "workflow-refundWorkflow",
            ]),
          );

          const forked = (
            supervisor as unknown as { __fork: () => MastraAgent }
          ).__fork();
          expect(
            Object.keys(await forked.listAgents({ requestContext: acmeCtx })),
          ).toEqual(["generalHelper", "billingSpecialist"]);
        },
      );

      // Recursive sub-agent filtering
      await runWithIdentity(
        { userId: "billing-only", permissions: ["billing:manage"] },
        async () => {
          recordedSubAgentTools.length = 0;
          await billingAgent.generate("Process invoice");
          expect(recordedSubAgentTools[0]).toEqual(["publicEcho"]);
          expect(recordedSubAgentTools[0]).not.toContain("publishArticle");
        },
      );
    } finally {
      await moduleRef.close();
    }
  });
});
