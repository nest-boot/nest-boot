import {
  type CallHandler,
  type CanActivate,
  Catch,
  type ConfigurableModuleAsyncOptions,
  ConfigurableModuleBuilder,
  type DynamicModule,
  type ExceptionFilter,
  type ExecutionContext,
  Global,
  type INestApplication,
  Inject,
  Injectable,
  Module,
  type NestInterceptor,
  Optional,
  type PipeTransform,
  Scope,
  SetMetadata,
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
  Reflector,
  SerializedGraph,
} from "@nestjs/core";
import { DiscoverableMetaHostCollection } from "@nestjs/core/discovery/discoverable-meta-host-collection.js";
import {
  Args,
  Context,
  Directive,
  Extensions,
  Field,
  GqlExecutionContext,
  GRAPHQL_MODULE_OPTIONS,
  GraphQLSchemaFactory,
  GraphQLSchemaHost,
  ObjectType,
  Parent,
  Query,
  ResolveField,
  Resolver,
  TypeMetadataStorage,
} from "@nestjs/graphql";
import { LazyMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/lazy-metadata.storage.js";
import { Test } from "@nestjs/testing";

import { MODULE_OPTIONS_TOKEN as CORE_GRAPHQL_OPTIONS_TOKEN } from "../../src/graphql.constants.js";
import {
  createDynamicResolver,
  GraphQLForbiddenError,
  GraphQLModule,
  withDynamicResolver,
} from "../../src/index.js";

const TENANT_NAME = Symbol("TENANT_NAME");
const OPTIONAL_SUFFIX = Symbol("OPTIONAL_SUFFIX");
const IS_PUBLIC_TEST_KEY = "test:isPublic";
const PublicTest = () => SetMetadata(IS_PUBLIC_TEST_KEY, true);

interface TenantResolverOptions {
  tenant: string;
  decorators?: ClassDecorator[];
}

interface GqlRequestContext {
  req: { headers: Record<string, string | undefined> };
}

interface GqlResponseBody {
  data?: Record<string, unknown>;
  errors?: { message?: string }[];
}

/**
 * Executes a GraphQL POST request against a listening Nest application URL.
 * @param baseUrl - Base URL returned by `app.getUrl()`.
 * @param query - GraphQL query string.
 * @param headers - Optional extra request headers.
 * @returns Parsed GraphQL JSON response body.
 */
async function postGraphQL(
  baseUrl: string,
  query: string,
  headers: Record<string, string> = {},
): Promise<GqlResponseBody> {
  const response = await fetch(`${baseUrl}/graphql`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify({ query }),
  });
  expect(response.status).toBe(200);
  return (await response.json()) as GqlResponseBody;
}

@ObjectType()
class TenantNode {
  @Field(() => String)
  tenant!: string;
}

@ObjectType()
class AlternateTenantNode {
  @Field(() => String)
  tenant!: string;
}

@Injectable()
class PublicTestGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (
      this.reflector.getAllAndOverride<boolean | undefined>(
        IS_PUBLIC_TEST_KEY,
        [context.getHandler(), context.getClass()],
      )
    ) {
      return true;
    }
    throw new GraphQLForbiddenError("PublicTest required");
  }
}

@Injectable()
class TenantHeaderGuard implements CanActivate {
  constructor(@Inject(TENANT_NAME) private readonly tenant: string) {}

  canActivate(context: ExecutionContext): boolean {
    const gqlCtx =
      GqlExecutionContext.create(context).getContext<GqlRequestContext>();
    if (gqlCtx.req.headers["x-tenant"] === this.tenant) {
      return true;
    }
    throw new GraphQLForbiddenError("Invalid tenant header");
  }
}

@Resolver(() => TenantNode)
class TenantResolver {
  constructor(
    @Inject(TENANT_NAME) private readonly tenant: string,
    @Optional() @Inject(OPTIONAL_SUFFIX) private readonly suffix = "default",
  ) {}

  @Query(() => TenantNode)
  tenantInfo(): TenantNode {
    return { tenant: `${this.tenant}:${this.suffix}` };
  }

  @ResolveField(() => String)
  badge(@Parent() node: TenantNode): string {
    return `[${node.tenant}]`;
  }
}

class BaseWithInjectedSecret {
  constructor(@Inject(TENANT_NAME) protected readonly secretTenant: string) {}
}

@Injectable()
@Resolver()
class InheritedInjectDerivedResolver extends BaseWithInjectedSecret {
  @Query(() => String)
  inheritedTenantEcho(): string {
    return this.secretTenant;
  }
}

