import { MikroORM } from "@mikro-orm/core";
import {
  EntityManager as PgliteEntityManager,
  PgliteDriver,
} from "@mikro-orm/pglite";
import { Injectable, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { DatabaseModule } from "../../src/index.js";
import { TestEntity } from "../entities/test.entity.js";

describe("DatabaseModule driver integration", () => {
  it("registers the driver-specific entity manager and exposes it to feature modules importing bare DatabaseModule", async () => {
    @Injectable()
    class ScopedFeatureService {
      constructor(readonly pgliteEntityManager: PgliteEntityManager) {}
    }

    @Module({
      imports: [DatabaseModule],
      providers: [ScopedFeatureService],
      exports: [ScopedFeatureService],
    })
    class ScopedFeatureModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        ScopedFeatureModule,
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [TestEntity],
        }),
      ],
    }).compile();

    await moduleRef.init();

    const orm = moduleRef.get(MikroORM);

    expect(moduleRef.get(PgliteEntityManager)).toBe(orm.em);
    expect(moduleRef.get(ScopedFeatureService).pgliteEntityManager).toBe(
      orm.em,
    );
    expect(orm.config.get("metadataCache").enabled).toBe(false);
    expect(orm.config.get("schemaGenerator").ignoreSchema).toEqual(["mastra"]);

    await moduleRef.close();
  });

  it("ignores the mastra schema during live schema diff by default and allows overriding", async () => {
    const defaultModuleRef = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [TestEntity],
        }),
      ],
    }).compile();

    try {
      await defaultModuleRef.init();
      const orm = defaultModuleRef.get(MikroORM<PgliteDriver>);

      await orm.schema.create();
      await orm.em.execute('create schema if not exists "mastra"');
      await orm.em.execute(
        'create table "mastra"."mastra_threads" ("id" text primary key)',
      );

      const updateSql = await orm.schema.getUpdateSchemaSQL();
      expect(updateSql).not.toContain("mastra");
    } finally {
      await defaultModuleRef.close();
    }

    const overrideModuleRef = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [TestEntity],
          schemaGenerator: {
            ignoreSchema: [],
          },
        }),
      ],
    }).compile();

    try {
      await overrideModuleRef.init();
      const orm = overrideModuleRef.get(MikroORM<PgliteDriver>);

      await orm.schema.create();
      await orm.em.execute('create schema if not exists "mastra"');
      await orm.em.execute(
        'create table "mastra"."mastra_threads" ("id" text primary key)',
      );

      const updateSql = await orm.schema.getUpdateSchemaSQL();
      expect(updateSql).toContain('"mastra"."mastra_threads"');
      expect(updateSql).toContain('drop schema if exists "mastra"');
    } finally {
      await overrideModuleRef.close();
    }
  });

  it("keeps metadata caching disabled with partial async options", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRootAsync({
          driver: PgliteDriver,
          useFactory: async () => {
            await Promise.resolve();
            return {
              driver: PgliteDriver,
              dbName: "memory://",
              entities: [TestEntity],
              metadataCache: { pretty: true },
            };
          },
        }),
      ],
    }).compile();

    try {
      await moduleRef.init();
      expect(moduleRef.get(MikroORM).config.get("metadataCache")).toMatchObject(
        {
          enabled: false,
          pretty: true,
        },
      );
    } finally {
      await moduleRef.close();
    }
  });

  it("uses top-level driver as the runtime fallback in forRootAsync when useFactory omits driver", async () => {
    const previousDatabaseUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    let moduleRef:
      | Awaited<
          ReturnType<ReturnType<typeof Test.createTestingModule>["compile"]>
        >
      | undefined;

    try {
      moduleRef = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRootAsync({
            driver: PgliteDriver,
            useFactory: async () => {
              await Promise.resolve();
              return {
                dbName: "memory://",
                entities: [TestEntity],
              };
            },
          }),
        ],
      }).compile();

      await moduleRef.init();
      const orm = moduleRef.get(MikroORM);
      expect(moduleRef.get(PgliteEntityManager)).toBe(orm.em);
    } finally {
      if (previousDatabaseUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previousDatabaseUrl;
      }
      await moduleRef?.close();
    }
  });

  it("supports zero-forRoot static DatabaseModule and feature-only registration via DATABASE_URL, plus forRoot override", async () => {
    const globalWithImport = globalThis as {
      dynamicImportProvider?: (id: string) => Promise<unknown>;
    };
    globalWithImport.dynamicImportProvider = async (id: string) =>
      await import(/* @vite-ignore */ id);
    vi.stubEnv("DATABASE_URL", "memory://");

    let zeroConfigRef:
      | Awaited<
          ReturnType<ReturnType<typeof Test.createTestingModule>["compile"]>
        >
      | undefined;

    try {
      zeroConfigRef = await Test.createTestingModule({
        imports: [DatabaseModule.forFeature({ entities: [TestEntity] })],
      }).compile();
      await zeroConfigRef.init();
      expect(zeroConfigRef.get(MikroORM).getMetadata().has(TestEntity)).toBe(
        true,
      );
    } finally {
      delete globalWithImport.dynamicImportProvider;
      vi.unstubAllEnvs();
      await zeroConfigRef?.close();
    }

    const overriddenRef = await Test.createTestingModule({
      imports: [
        DatabaseModule,
        DatabaseModule.forFeature({ entities: [TestEntity] }),
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
        }),
      ],
    }).compile();

    try {
      await overriddenRef.init();
      const orm = overriddenRef.get(MikroORM);
      expect(orm.getMetadata().has(TestEntity)).toBe(true);
      expect(overriddenRef.get(PgliteEntityManager)).toBe(orm.em);
    } finally {
      await overriddenRef.close();
    }
  });
});
