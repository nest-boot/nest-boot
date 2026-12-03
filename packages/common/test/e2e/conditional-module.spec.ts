import { request as httpRequest } from "node:http";

import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Global,
  type INestApplication,
  Inject,
  Injectable,
  type MiddlewareConsumer,
  Module,
  type NestModule,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
  type OnModuleInit,
  Scope,
  SetMetadata,
  UseGuards,
} from "@nestjs/common";
import {
  APP_GUARD,
  ContextIdFactory,
  DiscoveryModule,
  DiscoveryService,
  ModuleRef,
  Reflector,
  REQUEST,
  RouterModule,
  SerializedGraph,
} from "@nestjs/core";
import { Test } from "@nestjs/testing";

import {
  ConditionalModule,
  ConfigurableModuleBuilder,
  createDynamicController,
  IS_PUBLIC_KEY,
  Public,
} from "../../src/index.js";

const FEATURE_META_KEY = "test:conditional-feature";

/**
 * Performs a lightweight HTTP GET request against an ephemeral listening Nest app.
 * @param app - Initialized Nest application listening on localhost.
 * @param path - Request URL path.
 * @param headers - Optional HTTP headers.
 * @returns Status code, response headers, and parsed JSON body.
 */
async function getJson(
  app: INestApplication,
  path: string,
  headers: Record<string, string> = {},
): Promise<{
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: unknown;
}> {
  const address = app.getHttpServer().address() as { port: number };
  return await new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        hostname: "127.0.0.1",
        port: address.port,
        path,
        method: "GET",
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let parsed: unknown = text;
          try {
            parsed = JSON.parse(text);
          } catch {
            // Leave non-JSON bodies as raw text.
          }
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: parsed,
          });
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}