@Resolver("TenantNode")
class StringNamedTenantResolver {
  @ResolveField(() => String)
  stringNamedTag(@Parent() node: TenantNode): string {
    return `tag:${node.tenant}`;
  }
}

class UndecoratedPingResolver {
  @Query(() => String)
  barePing(@Args("echo", { defaultValue: "pong" }) echo: string): string {
    return echo;
  }
}

const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<TenantResolverOptions>().build();

@Module({
  providers: [
    {
      provide: TENANT_NAME,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: TenantResolverOptions) => options.tenant,
    },
  ],
})
class TenantGraphQLModule extends ConfigurableModuleClass {
  static override register(options: TenantResolverOptions): DynamicModule {
    const base = super.register(options);
    return withDynamicResolver(
      {
        ...base,
        providers: [...(base.providers ?? []), TenantResolver],
      },
      TenantResolver,
      {
        inject: [MODULE_OPTIONS_TOKEN],
        useFactory: (resolved: TenantResolverOptions) => ({
          decorators: resolved.decorators,
        }),
      },
    );
  }

  static override registerAsync(
    options: ConfigurableModuleAsyncOptions<TenantResolverOptions>,
  ): DynamicModule {
    return withDynamicResolver(super.registerAsync(options), TenantResolver, {
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: async (resolved: TenantResolverOptions) => {
        await new Promise<void>((resolve) => setImmediate(resolve));
        return { decorators: resolved.decorators };
      },
    });
  }
}

