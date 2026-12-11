import { DataloaderType, EntityManager, MikroORM } from "@mikro-orm/core";
import { MikroOrmModule as BaseDatabaseModule } from "@mikro-orm/nestjs";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import { ConfigService } from "@nest-boot/config";
import { RequestContext } from "@nest-boot/request-context";
import type { DynamicModule, FactoryProvider } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { TestEntity } from "../test/entities/test.entity.js";
import {
  BASE_MODULE_OPTIONS_TOKEN,
  DATABASE_FEATURE_REGISTRATION,
  MODULE_OPTIONS_TOKEN,
} from "./database.constants.js";
import { DatabaseCoreModule } from "./database-core.module.js";
import { DatabaseFeatureRegistry } from "./database-feature.registry.js";
import { DatabaseFeatureHostModule } from "./database-feature-host.module.js";
import { DatabaseModule, EntityRepository, Repository } from "./index.js";
import type { DatabaseModuleFeatureOptions } from "./interfaces/database-module-feature-options.interface.js";
import type { DatabaseModuleOptions } from "./types/database-module-options.type.js";
import { resolveDatabaseOptions } from "./utils/resolve-database-options.util.js";

/**
 * Resolves root database options using a stubbed feature registry.
 * @param options - Explicit database module options.
 * @param configService - Nest Boot ConfigService instance.
 * @param registry - Optional feature registry double.
 * @param registry.resolve - Resolver returning registered feature metadata.
 * @returns Resolved MikroORM options object.
 */
async function runResolveDatabaseOptions(
  options: DatabaseModuleOptions | undefined,
  configService = new ConfigService({}),
  registry: Pick<DatabaseFeatureRegistry, "resolve"> = {
    resolve: () =>
      Promise.resolve(
        [] as Omit<DatabaseModuleFeatureOptions, "contextName">[],
      ),
  },
) {
  return await resolveDatabaseOptions(
    options,
    registry as DatabaseFeatureRegistry,
    configService,
  );
}

