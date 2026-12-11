import { EntityManager, MikroORM } from "@mikro-orm/core";
import {
  EntityManager as PgliteEntityManager,
  MikroORM as PgliteMikroORM,
  PgliteDriver,
} from "@mikro-orm/pglite";
import { Injectable, Module } from "@nestjs/common";
import { MODULE_METADATA } from "@nestjs/common/constants.js";
import { Test } from "@nestjs/testing";

import { DatabaseCoreModule } from "../../src/database-core.module.js";
import { DatabaseModule } from "../../src/index.js";
import { TestEntity } from "../entities/test.entity.js";

describe("DatabaseModule driver integration", () => {
  it.each(["forRoot", "forRootAsync"] as const)(
    "%s exposes driver aliases to feature modules importing bare DatabaseModule",
    async (method) => {
      @Injectable()
      class ScopedFeatureService {
        constructor(
          readonly pgliteMikroORM: PgliteMikroORM,
          readonly pgliteEntityManager: PgliteEntityManager,
        ) {}
      }

      @Module({
        imports: [DatabaseModule],
        providers: [ScopedFeatureService],
        exports: [ScopedFeatureService],
      })
      class ScopedFeatureModule {}

      const externalOrm = {};
      const externalEntityManager = {};
      @Module({
        providers: [
          { provide: MikroORM, useValue: externalOrm },
          { provide: EntityManager, useValue: externalEntityManager },
          { provide: PgliteMikroORM, useExisting: MikroORM },
          { provide: PgliteEntityManager, useExisting: EntityManager },
        ],
        exports: [MikroORM, EntityManager, PgliteMikroORM, PgliteEntityManager],
      })
      class ExternalConnectionModule {}

      const options = { dbName: "memory://", entities: [TestEntity] };
      const metadataKeys = [MODULE_METADATA.PROVIDERS, MODULE_METADATA.EXPORTS];
      const coreMetadata = metadataKeys.map(
        (key) => Reflect.getOwnMetadata(key, DatabaseCoreModule) as unknown,
      );
      const registration =
        method === "forRoot"
          ? DatabaseModule.forRoot({ driver: PgliteDriver, ...options })
          : DatabaseModule.forRootAsync({
              driver: PgliteDriver,
              imports: [ExternalConnectionModule],
              inject: [
                MikroORM,
                EntityManager,
                PgliteMikroORM,
                PgliteEntityManager,
              ],
              useFactory: (
                orm: MikroORM,
                em: EntityManager,
                pgliteOrm: PgliteMikroORM,
                pgliteEm: PgliteEntityManager,
              ) => {
                expect(orm).toBe(externalOrm);
                expect(em).toBe(externalEntityManager);
                expect(pgliteOrm).toBe(externalOrm);
                expect(pgliteEm).toBe(externalEntityManager);
                return options;
              },
            });

      for (const [index, key] of metadataKeys.entries()) {
        expect(Reflect.getOwnMetadata(key, DatabaseCoreModule) as unknown).toBe(
          coreMetadata[index],
        );
      }

      const moduleRef = await Test.createTestingModule({
        imports: [ScopedFeatureModule, registration],
      }).compile();

      try {
        await moduleRef.init();
        const orm = moduleRef
          .select(DatabaseCoreModule)
          .get(MikroORM, { strict: true });
        const feature = moduleRef.get(ScopedFeatureService);
        const root = moduleRef.select(registration);

        expect(orm.em.getDriver()).toBeInstanceOf(PgliteDriver);
        expect(feature.pgliteMikroORM).toBe(orm);
        expect(feature.pgliteEntityManager).toBe(orm.em);
        expect(root.get(PgliteMikroORM, { strict: true })).toBe(orm);
        expect(root.get(PgliteEntityManager, { strict: true })).toBe(orm.em);
        expect(orm.config.get("metadataCache").enabled).toBe(false);
        expect(orm.config.get("schemaGenerator").ignoreSchema).toEqual([
          "mastra",
        ]);
      } finally {
        await moduleRef.close();
      }
    },
  );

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
