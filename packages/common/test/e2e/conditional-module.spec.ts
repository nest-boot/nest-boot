import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Global,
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
 * Yields one event-loop turn to exercise asynchronous provider factories without timer delays.
 */
async function nextTurn(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve));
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
            await nextTurn();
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

    try {
      await moduleRef.init();
      expect(loaderSpy).not.toHaveBeenCalled();
    } finally {
      await moduleRef.close();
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
            await nextTurn();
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
          useFactory: async () => {
            await nextTurn();
            return { enableOps: true };
          },
        }),
        ConditionalModule.registerWhen(async () => ({ module: OpsModule }), {
          imports: [OpsConfigModule],
          inject: [OPS_CONFIG_SERVICE],
          useFactory: (cfg: { enableOps: boolean }) => cfg.enableOps,
        }),
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.useLogger(false);
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();

    try {
      expect(lifecycleEvents).toEqual(["init", "bootstrap"]);

      const discovered = app
        .get(DiscoveryService)
        .getProviders()
        .filter(
          (wrapper) =>
            wrapper.metatype &&
            Reflect.getMetadata(FEATURE_META_KEY, wrapper.metatype) ===
              "ops-worker",
        );
      expect(discovered).toHaveLength(1);

      const forbidden = await fetch(`${url}/ops/status`);
      expect(forbidden.status).toBe(403);
      expect(forbidden.headers.get("x-ops-middleware")).toBe("applied");

      const allowed = await fetch(`${url}/ops/status`, {
        headers: { "x-ops-token": "secret" },
      });
      expect(allowed.status).toBe(200);
      expect(await allowed.json()).toEqual({ ready: true });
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
          { provide: APP_GUARD, useClass: StaticPassThroughGuard },
          { provide: APP_GUARD, useClass: ConditionalAuditGuard },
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
              await nextTurn();
              return true;
            },
          }),
        ],
        controllers: [RootController],
        providers: [
          { provide: APP_GUARD, useClass: RequestPublicOrTenantGuard },
        ],
      }).compile();

      const app = moduleRef.createNestApplication();
      app.useLogger(false);
      await app.listen(0, "127.0.0.1");
      const url = await app.getUrl();

      try {
        guardInvocations = 0;
        auditEnhancerHits = 0;
        const rootBlocked = await fetch(`${url}/root/check`, {
          headers: { "x-tenant": "blocked" },
        });
        expect(rootBlocked.status).toBe(403);
        expect(guardInvocations).toBe(1);

        const rootAllowed = await fetch(`${url}/root/check`, {
          headers: { "x-tenant": "allowed-tenant" },
        });
        expect(rootAllowed.status).toBe(200);
        expect(await rootAllowed.json()).toEqual({ root: true });
        expect(guardInvocations).toBe(2);
        expect(auditEnhancerHits).toBe(1);

        const metricsOpen = await fetch(`${url}/internal/metrics/open`, {
          headers: { "x-tenant": "blocked" },
        });
        expect(metricsOpen.status).toBe(200);
        expect(await metricsOpen.json()).toEqual({
          open: true,
          badge: "root-global",
        });
        expect(guardInvocations).toBe(3);
        expect(auditEnhancerHits).toBe(2);

        const metricsBlocked = await fetch(`${url}/internal/metrics/private`, {
          headers: { "x-tenant": "blocked" },
        });
        expect(metricsBlocked.status).toBe(403);
        expect(guardInvocations).toBe(4);

        const metricsAllowed = await fetch(`${url}/internal/metrics/private`, {
          headers: { "x-tenant": "allowed-tenant" },
        });
        expect(metricsAllowed.status).toBe(200);
        expect(await metricsAllowed.json()).toEqual({ protected: true });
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

  it("shares async static singleton modules without duplicate instantiation across concurrent conditional loads", async () => {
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
            await nextTurn();
            return { id: `slow-${slowProviderCreated}` };
          },
        },
      ],
      exports: [SLOW_CLIENT],
    })
    class SlowSharedModule {}

    @Module({
      providers: [
        {
          provide: SHARED_LAZY_TOKEN,
          useFactory: async () => {
            sharedLazyCreated += 1;
            await nextTurn();
            return { lazyId: `lazy-${sharedLazyCreated}` };
          },
        },
      ],
      exports: [SHARED_LAZY_TOKEN],
    })
    class SharedLazyDependencyModule {}

    @Injectable()
    class AlphaConsumer {
      constructor(
        @Inject(SLOW_CLIENT) readonly slow: { id: string },
        @Inject(SHARED_LAZY_TOKEN) readonly lazy: { lazyId: string },
      ) {}
    }

    @Module({
      imports: [SlowSharedModule, SharedLazyDependencyModule],
      providers: [AlphaConsumer],
    })
    class AlphaConditionalModule {}

    @Injectable()
    class BetaConsumer {
      constructor(
        @Inject(SLOW_CLIENT) readonly slow: { id: string },
        @Inject(SHARED_LAZY_TOKEN) readonly lazy: { lazyId: string },
      ) {}
    }

    @Module({
      imports: [SlowSharedModule, SharedLazyDependencyModule],
      providers: [BetaConsumer],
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
            await nextTurn();
            return true;
          },
        }),
      ],
    }).compile();

    try {
      await moduleRef.init();
      expect(slowProviderCreated).toBe(1);
      expect(sharedLazyCreated).toBe(1);
      expect(moduleRef.get(AlphaConsumer)).toMatchObject({
        slow: { id: "slow-1" },
        lazy: { lazyId: "lazy-1" },
      });
      expect(moduleRef.get(BetaConsumer)).toMatchObject({
        slow: { id: "slow-1" },
        lazy: { lazyId: "lazy-1" },
      });
    } finally {
      await moduleRef.close();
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

    @Module({ controllers: [BannerController] })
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
                await nextTurn();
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
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();

    try {
      const bannerRes = await fetch(`${url}/banner`);
      expect(bannerRes.status).toBe(200);
      expect(await bannerRes.json()).toEqual({ label: "v8-ready" });

      expect((await fetch(`${url}/custom-reports/summary`)).status).toBe(403);

      const allowedReport = await fetch(`${url}/custom-reports/summary`, {
        headers: { "x-secret": "top-secret" },
      });
      expect(allowedReport.status).toBe(200);
      expect(await allowedReport.json()).toEqual({ ok: true });
    } finally {
      await app.close();
    }
  });
});
