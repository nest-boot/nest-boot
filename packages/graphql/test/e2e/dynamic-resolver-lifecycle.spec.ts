import {
  type CallHandler,
  type CanActivate,
  Catch,
  type ExceptionFilter,
  type ExecutionContext,
  type INestApplication,
  Injectable,
  Module,
  type NestInterceptor,
  type PipeTransform,
  Scope,
  type Type,
  UseFilters,
  UseGuards,
  UseInterceptors,
  UsePipes,
} from "@nestjs/common";
import {
  APP_GUARD,
  DiscoveryModule,
  DiscoveryService,
  ModuleRef,
  SerializedGraph,
} from "@nestjs/core";
import { DiscoverableMetaHostCollection } from "@nestjs/core/discovery/discoverable-meta-host-collection.js";
import {
  Args,
  Context,
  Directive,
  GqlExecutionContext,
  GRAPHQL_MODULE_OPTIONS,
  GraphQLSchemaHost,
  Query,
  Resolver,
} from "@nestjs/graphql";
import { LazyMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/lazy-metadata.storage.js";
import { Test } from "@nestjs/testing";

import { MODULE_OPTIONS_TOKEN as CORE_GRAPHQL_OPTIONS_TOKEN } from "../../src/graphql.constants.js";
import {
  createDynamicResolver,
  GraphQLForbiddenError,
  GraphQLModule,
} from "../../src/index.js";
import {
  type GqlRequestContext,
  postGraphQL,
  PublicTest,
  TenantGraphQLModule,
  TenantResolver,
  UndecoratedPingResolver,
} from "../dynamic-resolver.fixture.js";

describe("dynamic resolver lifecycle and preview", () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it("supports DiscoveryService tags, request-scoped providers, SerializedGraph, overrideProvider(), and enhancer overrides", async () => {
    const SingletonDynamicTag = DiscoveryService.createDecorator<string>();
    const SingletonCallerTag = DiscoveryService.createDecorator<string>();
    const ScopedDynamicTag = DiscoveryService.createDecorator<string>();
    const EXPLICIT_SCOPED_TOKEN = Symbol("EXPLICIT_SCOPED_TOKEN");

    @Injectable({ scope: Scope.REQUEST })
    class RequestScopedGlobalGuard implements CanActivate {
      canActivate(context: ExecutionContext): boolean {
        const gqlCtx =
          GqlExecutionContext.create(context).getContext<GqlRequestContext>();
        if (gqlCtx.req.headers["x-req-guard"] === "allow") {
          return true;
        }
        throw new GraphQLForbiddenError("Request guard denied");
      }
    }

    @Resolver()
    class UnscopedHeaderResolver {
      @Query(() => String)
      requestHeader(@Context() ctx: GqlRequestContext): string {
        return ctx.req.headers["x-echo"] ?? "none";
      }
    }

    @Injectable()
    class SnapshotDynamicGuard implements CanActivate {
      canActivate(): boolean {
        return true;
      }
    }

    const singletonDyn = createDynamicResolver(UndecoratedPingResolver, {
      useFactory: async () => {
        await new Promise<void>((resolve) => setImmediate(resolve));
        return {
          decorators: [
            SingletonDynamicTag("singleton-dynamic"),
            UseGuards(SnapshotDynamicGuard),
          ],
        };
      },
    });
    SingletonCallerTag("singleton-caller")(singletonDyn.resolver);
    UseGuards(SnapshotDynamicGuard)(singletonDyn.resolver);

    const explicitScopedDyn = createDynamicResolver(UnscopedHeaderResolver, {
      useFactory: async () => {
        await new Promise<void>((resolve) => setImmediate(resolve));
        return {
          decorators: [
            ScopedDynamicTag("scoped-dynamic"),
            UseGuards(SnapshotDynamicGuard),
          ],
        };
      },
    });

    const EARLY_LOOKUP = Symbol("EARLY_LOOKUP");

    @Module({
      imports: [DiscoveryModule],
      providers: [
        {
          provide: EARLY_LOOKUP,
          inject: [ModuleRef],
          useFactory: (ref: ModuleRef) => {
            expect(ref.get(ModuleRef, { strict: false })).toBeDefined();
            return ref;
          },
        },
        singletonDyn.resolver,
        singletonDyn.provider,
        {
          provide: EXPLICIT_SCOPED_TOKEN,
          useClass: explicitScopedDyn.resolver,
          scope: Scope.REQUEST,
        },
        explicitScopedDyn.provider,
      ],
    })
    class ScopedFeatureModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        ScopedFeatureModule,
      ],
      providers: [{ provide: APP_GUARD, useClass: RequestScopedGlobalGuard }],
    }).compile({ snapshot: true });

    app = moduleRef.createNestApplication({ snapshot: true });
    app.useLogger(false);
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();

    expect(app.get(SerializedGraph).toJSON().status).toBe("complete");

    const discovery = app.get(DiscoveryService);
    expect(
      discovery.getProviders({ metadataKey: SingletonDynamicTag.KEY }),
    ).toHaveLength(1);
    expect(
      discovery.getProviders({ metadataKey: SingletonCallerTag.KEY }),
    ).toHaveLength(1);
    expect(
      discovery.getProviders({ metadataKey: ScopedDynamicTag.KEY }),
    ).toHaveLength(1);

    const runtimeType = app.get<Type<UnscopedHeaderResolver>>(
      explicitScopedDyn.provider.provide,
    );
    expect(DiscoverableMetaHostCollection.metaHostLinks.has(runtimeType)).toBe(
      false,
    );
    const earlyRef = app.get<ModuleRef>(EARLY_LOOKUP);
    await expect(
      earlyRef.resolve(singletonDyn.resolver),
    ).resolves.toBeInstanceOf(UndecoratedPingResolver);
    await expect(
      earlyRef.resolve(EXPLICIT_SCOPED_TOKEN),
    ).resolves.toBeInstanceOf(UnscopedHeaderResolver);

    const denied = await postGraphQL(url, "{ requestHeader }");
    expect(denied.errors?.[0]?.message).toBe("Request guard denied");

    const ok = await postGraphQL(url, "{ barePing requestHeader }", {
      "x-req-guard": "allow",
      "x-echo": "hello",
    });
    expect(ok).toEqual({ data: { barePing: "pong", requestHeader: "hello" } });

    await app.close();
    app = undefined;

    const mockTenantResolver = Object.freeze({
      tenantInfo: () => ({ tenant: "mocked" }),
      badge: () => "[mocked]",
    });
    const overriddenRef = await Test.createTestingModule({
      imports: [TenantGraphQLModule.register({ tenant: "ignored" })],
    })
      .overrideProvider(TenantResolver)
      .useValue(mockTenantResolver)
      .compile();
    try {
      expect(overriddenRef.get(TenantResolver)).toBe(mockTenantResolver);
    } finally {
      await overriddenRef.close();
    }

    class DynamicEnhancerCustomError extends Error {}

    @Injectable()
    class RealDynamicGuard implements CanActivate {
      constructor() {
        throw new Error("RealDynamicGuard should not be instantiated");
      }
      canActivate(): boolean {
        return false;
      }
    }

    @Injectable()
    class RealDynamicInterceptor implements NestInterceptor {
      constructor() {
        throw new Error("RealDynamicInterceptor should not be instantiated");
      }
      intercept(_ctx: ExecutionContext, next: CallHandler) {
        return next.handle();
      }
    }

    @Injectable()
    class ReplacementDynamicInterceptor implements NestInterceptor {
      intercept(_ctx: ExecutionContext, next: CallHandler) {
        return next.handle();
      }
    }

    @Injectable()
    class RealDynamicPipe implements PipeTransform<string, string> {
      constructor() {
        throw new Error("RealDynamicPipe should not be instantiated");
      }
      transform(value: string): string {
        return value;
      }
    }

    @Catch(DynamicEnhancerCustomError)
    class RealDynamicFilter implements ExceptionFilter {
      constructor() {
        throw new Error("RealDynamicFilter should not be instantiated");
      }
      catch(): string {
        return "real-filter";
      }
    }

    @Resolver()
    class EnhancerOverrideTargetResolver {
      @Query(() => String)
      overrideEcho(@Args("input") input: string): string {
        if (input === "BOOM") {
          throw new DynamicEnhancerCustomError("boom");
        }
        return input;
      }
    }

    const enhancerOverrideDyn = createDynamicResolver(
      EnhancerOverrideTargetResolver,
      {
        useFactory: async () => {
          await new Promise<void>((resolve) => setImmediate(resolve));
          return {
            decorators: [
              UseGuards(RealDynamicGuard),
              UseInterceptors(RealDynamicInterceptor),
              UsePipes(RealDynamicPipe),
              UseFilters(RealDynamicFilter),
            ],
          };
        },
      },
    );

    @Module({
      providers: [enhancerOverrideDyn.resolver, enhancerOverrideDyn.provider],
    })
    class EnhancerOverrideHostModule {}

    let guardMockCalls = 0;
    const enhancerOverriddenRef = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        EnhancerOverrideHostModule,
      ],
    })
      .overrideGuard(RealDynamicGuard)
      .useValue({
        canActivate: () => {
          guardMockCalls += 1;
          return true;
        },
      })
      .overrideInterceptor(RealDynamicInterceptor)
      .useClass(ReplacementDynamicInterceptor)
      .overridePipe(RealDynamicPipe)
      .useFactory({
        factory: () => ({
          transform: (value: string) => value.toUpperCase(),
        }),
      })
      .overrideFilter(RealDynamicFilter)
      .useValue({
        catch: () => "caught-by-overridden-filter",
      })
      .compile();

    app = enhancerOverriddenRef.createNestApplication();
    app.useLogger(false);
    await app.listen(0, "127.0.0.1");
    const enhancerOverrideUrl = await app.getUrl();

    const pipedRes = await postGraphQL(
      enhancerOverrideUrl,
      '{ overrideEcho(input: "hello") }',
    );
    expect(pipedRes).toEqual({ data: { overrideEcho: "HELLO" } });
    expect(guardMockCalls).toBe(1);

    const filteredRes = await postGraphQL(
      enhancerOverrideUrl,
      '{ overrideEcho(input: "boom") }',
    );
    expect(filteredRes).toEqual({
      data: { overrideEcho: "caught-by-overridden-filter" },
    });
    expect(guardMockCalls).toBe(2);
    await app.close();
    app = undefined;
  });

  it("supports Nest preview mode with in-memory autoSchemaFile and validates invalid options or misconfigurations", async () => {
    const PreviewCallerTag = DiscoveryService.createDecorator<string>();
    const previewDyn = createDynamicResolver(UndecoratedPingResolver, {
      useFactory: () => ({ decorators: [PublicTest()] }),
    });
    PreviewCallerTag("preserved-after-preview")(previewDyn.resolver);
    Directive("@deprecated")(previewDyn.resolver);

    @Resolver({ isAbstract: true })
    class AbstractPreviewAndRuntimeResolver {
      @Query(() => String)
      abstractSecret(): string {
        return "hidden";
      }
    }

    const abstractDefaultDyn = createDynamicResolver(
      AbstractPreviewAndRuntimeResolver,
      { useFactory: () => ({}) },
    );
    const abstractActivatedDyn = createDynamicResolver(
      AbstractPreviewAndRuntimeResolver,
      { useFactory: () => ({ decorators: [Resolver()] }) },
    );

    @Module({
      providers: [previewDyn.resolver, previewDyn.provider],
    })
    class PreviewResolverModule {}

    const previewRef = await Test.createTestingModule({
      imports: [GraphQLModule, PreviewResolverModule],
    }).compile({ preview: true, snapshot: true });

    const previewApp = previewRef.createNestApplication({
      preview: true,
      snapshot: true,
    });
    previewApp.useLogger(false);
    try {
      expect(
        previewRef.get<{ autoSchemaFile?: unknown }>(GRAPHQL_MODULE_OPTIONS)
          .autoSchemaFile,
      ).toBe(true);
      await expect(previewApp.init()).resolves.toBeDefined();
      expect(previewApp.get(SerializedGraph).toJSON().status).toBe("complete");
      const previewFields =
        previewApp.get(GraphQLSchemaHost).schema.getQueryType()?.getFields() ??
        {};
      expect(previewFields.barePing).toBeDefined();
    } finally {
      await previewApp.close();
    }

    @Module({
      providers: [
        previewDyn.resolver,
        previewDyn.provider,
        abstractDefaultDyn.resolver,
        abstractDefaultDyn.provider,
      ],
    })
    class AbstractWithConcreteModule {}

    @Module({
      providers: [abstractActivatedDyn.resolver, abstractActivatedDyn.provider],
    })
    class ActivatedAbstractModule {}

    const abstractPreviewRef = await Test.createTestingModule({
      imports: [GraphQLModule, AbstractWithConcreteModule],
    })
      .overrideProvider(CORE_GRAPHQL_OPTIONS_TOKEN)
      .useValue({
        resolverValidationOptions: {
          requireResolversToMatchSchema: "ignore",
        },
      })
      .compile({ preview: true });
    const abstractPreviewApp = abstractPreviewRef.createNestApplication({
      preview: true,
    });
    abstractPreviewApp.useLogger(false);
    try {
      await abstractPreviewApp.init();
      const abstractPreviewFields =
        abstractPreviewApp
          .get(GraphQLSchemaHost)
          .schema.getQueryType()
          ?.getFields() ?? {};
      expect(abstractPreviewFields.barePing).toBeDefined();
      expect(abstractPreviewFields.abstractSecret).toBeUndefined();
    } finally {
      await abstractPreviewApp.close();
    }

    const postPreviewRef = await Test.createTestingModule({
      imports: [
        DiscoveryModule,
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          graphiql: false,
          resolverValidationOptions: {
            requireResolversToMatchSchema: "ignore",
          },
        }),
        AbstractWithConcreteModule,
      ],
    }).compile();
    const postPreviewApp = postPreviewRef.createNestApplication();
    postPreviewApp.useLogger(false);
    try {
      await postPreviewApp.init();
      expect(
        postPreviewRef
          .get(DiscoveryService)
          .getProviders({ metadataKey: PreviewCallerTag.KEY }),
      ).toHaveLength(1);
      const runtimeFields =
        postPreviewApp
          .get(GraphQLSchemaHost)
          .schema.getQueryType()
          ?.getFields() ?? {};
      expect(runtimeFields.barePing).toBeDefined();
      expect(runtimeFields.abstractSecret).toBeUndefined();
    } finally {
      await postPreviewApp.close();
    }

    const activatedRef = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        ActivatedAbstractModule,
      ],
    }).compile();
    const activatedApp = activatedRef.createNestApplication();
    activatedApp.useLogger(false);
    try {
      await activatedApp.init();
      const activatedFields =
        activatedApp
          .get(GraphQLSchemaHost)
          .schema.getQueryType()
          ?.getFields() ?? {};
      expect(activatedFields.abstractSecret).toBeDefined();
    } finally {
      await activatedApp.close();
    }

    const nullOptionsRef = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRootAsync({
          // @ts-expect-error Exercise the runtime fallback for a null factory result.
          useFactory: () => null,
        }),
      ],
    })
      .overrideProvider(CORE_GRAPHQL_OPTIONS_TOKEN)
      .useValue(null)
      .compile();
    try {
      expect(
        nullOptionsRef.get<{ autoSchemaFile?: unknown }>(GRAPHQL_MODULE_OPTIONS)
          .autoSchemaFile,
      ).toBe("schema.gql");
    } finally {
      await nullOptionsRef.close();
    }

    // Split module registration fails fast.
    const splitDyn = createDynamicResolver(UndecoratedPingResolver, {
      useFactory: () => ({}),
    });
    expect(() => new splitDyn.resolver()).toThrow(
      'Dynamic resolver "UndecoratedPingResolver" was not initialized',
    );
    @Module({ providers: [splitDyn.provider], exports: [splitDyn.provider] })
    class SplitProviderModule {}
    @Module({ imports: [SplitProviderModule], providers: [splitDyn.resolver] })
    class SplitResolverModule {}
    await expect(
      Test.createTestingModule({ imports: [SplitResolverModule] }).compile(),
    ).rejects.toThrow(
      'Dynamic resolver "UndecoratedPingResolver" and its provider must be registered on the same module',
    );

    // Replacing constructor in decorator is rejected and cleans up lazy metadata.
    const lazyMap = (
      LazyMetadataStorage as unknown as {
        lazyMetadataByTarget: Map<unknown, unknown>;
      }
    ).lazyMetadataByTarget;
    const replacingDecorator = ((target: new () => object) =>
      class extends target {}) as unknown as ClassDecorator;
    const invalidDecoratorDyn = createDynamicResolver(UndecoratedPingResolver, {
      useFactory: () => ({
        decorators: [Directive("@deprecated"), replacingDecorator],
      }),
    });
    @Module({
      providers: [invalidDecoratorDyn.resolver, invalidDecoratorDyn.provider],
    })
    class InvalidDecoratorModule {}
    const sizeBefore = lazyMap.size;
    await expect(
      Test.createTestingModule({ imports: [InvalidDecoratorModule] }).compile(),
    ).rejects.toThrow(
      "Dynamic resolver decorators cannot replace the resolver class",
    );
    expect(lazyMap.size).toBe(sizeBefore);

    // Runtime scope / durability changes are rejected.
    const scopeChangedDyn = createDynamicResolver(UndecoratedPingResolver, {
      useFactory: () => ({
        decorators: [Injectable({ scope: Scope.TRANSIENT })],
      }),
    });
    @Module({
      providers: [scopeChangedDyn.resolver, scopeChangedDyn.provider],
    })
    class InvalidScopeModule {}
    await expect(
      Test.createTestingModule({ imports: [InvalidScopeModule] }).compile(),
    ).rejects.toThrow(
      "Dynamic resolver decorators cannot change resolver scope or durability",
    );

    // Non-object options or invalid decorators are rejected.
    const invalidOptsDyn = createDynamicResolver(UndecoratedPingResolver, {
      useFactory: () => null as never,
    });
    @Module({ providers: [invalidOptsDyn.resolver, invalidOptsDyn.provider] })
    class InvalidOptsModule {}
    await expect(
      Test.createTestingModule({ imports: [InvalidOptsModule] }).compile(),
    ).rejects.toThrow("Dynamic resolver factory must return an options object");

    const invalidDecoratorsArrDyn = createDynamicResolver(
      UndecoratedPingResolver,
      {
        useFactory: () => ({
          decorators: ["bad" as unknown as ClassDecorator],
        }),
      },
    );
    @Module({
      providers: [
        invalidDecoratorsArrDyn.resolver,
        invalidDecoratorsArrDyn.provider,
      ],
    })
    class InvalidDecoratorsArrModule {}
    await expect(
      Test.createTestingModule({
        imports: [InvalidDecoratorsArrModule],
      }).compile(),
    ).rejects.toThrow(
      "Dynamic resolver decorators must be an array of class decorators",
    );
  });
});
