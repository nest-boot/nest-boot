import { request as httpRequest } from "node:http";

import { Mastra } from "@mastra/core/mastra";
import { MastraService } from "@mastra/nestjs";
import { AuthAbility } from "@nest-boot/auth";
import { RequestContext } from "@nest-boot/request-context";
import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Inject,
  Injectable,
  Module,
  type NestInterceptor,
  UseGuards,
  UseInterceptors,
  VersioningType,
} from "@nestjs/common";
import { ModulesContainer } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { tap } from "rxjs";
import { z } from "zod";

import {
  BaseAgent,
  BaseStep,
  BaseTool,
  BaseWorkflow,
  MastraController,
  MastraModule,
  MastraServerModule,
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
class EchoStep extends BaseStep({
  inputSchema: z.object({ text: z.string() }),
  outputSchema: z.object({ text: z.string() }),
}) {
  execute({ inputData }: { inputData: { text: string } }) {
    return Promise.resolve({ text: inputData.text });
  }
}

@Injectable()
class EchoWorkflow extends BaseWorkflow({
  inputSchema: z.object({ text: z.string() }),
  outputSchema: z.object({ text: z.string() }),
}) {
  constructor(echoStep: EchoStep) {
    super();
    this.then(echoStep).commit();
  }
}

@Module({
  providers: [WriterAgent, EchoStep, EchoWorkflow],
  exports: [WriterAgent, EchoStep, EchoWorkflow],
})
class SampleFeatureModule {}

describe("MastraModule HTTP & Studio (e2e)", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", undefined);
    vi.stubEnv("MASTRA_DATABASE_URL", undefined);
    vi.stubEnv("MASTRA_CLICKHOUSE_URL", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("shares the configured server adapter with static feature imports", async () => {
    @Injectable()
    class Consumer {
      constructor(readonly mastraService: MastraService) {}
    }

    @Module({ imports: [MastraServerModule], providers: [Consumer] })
    class FeatureModule {}

    const ref = await Test.createTestingModule({
      imports: [
        MastraServerModule.forRoot({
          path: "/assistant",
          studio: false,
          decorators: [],
        }),
        FeatureModule,
      ],
    }).compile();
    const app = ref.createNestApplication();
    try {
      await app.listen(0);
      const server = ref.get(Consumer).mastraService;
      expect(ref.get(MastraService, { each: true })).toEqual([server]);
      expect(server.getOptions().prefix).toBe("/assistant");
      expect(
        (await fetch(`${await app.getUrl()}/assistant/agents`)).status,
      ).toBe(200);
    } finally {
      await app.close();
    }
  });

  it("lists and executes a standalone Nest tool through the Studio API", async () => {
    @Injectable()
    class EchoTool extends BaseTool({
      description: "Echo the submitted text.",
      inputSchema: z.object({ text: z.string() }),
      outputSchema: z.object({ text: z.string() }),
    }) {
      execute(input: { text: string }) {
        return Promise.resolve({ text: input.text });
      }
    }

    const moduleRef = await Test.createTestingModule({
      imports: [MastraServerModule.forRoot({ decorators: [] })],
      providers: [EchoTool, WriterAgent],
    }).compile();
    const app = moduleRef.createNestApplication();
    await app.listen(0);
    try {
      const toolsUrl = `${await app.getUrl()}/api/mastra/tools`;
      const list = await fetch(toolsUrl);
      expect(list.status).toBe(200);
      expect(await list.json()).toMatchObject({ echo: { id: "echo" } });

      const execution = await fetch(`${toolsUrl}/echo/execute`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ data: { text: "studio probe" } }),
      });
      expect(execution.status).toBe(200);
      expect(await execution.json()).toEqual({ text: "studio probe" });
      expect(await moduleRef.get(WriterAgent).listTools()).toEqual({});
    } finally {
      await app.close();
    }
  });

  it("runs in headless mode by default when imported directly, via forRoot(), or via forRootAsync()", async () => {
    @Controller("api/mastra")
    class HostMastraCustomController {
      @Get("custom")
      custom() {
        return { hostOwned: true };
      }
    }

    for (const mastraModule of [
      MastraModule,
      MastraModule.forRoot(),
      MastraModule.forRootAsync({ useFactory: () => ({}) }),
    ]) {
      const moduleRef = await Test.createTestingModule({
        imports: [mastraModule, SampleFeatureModule],
        controllers: [HostMastraCustomController],
      }).compile();
      const app = moduleRef.createNestApplication();
      app.useGlobalGuards({
        canActivate: (context) =>
          context.getClass() === HostMastraCustomController,
      });
      await app.listen(0);
      try {
        expect(() =>
          moduleRef.get(MastraController, { strict: false }),
        ).toThrow();
        expect(moduleRef.get(Mastra).getAgent("writer")).toBe(
          moduleRef.get(WriterAgent),
        );
        const url = await app.getUrl();
        expect((await fetch(`${url}/api/mastra/agents`)).status).toBe(404);
        expect((await fetch(`${url}/api/mastra/studio`)).status).toBe(404);
        const customRes = await fetch(`${url}/api/mastra/custom`);
        expect(customRes.status).toBe(200);
        expect(await customRes.json()).toEqual({ hostOwned: true });
      } finally {
        await app.close();
      }
    }
  });

  it("enforces default @GuardAuthorize('manage', Mastra) fail-closed and honors NestJS guards for both API and Studio", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [MastraServerModule.forRoot(), SampleFeatureModule],
    }).compile();
    const app = moduleRef.createNestApplication();
    app.useLogger(false);
    let activeAbility: AuthAbility | null = null;
    app.use((_req: unknown, _res: unknown, next: () => void) => {
      if (!activeAbility) {
        next();
        return;
      }
      const ability = activeAbility;
      void RequestContext.run(
        (ctx) => {
          ctx.set(AuthAbility, ability);
          next();
        },
        { type: "http" },
      );
    });
    await app.listen(0);
    try {
      const url = await app.getUrl();
      // Fail-closed without AuthAbility.
      expect((await fetch(`${url}/api/mastra/agents`)).status).toBe(403);
      for (const suffix of [
        "studio",
        "studio/mastra-dark-tile.svg",
        "studio/refresh-events",
      ]) {
        expect((await fetch(`${url}/api/mastra/${suffix}`)).status).toBe(403);
      }
      // Denied when ability lacks manage:Mastra.
      activeAbility = new AuthAbility([]);
      expect((await fetch(`${url}/api/mastra/agents`)).status).toBe(403);
      // Allowed when ability grants manage:Mastra.
      activeAbility = new AuthAbility([{ action: "manage", subject: Mastra }]);
      expect((await fetch(`${url}/api/mastra/studio`)).status).toBe(200);
      expect((await fetch(`${url}/api/mastra/agents`)).status).toBe(200);
    } finally {
      await app.close();
    }
  });

  it("exposes Mastra HTTP API under /api/mastra and Studio under /api/mastra/studio without shadowing other controllers", async () => {
    @Controller("api/demo")
    class DemoController {
      @Get("ping")
      ping() {
        return { ok: true };
      }
    }

    @Module({
      controllers: [DemoController],
    })
    class DemoFeatureModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        MastraServerModule.forRoot({ decorators: [] }),
        DemoFeatureModule,
        SampleFeatureModule,
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();
    await app.listen(0);

    try {
      const baseUrl = await app.getUrl();

      const demoRes = await fetch(`${baseUrl}/api/demo/ping`);
      expect(demoRes.status).toBe(200);
      expect(await demoRes.json()).toEqual({ ok: true });

      const missingRes = await fetch(`${baseUrl}/does-not-exist`);
      expect(missingRes.status).toBe(404);

      const unknownMastraRes = await fetch(
        `${baseUrl}/api/mastra/does-not-exist`,
      );
      expect(unknownMastraRes.status).toBe(404);

      const agentsRes = await fetch(`${baseUrl}/api/mastra/agents`);
      expect(agentsRes.status).toBe(200);
      const agentsBody = (await agentsRes.json()) as Record<string, unknown>;
      expect(Object.keys(agentsBody)).toEqual(
        expect.arrayContaining(["writer"]),
      );

      const workflowsRes = await fetch(`${baseUrl}/api/mastra/workflows`);
      expect(workflowsRes.status).toBe(200);
      const workflowsBody = (await workflowsRes.json()) as Record<
        string,
        unknown
      >;
      expect(Object.keys(workflowsBody)).toEqual(
        expect.arrayContaining(["echo"]),
      );

      const studioRes = await fetch(`${baseUrl}/api/mastra/studio`, {
        redirect: "manual",
      });
      expect(studioRes.status).toBe(200);
      expect(studioRes.headers.get("content-type")).toContain("text/html");
      const studioHtml = await studioRes.text();
      expect(studioHtml).toContain('<base href="/api/mastra/studio/" />');
      expect(studioHtml).toContain("window.MASTRA_API_PREFIX = '/api/mastra';");
      expect(studioHtml).toContain(
        "window.MASTRA_STUDIO_BASE_PATH = '/api/mastra/studio';",
      );
      expect(studioHtml).toContain(
        "window.MASTRA_SERVER_HOST = window.location.hostname;",
      );
      expect(studioHtml).toContain(
        "window.MASTRA_SERVER_PORT = (window.location.port || (window.location.protocol === 'https:' ? '443' : '80'));",
      );
      expect(studioHtml).toContain(
        "window.MASTRA_SERVER_PROTOCOL = window.location.protocol.slice(0, -1);",
      );
      expect(studioHtml).toContain("window.MASTRA_AUTO_DETECT_URL = 'true';");
      expect(studioHtml).not.toContain("%%MASTRA_");

      const studioIndexHtmlRes = await fetch(
        `${baseUrl}/api/mastra/studio/index.html`,
      );
      expect(studioIndexHtmlRes.status).toBe(200);
      expect(studioIndexHtmlRes.headers.get("content-type")).toContain(
        "text/html",
      );
      const studioIndexHtml = await studioIndexHtmlRes.text();
      expect(studioIndexHtml).toContain(
        "window.MASTRA_API_PREFIX = '/api/mastra';",
      );
      expect(studioIndexHtml).not.toContain("%%MASTRA_");

      const studioSubRouteRes = await fetch(
        `${baseUrl}/api/mastra/studio/agents/writer`,
      );
      expect(studioSubRouteRes.status).toBe(200);
      expect(studioSubRouteRes.headers.get("content-type")).toContain(
        "text/html",
      );

      const studioFaviconRes = await fetch(
        `${baseUrl}/api/mastra/studio/mastra-dark-tile.svg`,
      );
      expect(studioFaviconRes.status).toBe(200);
      expect(studioFaviconRes.headers.get("content-type")).toContain(
        "image/svg+xml",
      );

      const asset = /(?:src|href)="(?:\.\/)?(assets\/[^"]+\.js)"/.exec(
        studioHtml,
      )?.[1];
      if (!asset) {
        throw new Error("Studio HTML is missing its JavaScript bundle");
      }
      const bundle = await fetch(`${baseUrl}/api/mastra/studio/${asset}`, {
        method: "HEAD",
      });
      expect(bundle.status).toBe(200);
      expect(bundle.headers.get("cache-control")).toContain("immutable");

      const abort = new AbortController();
      try {
        const stream = await fetch(
          `${baseUrl}/api/mastra/studio/refresh-events`,
          { signal: abort.signal },
        );
        expect(stream.headers.get("content-type")).toContain(
          "text/event-stream",
        );
        if (!stream.body) {
          throw new Error("Studio returned an empty refresh stream");
        }
        const reader = stream.body
          .pipeThrough(new TextDecoderStream())
          .getReader();
        let first = "";
        while (!first.includes("data: connected")) {
          const chunk = await reader.read();
          if (chunk.done) {
            break;
          }
          first += chunk.value;
        }
        expect(first).toContain("data: connected");
      } finally {
        abort.abort();
      }

      for (const path of ["assets/does-not-exist.js", ".hidden"]) {
        expect(
          (await fetch(`${baseUrl}/api/mastra/studio/${path}`)).status,
        ).toBe(404);
      }
    } finally {
      await app.close();
    }
  });

  it("serves custom and globally prefixed routes and supports API-only registration", async () => {
    const customPrefixRef = await Test.createTestingModule({
      imports: [
        MastraServerModule.forRootAsync({
          path: "/api/custom-mastra",
          decorators: [],
          useFactory: () => ({ bodyLimitOptions: { maxSize: 8 } }),
        }),
        SampleFeatureModule,
      ],
    }).compile();

    const customPrefixApp = customPrefixRef.createNestApplication();
    await customPrefixApp.init();
    await customPrefixApp.listen(0);

    try {
      const baseUrl = await customPrefixApp.getUrl();

      const customAgentsRes = await fetch(
        `${baseUrl}/api/custom-mastra/agents`,
      );
      expect(customAgentsRes.status).toBe(200);

      const largeRequest = await fetch(
        `${baseUrl}/api/custom-mastra/tools/echo/execute`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ data: "exceeds limit" }),
        },
      );
      expect(largeRequest.status).toBe(413);

      const customStudioRes = await fetch(
        `${baseUrl}/api/custom-mastra/studio`,
      );
      expect(customStudioRes.status).toBe(200);
      const customStudioHtml = await customStudioRes.text();
      expect(customStudioHtml).toContain(
        '<base href="/api/custom-mastra/studio/" />',
      );
      expect(customStudioHtml).toContain(
        "window.MASTRA_API_PREFIX = '/api/custom-mastra';",
      );

      expect((await fetch(`${baseUrl}/api/mastra/agents`)).status).toBe(404);
    } finally {
      await customPrefixApp.close();
    }

    const disabledStudioRef = await Test.createTestingModule({
      imports: [
        MastraServerModule.forRoot({
          decorators: [],
          studio: false,
        }),
        SampleFeatureModule,
      ],
    }).compile();

    const disabledStudioApp = disabledStudioRef.createNestApplication();
    await disabledStudioApp.init();
    await disabledStudioApp.listen(0);

    try {
      const url = await disabledStudioApp.getUrl();
      expect((await fetch(`${url}/api/mastra/agents`)).status).toBe(200);
      expect((await fetch(`${url}/api/mastra/studio`)).status).toBe(404);
    } finally {
      await disabledStudioApp.close();
    }

    const globalPrefixRef = await Test.createTestingModule({
      imports: [
        MastraServerModule.forRoot({ decorators: [] }),
        SampleFeatureModule,
      ],
    }).compile();

    const globalPrefixApp = globalPrefixRef.createNestApplication();
    globalPrefixApp.setGlobalPrefix("v1");
    await globalPrefixApp.init();
    await globalPrefixApp.listen(0);

    try {
      const url = await globalPrefixApp.getUrl();
      const prefixedAgentsRes = await fetch(`${url}/v1/api/mastra/agents`);
      expect(prefixedAgentsRes.status).toBe(200);
      const prefixedAgentsBody = (await prefixedAgentsRes.json()) as Record<
        string,
        unknown
      >;
      expect(Object.keys(prefixedAgentsBody)).toEqual(
        expect.arrayContaining(["writer"]),
      );

      for (const suffix of ["", "/index.html", "/agents/writer"]) {
        const studioRes = await fetch(`${url}/v1/api/mastra/studio${suffix}`);
        expect(studioRes.status).toBe(200);
        const html = await studioRes.text();
        expect(html).toContain('<base href="/v1/api/mastra/studio/" />');
        expect(html).toContain("window.MASTRA_API_PREFIX = '/v1/api/mastra';");
        expect(html).toContain(
          "window.MASTRA_STUDIO_BASE_PATH = '/v1/api/mastra/studio';",
        );
      }
      const assetRes = await fetch(
        `${url}/v1/api/mastra/studio/mastra-dark-tile.svg`,
      );
      expect(assetRes.status).toBe(200);
      expect(assetRes.headers.get("content-type")).toContain("image/svg+xml");
      expect((await fetch(`${url}/api/mastra/studio`)).status).toBe(404);
    } finally {
      await globalPrefixApp.close();
    }

    @Controller("demo")
    class ExcludedPrefixDemoController {
      @Get("ping")
      ping() {
        return { ok: true };
      }
    }

    @Module({
      controllers: [ExcludedPrefixDemoController],
    })
    class ExcludedPrefixDemoModule {}

    const excludedPrefixRef = await Test.createTestingModule({
      imports: [
        MastraServerModule.forRoot({ decorators: [] }),
        ExcludedPrefixDemoModule,
        SampleFeatureModule,
      ],
    }).compile();

    const excludedPrefixApp = excludedPrefixRef.createNestApplication();
    excludedPrefixApp.setGlobalPrefix("v1", {
      exclude: ["/api/mastra", "/api/mastra/{*path}"],
    });
    await excludedPrefixApp.init();
    await excludedPrefixApp.listen(0);

    try {
      const url = await excludedPrefixApp.getUrl();

      const demoRes = await fetch(`${url}/v1/demo/ping`);
      expect(demoRes.status).toBe(200);
      expect(await demoRes.json()).toEqual({ ok: true });

      const agentsRes = await fetch(`${url}/api/mastra/agents`);
      expect(agentsRes.status).toBe(200);
      const agentsBody = (await agentsRes.json()) as Record<string, unknown>;
      expect(Object.keys(agentsBody)).toEqual(
        expect.arrayContaining(["writer"]),
      );

      const studioRes = await fetch(`${url}/api/mastra/studio`);
      expect(studioRes.status).toBe(200);
      const studioHtml = await studioRes.text();
      expect(studioHtml).toContain('<base href="/api/mastra/studio/" />');
      expect(studioHtml).toContain("window.MASTRA_API_PREFIX = '/api/mastra';");
      expect(studioHtml).toContain(
        "window.MASTRA_STUDIO_BASE_PATH = '/api/mastra/studio';",
      );
      expect((await fetch(`${url}/v1/api/mastra/studio`)).status).toBe(404);
    } finally {
      await excludedPrefixApp.close();
    }
  });

  it.each([false, true])(
    "supports custom decorators with DI enhancers and stays VERSION_NEUTRAL (async: %s)",
    async (asyncRegistration) => {
      const API_TOKEN = Symbol("API_TOKEN");

      @Injectable()
      class MastraTokenGuard implements CanActivate {
        constructor(@Inject(API_TOKEN) private readonly token: string) {}

        canActivate(context: ExecutionContext): boolean {
          const req = context
            .switchToHttp()
            .getRequest<{ headers: Record<string, string | undefined> }>();
          return req.headers["x-mastra-token"] === this.token;
        }
      }

      @Injectable()
      class MastraHeaderInterceptor implements NestInterceptor {
        intercept(
          context: ExecutionContext,
          next: Parameters<NestInterceptor["intercept"]>[1],
        ) {
          const res = context.switchToHttp().getResponse<{
            setHeader: (name: string, value: string) => void;
          }>();
          return next.handle().pipe(
            tap(() => {
              res.setHeader("x-mastra-intercepted", "1");
            }),
          );
        }
      }

      @Module({
        providers: [{ provide: API_TOKEN, useValue: "mastra-secret" }],
        exports: [API_TOKEN],
      })
      class MastraSecurityModule {}

      const decorators = [
        UseGuards(MastraTokenGuard),
        UseInterceptors(MastraHeaderInterceptor),
      ];
      const mastraModule = asyncRegistration
        ? MastraServerModule.forRootAsync({
            imports: [MastraSecurityModule],
            path: "/api/secured-mastra",
            decorators,
            useFactory: () => ({}),
          })
        : (() => {
            const configured = MastraServerModule.forRoot({
              path: "/api/secured-mastra",
              decorators,
            });
            return {
              ...configured,
              imports: [...(configured.imports ?? []), MastraSecurityModule],
            };
          })();

      const moduleRef = await Test.createTestingModule({
        imports: [mastraModule, SampleFeatureModule],
      }).compile();
      const app = moduleRef.createNestApplication();
      app.enableVersioning({
        type: VersioningType.URI,
        defaultVersion: "1",
      });
      await app.listen(0);

      try {
        const modulesContainer = moduleRef.get(ModulesContainer);
        const controllerWrapper = [...modulesContainer.values()]
          .flatMap((mod) => [...mod.controllers.values()])
          .find((wrapper) => wrapper.instance instanceof MastraController);
        expect(controllerWrapper?.metatype).toBeDefined();
        expect(
          Reflect.getMetadata(
            "__guards__",
            controllerWrapper?.metatype as object,
          ),
        ).toEqual([MastraTokenGuard]);

        const url = await app.getUrl();
        expect((await fetch(`${url}/api/secured-mastra/agents`)).status).toBe(
          403,
        );
        expect(
          (await fetch(`${url}/v1/api/secured-mastra/agents`)).status,
        ).toBe(404);

        const studioUrl = `${url}/api/secured-mastra/studio`;
        expect((await fetch(studioUrl)).status).toBe(403);
        const shell = await fetch(studioUrl, {
          headers: { "x-mastra-token": "mastra-secret" },
        });
        expect(shell.status).toBe(200);
        expect(shell.headers.get("x-mastra-intercepted")).toBe("1");

        const okRes = await fetch(`${url}/api/secured-mastra/agents`, {
          headers: { "x-mastra-token": "mastra-secret" },
        });
        expect(okRes.status).toBe(200);
        expect(okRes.headers.get("x-mastra-intercepted")).toBe("1");
      } finally {
        await app.close();
      }
    },
  );

  it("preserves server path and VERSION_NEUTRAL when decorators includes @Controller({ host })", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        MastraServerModule.forRoot({
          path: "/api/host-mastra",
          decorators: [Controller({ host: "mastra.example.test" })],
        }),
      ],
      providers: [WriterAgent],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.useLogger(false);
    app.enableVersioning({
      type: VersioningType.URI,
      defaultVersion: "1",
    });
    await app.listen(0, "127.0.0.1");

    try {
      const url = await app.getUrl();
      expect((await fetch(`${url}/api/host-mastra/agents`)).status).toBe(404);

      const hostMatchedStatus = await new Promise<number>((resolve, reject) => {
        const req = httpRequest(
          `${url}/api/host-mastra/agents`,
          { headers: { host: "mastra.example.test" } },
          (res) => {
            res.resume();
            res.on("end", () => {
              resolve(res.statusCode ?? 0);
            });
          },
        );
        req.on("error", reject);
        req.end();
      });
      expect(hostMatchedStatus).toBe(200);

      const studioRes = await fetch(`${url}/api/host-mastra/studio/`);
      expect(studioRes.status).toBe(404);
    } finally {
      await app.close();
    }
  });
});
