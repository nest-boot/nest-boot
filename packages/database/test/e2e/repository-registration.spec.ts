import { MikroORM, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { PgliteDriver } from "@mikro-orm/pglite";
import { RequestContext } from "@nest-boot/request-context";
import {
  Injectable,
  Module,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import {
  BaseEntity,
  DatabaseModule,
  EntityRepository,
  Repository,
} from "../../src/index.js";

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

@Module({
  imports: [DatabaseModule],
  providers: [ArticleRepository, IsolatedRecordRepository],
  exports: [ArticleRepository],
})
class CatalogModule {}

@Injectable()
class Consumer {
  constructor(
    readonly articleRepository: ArticleRepository,
    @Optional() readonly isolatedRecordRepository?: IsolatedRecordRepository,
  ) {}
}

const databaseOptions = {
  driver: PgliteDriver,
  dbName: "memory://",
  entities: [],
};

describe("Repository providers", () => {
  it("exports selected repositories and shares the cached instance per entity manager", async () => {
    const app = await Test.createTestingModule({
      imports: [DatabaseModule.forRoot(databaseOptions), CatalogModule],
      providers: [Consumer],
    }).compile();
    try {
      await app.init();
      const orm = app.get(MikroORM);
      const { articleRepository, isolatedRecordRepository } = app.get(Consumer);
      expect(isolatedRecordRepository).toBeUndefined();
      expect(app.get(IsolatedRecordRepository)).toBeInstanceOf(
        IsolatedRecordRepository,
      );
      // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Compare Nest injection with MikroORM's own cache.
      expect(articleRepository).toBe(orm.em.getRepository(Article));
      const em = orm.em.fork();
      // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Each fork has its own repository cache.
      const forked = em.getRepository(Article);
      expect(articleRepository.withManager(em)).toBe(forked);
      expect(articleRepository.withManager(orm.em)).toBe(articleRepository);
      expect(forked).toBeInstanceOf(ArticleRepository);
      expect(forked).not.toBe(articleRepository);

      await orm.schema.create();
      em.persist(em.create(Article, { title: "Hello" }));
      await em.flush();
      await expect(
        em.findOneOrFail(Article, { title: "Missing" }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await RequestContext.run(
        async () => {
          expect(await articleRepository.findByTitle("Hello")).toHaveLength(1);
        },
        { type: "test", moduleRef: app.get(ModuleRef) },
      );
    } finally {
      await app.close();
    }
  });

  it.each([false, true])(
    "preserves optional entity registration (enabled=%s)",
    async (enabled) => {
      @Entity()
      class OptionalItem extends BaseEntity {}
      @Repository(OptionalItem, { autoLoadEntity: false })
      class OptionalItemRepository extends EntityRepository<OptionalItem> {}

      const app = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            ...databaseOptions,
            entities: enabled ? [Article, OptionalItem] : [Article],
          }),
        ],
        providers: [OptionalItemRepository],
      }).compile();
      try {
        expect(app.get(MikroORM).getMetadata().has(OptionalItem)).toBe(enabled);
        const repository = app.get(OptionalItemRepository);
        if (enabled) {
          expect(repository).toBeInstanceOf(OptionalItemRepository);
        } else {
          expect(repository).toBeNull();
        }
      } finally {
        await app.close();
      }
    },
  );

  it("keeps repository bindings local to the application that provides them", async () => {
    for (const registered of [true, false]) {
      const app = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({ ...databaseOptions, entities: [Article] }),
        ],
        providers: registered ? [ArticleRepository] : [],
      }).compile();
      try {
        // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Check the ORM fallback without a Nest provider.
        const repository = app.get(MikroORM).em.getRepository(Article);
        expect(repository).toBeInstanceOf(EntityRepository);
        expect(repository instanceof ArticleRepository).toBe(registered);
      } finally {
        await app.close();
      }
    }
  });

  it("does not discover an entity from an overridden repository provider", async () => {
    const stub = { findByTitle: vi.fn() };
    const app = await Test.createTestingModule({
      imports: [DatabaseModule.forRoot(databaseOptions), CatalogModule],
      providers: [Consumer],
    })
      .overrideProvider(ArticleRepository)
      .useValue(stub)
      .compile();
    try {
      expect(app.get(Consumer).articleRepository).toBe(stub);
      const metadata = app.get(MikroORM).getMetadata();
      expect(metadata.has(Article)).toBe(false);
      expect(metadata.has(IsolatedRecord)).toBe(true);
    } finally {
      await app.close();
    }
  });

  it("rejects conflicting @Repository registrations targeting the same entity", async () => {
    @Repository(Article)
    // eslint-disable-next-line nest-boot/database-repository-definition -- Register a second class for the same entity.
    class AlternateArticleRepository extends EntityRepository<Article> {}

    await expect(
      Test.createTestingModule({
        imports: [DatabaseModule.forRoot(databaseOptions)],
        providers: [ArticleRepository, AlternateArticleRepository],
      }).compile(),
    ).rejects.toThrow(
      'Multiple repositories registered for entity "Article": "ArticleRepository" and "AlternateArticleRepository".',
    );
  });

  it("rejects startup when a discovery hook overwrites a registered @Repository binding", async () => {
    @Repository(Article)
    // eslint-disable-next-line nest-boot/database-repository-definition -- Simulate a hook replacing a registered repository.
    class OverridingArticleRepository extends EntityRepository<Article> {}

    await expect(
      Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot(databaseOptions),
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
          ...databaseOptions,
          findOneOrFailHandler: (entityName) =>
            new CustomEntityNotFoundError(entityName),
        }),
      ],
      providers: [ArticleRepository],
    }).compile();

    try {
      await app.init();
      const orm = app.get(MikroORM);
      await orm.schema.create();
      const articleRepository = app.get(ArticleRepository);

      await RequestContext.run(
        async () => {
          const missingId = "01945000-0000-7000-8000-000000000404";
          const expected = new CustomEntityNotFoundError("Article");
          await expect(
            articleRepository.findOneOrFail(missingId),
          ).rejects.toThrow(expected);
          await expect(articleRepository.loadOrFail(missingId)).rejects.toThrow(
            expected,
          );
        },
        { type: "test", moduleRef: app.get(ModuleRef) },
      );
    } finally {
      await app.close();
    }
  });
});
