import "reflect-metadata";

import {
  EntityCaseNamingStrategy,
  EntityManager,
  t,
  wrap,
} from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";
import { RequestContext } from "@nest-boot/request-context";
import { NotFoundException } from "@nestjs/common";

import { BaseEntity } from "../../src/entities/base.entity.js";
import { EntityRepository } from "../../src/repositories/entity.repository.js";
import { TestEntity } from "../entities/test.entity.js";

const SHARED_UUID = "01945000-0000-7000-8000-000000000001";
const MISSING_UUID = "01945000-0000-7000-8000-000000000404";

@Entity({ schema: "*" })
class ScopedTenantEntity extends BaseEntity {
  @Property({ type: t.text })
  label!: string;
}

describe("EntityRepository request context integration", () => {
  let orm: MikroORM;
  let ids: string[];
  let repository: EntityRepository<TestEntity>;

  beforeAll(async () => {
    orm = await MikroORM.init({
      allowGlobalContext: true,
      context: () => {
        if (RequestContext.isActive()) {
          return RequestContext.get(EntityManager);
        }
      },
      dbName: "memory://",
      entityRepository: EntityRepository,
      entities: [TestEntity],
    });
    await orm.schema.create();
    ids = await Promise.all(
      Array.from({ length: 4 }, () => orm.em.insert(new TestEntity())),
    );
    orm.em.clear();
    // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Direct ORM repository lookup in standalone E2E fixture without Nest container.
    repository = orm.em.getRepository<TestEntity, EntityRepository<TestEntity>>(
      TestEntity,
    );
  });

  afterAll(async () => {
    await orm.close(true);
  });

  /**
   * Returns loaded identifiers and the batched lookup spy.
   * @param entityIds - Identifiers of the entities to load.
   * @returns Loaded identifiers and the batched lookup spy.
   */
  async function loadInRequest(entityIds: string[]) {
    return await RequestContext.run(
      async (ctx) => {
        const em = orm.em.fork({ useContext: true });
        const find = vi.spyOn(em, "find");
        ctx.set(EntityManager, em);

        const entities = await Promise.all(
          entityIds.map(async (id) => await repository.load(id)),
        );

        return {
          find,
          ids: entities.map((entity) => entity?.id),
        };
      },
      { type: "test" },
    );
  }

  it("uses application UUIDv7 and database millisecond timestamps for inserts and raw updates", async () => {
    const em = orm.em.fork();
    const entity = em.create(TestEntity, {});
    const assignedId = entity.id;
    expect(assignedId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    await em.persist(entity).flush();
    expect(entity.id).toBe(assignedId);
    expect(entity.createdAt).toBeInstanceOf(Date);
    expect(entity.updatedAt).toEqual(entity.createdAt);

    const [row] = await em.execute<
      { createdMatches: boolean; updatedMatches: boolean }[]
    >(
      `update test_entity set updated_at = '2000-01-01'
       where id = ? returning created_at = ?::timestamptz as "createdMatches",
       updated_at = statement_timestamp()::timestamptz(3) as "updatedMatches"`,
      [entity.id, entity.createdAt.toISOString()],
    );
    expect(row).toEqual({ createdMatches: true, updatedMatches: true });
  });

  it("assigns a UUID on a plain-data upsert and refreshes managed updates", async () => {
    const em = orm.em.fork();
    const row = await em.upsert(
      TestEntity,
      { label: "first", updatedAt: new Date(0) },
      { onConflictFields: ["label"] },
    );
    expect(row.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    row.label = "second";
    await em.flush();
    const saved = await em.fork().findOneOrFail(TestEntity, row.id);
    expect(row.updatedAt.getTime()).toBeGreaterThan(0);
    expect(row.updatedAt).toEqual(saved.updatedAt);
  });

  it("updates the mapped timestamp column with a custom naming strategy", async () => {
    const custom = await MikroORM.init({
      dbName: "memory://",
      entities: [TestEntity],
      namingStrategy: EntityCaseNamingStrategy,
    });
    try {
      await custom.schema.create();
      const em = custom.em.fork();
      const entity = em.create(TestEntity, {});
      await em.persist(entity).flush();
      const rows = await em.execute<{ matches: boolean }[]>(
        `update "TestEntity" set "updatedAt" = '2000-01-01' where id = ?
         returning "updatedAt" = statement_timestamp()::timestamptz(3) as matches`,
        [entity.id],
      );
      expect(rows).toEqual([{ matches: true }]);
    } finally {
      await custom.close(true);
    }
  });

  it("should batch within a request and isolate concurrent requests", async () => {
    const [first, second] = await Promise.all([
      loadInRequest(ids.slice(0, 2)),
      loadInRequest(ids.slice(2)),
    ]);

    expect(first.ids).toEqual(ids.slice(0, 2));
    expect(first.find).toHaveBeenCalledTimes(1);
    expect(second.ids).toEqual(ids.slice(2));
    expect(second.find).toHaveBeenCalledTimes(1);
  });

  it("refreshes partially loaded entities and excludes pending removals from batched lookup", async () => {
    await RequestContext.run(
      async (ctx) => {
        const em = orm.em.fork({ useContext: true });
        ctx.set(EntityManager, em);

        const created = em.create(TestEntity, { label: "full-label" });
        await em.persist(created).flush();
        em.clear();

        await em.findOneOrFail(TestEntity, created.id, { fields: ["id"] });
        const hydrated = await repository.loadOrFail(created.id);
        expect(hydrated.label).toBe("full-label");

        em.remove(hydrated);
        await expect(repository.load(created.id)).resolves.toBeNull();
      },
      { type: "test" },
    );
  });

  it("throws ValidationError when allowGlobalContext is false outside RequestContext", async () => {
    const strictOrm = await MikroORM.init({
      allowGlobalContext: false,
      context: () => {
        if (RequestContext.isActive()) {
          return RequestContext.get(EntityManager);
        }
      },
      dbName: "memory://",
      entityRepository: EntityRepository,
      entities: [TestEntity],
    });
    try {
      await strictOrm.schema.create();
      // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Direct ORM repository lookup testing strict global context rejection.
      const strictRepo = strictOrm.em.getRepository<
        TestEntity,
        EntityRepository<TestEntity>
      >(TestEntity);
      await expect(strictRepo.load(SHARED_UUID)).rejects.toThrow(
        "Using global EntityManager instance methods for context specific actions is disallowed",
      );
    } finally {
      await strictOrm.close(true);
    }
  });

  it("matches uppercase UUID inputs on cold identity map in PostgreSQL/PGlite", async () => {
    await RequestContext.run(
      async (ctx) => {
        const em = orm.em.fork({ useContext: true });
        ctx.set(EntityManager, em);

        const created = em.create(TestEntity, { label: "upper-uuid-test" });
        await em.persist(created).flush();
        const canonicalId = created.id;
        em.clear();

        const loaded = await repository.loadOrFail(canonicalId.toUpperCase());
        expect(loaded.id).toBe(canonicalId);
        expect(loaded.label).toBe("upper-uuid-test");
      },
      { type: "test" },
    );
  });

  it("isolates batched load lookups across schemas on PGlite", async () => {
    const schemaOrm = await MikroORM.init({
      allowGlobalContext: false,
      context: () => {
        if (RequestContext.isActive()) {
          return RequestContext.get(EntityManager);
        }
      },
      dbName: "memory://",
      entityRepository: EntityRepository,
      entities: [ScopedTenantEntity],
    });
    try {
      await schemaOrm.schema.execute(`
        create schema if not exists tenant_a;
        create schema if not exists tenant_b;
        create table tenant_a.scoped_tenant_entity (
          id uuid primary key,
          created_at timestamptz(3) not null default statement_timestamp(),
          updated_at timestamptz(3) not null default statement_timestamp(),
          label text not null
        );
        create table tenant_b.scoped_tenant_entity (
          id uuid primary key,
          created_at timestamptz(3) not null default statement_timestamp(),
          updated_at timestamptz(3) not null default statement_timestamp(),
          label text not null
        );
        insert into tenant_a.scoped_tenant_entity (id, label) values ('${SHARED_UUID}', 'alpha');
        insert into tenant_b.scoped_tenant_entity (id, label) values ('${SHARED_UUID}', 'beta');
      `);
      // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Standalone E2E repository without Nest DI container.
      const scopedRepo = schemaOrm.em.getRepository<
        ScopedTenantEntity,
        EntityRepository<ScopedTenantEntity>
      >(ScopedTenantEntity);

      await RequestContext.run(
        async (ctx) => {
          const em = schemaOrm.em.fork({
            useContext: true,
            schema: "tenant_a",
          });
          ctx.set(EntityManager, em);

          const alpha = await scopedRepo.loadOrFail(SHARED_UUID);
          expect(alpha.label).toBe("alpha");

          em.schema = "tenant_b";
          const beta = await scopedRepo.loadOrFail(SHARED_UUID);
          expect(beta.label).toBe("beta");
        },
        { type: "test" },
      );
    } finally {
      await schemaOrm.close(true);
    }
  });

  it("batches detached reads without returning or overwriting a managed entity", async () => {
    const em = orm.em.fork();
    const repo = new EntityRepository(em, TestEntity);
    const managed = em.create(TestEntity, { label: "old" });
    await em.persist(managed).flush();
    await orm.em.fork().nativeUpdate(TestEntity, managed.id, { label: "new" });
    const find = vi.spyOn(em, "find");

    const [cached, fresh, duplicate] = await Promise.all([
      repo.load(managed.id),
      repo.load(managed.id, { disableIdentityMap: true }),
      repo.loadOrFail(managed.id, { disableIdentityMap: true }),
    ]);

    expect(cached).toBe(managed);
    expect(managed.label).toBe("old");
    expect(fresh?.label).toBe("new");
    expect(duplicate).toBe(fresh);
    expect(find).toHaveBeenCalledTimes(1);
  });

  it("hydrates identity-map references, skips missing references, and batches mixed lookups", async () => {
    const setupEm = orm.em.fork();
    const first = setupEm.create(TestEntity, { label: "ref-first" });
    const second = setupEm.create(TestEntity, { label: "ref-second" });
    await setupEm.persist([first, second]).flush();

    const em = orm.em.fork();
    const refRepository = new EntityRepository(em, TestEntity);
    const firstRef = em.getReference(TestEntity, first.id);
    expect(wrap(firstRef).isInitialized()).toBe(false);
    const hydrated = await refRepository.load(firstRef);
    expect(hydrated).toBe(firstRef);
    expect(hydrated?.label).toBe("ref-first");
    expect(wrap(firstRef).isInitialized()).toBe(true);

    const secondRef = em.getReference(TestEntity, second.id);
    const hydratedOrFail = await refRepository.loadOrFail(secondRef);
    expect(hydratedOrFail).toBe(secondRef);
    expect(hydratedOrFail.label).toBe("ref-second");

    const missingEm = orm.em.fork();
    missingEm.getReference(TestEntity, MISSING_UUID);
    const missingRepo = new EntityRepository(missingEm, TestEntity);
    await expect(missingRepo.load(MISSING_UUID)).resolves.toBeNull();
    await expect(missingRepo.loadOrFail(MISSING_UUID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      missingRepo.findOneOrFail(MISSING_UUID),
    ).rejects.toBeInstanceOf(NotFoundException);

    const mixedEm = orm.em.fork();
    const cachedFirst = await mixedEm.findOneOrFail(TestEntity, first.id);
    const unhydratedSecond = mixedEm.getReference(TestEntity, second.id);
    const findSpy = vi.spyOn(mixedEm, "find");
    const mixedRepo = new EntityRepository(mixedEm, TestEntity);
    const mixedResult = await Promise.all([
      mixedRepo.load(first.id),
      mixedRepo.load(second.id),
      mixedRepo.load(MISSING_UUID),
    ]);
    expect(mixedResult).toEqual([cachedFirst, unhydratedSecond, null]);
    expect(unhydratedSecond.label).toBe("ref-second");
    expect(findSpy).toHaveBeenCalledExactlyOnceWith(
      TestEntity,
      { id: { $in: [second.id, MISSING_UUID] } },
      { limit: 2, disableIdentityMap: false },
    );
  });
});
