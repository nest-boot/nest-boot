import {
  Configuration,
  DataloaderType,
  DefaultLogger,
  EntityManager,
  MetadataProvider,
  MikroORM,
} from "@mikro-orm/core";
import { ReflectMetadataProvider } from "@mikro-orm/decorators/legacy";
import { Migration } from "@mikro-orm/migrations";
import { MikroOrmModule as BaseDatabaseModule } from "@mikro-orm/nestjs";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import {
  RequestContext,
  RequestContextMiddlewareManager,
} from "@nest-boot/request-context";
import type { DynamicModule } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import { createConfigStub } from "../../config/test/fixtures/create-config-stub.mjs";
import { MODULE_OPTIONS_TOKEN } from "./database.constants.js";
import { DatabaseCoreModule } from "./database-core.module.js";
import {
  DatabaseModule,
  type DatabaseModuleFeatureOptions,
  EntityRepository,
} from "./index.js";
import type { DatabaseModuleOptions } from "./types/database-module-options.type.js";
import { resolveDatabaseOptions } from "./utils/resolve-database-options.util.js";

/**
 * Resolves root database options using a stubbed feature registry.
 * @param options - Explicit database module options.
 * @param configService - Nest Boot ConfigService instance.
 * @param features - Registered database features.
 * @returns Resolved MikroORM options object.
 */
async function runResolveDatabaseOptions(
  options: DatabaseModuleOptions | undefined,
  configService = createConfigStub({}),
  features: DatabaseModuleFeatureOptions[] = [],
) {
  return await resolveDatabaseOptions(
    options,
    {
      resolve: () => Promise.resolve(features),
      getRepositoryBindings: () => new Map(),
    },
    configService,
  );
}

