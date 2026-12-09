import { Agent as MastraAgent } from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import { InMemoryStore } from "@mastra/core/storage";
import {
  Workflow as MastraWorkflow,
  type WorkflowFinishCallbackResult,
  type WorkflowStartCallbackInfo,
} from "@mastra/core/workflows";
import { MastraService } from "@mastra/nestjs";
import { MastraStorageExporter, Observability } from "@mastra/observability";
import { PostgresStore } from "@mastra/pg";
import { type CanActivate, Injectable, Module, Scope } from "@nestjs/common";
import { ModulesContainer } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { z } from "zod";

import {
  BaseAgent,
  BaseStep,
  BaseTool,
  BaseWorkflow,
  DEFAULT_MASTRA_SERVER_PREFIX,
  MastraController,
  MastraManager,
  MastraModule,
} from "../../src/index.js";

@Injectable()
class WriterAgent extends BaseAgent({
  name: "Writer Agent",
}) {
  constructor() {
    super({
      instructions: "Help draft articles.",
      model: "openai/gpt-4o-mini",
    });
  }
}

@Injectable()
class SeoReviewerAgent extends BaseAgent({
  id: "seo-reviewer",
  name: "SEO Reviewer",
}) {
  constructor() {
    super({
      instructions: "Review SEO metadata.",
      model: "openai/gpt-4o-mini",
    });
  }
}

@Injectable()
class DirectMastraAgent extends MastraAgent {
  constructor() {
    super({
      id: "direct-agent",
      name: "Direct Agent",
      instructions: "Direct subclass of Mastra Agent.",
      model: "openai/gpt-4o-mini",
    });
  }
}

@Injectable()
class SummarizeArticleStep extends BaseStep({
  inputSchema: z.object({ title: z.string() }),
  outputSchema: z.object({ summary: z.string() }),
}) {
  private readonly prefix = "Summary: ";

  execute({ inputData }: { inputData: { title: string } }) {
    return Promise.resolve({ summary: `${this.prefix}${inputData.title}` });
  }
}

@Injectable()
class FormatSummaryStep extends BaseStep({
  inputSchema: z.object({ summary: z.string() }),
  outputSchema: z.object({ formatted: z.string() }),
}) {
  execute({ inputData }: { inputData: { summary: string } }) {
    return Promise.resolve({ formatted: `[${inputData.summary}]` });
  }
}

@Injectable()
class ArticlePublishWorkflow extends BaseWorkflow({
  description: "Summarizes and formats article titles.",
  inputSchema: z.object({ title: z.string() }),
  outputSchema: z.object({ formatted: z.string() }),
}) {
  readonly lifecycleEvents: string[] = [];

  constructor(
    summarizeArticleStep: SummarizeArticleStep,
    formatSummaryStep: FormatSummaryStep,
  ) {
    super();

    this.then(summarizeArticleStep).then(formatSummaryStep).commit();
  }

  override onStart(info: WorkflowStartCallbackInfo): void {
    this.lifecycleEvents.push(`start:${info.workflowId}`);
  }

  override onFinish(result: WorkflowFinishCallbackResult): void {
    this.lifecycleEvents.push(`finish:${result.status}`);
  }
}

@Injectable()
class CustomIdWorkflow extends BaseWorkflow({
  id: "custom-review-flow",
  inputSchema: z.object({ title: z.string() }),
  outputSchema: z.object({ summary: z.string() }),
}) {
  constructor(summarizeArticleStep: SummarizeArticleStep) {
    super();
    this.then(summarizeArticleStep).commit();
  }
}

@Injectable()
class KeywordLookupTool extends BaseTool({
  description: "Looks up keywords",
  inputSchema: z.object({ q: z.string() }),
  outputSchema: z.object({ found: z.string() }),
}) {
  execute(input: { q: string }) {
    return Promise.resolve({ found: input.q });
  }
}

@Module({
  providers: [
    WriterAgent,
    KeywordLookupTool,
    SummarizeArticleStep,
    FormatSummaryStep,
    ArticlePublishWorkflow,
  ],
  exports: [
    WriterAgent,
    KeywordLookupTool,
    SummarizeArticleStep,
    FormatSummaryStep,
    ArticlePublishWorkflow,
  ],
})
class WriterFeatureModule {}

@Module({
  imports: [WriterFeatureModule],
  providers: [SeoReviewerAgent, DirectMastraAgent, CustomIdWorkflow],
  exports: [SeoReviewerAgent, DirectMastraAgent, CustomIdWorkflow],
})
class ReviewFeatureModule {}