describe("ConditionalModule (e2e)", () => {
  it("skips evaluating the deferred loader when useFactory resolves to false", async () => {
    const loaderSpy = vi.fn(() => {
      throw new Error("Loader must not execute when condition is false");
    });

    const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
      new ConfigurableModuleBuilder<{ enabled: boolean }>()
        .setClassMethodName("forRoot")
        .build();

    @Module({})
    class FeatureToggleModule extends ConfigurableModuleClass {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        FeatureToggleModule.forRootAsync({
          useFactory: async () => {
            await new Promise((resolve) => setTimeout(resolve, 10));
            return { enabled: false };
          },
        }),
        ConditionalModule.registerWhen(loaderSpy, {
          imports: [FeatureToggleModule],
          inject: [MODULE_OPTIONS_TOKEN],
          useFactory: (options: { enabled: boolean }) => options.enabled,
        }),
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.useLogger(false);
    await app.init();
    await app.listen(0);

    try {
      expect(loaderSpy).not.toHaveBeenCalled();
      const res = await getJson(app, "/metrics");
      expect(res.status).toBe(404);
    } finally {
      await app.close();
    }
  });

  it("loads controllers, middleware, guards, discovery metadata, and lifecycle hooks when true", async () => {
    const lifecycleEvents: string[] = [];

    const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
      new ConfigurableModuleBuilder<{ enableOps: boolean }>()
        .setClassMethodName("forRoot")
        .build();

    const OPS_CONFIG_SERVICE = Symbol("OPS_CONFIG_SERVICE");

    @Module({
      providers: [
        {
          provide: OPS_CONFIG_SERVICE,
          inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
          useFactory: async (options?: { enableOps: boolean }) => {
            await new Promise((resolve) => setTimeout(resolve, 10));
            return { enableOps: options?.enableOps ?? false };
          },
        },
      ],
      exports: [OPS_CONFIG_SERVICE],
    })
    class OpsConfigCoreModule {}

    @Module({
      imports: [OpsConfigCoreModule],
      exports: [OpsConfigCoreModule],
    })
    class OpsConfigModule extends ConfigurableModuleClass {}

    @Injectable()
    class HeaderTokenGuard implements CanActivate {
      canActivate(context: ExecutionContext): boolean {
        const req = context
          .switchToHttp()
          .getRequest<{ headers: Record<string, string | undefined> }>();
        return req.headers["x-ops-token"] === "secret";
      }
    }

    @SetMetadata(FEATURE_META_KEY, "ops-worker")
    @Injectable()
    class OpsWorker
      implements OnModuleInit, OnApplicationBootstrap, OnApplicationShutdown
    {
      onModuleInit(): void {
        lifecycleEvents.push("init");
      }

      onApplicationBootstrap(): void {
        lifecycleEvents.push("bootstrap");
      }

      onApplicationShutdown(): void {
        lifecycleEvents.push("shutdown");
      }
    }

    @UseGuards(HeaderTokenGuard)
    @Controller("ops")
    class OpsController {
      @Get("status")
      status(): { ready: boolean } {
        return { ready: true };
      }
    }

    @Module({
      controllers: [OpsController],
      providers: [HeaderTokenGuard, OpsWorker],
    })
    class OpsModule implements NestModule {
      configure(consumer: MiddlewareConsumer): void {
        consumer
          .apply(
            (
              _req: unknown,
              res: { setHeader: (name: string, value: string) => void },
              next: () => void,
            ) => {
              res.setHeader("x-ops-middleware", "applied");
              next();
            },
          )
          .forRoutes(OpsController);
      }
    }

    const moduleRef = await Test.createTestingModule({
      imports: [
        DiscoveryModule,
        OpsConfigModule.forRootAsync({
          useFactory: async () => ({ enableOps: true }),
        }),
        ConditionalModule.registerWhen(
          async () => ({
            module: OpsModule,
          }),
          {
            imports: [OpsConfigModule],
            inject: [OPS_CONFIG_SERVICE],
            useFactory: (cfg: { enableOps: boolean }) => cfg.enableOps,
          },
        ),
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.useLogger(false);
    await app.init();
    await app.listen(0);

    try {
      expect(lifecycleEvents).toEqual(["init", "bootstrap"]);

      const discoveryService = app.get(DiscoveryService);
      const discovered = discoveryService
        .getProviders()
        .filter(
          (wrapper) =>
            wrapper.metatype &&
            Reflect.getMetadata(FEATURE_META_KEY, wrapper.metatype) ===
              "ops-worker",
        );
      expect(discovered).toHaveLength(1);

      const forbidden = await getJson(app, "/ops/status");
      expect(forbidden.status).toBe(403);
      expect(forbidden.headers["x-ops-middleware"]).toBe("applied");

      const allowed = await getJson(app, "/ops/status", {
        "x-ops-token": "secret",
      });
      expect(allowed.status).toBe(200);
      expect(allowed.body).toEqual({ ready: true });
    } finally {
      await app.close();
    }

    expect(lifecycleEvents).toEqual(["init", "bootstrap", "shutdown"]);
  });

  it("propagates request-scoped APP_GUARD, RouterModule prefixes, and @Global() bindings without duplicating guards", async () => {
    let guardInvocations = 0;
    let auditEnhancerHits = 0;
    const GLOBAL_BADGE = Symbol("GLOBAL_BADGE");

    const durableByTenant = new Map<
      string,
      ReturnType<typeof ContextIdFactory.create>
    >();
    ContextIdFactory.apply({
      attach: (
        contextId,
        req: { headers?: Record<string, string | undefined> },
      ) => {
        const tenant = req.headers?.["x-tenant"] ?? "default";
        let subTreeId = durableByTenant.get(tenant);
        if (!subTreeId) {
          subTreeId = ContextIdFactory.create();
          durableByTenant.set(tenant, subTreeId);
        }
        return {
          resolve: (info) => (info.isTreeDurable ? subTreeId : contextId),
          payload: { tenant },
        };
      },
    });

    try {
      @Injectable({ scope: Scope.REQUEST, durable: true })
      class RequestPublicOrTenantGuard implements CanActivate {
        constructor(
          private readonly reflector: Reflector,
          @Inject(REQUEST)
          private readonly request: { tenant?: string },
        ) {}

        canActivate(context: ExecutionContext): boolean {
          guardInvocations += 1;
          const isPublic = this.reflector.getAllAndOverride<
            boolean | undefined
          >(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
          if (isPublic) {
            return true;
          }
          return this.request.tenant === "allowed-tenant";
        }
      }

      @Injectable()
      class StaticPassThroughGuard implements CanActivate {
        canActivate(): boolean {
          return true;
        }
      }

      @Injectable({ scope: Scope.TRANSIENT })
      class ConditionalAuditGuard implements CanActivate {
        canActivate(): boolean {
          auditEnhancerHits += 1;
          return true;
        }
      }

      @Module({
        providers: [
          {
            provide: APP_GUARD,
            useClass: StaticPassThroughGuard,
          },
          {
            provide: APP_GUARD,
            useClass: ConditionalAuditGuard,
          },
        ],
      })
      class ConditionalAuditGuardModule {}

      @Global()
      @Module({
        providers: [{ provide: GLOBAL_BADGE, useValue: "root-global" }],
        exports: [GLOBAL_BADGE],
      })
      class RootGlobalBadgeModule {}

      @Controller("root")
      class RootController {
        @Get("check")
        check(): { root: boolean } {
          return { root: true };
        }
      }

      @Controller("metrics")
      class ConditionalMetricsController {
        constructor(@Inject(GLOBAL_BADGE) private readonly badge: string) {}

        @Public()
        @Get("open")
        open(): { open: boolean; badge: string } {
          return { open: true, badge: this.badge };
        }

        @Get("private")
        protectedRoute(): { protected: boolean } {
          return { protected: true };
        }
      }

      @Module({
        controllers: [ConditionalMetricsController],
      })
      class ConditionalMetricsModule {}

      const moduleRef = await Test.createTestingModule({
        imports: [
          RootGlobalBadgeModule,
          RouterModule.register([
            { path: "internal", module: ConditionalMetricsModule },
          ]),
          ConditionalModule.registerWhen(() => ConditionalAuditGuardModule, {
            useFactory: () => true,
          }),
          ConditionalModule.registerWhen(() => ConditionalMetricsModule, {
            useFactory: async () => {
              await new Promise((resolve) => setTimeout(resolve, 10));
              return true;
            },
          }),
        ],
        controllers: [RootController],
        providers: [
          {
            provide: APP_GUARD,
            useClass: RequestPublicOrTenantGuard,
          },
        ],
      }).compile();

      const app = moduleRef.createNestApplication();
      app.useLogger(false);
      await app.init();
      await app.listen(0);

      try {
        guardInvocations = 0;
        auditEnhancerHits = 0;
        const rootBlocked = await getJson(app, "/root/check", {
          "x-tenant": "blocked",
        });
        expect(rootBlocked.status).toBe(403);
        expect(guardInvocations).toBe(1);

        const rootAllowed = await getJson(app, "/root/check", {
          "x-tenant": "allowed-tenant",
        });
        expect(rootAllowed.status).toBe(200);
        expect(rootAllowed.body).toEqual({ root: true });
        expect(guardInvocations).toBe(2);
        expect(auditEnhancerHits).toBe(1);

        const metricsOpen = await getJson(app, "/internal/metrics/open", {
          "x-tenant": "blocked",
        });
        expect(metricsOpen.status).toBe(200);
        expect(metricsOpen.body).toEqual({
          open: true,
          badge: "root-global",
        });
        expect(guardInvocations).toBe(3);
        expect(auditEnhancerHits).toBe(2);

        const metricsBlocked = await getJson(app, "/internal/metrics/private", {
          "x-tenant": "blocked",
        });
        expect(metricsBlocked.status).toBe(403);
        expect(guardInvocations).toBe(4);

        const metricsAllowed = await getJson(app, "/internal/metrics/private", {
          "x-tenant": "allowed-tenant",
        });
        expect(metricsAllowed.status).toBe(200);
        expect(metricsAllowed.body).toEqual({ protected: true });
        expect(guardInvocations).toBe(5);
        expect(auditEnhancerHits).toBe(3);
      } finally {
        await app.close();
      }
    } finally {
      ContextIdFactory.apply({
        attach: () => undefined,
      });
    }
  });

  it("shares slow async static singleton modules without duplicate instantiation across concurrent conditional loads", async () => {
    let slowProviderCreated = 0;
    let sharedLazyCreated = 0;
    const SLOW_CLIENT = Symbol("SLOW_CLIENT");
    const SHARED_LAZY_TOKEN = Symbol("SHARED_LAZY_TOKEN");

    @Module({
      providers: [
        {
          provide: SLOW_CLIENT,
          useFactory: async () => {
            slowProviderCreated += 1;
            await new Promise((resolve) => setTimeout(resolve, 30));
            return { id: `slow-${slowProviderCreated}` };
          },
        },
      ],
      exports: [SLOW_CLIENT],
    })
    class SlowSharedModule {
      constructor(@Inject(SLOW_CLIENT) readonly slowClient: { id: string }) {}
    }

    @Module({
      providers: [
        {
          provide: SHARED_LAZY_TOKEN,
          useFactory: async () => {
            sharedLazyCreated += 1;
            await new Promise((resolve) => setTimeout(resolve, 15));
            return { lazyId: `lazy-${sharedLazyCreated}` };
          },
        },
      ],
      exports: [SHARED_LAZY_TOKEN],
    })
    class SharedLazyDependencyModule {}

    @Controller("alpha")
    class AlphaController {
      constructor(
        @Inject(SLOW_CLIENT) private readonly slow: { id: string },
        @Inject(SHARED_LAZY_TOKEN) private readonly lazy: { lazyId: string },
      ) {}

      @Get()
      read(): { slow: string; lazy: string } {
        return { slow: this.slow.id, lazy: this.lazy.lazyId };
      }
    }

    @Module({
      imports: [SlowSharedModule, SharedLazyDependencyModule],
      controllers: [AlphaController],
    })
    class AlphaConditionalModule {}

    @Controller("beta")
    class BetaController {
      constructor(
        @Inject(SLOW_CLIENT) private readonly slow: { id: string },
        @Inject(SHARED_LAZY_TOKEN) private readonly lazy: { lazyId: string },
      ) {}

      @Get()
      read(): { slow: string; lazy: string } {
        return { slow: this.slow.id, lazy: this.lazy.lazyId };
      }
    }

    @Module({
      imports: [SlowSharedModule, SharedLazyDependencyModule],
      controllers: [BetaController],
    })
    class BetaConditionalModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        SlowSharedModule,
        ConditionalModule.registerWhen(() => AlphaConditionalModule, {
          useFactory: () => true,
        }),
        ConditionalModule.registerWhen(() => BetaConditionalModule, {
          useFactory: async () => {
            await new Promise((resolve) => setTimeout(resolve, 5));
            return true;
          },
        }),
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.useLogger(false);
    await app.init();
    await app.listen(0);

    try {
      expect(slowProviderCreated).toBe(1);
      expect(sharedLazyCreated).toBe(1);

      const alpha = await getJson(app, "/alpha");
      const beta = await getJson(app, "/beta");
      expect(alpha.body).toEqual({ slow: "slow-1", lazy: "lazy-1" });
      expect(beta.body).toEqual({ slow: "slow-1", lazy: "lazy-1" });
    } finally {
      await app.close();
    }
  });

  it("supports Nest preview mode and fails closed when inject contains a request-scoped provider", async () => {
    const previewLoader = vi.fn(() => {
      throw new Error("Preview mode must skip conditional loader execution");
    });

    const previewRef = await Test.createTestingModule({
      imports: [
        ConditionalModule.registerWhen(previewLoader, {
          useFactory: () => true,
        }),
      ],
    }).compile({ preview: true, snapshot: true });

    const previewApp = previewRef.createNestApplication({
      preview: true,
      snapshot: true,
    });
    previewApp.useLogger(false);
    try {
      await expect(previewApp.init()).resolves.toBeDefined();
      expect(previewLoader).not.toHaveBeenCalled();
      expect(previewApp.get(SerializedGraph).toJSON().status).toBe("complete");
    } finally {
      await previewApp.close();
    }

    @Injectable({ scope: Scope.REQUEST })
    class RequestScopedFlag {}

    @Module({
      providers: [RequestScopedFlag],
      exports: [RequestScopedFlag],
    })
    class RequestScopedFlagModule {}

    @Module({})
    class UnreachableFeatureModule {}

    await expect(
      Test.createTestingModule({
        imports: [
          ConditionalModule.registerWhen(() => UnreachableFeatureModule, {
            imports: [RequestScopedFlagModule],
            inject: [RequestScopedFlag],
            useFactory: (_moduleRef: ModuleRef) => true,
          }),
        ],
      }).compile(),
    ).rejects.toThrow(
      "ConditionalModule.registerWhen() only supports static providers in `inject`",
    );
  });

  it("supports ConfigurableModuleBuilder forRoot and forRootAsync dynamic modules inside registerWhen", async () => {
    const AUTH_SECRET = Symbol("AUTH_SECRET");

    @Injectable()
    class MetricsSecretGuard implements CanActivate {
      constructor(@Inject(AUTH_SECRET) private readonly secret: string) {}

      canActivate(context: ExecutionContext): boolean {
        const req = context
          .switchToHttp()
          .getRequest<{ headers: Record<string, string | undefined> }>();
        return req.headers["x-secret"] === this.secret;
      }
    }

    @Module({
      providers: [
        { provide: AUTH_SECRET, useValue: "top-secret" },
        MetricsSecretGuard,
      ],
      exports: [AUTH_SECRET, MetricsSecretGuard],
    })
    class MetricsAuthModule {}

    interface CustomEndpointOptions {
      path: string;
      decorators?: ClassDecorator[];
    }

    const {
      ConfigurableModuleClass: SyncConfigurableClass,
      MODULE_OPTIONS_TOKEN: SYNC_OPTIONS_TOKEN,
    } = new ConfigurableModuleBuilder<{ label: string }>()
      .setClassMethodName("forRoot")
      .build();

    @Controller("banner")
    class BannerController {
      constructor(
        @Inject(SYNC_OPTIONS_TOKEN)
        private readonly options: { label: string },
      ) {}

      @Get()
      read(): { label: string } {
        return { label: this.options.label };
      }
    }

    @Module({
      controllers: [BannerController],
    })
    class BannerCoreModule {}

    @Module({
      imports: [BannerCoreModule],
      exports: [BannerCoreModule],
    })
    class BannerModule extends SyncConfigurableClass {}

    const {
      ConfigurableModuleClass: AsyncConfigurableClass,
      MODULE_OPTIONS_TOKEN: ASYNC_OPTIONS_TOKEN,
    } = new ConfigurableModuleBuilder<CustomEndpointOptions>()
      .setClassMethodName("forRoot")
      .build();

    @Controller()
    class BaseReportController {
      @Get("summary")
      summary(): { ok: boolean } {
        return { ok: true };
      }
    }

    const dynamicReportController = createDynamicController(
      BaseReportController,
      {
        inject: [{ token: ASYNC_OPTIONS_TOKEN, optional: true }],
        useFactory: (options?: CustomEndpointOptions) => ({
          path: options?.path ?? "/reports",
          decorators: options?.decorators ?? [],
        }),
      },
    );

    @Module({
      controllers: [dynamicReportController.controller],
      providers: [dynamicReportController.provider],
    })
    class ReportCoreModule {}

    @Module({
      imports: [ReportCoreModule],
      exports: [ReportCoreModule],
    })
    class ReportModule extends AsyncConfigurableClass {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConditionalModule.registerWhen(
          () => BannerModule.forRoot({ label: "v8-ready" }),
          { useFactory: () => true },
        ),
        ConditionalModule.registerWhen(
          () =>
            ReportModule.forRootAsync({
              imports: [MetricsAuthModule],
              inject: [AUTH_SECRET],
              useFactory: async (secret: string) => {
                await new Promise((resolve) => setTimeout(resolve, 10));
                return {
                  path: secret ? "/custom-reports" : "/fallback",
                  decorators: [UseGuards(MetricsSecretGuard)],
                };
              },
            }),
          { useFactory: () => true },
        ),
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.useLogger(false);
    await app.init();
    await app.listen(0);

    try {
      const bannerRes = await getJson(app, "/banner");
      expect(bannerRes.status).toBe(200);
      expect(bannerRes.body).toEqual({ label: "v8-ready" });

      const forbiddenReport = await getJson(app, "/custom-reports/summary");
      expect(forbiddenReport.status).toBe(403);

      const allowedReport = await getJson(app, "/custom-reports/summary", {
        "x-secret": "top-secret",
      });
      expect(allowedReport.status).toBe(200);
      expect(allowedReport.body).toEqual({ ok: true });
    } finally {
      await app.close();
    }
  });
});
