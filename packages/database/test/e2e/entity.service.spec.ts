import "reflect-metadata";

import { EntityCaseNamingStrategy, EntityManager } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";
import { RequestContext } from "@nest-boot/request-context";

import { EntityService } from "../../src/services/entity.service.js";
import { TestEntity } from "../entities/test.entity.js";

describe("EntityService request context integration", () => {
  let orm: MikroORM;
  let ids: string[];
  let service: EntityService<TestEntity>;

  beforeAll(async () => {
    orm = await MikroORM.init({
      allowGlobalContext: true,
      context: () => {
        if (RequestContext.isActive()) {
          return RequestContext.get(EntityManager);
        }
      },
      dbName: "memory://",
      entities: [TestEntity],
    });
    await orm.schema.create();
    ids = await Promise.all(
      Array.from({ length: 4 }, () => orm.em.insert(new TestEntity())),
    );
    orm.em.clear();
    service = new EntityService(TestEntity, orm.em);
  });

  afterAll(async () => {
    await orm.close(true);
  });

  /**
   * Returns loaded identifiers and the batched lookup spy.
   * @param ids - Identifiers of the entities to load.
   * @returns Loaded identifiers and the batched lookup spy.
   */
  async function loadInRequest(ids: string[]) {
    return await RequestContext.run(
      new RequestContext({ type: "test" }),
      async (ctx) => {
        const em = orm.em.fork({ useContext: true });
        const find = vi.spyOn(em, "find");
        ctx.set(EntityManager, em);

        const entities = await Promise.all(
          ids.map(async (id) => await service.findOne(id)),
        );

        return {
          find,
          ids: entities.map((entity) => entity?.id),
        };
      },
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
});