describe("MastraModule provider discovery & storage (e2e)", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", undefined);
    vi.stubEnv("MASTRA_DATABASE_URL", undefined);
    vi.stubEnv("MASTRA_CLICKHOUSE_URL", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("auto-discovers Tool, Agent, and Workflow providers and invokes workflow lifecycle hooks", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [MastraModule, WriterFeatureModule, ReviewFeatureModule],
    }).compile();

    await moduleRef.init();

    try {
      const mastra = moduleRef.get(Mastra);
      const mastraService = moduleRef.get(MastraService);
      const manager = moduleRef.get(MastraManager);
      const writerAgent = moduleRef.get(WriterAgent);
      const seoAgent = moduleRef.get(SeoReviewerAgent);
      const directAgent = moduleRef.get(DirectMastraAgent);
      const keywordTool = moduleRef.get(KeywordLookupTool);
      const summarizeStep = moduleRef.get(SummarizeArticleStep);
      const publishWorkflow = moduleRef.get(ArticlePublishWorkflow);
      const customWorkflow = moduleRef.get(CustomIdWorkflow);

      expect(mastraService.getMastra()).toBe(mastra);
      expect(mastraService.getOptions().prefix).toBe(
        DEFAULT_MASTRA_SERVER_PREFIX,
      );
      expect(() =>
        moduleRef.get(MastraController, { strict: false }),
      ).toThrow();
      expect(mastra.getStorage()).toBeInstanceOf(InMemoryStore);
      expect(mastra.observability).toBeInstanceOf(Observability);
      expect(z.uuidv7().safeParse(mastra.generateId()).success).toBe(true);
      expect(
        z
          .uuidv7()
          .safeParse(mastra.generateId({ idType: "message", source: "memory" }))
          .success,
      ).toBe(true);

      expect(writerAgent).toBeInstanceOf(BaseAgent);
      expect(writerAgent).toBeInstanceOf(MastraAgent);
      expect(keywordTool).toBeInstanceOf(BaseTool);
      expect(summarizeStep).toBeInstanceOf(BaseStep);
      expect(publishWorkflow).toBeInstanceOf(BaseWorkflow);
      expect(publishWorkflow).toBeInstanceOf(MastraWorkflow);

      expect(writerAgent.id).toBe("writer");
      expect(seoAgent.id).toBe("seo-reviewer");
      expect(directAgent.id).toBe("direct-agent");
      expect(keywordTool.id).toBe("keyword_lookup");
      expect(summarizeStep.id).toBe("summarize-article");
      expect(publishWorkflow.id).toBe("article-publish");
      expect(customWorkflow.id).toBe("custom-review-flow");

      expect(manager.getTool("keyword_lookup")).toBe(keywordTool);
      expect(manager.getTools({ modules: [WriterFeatureModule] })).toEqual([
        keywordTool,
      ]);
      expect(manager.getTools({ modules: [ReviewFeatureModule] })).toEqual([]);
      expect(manager.getAgents({ modules: [WriterFeatureModule] })).toEqual([
        writerAgent,
      ]);
      expect(manager.getWorkflows({ modules: [ReviewFeatureModule] })).toEqual([
        customWorkflow,
      ]);
      expect(mastra.getAgent("writer")).toBe(writerAgent);
      expect(mastra.getAgent("seo-reviewer")).toBe(seoAgent);
      expect(mastra.getAgent("direct-agent")).toBe(directAgent);
      expect(mastra.getWorkflow("article-publish")).toBe(publishWorkflow);
      expect(mastra.getWorkflow("custom-review-flow")).toBe(customWorkflow);

      expect(manager.getAgents().map((agent) => agent.id)).toEqual(
        expect.arrayContaining(["writer", "seo-reviewer", "direct-agent"]),
      );
      expect(manager.getAgent("writer")).toBe(writerAgent);
      expect(manager.getWorkflows().map((workflow) => workflow.id)).toEqual(
        expect.arrayContaining(["article-publish", "custom-review-flow"]),
      );
      expect(manager.getWorkflow("article-publish")).toBe(publishWorkflow);

      const run = await publishWorkflow.createRun();
      const result = await run.start({ inputData: { title: "NestJS Mastra" } });

      expect(result.status).toBe("success");
      if (result.status === "success") {
        expect(result.result).toEqual({
          formatted: "[Summary: NestJS Mastra]",
        });
      }
      expect(publishWorkflow.lifecycleEvents).toEqual([
        "start:article-publish",
        "finish:success",
      ]);
    } finally {
      await moduleRef.close();
    }
  });

  it("supports MastraModule.forRoot and forRootAsync options alongside auto-discovery", async () => {
    const preconfiguredAgent = new MastraAgent({
      id: "preconfigured-agent",
      name: "Preconfigured Agent",
      instructions: "Registered via forRoot options.",
      model: "openai/gpt-4o-mini",
    });

    const syncModuleRef = await Test.createTestingModule({
      imports: [
        MastraModule.forRoot({
          server: true,
          agents: {
            "preconfigured-agent": preconfiguredAgent,
          },
        }),
        WriterFeatureModule,
      ],
      providers: [{ provide: "REUSED_AGENT", useValue: preconfiguredAgent }],
    }).compile();

    await syncModuleRef.init();

    try {
      const modulesContainer = syncModuleRef.get(ModulesContainer);
      const controllerWrapper = [...modulesContainer.values()]
        .flatMap((mod) => [...mod.controllers.values()])
        .find((wrapper) => wrapper.instance instanceof MastraController);
      expect(controllerWrapper?.metatype).toBeDefined();
      const guards = Reflect.getMetadata(
        "__guards__",
        controllerWrapper?.metatype as object,
      ) as CanActivate[];
      expect(guards).toHaveLength(1);
      expect(typeof guards[0]?.canActivate).toBe("function");

      const mastra = syncModuleRef.get(Mastra);
      expect(mastra.getAgent("preconfigured-agent")).toBe(preconfiguredAgent);
      expect(
        syncModuleRef
          .get(MastraManager)
          .getAgents()
          .filter((agent) => agent.id === preconfiguredAgent.id),
      ).toEqual([preconfiguredAgent]);
      expect(mastra.getAgent("writer")).toBe(syncModuleRef.get(WriterAgent));
    } finally {
      await syncModuleRef.close();
    }

    const asyncModuleRef = await Test.createTestingModule({
      imports: [
        MastraModule.forRootAsync({
          useFactory: () => ({
            agents: {
              "preconfigured-agent": preconfiguredAgent,
            },
          }),
        }),
        WriterFeatureModule,
      ],
    }).compile();

    await asyncModuleRef.init();

    try {
      const mastra = asyncModuleRef.get(Mastra);
      expect(mastra.getAgent("preconfigured-agent")).toBe(preconfiguredAgent);
      expect(mastra.getAgent("writer")).toBe(asyncModuleRef.get(WriterAgent));
    } finally {
      await asyncModuleRef.close();
    }
  });

  it("rejects request-scoped providers in real NestJS DI containers", async () => {
    @Injectable({ scope: Scope.REQUEST })
    class RequestScopedAgent extends BaseAgent({
      name: "Request Scoped Agent",
    }) {
      constructor() {
        super({
          instructions: "Should fail discovery.",
          model: "openai/gpt-4o-mini",
        });
      }
    }

    const reqScopedModule = await Test.createTestingModule({
      imports: [MastraModule],
      providers: [RequestScopedAgent],
    }).compile();

    try {
      await expect(reqScopedModule.init()).rejects.toThrow(
        /must be a singleton Mastra Agent provider/,
      );
    } finally {
      await reqScopedModule.close().catch(() => undefined);
    }
  });

  it("wires default PostgresStore shutdown and explicit storage/observability overrides", async () => {
    const pgInitSpy = vi
      .spyOn(PostgresStore.prototype, "init")
      .mockResolvedValue(undefined);

    try {
      vi.stubEnv(
        "MASTRA_DATABASE_URL",
        "postgresql://postgres:secret@localhost:5432/mastra_dedicated",
      );
      const dedicatedPgRef = await Test.createTestingModule({
        imports: [MastraModule],
      }).compile();
      await dedicatedPgRef.init();
      const dedicatedPgMastra = dedicatedPgRef.get(Mastra);
      const shutdownSpy = vi.spyOn(dedicatedPgMastra, "shutdown");
      try {
        expect(dedicatedPgMastra.getStorage()).toBeInstanceOf(PostgresStore);
      } finally {
        await dedicatedPgRef.close();
      }
      expect(shutdownSpy).toHaveBeenCalledTimes(1);

      vi.stubEnv("MASTRA_DATABASE_URL", undefined);
      const customStorage = new PostgresStore({
        id: "custom-pg-storage",
        connectionString:
          "postgres://postgres:secret@localhost:5432/custom_mastra",
        schemaName: "custom_mastra",
        disableInit: true,
      });
      const customObservability = new Observability({
        configs: {
          default: {
            serviceName: "custom-mastra",
            exporters: [new MastraStorageExporter()],
          },
        },
      });
      const customModuleRef = await Test.createTestingModule({
        imports: [
          MastraModule.forRoot({
            idGenerator: () => "custom-mastra-id",
            storage: customStorage,
            observability: customObservability,
          }),
        ],
      }).compile();
      await customModuleRef.init();
      try {
        const customMastra = customModuleRef.get(Mastra);
        expect(customMastra.generateId()).toBe("custom-mastra-id");
        expect(customMastra.getStorage()?.id).toBe("custom-pg-storage");
        expect(customMastra.observability).toBe(customObservability);
      } finally {
        await customModuleRef.close();
      }
    } finally {
      pgInitSpy.mockRestore();
    }
  });
});
