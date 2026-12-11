import { EntityManager, EntitySchema, MikroORM, t } from "@mikro-orm/core";
import {
  Entity,
  Property,
  ReflectMetadataProvider,
} from "@mikro-orm/decorators/legacy";
import { PgliteDriver } from "@mikro-orm/pglite";
import { RequestContext } from "@nest-boot/request-context";
import { Injectable, Module, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { DatabaseModule } from "../../src/database.module.js";
import { DatabaseFeatureRegistry } from "../../src/database-feature.registry.js";
import { BaseEntity, EntityRepository, Repository } from "../../src/index.js";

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

@Entity()
class Article extends BaseEntity {
  @Property({ type: t.text })
  title!: string;
}

@Repository(Article)
class ArticleRepository extends EntityRepository<Article> {
  findByTitle(title: string) {
    return this.find({ title });
  }
}

@Entity()
class IsolatedRecord extends BaseEntity {}

@Repository(IsolatedRecord)
class IsolatedRecordRepository extends EntityRepository<IsolatedRecord> {}

@Injectable()
class ArticleService {
  constructor(
    readonly em: EntityManager,
    readonly articleRepository: ArticleRepository,
  ) {}
}

@Module({
  imports: [
    DatabaseModule.forFeature({
      entities: [optional],
    }),
  ],
  providers: [ArticleRepository, ArticleService],
  exports: [ArticleService],
})
class StaticArticleModule {}

describe("DatabaseModule feature registration", () => {
  it("registers synchronous features, injects custom repositories and generic repositories, and survives app restarts without leaking", async () => {
    for (const includeArticleModule of [true, false, true]) {
      const app = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            driver: PgliteDriver,
            dbName: "memory://",
            entities: [core],
          }),
          ...(includeArticleModule ? [StaticArticleModule] : []),
        ],
      }).compile();

      try {
        await app.init();
        const orm = app.get(MikroORM);
        expect(orm.getMetadata().has(CoreRecord)).toBe(true);
        expect(orm.getMetadata().has(Article)).toBe(includeArticleModule);
        expect(orm.getMetadata().has(OptionalRecord)).toBe(
          includeArticleModule,
        );

        if (includeArticleModule) {
          await orm.schema.create();
          const service = app.get(ArticleService);
          expect(service.em).toBe(orm.em);
          expect(service.articleRepository).toBeInstanceOf(ArticleRepository);
          expect(service.articleRepository).toBeInstanceOf(EntityRepository);
          // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Verify generic custom repository and custom repository wiring via MikroORM.
          expect(orm.em.getRepository(Article)).toBe(service.articleRepository);
          // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Verify generic custom repository fallback for EntitySchema without a dedicated repository.
          const optionalRepo = orm.em.getRepository(optional);
          expect(optionalRepo).toBeInstanceOf(EntityRepository);

          const em = orm.em.fork();
          em.persist(em.create(Article, { title: "Hello" }));
          em.persist(em.create(OptionalRecord, { id: 2 }));
          await em.flush();
          await expect(
            orm.em
              .fork()
              .findOneOrFail(Article, "01945000-0000-7000-8000-000000000404"),
          ).rejects.toBeInstanceOf(NotFoundException);
          await RequestContext.run(
            async () => {
              expect(await service.articleRepository.count()).toBe(1);
              expect(
                await service.articleRepository.findByTitle("Hello"),
              ).toHaveLength(1);
              expect(await optionalRepo.count()).toBe(1);
            },
            { type: "test" },
          );
        }
      } finally {
        await app.close();
      }
    }
  });

  it("collects async features before discovery without leaking registrations between applications", async () => {
    let createdSchema = false;
    for (const enabled of [true, false, true]) {
      const flag = Symbol("feature flag");
      @Module({
        providers: [{ provide: flag, useValue: enabled }],
        exports: [flag],
      })
      class FeatureOptionsModule {}
      const useFactory = vi.fn(async (value: boolean) => {
        await Promise.resolve();
        return { entities: value ? [optional, core] : [] };
      });
      @Module({
        imports: [
          DatabaseModule.forFeatureAsync({
            imports: [FeatureOptionsModule],
            inject: [flag],
            useFactory,
          }),
        ],
        providers: [ArticleRepository, ArticleService],
      })
      class AsyncArticleModule {}
      const app = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            driver: PgliteDriver,
            dbName: "memory://",
            metadataProvider: ReflectMetadataProvider,
            entities: [core],
          }),
          AsyncArticleModule,
        ],
      }).compile();
      try {
        const orm = app.get(MikroORM);
        expect(orm.getMetadata().has(CoreRecord)).toBe(true);
        expect(orm.getMetadata().has(OptionalRecord)).toBe(enabled);
        const service = app.get(ArticleService);
        expect(service.em).toBe(orm.em);
        expect(service.articleRepository).toBeInstanceOf(ArticleRepository);
        expect(useFactory).toHaveBeenCalledExactlyOnceWith(enabled);
        expect(
          orm.config.get("entities").filter((entity) => entity === core),
        ).toHaveLength(1);
        if (!createdSchema) {
          await orm.schema.create();
          createdSchema = true;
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
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [core],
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

  it("resolves optional configuration dependencies without instantiating feature services", async () => {
    const absent = Symbol("absent");
    const factory = vi.fn((value: unknown) => ({
      entities: value ? [optional] : [],
    }));
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [core],
        }),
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
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [core],
        }),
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

  it("preserves multiple importless async features and empty entity lists in the same application", async () => {
    const firstFactory = vi.fn(() => Promise.resolve({ entities: [optional] }));
    const secondFactory = vi.fn(() =>
      Promise.resolve({ entities: [secondary] }),
    );
    const emptyFactory = vi.fn(() => Promise.resolve({ entities: [] }));
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [core],
        }),
        DatabaseModule.forFeatureAsync({ useFactory: firstFactory }),
        DatabaseModule.forFeatureAsync({ useFactory: secondFactory }),
        DatabaseModule.forFeatureAsync({ useFactory: emptyFactory }),
      ],
    }).compile();
    try {
      const orm = app.get(MikroORM);
      expect(orm.getMetadata().has(CoreRecord)).toBe(true);
      expect(orm.getMetadata().has(OptionalRecord)).toBe(true);
      expect(orm.getMetadata().has(SecondaryRecord)).toBe(true);
      expect(firstFactory).toHaveBeenCalledOnce();
      expect(secondFactory).toHaveBeenCalledOnce();
      expect(emptyFactory).toHaveBeenCalledOnce();
      await orm.schema.create();
    } finally {
      await app.close();
    }
  });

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
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [core],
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
      expect(orm.migrator).toBeDefined();
      expect(orm.seeder).toBeDefined();
    } finally {
      await app.close();
    }
  });

  it("exports only selected repositories and shares the ORM instance per manager", async () => {
    @Module({
      imports: [DatabaseModule],
      providers: [ArticleRepository, IsolatedRecordRepository],
      exports: [ArticleRepository],
    })
    class CatalogModule {}

    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          metadataProvider: ReflectMetadataProvider,
          entities: [],
        }),
        CatalogModule,
      ],
      providers: [
        {
          provide: "consumer",
          inject: [
            ArticleRepository,
            { token: IsolatedRecordRepository, optional: true },
          ],
          useFactory: (
            article: ArticleRepository,
            hidden?: IsolatedRecordRepository,
          ) => ({ article, hidden }),
        },
      ],
    }).compile();
    try {
      const { em } = app.get(MikroORM);
      const { article, hidden } = app.get("consumer");
      expect(hidden).toBeUndefined();
      expect(app.get(IsolatedRecordRepository)).toBeInstanceOf(
        IsolatedRecordRepository,
      );
      // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Check the identity of the cached MikroORM instance.
      expect(article).toBe(em.getRepository(Article));
      // eslint-disable-next-line nest-boot/database-no-repository-lookup -- A fork must construct its own custom repository.
      const forked = em.fork().getRepository(Article);
      expect(forked).toBeInstanceOf(ArticleRepository);
      expect(forked).not.toBe(article);
    } finally {
      await app.close();
    }
  });

  it("does not leak @Repository bindings into separate ORM instances without repository registration", async () => {
    const repoApp = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          metadataProvider: ReflectMetadataProvider,
          entities: [],
        }),
      ],
      providers: [IsolatedRecordRepository],
    }).compile();

    try {
      const repoOrm = repoApp.get(MikroORM);
      expect(repoApp.get(IsolatedRecordRepository)).toBeInstanceOf(
        IsolatedRecordRepository,
      );
      // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Verify registered repository binds only inside its ORM instance.
      expect(repoOrm.em.getRepository(IsolatedRecord)).toBeInstanceOf(
        IsolatedRecordRepository,
      );
    } finally {
      await repoApp.close();
    }

    const plainApp = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          metadataProvider: ReflectMetadataProvider,
          entities: [IsolatedRecord],
        }),
      ],
    }).compile();

    try {
      const plainOrm = plainApp.get(MikroORM);
      // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Verify plain ORM instance without repository registration falls back to generic EntityRepository.
      const fallbackRepo = plainOrm.em.getRepository(IsolatedRecord);
      expect(fallbackRepo).toBeInstanceOf(EntityRepository);
      expect(fallbackRepo).not.toBeInstanceOf(IsolatedRecordRepository);
    } finally {
      await plainApp.close();
    }
  });

  it("rejects conflicting @Repository registrations targeting the same entity", async () => {
    @Repository(Article)
    // eslint-disable-next-line nest-boot/database-repository-definition -- Intentional alternate repository name testing cross-feature conflict rejection.
    class AlternateArticleRepository extends EntityRepository<Article> {}

    await expect(
      Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            driver: PgliteDriver,
            dbName: "memory://",
            entities: [],
          }),
        ],
        providers: [ArticleRepository, AlternateArticleRepository],
      }).compile(),
    ).rejects.toThrow(
      'Multiple repositories registered for entity "Article": "ArticleRepository" and "AlternateArticleRepository".',
    );
  });

  it("rejects startup when a discovery hook overwrites a registered @Repository binding", async () => {
    @Repository(Article)
    // eslint-disable-next-line nest-boot/database-repository-definition -- Intentional overriding repository name testing discovery overwrite guard.
    class OverridingArticleRepository extends EntityRepository<Article> {}

    await expect(
      Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            driver: PgliteDriver,
            dbName: "memory://",
            metadataProvider: ReflectMetadataProvider,
            entities: [],
          }),
          DatabaseModule.forFeature({
            discovery: {
              afterDiscovered(metadata) {
                if (metadata.has(Article)) {
                  metadata.get(Article).repository = () =>
                    OverridingArticleRepository;
                }
              },
            },
          }),
        ],
        providers: [ArticleRepository],
      }).compile(),
    ).rejects.toThrow(
      'Repository binding for entity "Article" was overwritten with "OverridingArticleRepository" instead of "ArticleRepository".',
    );
  });

  it("honors a custom global findOneOrFailHandler configured on DatabaseModule.forRoot()", async () => {
    class CustomEntityNotFoundError extends Error {
      constructor(entityName: string) {
        super(`Custom missing: ${entityName}`);
      }
    }

    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          metadataProvider: ReflectMetadataProvider,
          findOneOrFailHandler: (entityName) =>
            new CustomEntityNotFoundError(entityName),
          entities: [],
        }),
        StaticArticleModule,
      ],
    }).compile();

    try {
      await app.init();
      const orm = app.get(MikroORM);
      await orm.schema.create();
      const { articleRepository } = app.get(ArticleService);

      await RequestContext.run(
        async (ctx) => {
          ctx.set(EntityManager, orm.em.fork({ useContext: true }));
          await expect(
            articleRepository.findOneOrFail(
              "01945000-0000-7000-8000-000000000404",
            ),
          ).rejects.toThrow(new CustomEntityNotFoundError("Article"));
          await expect(
            articleRepository.loadOrFail(
              "01945000-0000-7000-8000-000000000404",
            ),
          ).rejects.toThrow(new CustomEntityNotFoundError("Article"));
        },
        { type: "test" },
      );
    } finally {
      await app.close();
    }
  });
});
