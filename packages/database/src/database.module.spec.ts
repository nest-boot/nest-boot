import { DataloaderType, EntityManager, MikroORM } from "@mikro-orm/core";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";

vi.mock("@mikro-orm/nestjs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mikro-orm/nestjs")>();
  return {
    ...actual,
    MikroOrmModule: {
      clearStorage: vi.fn(),
      forMiddleware: vi.fn(),
      forRootAsync: vi.fn(() => ({
        module: class BaseRootModule {},
      })),
    },
  };
});

import {
  getRepositoryToken,
  MikroOrmModule as BaseDatabaseModule,
} from "@mikro-orm/nestjs";
import { RequestContext } from "@nest-boot/request-context";
import type { DynamicModule, FactoryProvider } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { TestEntity } from "../test/entities/test.entity.js";
import {
  DATABASE_FEATURE_REGISTRATION,
  MODULE_OPTIONS_TOKEN,
} from "./database.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./database.module-definition.js";
import { DatabaseFeatureHostModule } from "./database-feature-host.module.js";
import { DatabaseModule } from "./index.js";
import type { DatabaseModuleFeatureOptions } from "./interfaces/database-module-feature-options.interface.js";

type RootOptionsFactory = (
  options: Parameters<typeof DatabaseModule.forRoot>[0],
  registry?: {
    resolve: (
      contextName?: string,
    ) => Promise<Omit<DatabaseModuleFeatureOptions, "contextName">[]>;
  },
) => Promise<Record<string, unknown>>;

/**
 * Returns factory that resolves root database options in the fixture.
 * @returns Factory that resolves root database options in the fixture.
 */
function getRootOptionsFactory(): RootOptionsFactory {
  const baseModule = vi.mocked(BaseDatabaseModule);
  DatabaseModule.forRoot({});
  const [rootOptions] = baseModule.forRootAsync.mock.calls.at(
    -1,
  ) as unknown as [{ useFactory: RootOptionsFactory }];

  return (
    options,
    registry = {
      resolve: () => Promise.resolve([]),
    },
  ) => rootOptions.useFactory(options, registry);
}

/**
 * Returns dynamic module that provides the registered options.
 * @param dynamicModule - Configured Nest dynamic module.
 * @returns Dynamic module that provides the registered options.
 */
function getOptionsModule(dynamicModule: DynamicModule): DynamicModule {
  return dynamicModule.imports?.[0] as DynamicModule;
}