describe("dynamic resolver helpers", () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it("supports withDynamicResolver, shorthand exports, inherited @Inject() tokens, dynamic @Resolver() overrides, and zero-leak cleanup", async () => {
    const lazyMap = (
      LazyMetadataStorage as unknown as {
        lazyMetadataByTarget: Map<unknown, unknown[]>;
      }
    ).lazyMetadataByTarget;
    const lazySizeBefore = lazyMap.size;

    const bareDyn = createDynamicResolver(UndecoratedPingResolver, {
      useFactory: () => ({
        decorators: [
          PublicTest(),
          Injectable({ scope: Scope.DEFAULT }),
          Directive("@deprecated"),
        ],
      }),
    });
    const derivedDyn = createDynamicResolver(InheritedInjectDerivedResolver, {
      useFactory: () => ({ decorators: [PublicTest(), Injectable()] }),
    });
    const stringNamedDyn = createDynamicResolver(StringNamedTenantResolver, {
      useFactory: () => ({ decorators: [PublicTest()] }),
    });
    const overriddenHostDyn = createDynamicResolver(StringNamedTenantResolver, {
      useFactory: () => ({
        decorators: [
          PublicTest(),
          Directive("@deprecated"),
          Extensions({ source: "dynamic" }),
          Resolver(() => AlternateTenantNode),
        ],
      }),
    });
    expect(lazyMap.size).toBe(lazySizeBefore);

    @Resolver()
    class AlternateQueryResolver {
      @PublicTest()
      @Query(() => AlternateTenantNode)
      altNode(): AlternateTenantNode {
        return { tenant: "alt" };
      }
    }
    const lazySizeAfterStaticDecls = lazyMap.size;
    const getNoTargetLength = (): number => {
      for (const [k, v] of lazyMap.entries()) {
        if (typeof k === "symbol" && k.description === "NO_TARGET_METADATA") {
          return v.length;
        }
      }
      return 0;
    };
    const noTargetLenBefore = getNoTargetLength();

    @Module({
      providers: [
        { provide: TENANT_NAME, useValue: "derived-tenant" },
        bareDyn.resolver,
        bareDyn.provider,
        derivedDyn.resolver,
        derivedDyn.provider,
        stringNamedDyn.resolver,
        stringNamedDyn.provider,
        overriddenHostDyn.resolver,
        overriddenHostDyn.provider,
        AlternateQueryResolver,
      ],
      exports: [bareDyn.resolver],
    })
    class ExtraResolversModule {}

    @Injectable()
    class ExportedResolverConsumer {
      constructor(
        @Inject(bareDyn.resolver)
        readonly pingResolver: UndecoratedPingResolver,
      ) {}
    }

    const storageMap = (
      TypeMetadataStorage as unknown as {
        metadataByTargetCollection: { storageMap: Map<unknown, unknown> };
      }
    ).metadataByTargetCollection.storageMap;

    const cliOnlyRef = await Test.createTestingModule({
      imports: [ExtraResolversModule],
    }).compile();
    const cliRuntimeClass = cliOnlyRef.get<Type<UndecoratedPingResolver>>(
      bareDyn.provider.provide,
    );
    expect(storageMap.has(cliRuntimeClass)).toBe(false);
    expect(getNoTargetLength()).toBe(noTargetLenBefore);
    await cliOnlyRef.close();

    const moduleRef = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        ExtraResolversModule,
        TenantGraphQLModule.register({
          tenant: "alpha",
          decorators: [PublicTest(), UseGuards(TenantHeaderGuard)],
        }),
      ],
      providers: [
        ExportedResolverConsumer,
        { provide: APP_GUARD, useClass: PublicTestGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useLogger(false);
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();

    const bareRuntimeClass = app.get<Type<UndecoratedPingResolver>>(
      bareDyn.provider.provide,
    );
    expect(app.get(bareDyn.resolver)).toBeInstanceOf(bareRuntimeClass);
    expect(app.get(bareDyn.resolver)).toBeInstanceOf(UndecoratedPingResolver);
    expect(app.get(ExportedResolverConsumer).pingResolver).toBe(
      app.get(bareDyn.resolver),
    );
    expect(app.get(TenantResolver)).toBeInstanceOf(TenantResolver);
    expect(storageMap.has(bareRuntimeClass)).toBe(false);
    expect(storageMap.has(bareDyn.resolver)).toBe(false);
    expect(getNoTargetLength()).toBe(noTargetLenBefore);

    const schemaFactory = app.get(GraphQLSchemaFactory);
    const secondSchema = await schemaFactory.create([
      app.get<Type<StringNamedTenantResolver>>(
        overriddenHostDyn.provider.provide,
      ),
      AlternateQueryResolver,
    ]);
    expect(
      (
        secondSchema.getType("AlternateTenantNode") as
          | { getFields?: () => Record<string, unknown> }
          | undefined
      )?.getFields?.().stringNamedTag,
    ).toBeDefined();

    const denied = await postGraphQL(
      url,
      "{ tenantInfo { tenant badge stringNamedTag } }",
    );
    expect(denied.errors?.[0]?.message).toBe("Invalid tenant header");

    const allowed = await postGraphQL(
      url,
      '{ barePing(echo: "hi") inheritedTenantEcho tenantInfo { tenant badge stringNamedTag } altNode { tenant stringNamedTag } }',
      { "x-tenant": "alpha" },
    );
    expect(allowed).toEqual({
      data: {
        barePing: "hi",
        inheritedTenantEcho: "derived-tenant",
        tenantInfo: {
          tenant: "alpha:default",
          badge: "[alpha:default]",
          stringNamedTag: "tag:alpha:default",
        },
        altNode: {
          tenant: "alt",
          stringNamedTag: "tag:alt",
        },
      },
    });

    await app.close();
    app = undefined;
    expect(storageMap.has(bareRuntimeClass)).toBe(false);
    expect(lazyMap.size).toBe(lazySizeAfterStaticDecls);
  });

  it("isolates per-application metadata and enhancers across concurrent containers and preserves distinct deep-hash identities", async () => {
    const SHARED_CONFIG = Symbol("SHARED_CONFIG");
    const APP1_ONLY_DEP = Symbol("APP1_ONLY_DEP");
    const REQUIRED_ROLE_KEY = Symbol("REQUIRED_ROLE_KEY");

    @Injectable()
    class CallerAttachedGuard implements CanActivate {
      canActivate(context: ExecutionContext): boolean {
        const gqlCtx =
          GqlExecutionContext.create(context).getContext<GqlRequestContext>();
        if (gqlCtx.req.headers["x-caller"] === "ok") {
          return true;
        }
        throw new GraphQLForbiddenError("Caller guard blocked");
      }
    }

    @Injectable()
    class App1ExclusiveGuard implements CanActivate {
      constructor(@Inject(APP1_ONLY_DEP) private readonly secret: string) {}

      canActivate(context: ExecutionContext): boolean {
        const gqlCtx =
          GqlExecutionContext.create(context).getContext<GqlRequestContext>();
        if (gqlCtx.req.headers["x-secret"] === this.secret) {
          return true;
        }
        throw new GraphQLForbiddenError("App1 secret mismatch");
      }
    }

    @Injectable()
    class RoleGuard implements CanActivate {
      constructor(private readonly reflector: Reflector) {}

      canActivate(context: ExecutionContext): boolean {
        const role = this.reflector.getAllAndOverride<string | undefined>(
          REQUIRED_ROLE_KEY,
          [context.getHandler(), context.getClass()],
        );
        if (!role) {
          return true;
        }
        const gqlCtx =
          GqlExecutionContext.create(context).getContext<GqlRequestContext>();
        if (gqlCtx.req.headers["x-role"] === role) {
          return true;
        }
        throw new GraphQLForbiddenError("Role mismatch");
      }
    }

    const sharedDyn = createDynamicResolver(TenantResolver, {
      inject: [SHARED_CONFIG],
      useFactory: (decorators: ClassDecorator[]) => ({ decorators }),
    });
    UseGuards(CallerAttachedGuard)(sharedDyn.resolver);

    const sharedModule: DynamicModule = {
      module: class SharedResolverModule {},
      providers: [
        { provide: TENANT_NAME, useValue: "shared" },
        { provide: OPTIONAL_SUFFIX, useValue: "custom" },
        { provide: TenantResolver, useClass: sharedDyn.resolver },
        sharedDyn.provider,
      ],
    };

    @Global()
    @Module({
      providers: [
        { provide: APP1_ONLY_DEP, useValue: "s3cr3t" },
        {
          provide: SHARED_CONFIG,
          useValue: [
            SetMetadata(REQUIRED_ROLE_KEY, "admin"),
            UseGuards(App1ExclusiveGuard),
          ],
        },
      ],
      exports: [APP1_ONLY_DEP, SHARED_CONFIG],
    })
    class App1ConfigModule {}

    @Global()
    @Module({
      providers: [{ provide: SHARED_CONFIG, useValue: [] }],
      exports: [SHARED_CONFIG],
    })
    class App2ConfigModule {}

    let app1: INestApplication | undefined;
    let app2: INestApplication | undefined;
    try {
      const [app1Ref, app2Ref] = await Promise.all([
        Test.createTestingModule({
          imports: [
            GraphQLModule.forRoot({
              autoSchemaFile: true,
              graphiql: false,
              fieldResolverEnhancers: ["guards"],
            }),
            App1ConfigModule,
            sharedModule,
          ],
          providers: [{ provide: APP_GUARD, useClass: RoleGuard }],
        }).compile(),
        Test.createTestingModule({
          imports: [
            GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
            App2ConfigModule,
            sharedModule,
          ],
          providers: [{ provide: APP_GUARD, useClass: RoleGuard }],
        }).compile(),
      ]);
      app1 = app1Ref.createNestApplication();
      app1.useLogger(false);
      app2 = app2Ref.createNestApplication();
      app2.useLogger(false);
      await Promise.all([
        app1.listen(0, "127.0.0.1"),
        app2.listen(0, "127.0.0.1"),
      ]);
      const [app1Url, app2Url] = await Promise.all([
        app1.getUrl(),
        app2.getUrl(),
      ]);

      const app2Denied = await postGraphQL(
        app2Url,
        "{ tenantInfo { tenant } }",
      );
      expect(app2Denied.errors?.[0]?.message).toBe("Caller guard blocked");

      const app2Ok = await postGraphQL(
        app2Url,
        "{ tenantInfo { tenant badge } }",
        { "x-caller": "ok" },
      );
      expect(app2Ok).toEqual({
        data: {
          tenantInfo: { tenant: "shared:custom", badge: "[shared:custom]" },
        },
      });

      await app2.close();
      app2 = undefined;

      const app1MissingSecret = await postGraphQL(
        app1Url,
        "{ tenantInfo { tenant badge } }",
        {
          "x-caller": "ok",
          "x-role": "admin",
        },
      );
      expect(app1MissingSecret.errors?.[0]?.message).toBe(
        "App1 secret mismatch",
      );

      const app1Ok = await postGraphQL(
        app1Url,
        "{ tenantInfo { tenant badge } }",
        {
          "x-caller": "ok",
          "x-role": "admin",
          "x-secret": "s3cr3t",
        },
      );
      expect(app1Ok).toEqual({
        data: {
          tenantInfo: { tenant: "shared:custom", badge: "[shared:custom]" },
        },
      });
    } finally {
      await app2?.close();
      await app1?.close();
    }

    const createWrappedRegistration = (tenant: string) =>
      TenantGraphQLModule.registerAsync({
        useFactory: () => ({ tenant }),
      });
    const deepHashRef = await Test.createTestingModule(
      {
        imports: [
          createWrappedRegistration("one"),
          createWrappedRegistration("two"),
        ],
      },
      { moduleIdGeneratorAlgorithm: "deep-hash" },
    ).compile();
    try {
      expect(deepHashRef.get(TenantResolver, { each: true })).toHaveLength(2);
    } finally {
      await deepHashRef.close();
    }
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
          useFactory: () =>
            null as unknown as Parameters<typeof GraphQLModule.forRoot>[0],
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