describe("DatabaseModule", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { options: {}, env: "1", expected: true },
    {
      options: { clientUrl: "postgresql://localhost/explicit" },
      env: "1",
      expected: true,
    },
    { options: { debug: false }, env: "1", expected: false },
    { options: { debug: true }, env: "0", expected: true },
  ])(
    "defaults debug to DEBUG=$env unless overridden by $options",
    async ({ options, env, expected }) => {
      const config = await runResolveDatabaseOptions(
        options,
        createConfigStub({ DEBUG: env, DATABASE_URL: "memory://" }),
      );
      expect(config.debug).toBe(expected);
      expect(config.slowQueryThreshold).toBe(500);
    },
  );

  it("keeps logging defaults when optional settings are undefined", async () => {
    const config = createConfigStub({ DEBUG: "1" });
    const options = await runResolveDatabaseOptions(
      {
        debug: config.getBoolean("DATABASE_DEBUG"),
        slowQueryThreshold: config.getNumber("SLOW_QUERY_THRESHOLD"),
      },
      config,
    );
    expect(options).toMatchObject({ debug: true, slowQueryThreshold: 500 });
  });

  it("tracks slow queries independently of debug and respects an explicit threshold", async () => {
    await expect(runResolveDatabaseOptions({})).resolves.toMatchObject({
      debug: false,
      slowQueryThreshold: 500,
    });
    const config = await runResolveDatabaseOptions({ slowQueryThreshold: 0 });
    expect(config.slowQueryThreshold).toBe(0);
  });

  it("respects custom MikroORM writers and logger factories", async () => {
    const writer = vi.fn();
    const options = await runResolveDatabaseOptions({
      driver: PostgreSqlDriver,
      logger: writer,
      debug: true,
    });
    const config = new Configuration(options, false);
    config.getLogger().logQuery({ query: "select 1" });
    expect(writer).toHaveBeenCalledWith(expect.stringContaining("select 1"));

    const custom = await runResolveDatabaseOptions({
      loggerFactory: DefaultLogger.create,
      slowQueryLoggerFactory: DefaultLogger.create,
    });
    expect(custom.loggerFactory).toBe(DefaultLogger.create);
    expect(custom.slowQueryLoggerFactory).toBe(DefaultLogger.create);
  });

  it("uses explicit entity metadata by default and honors a custom provider", async () => {
    const options = { clientUrl: "postgresql://localhost/explicit" };
    expect((await runResolveDatabaseOptions(options)).metadataProvider).toBe(
      MetadataProvider,
    );
    const config = await runResolveDatabaseOptions({
      ...options,
      metadataProvider: ReflectMetadataProvider,
    });
    expect(config.metadataProvider).toBe(ReflectMetadataProvider);
  });

  it("should not merge ambient database config into explicit connection options", async () => {
    const configService = createConfigStub({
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
      entities: [],
      migrations: { migrationsList: [] },
    });
  });

  it("keeps the supplied migration order across feature registrations", async () => {
    class Migration2 extends Migration {
      override up(): void {
        this.addSql("select 1");
      }
    }
    class Migration1 extends Migration {
      override up(): void {
        this.addSql("select 1");
      }
    }
    const options = await runResolveDatabaseOptions(
      { dbName: "memory://" },
      undefined,
      [
        { migrations: [Migration2] },
        { entities: [] },
        { migrations: [Migration1] },
      ],
    );
    expect(options.migrations?.migrationsList).toEqual([
      Migration2,
      Migration1,
    ]);
  });

  it("enables file discovery only for an explicit glob without a list", async () => {
    const root = { dbName: "memory://", migrations: { glob: "*.js" } };
    const options = await runResolveDatabaseOptions(root);
    expect(options.migrations?.migrationsList).toBeUndefined();
    const registered = await runResolveDatabaseOptions(root, undefined, [
      { migrations: [] },
    ]);
    expect(registered.migrations?.migrationsList).toEqual([]);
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
    const configService = createConfigStub({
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

  it("delegates middleware and storage registration to MikroORM", () => {
    const middlewareModule: DynamicModule = {
      module: class MiddlewareModule {},
    };
    vi.spyOn(BaseDatabaseModule, "forMiddleware").mockReturnValue(
      middlewareModule,
    );
    const clearStorage = vi
      .spyOn(BaseDatabaseModule, "clearStorage")
      .mockReturnValue();

    expect(DatabaseModule.forMiddleware()).toBe(middlewareModule);
    DatabaseModule.clearStorage("reporting");
    expect(clearStorage).toHaveBeenCalledExactlyOnceWith("reporting");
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
    const moduleRef = await Test.createTestingModule({
      providers: [
        DatabaseCoreModule,
        RequestContextMiddlewareManager,
        { provide: MODULE_OPTIONS_TOKEN, useValue: {} },
        {
          provide: MikroORM,
          useValue: orm,
        },
      ],
    }).compile();
    let closed = false;
    try {
      const result = await RequestContext.run((ctx) => ctx.get(EntityManager), {
        moduleRef: moduleRef.get(ModuleRef),
        type: "test",
      });
      expect(fork).toHaveBeenCalledWith({ useContext: true });
      expect(result).toBe(forkedEm);

      await moduleRef.close();
      closed = true;
      expect(close).toHaveBeenCalledOnce();
    } finally {
      if (!closed) {
        await moduleRef.close();
      }
    }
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

  const registerDatabase = (orm: MikroORM, options: DatabaseModuleOptions) => {
    const manager = new RequestContextMiddlewareManager();
    new DatabaseCoreModule(orm, manager, options);
    return {
      get: (token: unknown) =>
        token === RequestContextMiddlewareManager ? manager : undefined,
    } as unknown as ModuleRef;
  };

  it("evaluates the session factory separately inside each request context", async () => {
    const fork = vi.fn(() => ({}) as EntityManager);
    const orm = { em: { fork } } as unknown as MikroORM;
    const session = vi.fn(() => ({
      role: "anonymous",
      variables: {
        "app.workspace.id": RequestContext.get<string>("workspace") ?? "",
      },
    }));
    const moduleRef = registerDatabase(orm, { session });
    expect(session).not.toHaveBeenCalled();

    for (const workspace of ["1", "2"]) {
      const ctx = new RequestContext({ type: "test", moduleRef });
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
    const moduleRef = registerDatabase(
      { em: { fork } } as unknown as MikroORM,
      {
        session: () => undefined,
      },
    );
    await RequestContext.run(() => undefined, { type: "test", moduleRef });
    expect(fork).toHaveBeenCalledWith({ useContext: true, session: undefined });
  });

  it("stops the request when the session factory fails", async () => {
    const fork = vi.fn();
    const next = vi.fn();
    const moduleRef = registerDatabase(
      { em: { fork } } as unknown as MikroORM,
      {
        session: () => {
          throw new Error("invalid database session");
        },
      },
    );
    await expect(
      RequestContext.run(next, { type: "test", moduleRef }),
    ).rejects.toThrow("invalid database session");
    expect(fork).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });
});