describe("DatabaseModule", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should register synchronous options", () => {
    const options = {
      autoLoadEntities: true,
    };
    const dynamicModule = DatabaseModule.forRoot(options);

    expect(dynamicModule.module).toBe(DatabaseModule);
    expect(getOptionsModule(dynamicModule).providers).toEqual(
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

    expect(dynamicModule.module).toBe(DatabaseModule);
    expect(getOptionsModule(dynamicModule).providers).toEqual(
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
    const databaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "mongodb://ambient.example/ambient";

    try {
      const options = {
        clientUrl: "postgresql://explicit.example/explicit",
      };
      const config = await getRootOptionsFactory()(options);

      expect(config).toMatchObject({
        clientUrl: "postgresql://explicit.example/explicit",
      });

      expect(config).not.toHaveProperty("host");
      expect(config).not.toHaveProperty("dbName");
      expect(config).toMatchObject({
        dataloader: DataloaderType.ALL,
        metadataCache: { enabled: false },
        schemaGenerator: { ignoreSchema: ["mastra"] },
        entities: ["dist/**/*.entity.js"],
        entitiesTs: ["src/**/*.entity.ts"],
      });
    } finally {
      if (databaseUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = databaseUrl;
      }
    }
  });

  it("should use explicit runtime entities for TypeScript discovery", async () => {
    await expect(
      getRootOptionsFactory()({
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
      const config = await getRootOptionsFactory()({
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
      const config = await getRootOptionsFactory()({
        dbName: "memory://",
        schemaGenerator: input,
      });

      expect(config.schemaGenerator).toEqual(expected);
    },
  );

  it("should merge ambient database config with non-connection options", async () => {
    const databaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL =
      "postgresql://user:pass@ambient.example:5432/ambient";

    try {
      await expect(
        getRootOptionsFactory()({
          debug: true,
          driver: PostgreSqlDriver,
        }),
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
    } finally {
      if (databaseUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = databaseUrl;
      }
    }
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

    const syncFeature = DatabaseModule.forFeature({ entities: [TestEntity] });
    const asyncFeature = DatabaseModule.forFeatureAsync({
      useFactory: () => ({ entities: [TestEntity] }),
    });

    expect(syncFeature.module.prototype).toBeInstanceOf(
      DatabaseFeatureHostModule,
    );
    expect(asyncFeature.module.prototype).toBeInstanceOf(
      DatabaseFeatureHostModule,
    );
    expect(syncFeature.module).not.toBe(asyncFeature.module);
    expect(syncFeature.providers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ provide: DATABASE_FEATURE_REGISTRATION }),
        expect.objectContaining({
          provide: getRepositoryToken(TestEntity),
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
    const orm = {
      em: {
        fork,
      },
    } as unknown as MikroORM;
    const registerMiddleware = vi
      .spyOn(RequestContext, "registerMiddleware")
      .mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      providers: [
        DatabaseModule,
        { provide: MODULE_OPTIONS_TOKEN, useValue: {} },
        {
          provide: MikroORM,
          useValue: orm,
        },
      ],
    }).compile();
    const module = moduleRef.get(DatabaseModule);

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
  });

  it("should provide empty options when base options are missing", () => {
    const providers = Reflect.getMetadata("providers", DatabaseModule) as any[];
    const optionsProvider = providers.find(
      (provider) => provider.provide === MODULE_OPTIONS_TOKEN,
    );

    expect(optionsProvider.useFactory(undefined)).toEqual({});
    expect(
      optionsProvider.useFactory({
        autoLoadEntities: true,
      }),
    ).toEqual({
      autoLoadEntities: true,
    });
  });

  it("keeps the session factory out of upstream ORM options", async () => {
    const session = vi.fn(() => ({ role: "anonymous" }));
    const config = await getRootOptionsFactory()({
      dbName: "memory://",
      session,
    });
    expect(config).not.toHaveProperty("session");
    expect(session).not.toHaveBeenCalled();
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
    new DatabaseModule(orm, { session }).onModuleInit();
    expect(session).not.toHaveBeenCalled();

    for (const workspace of ["1", "2"]) {
      const ctx = new RequestContext({ type: "test" });
      ctx.set("workspace", workspace);
      await RequestContext.run(ctx, () => {
        expect(fork).toHaveBeenLastCalledWith({
          useContext: true,
          session: {
            role: "anonymous",
            variables: { "app.workspace.id": workspace },
          },
        });
      });
    }
    expect(session).toHaveBeenCalledTimes(2);
  });

  it("supports an undefined session result", async () => {
    const fork = vi.fn(() => ({}) as EntityManager);
    new DatabaseModule({ em: { fork } } as unknown as MikroORM, {
      session: () => undefined,
    }).onModuleInit();
    await RequestContext.run(
      new RequestContext({ type: "test" }),
      () => undefined,
    );
    expect(fork).toHaveBeenCalledWith({ useContext: true, session: undefined });
  });

  it("stops the request when the session factory fails", async () => {
    const fork = vi.fn();
    const next = vi.fn();
    new DatabaseModule({ em: { fork } } as unknown as MikroORM, {
      session: () => {
        throw new Error("invalid database session");
      },
    }).onModuleInit();
    await expect(
      RequestContext.run(new RequestContext({ type: "test" }), next),
    ).rejects.toThrow("invalid database session");
    expect(fork).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });
});
