import { EntityManager, EntitySchema, MikroORM } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { DatabaseFeatureRegistry } from "../../src/database-feature.registry.js";
import { DatabaseModule, EntityRepository } from "../../src/index.js";

class CoreRecord {
  id!: number;
}
class OptionalRecord {
  id!: number;
}
class SecondaryRecord {
  id!: number;
}

const core = new EntitySchema({
  class: CoreRecord,
  properties: { id: { type: "integer", primary: true } },
});
const optional = new EntitySchema({
  class: OptionalRecord,
  properties: { id: { type: "integer", primary: true } },
});
const secondary = new EntitySchema({
  class: SecondaryRecord,
  properties: { id: { type: "integer", primary: true } },
});

const databaseOptions = {
  driver: PgliteDriver,
  dbName: "memory://",
  entities: [core],
};

describe("DatabaseModule feature registration", () => {
  it("exposes the root entity manager through both feature APIs and isolates applications", async () => {
    @Module({
      imports: [DatabaseModule.forFeature({ entities: [optional] })],
      providers: [{ provide: "syncEm", useExisting: EntityManager }],
    })
    class SyncModule {}

    @Module({
      imports: [
        DatabaseModule.forFeatureAsync({
          useFactory: () => Promise.resolve({ entities: [secondary] }),
        }),
      ],
      providers: [{ provide: "asyncEm", useExisting: EntityManager }],
    })
    class AsyncModule {}

    for (const enabled of [true, false]) {
      const app = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot(databaseOptions),
          ...(enabled ? [SyncModule, AsyncModule] : []),
        ],
      }).compile();
      try {
        const orm = app.get(MikroORM);
        expect(orm.getMetadata().has(OptionalRecord)).toBe(enabled);
        expect(orm.getMetadata().has(SecondaryRecord)).toBe(enabled);
        if (enabled) {
          expect(app.get("syncEm")).toBe(orm.em);
          expect(app.get("asyncEm")).toBe(orm.em);
          // eslint-disable-next-line nest-boot/database-no-repository-lookup -- An EntitySchema without a custom repository uses the configured default.
          expect(orm.em.getRepository(optional)).toBeInstanceOf(
            EntityRepository,
          );
        }
      } finally {
        await app.close();
      }
    }
  });

  it("skips automatic entity loading when autoLoadEntities is false while keeping feature discovery hooks active", async () => {
    const hooks: string[] = [];
    const factory = vi.fn(() => ({
      entities: [optional],
      discovery: {
        afterDiscovered: () => {
          hooks.push("async-feature");
        },
      },
    }));
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          ...databaseOptions,
          autoLoadEntities: false,
          discovery: {
            afterDiscovered: () => {
              hooks.push("application");
            },
          },
        }),
        DatabaseModule.forFeature({
          discovery: {
            afterDiscovered: () => {
              hooks.push("sync-hook-only");
            },
          },
        }),
        DatabaseModule.forFeatureAsync({ useFactory: factory }),
      ],
    }).compile();
    try {
      const orm = app.get(MikroORM);
      expect(orm.getMetadata().has(CoreRecord)).toBe(true);
      expect(orm.getMetadata().has(OptionalRecord)).toBe(false);
      expect(factory).toHaveBeenCalledOnce();
      expect(hooks).toEqual(["sync-hook-only", "async-feature", "application"]);
    } finally {
      await app.close();
    }
  });

  it("passes undefined to the factory for a missing optional dependency", async () => {
    const absent = Symbol("absent");
    const factory = vi.fn((value: unknown) => ({
      entities: value ? [optional] : [],
    }));
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot(databaseOptions),
        DatabaseModule.forFeatureAsync({
          inject: [{ token: absent, optional: true }],
          useFactory: factory,
        }),
      ],
    }).compile();
    try {
      expect(factory).toHaveBeenCalledExactlyOnceWith(undefined);
    } finally {
      await app.close();
    }
  });

  it("isolates feature registrations by connection and shares concurrent resolutions", async () => {
    const reportingFactory = vi.fn(async () => {
      await Promise.resolve();
      return { entities: [optional] };
    });
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot(databaseOptions),
        DatabaseModule.forFeatureAsync({
          contextName: "reporting",
          useFactory: reportingFactory,
        }),
      ],
    }).compile();
    try {
      const orm = app.get(MikroORM);
      expect(orm.getMetadata().has(OptionalRecord)).toBe(false);
      expect(reportingFactory).not.toHaveBeenCalled();
      const registry = app.get(DatabaseFeatureRegistry);
      const [first, second] = await Promise.all([
        registry.resolve("reporting"),
        registry.resolve("reporting"),
      ]);
      expect(first).toEqual([{ entities: [optional] }]);
      expect(second).toBe(first);
      expect(reportingFactory).toHaveBeenCalledOnce();
    } finally {
      await app.close();
    }
  });

  it.each(["reference", "deep-hash"] as const)(
    "resolves each distinct registration once with %s module IDs",
    async (moduleIdGeneratorAlgorithm) => {
      const firstFactory = vi.fn(() =>
        Promise.resolve({ entities: [optional] }),
      );
      const secondFactory = vi.fn(() =>
        Promise.resolve({ entities: [secondary] }),
      );
      const emptyFactory = vi.fn(() => Promise.resolve({ entities: [] }));
      const shared = DatabaseModule.forFeatureAsync({
        useFactory: emptyFactory,
      });
      const hooks: number[] = [];
      const feature = (id: number) =>
        DatabaseModule.forFeature({
          discovery: {
            afterDiscovered() {
              hooks.push(id);
            },
          },
        });
      const app = await Test.createTestingModule(
        {
          imports: [
            DatabaseModule.forRoot(databaseOptions),
            feature(1),
            feature(2),
            DatabaseModule.forFeatureAsync({ useFactory: firstFactory }),
            DatabaseModule.forFeatureAsync({ useFactory: secondFactory }),
            shared,
            shared,
          ],
        },
        { moduleIdGeneratorAlgorithm },
      ).compile();
      try {
        const orm = app.get(MikroORM);
        expect(orm.getMetadata().has(CoreRecord)).toBe(true);
        expect(orm.getMetadata().has(OptionalRecord)).toBe(true);
        expect(orm.getMetadata().has(SecondaryRecord)).toBe(true);
        expect(hooks).toEqual([1, 2]);
        expect(firstFactory).toHaveBeenCalledOnce();
        expect(secondFactory).toHaveBeenCalledOnce();
        expect(emptyFactory).toHaveBeenCalledOnce();
      } finally {
        await app.close();
      }
    },
  );

  it("runs sync and async feature afterDiscovered hooks before the application hook and deduplicates entities", async () => {
    const flag = Symbol("module-local feature flag");
    @Module({
      providers: [{ provide: flag, useValue: true }],
      exports: [flag],
    })
    class EnabledOptionsModule {}
    @Module({
      providers: [{ provide: flag, useValue: false }],
      exports: [flag],
    })
    class DisabledOptionsModule {}
    const useFactory = vi.fn((enabled: boolean) =>
      enabled ? [optional, core] : [core],
    );
    const hooks: string[] = [];
    const register = vi.fn();
    class CustomExtension {
      static register(orm: MikroORM): void {
        register(orm);
      }
    }
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          ...databaseOptions,
          entitiesTs: [core],
          extensions: [CustomExtension, CustomExtension],
          discovery: {
            onMetadata(this: { seen?: boolean }) {
              this.seen = true;
            },
            afterDiscovered(this: { seen?: boolean }) {
              hooks.push(`application:${String(this.seen)}`);
            },
          },
        }),
        DatabaseModule.forFeature({
          entities: [secondary],
          discovery: {
            afterDiscovered: () => {
              hooks.push("sync-feature");
            },
          },
        }),
        DatabaseModule.forFeatureAsync({
          imports: [EnabledOptionsModule],
          inject: [flag],
          useFactory: (enabled: boolean) => ({
            entities: useFactory(enabled),
            discovery: {
              afterDiscovered: () => {
                hooks.push("async-feature");
              },
            },
          }),
        }),
        DatabaseModule.forFeatureAsync({
          imports: [DisabledOptionsModule],
          inject: [flag],
          useFactory: (enabled: boolean) => ({
            entities: useFactory(enabled),
          }),
        }),
      ],
    }).compile();
    try {
      const orm = app.get(MikroORM);
      expect(orm.getMetadata().has(OptionalRecord)).toBe(true);
      expect(orm.getMetadata().has(SecondaryRecord)).toBe(true);
      expect(useFactory).toHaveBeenCalledTimes(2);
      expect(useFactory).toHaveBeenCalledWith(true);
      expect(useFactory).toHaveBeenCalledWith(false);
      for (const key of ["entities", "entitiesTs"] as const) {
        expect(orm.config.get(key)).toEqual([core, secondary, optional]);
      }
      expect(register).toHaveBeenCalledExactlyOnceWith(orm);
      expect(hooks).toEqual([
        "sync-feature",
        "async-feature",
        "application:true",
      ]);
    } finally {
      await app.close();
    }
  });
});