describe("DatabaseModule", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should register synchronous options", () => {
    const options = {
      autoLoadEntities: true,
      driver: PostgreSqlDriver,
    };
    const dynamicModule = DatabaseModule.forRoot(options);
    const hostModule = dynamicModule.imports?.[0] as DynamicModule;

    expect(dynamicModule.module).toBe(DatabaseModule);
    expect(hostModule.providers).toEqual(
      expect.arrayContaining([
        {
          provide: BASE_MODULE_OPTIONS_TOKEN,
          useValue: options,
        },
      ]),
    );
  });

  it("should register asynchronous options", () => {
    const useFactory = () => ({
      autoLoadEntities: true,
    });
    const dynamicModule = DatabaseModule.forRootAsync({
      useFactory,
    });
    const hostModule = dynamicModule.imports?.[0] as DynamicModule;

    expect(dynamicModule.module).toBe(DatabaseModule);
    expect(dynamicModule.imports).toHaveLength(1);
    expect(hostModule.providers).toEqual(
      expect.arrayContaining([
        {
          inject: [],
          provide: BASE_MODULE_OPTIONS_TOKEN,
          useFactory,
        },
      ]),
    );
  });

  it("should not merge ambient database config into explicit connection options", async () => {
    const configService = new ConfigService({
      DATABASE_URL: "mongodb://ambient.example/ambient",
    });

    const options = {
      clientUrl: "postgresql://explicit.example/explicit",
    };
    const config = await runResolveDatabaseOptions(options, configService);

    expect(config).toMatchObject({
      clientUrl: "postgresql://explicit.example/explicit",
    });

    expect(config).not.toHaveProperty("host");
    expect(config).not.toHaveProperty("dbName");
    expect(config).toMatchObject({
      dataloader: DataloaderType.ALL,
      entityRepository: EntityRepository,
      metadataCache: { enabled: false },
      schemaGenerator: { ignoreSchema: ["mastra"] },
      entities: ["dist/**/*.entity.js"],
      entitiesTs: ["src/**/*.entity.ts"],
    });
  });

  it("should use explicit runtime entities for TypeScript discovery", async () => {
    await expect(
      runResolveDatabaseOptions({
        dbName: "memory://",
        entities: [TestEntity],
      }),
    ).resolves.toMatchObject({
      entities: [TestEntity],
      entitiesTs: [TestEntity],
    });
  });

  it.each([
    { input: undefined, expected: { enabled: false } },
    { input: {}, expected: { enabled: false } },
    {
      input: { pretty: true },
      expected: { enabled: false, pretty: true },
    },
    {
      input: { enabled: undefined, pretty: true },
      expected: { enabled: false, pretty: true },
    },
    {
      input: { enabled: false, pretty: true },
      expected: { enabled: false, pretty: true },
    },
    {
      input: {
        enabled: true,
        pretty: true,
        options: { cacheDir: "custom-cache" },
      },
      expected: {
        enabled: true,
        pretty: true,
        options: { cacheDir: "custom-cache" },
      },
    },
  ])(
    "should apply metadata cache defaults to $input",
    async ({ input, expected }) => {
      const config = await runResolveDatabaseOptions({
        dbName: "memory://",
        metadataCache: input,
      });

      expect(config.metadataCache).toEqual(expected);
    },
  );

  it.each([
    { input: undefined, expected: { ignoreSchema: ["mastra"] } },
    { input: {}, expected: { ignoreSchema: ["mastra"] } },
    {
      input: { disableForeignKeys: true },
      expected: { disableForeignKeys: true, ignoreSchema: ["mastra"] },
    },
    {
      input: { ignoreSchema: undefined, disableForeignKeys: true },
      expected: { disableForeignKeys: true, ignoreSchema: ["mastra"] },
    },
    {
      input: { ignoreSchema: [] },
      expected: { ignoreSchema: [] },
    },
    {
      input: { ignoreSchema: ["custom"], disableForeignKeys: true },
      expected: { disableForeignKeys: true, ignoreSchema: ["custom"] },
    },
  ])(
    "should apply schema generator defaults to $input",
    async ({ input, expected }) => {
      const config = await runResolveDatabaseOptions({
        dbName: "memory://",
        schemaGenerator: input,
      });

      expect(config.schemaGenerator).toEqual(expected);
    },
  );

  it("should merge ambient database config with non-connection options", async () => {
    const configService = new ConfigService({
      DATABASE_URL: "postgresql://user:pass@ambient.example:5432/ambient",
    });

    await expect(
      runResolveDatabaseOptions(
        {
          debug: true,
          driver: PostgreSqlDriver,
        },
        configService,
      ),
    ).resolves.toMatchObject({
      dbName: "ambient",
      metadataCache: { enabled: false },
      debug: true,
      driver: PostgreSqlDriver,
      host: "ambient.example",
      password: "pass",
      port: 5432,
      user: "user",
    });
  });

  it("should build isolated feature host modules and delegate middleware and storage registration", () => {
    const middlewareModule: DynamicModule = {
      module: class MiddlewareModule {},
    };
    vi.spyOn(BaseDatabaseModule, "forMiddleware").mockReturnValue(
      middlewareModule,
    );
    const clearStorage = vi
      .spyOn(BaseDatabaseModule, "clearStorage")
      .mockReturnValue();

    @Repository(TestEntity)
    class TestEntityRepository extends EntityRepository<TestEntity> {}

    const syncFeature = DatabaseModule.forFeature({
      repositories: [TestEntityRepository],
    });
    const asyncFeature = DatabaseModule.forFeatureAsync({
      repositories: [TestEntityRepository],
      useFactory: () => ({ entities: [TestEntity] }),
    });

    expect(syncFeature.module.prototype).toBeInstanceOf(
      DatabaseFeatureHostModule,
    );
    expect(asyncFeature.module.prototype).toBeInstanceOf(
      DatabaseFeatureHostModule,
    );
    expect(syncFeature.module).not.toBe(asyncFeature.module);
    expect(syncFeature.imports).toEqual([DatabaseModule]);
    expect(asyncFeature.imports).toEqual([DatabaseModule]);
    expect(syncFeature.providers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provide: DATABASE_FEATURE_REGISTRATION }),
        expect.objectContaining({
          provide: TestEntityRepository,
        }) as FactoryProvider,
      ]),
    );
    expect(asyncFeature.providers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provide: DATABASE_FEATURE_REGISTRATION }),
        expect.objectContaining({
          provide: TestEntityRepository,
        }) as FactoryProvider,
      ]),
    );
    expect(asyncFeature.exports).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          provide: TestEntityRepository,
        }) as FactoryProvider,
      ]),
    );
    expect(DatabaseModule.forMiddleware()).toBe(middlewareModule);
    DatabaseModule.clearStorage();
    expect(clearStorage).toHaveBeenCalledTimes(1);
  });

  it("should register request context middleware that forks the entity manager", async () => {
    const forkedEm = {} as EntityManager;
    const fork = vi.fn(() => forkedEm);
    const close = vi.fn();
    const orm = {
      close,
      em: {
        fork,
        getConnection: () => ({}),
      },
    } as unknown as MikroORM;
    const registerMiddleware = vi
      .spyOn(RequestContext, "registerMiddleware")
      .mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      providers: [
        DatabaseCoreModule,
        { provide: MODULE_OPTIONS_TOKEN, useValue: {} },
        {
          provide: MikroORM,
          useValue: orm,
        },
      ],
    }).compile();
    const module = moduleRef.get(DatabaseCoreModule);

    module.onModuleInit();

    expect(registerMiddleware).toHaveBeenCalledWith(
      "database",
      expect.any(Function),
    );

    const middleware = registerMiddleware.mock.calls[0][1];
    const ctx = {
      set: vi.fn(),
    };
    const next = vi.fn(async () => {
      await Promise.resolve();
      return "next-result";
    });

    await expect(middleware(ctx as never, next)).resolves.toBe("next-result");
    expect(fork).toHaveBeenCalledWith({
      useContext: true,
    });
    expect(ctx.set).toHaveBeenCalledWith(EntityManager, forkedEm);

    await moduleRef.close();
    expect(close).toHaveBeenCalledOnce();
  });

  it("should resolve default module options synchronously without ORM side effects when base options are missing", () => {
    const providers = Reflect.getMetadata(
      "providers",
      DatabaseCoreModule,
    ) as any[];
    const optionsProvider = providers.find(
      (provider) => provider.provide === MODULE_OPTIONS_TOKEN,
    );

    expect(optionsProvider.useFactory(undefined)).toEqual({
      healthCheck: true,
    });
    expect(
      optionsProvider.useFactory({
        autoLoadEntities: true,
        healthCheck: false,
      }),
    ).toEqual({
      autoLoadEntities: true,
      healthCheck: false,
    });
  });

  it("keeps the session factory out of upstream ORM options", async () => {
    const session = vi.fn(() => ({ role: "anonymous" }));
    const config = await runResolveDatabaseOptions({
      dbName: "memory://",
      session,
    });
    expect(config).not.toHaveProperty("session");
    expect(session).not.toHaveBeenCalled();
  });

  it("rejects subscribers passed via DatabaseModuleOptions at runtime", async () => {
    await expect(
      runResolveDatabaseOptions({
        dbName: "memory://",
        subscribers: [],
      } as unknown as DatabaseModuleOptions),
    ).rejects.toThrow(
      'DatabaseModuleOptions does not support "subscribers". Register EventSubscriber classes as @Injectable() providers in their owning module and call em.getEventManager().registerSubscriber(this) in the constructor.',
    );

    const config = await runResolveDatabaseOptions({
      dbName: "memory://",
      subscribers: undefined,
    });
    expect(config).not.toHaveProperty("subscribers");
  });

  it("evaluates the session factory separately inside each request context", async () => {
    const fork = vi.fn(() => ({}) as EntityManager);
    const orm = { em: { fork } } as unknown as MikroORM;
    const session = vi.fn(() => ({
      role: "anonymous",
      variables: {
        "app.workspace.id": RequestContext.get<string>("workspace") ?? "",
      },
    }));
    new DatabaseCoreModule(orm, { session }).onModuleInit();
    expect(session).not.toHaveBeenCalled();

    for (const workspace of ["1", "2"]) {
      const ctx = new RequestContext({ type: "test" });
      ctx.set("workspace", workspace);
      await RequestContext.run(() => {
        expect(fork).toHaveBeenLastCalledWith({
          useContext: true,
          session: {
            role: "anonymous",
            variables: { "app.workspace.id": workspace },
          },
        });
      }, ctx);
    }
    expect(session).toHaveBeenCalledTimes(2);
  });

  it("supports an undefined session result", async () => {
    const fork = vi.fn(() => ({}) as EntityManager);
    new DatabaseCoreModule({ em: { fork } } as unknown as MikroORM, {
      session: () => undefined,
    }).onModuleInit();
    await RequestContext.run(() => undefined, { type: "test" });
    expect(fork).toHaveBeenCalledWith({ useContext: true, session: undefined });
  });

  it("stops the request when the session factory fails", async () => {
    const fork = vi.fn();
    const next = vi.fn();
    new DatabaseCoreModule({ em: { fork } } as unknown as MikroORM, {
      session: () => {
        throw new Error("invalid database session");
      },
    }).onModuleInit();
    await expect(RequestContext.run(next, { type: "test" })).rejects.toThrow(
      "invalid database session",
    );
    expect(fork).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });
});
