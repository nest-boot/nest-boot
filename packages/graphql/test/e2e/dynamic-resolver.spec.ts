import {
  type CanActivate,
  type DynamicModule,
  type ExecutionContext,
  Global,
  type INestApplication,
  Inject,
  Injectable,
  Module,
  Scope,
  SetMetadata,
  type Type,
  UseGuards,
} from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import {
  Directive,
  Extensions,
  GqlExecutionContext,
  GraphQLSchemaFactory,
  Query,
  Resolver,
  TypeMetadataStorage,
} from "@nestjs/graphql";
import { LazyMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/lazy-metadata.storage.js";
import { Test } from "@nestjs/testing";

import {
  createDynamicResolver,
  GraphQLForbiddenError,
  GraphQLModule,
} from "../../src/index.js";
import {
  AlternateTenantNode,
  type GqlRequestContext,
  InheritedInjectDerivedResolver,
  OPTIONAL_SUFFIX,
  postGraphQL,
  PublicTest,
  PublicTestGuard,
  StringNamedTenantResolver,
  TENANT_NAME,
  TenantGraphQLModule,
  TenantHeaderGuard,
  TenantResolver,
  UndecoratedPingResolver,
} from "../dynamic-resolver.fixture.js";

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
});
