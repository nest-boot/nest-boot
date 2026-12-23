/* eslint-disable nest-boot/database-no-session-context-mutation -- Exercise repository isolation when a session changes on the same manager. */
import "reflect-metadata";

import { EntityManager } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";
import { RequestContext } from "@nest-boot/request-context";

import { Repository } from "../../src/decorators/repository.decorator.js";
import { EntityRepository } from "../../src/repositories/entity.repository.js";
import { TestEntity } from "../entities/test.entity.js";

@Repository(TestEntity)
class TestEntityRepository extends EntityRepository<TestEntity> {
  readonly loadLabel = this.createLoader<string, string | null>(
    async (em, ids, schema) => {
      const rows = await em.find(
        TestEntity,
        { id: { $in: ids } },
        { fields: ["id", "label"], schema, disableIdentityMap: true },
      );
      const labels = new Map(rows.map((row) => [row.id, row.label]));
      return ids.map((key) => labels.get(key) ?? null);
    },
  );
}

const session = (label: string) => ({
  role: "reader",
  variables: { "app.label": label },
});

describe("Repository database session boundaries", () => {
  let orm: MikroORM;
  let id: string;

  beforeAll(async () => {
    orm = await MikroORM.init({
      dbName: "memory://",
      entities: [TestEntity],
      context: () =>
        RequestContext.isActive()
          ? RequestContext.get(EntityManager)
          : undefined,
    });
    await orm.schema.create();
    const seed = new EntityRepository(orm.em.fork(), TestEntity);
    id = await seed.insert(
      seed.create({ label: "visible" }, { persist: false }),
    );
    await orm.schema.execute(`
      create schema tenant;
      create table tenant.test_entity (like public.test_entity including all);
      insert into tenant.test_entity (id, label) values ('${id}', 'tenant');
      create role reader;
      grant reader to current_user;
      grant select on test_entity to reader;
      alter table test_entity enable row level security;
      create policy visibility on test_entity for select to reader
        using (label = current_setting('app.label', true));
    `);
  });
  afterAll(async () => {
    await orm.close(true);
  });

  it("captures the default schema for primary and property lookups", async () => {
    const em = orm.em.fork();
    const repo = new EntityRepository(em, TestEntity);
    const original = [
      repo.load(id),
      repo.loadBy("label", "visible"),
      repo.loadBy("label", "tenant"),
    ];
    em.schema = "tenant";
    const rows = await Promise.all([
      ...original,
      repo.load(id),
      repo.loadBy("label", "tenant"),
      repo.loadBy("label", "visible"),
    ]);
    expect(rows.map((row) => row?.label)).toEqual([
      "visible",
      "visible",
      undefined,
      "tenant",
      "tenant",
      undefined,
    ]);
  });

  it("keeps custom batches separate from entity reads and uses the schema captured per call", async () => {
    const em = orm.em.fork();
    const repo = new TestEntityRepository(em, TestEntity);
    const find = vi.spyOn(em, "find");
    const original = repo.loadLabel(id);
    const duplicate = repo.loadLabel(id);
    const entity = repo.load(id);
    em.schema = "tenant";
    await expect(
      Promise.all([original, duplicate, repo.loadLabel(id)]),
    ).resolves.toEqual(["visible", "visible", "tenant"]);
    expect((await entity)?.label).toBe("visible");
    expect(find).toHaveBeenCalledTimes(3);
  });

  it("ignores ORM filters only for built-in loaders and still enforces RLS", async () => {
    const em = orm.em.fork();
    const repo = new TestEntityRepository(em, TestEntity);
    const entity = await em.findOneOrFail(TestEntity, id);
    em.addFilter({
      name: "visibility",
      cond: { label: "hidden" },
      entity: TestEntity,
      default: true,
    });
    await expect(repo.find({ id })).resolves.toEqual([]);
    await expect(repo.loadLabel(id)).resolves.toBeNull();
    await expect(repo.load(id)).resolves.toBe(entity);
    await expect(repo.loadBy("label", "visible")).resolves.toBe(entity);
    em.setSessionContext(session("hidden"));
    await expect(repo.load(id)).resolves.toBeNull();
    await expect(repo.loadBy("label", "visible")).resolves.toBeNull();
  });

  it("checks visibility even for an entity already managed before the first load", async () => {
    const em = orm.em.fork({ session: session("visible") });
    const repo = new EntityRepository(em, TestEntity);
    const entity = await em.findOneOrFail(TestEntity, id);
    em.setSessionContext(session("hidden"));
    await expect(repo.load(id)).resolves.toBeNull();
    await expect(
      Promise.all([
        repo.loadBy("label", "visible"),
        repo.loadBy("label", "hidden"),
      ]),
    ).resolves.toEqual([null, null]);
    em.setSessionContext(session("visible"));
    await expect(repo.load(id)).resolves.toBe(entity);
  });

  it.each(["session", "manager"] as const)(
    "rejects queued reads after a %s change and isolates the new batch",
    async (change) => {
      await RequestContext.run(
        async (ctx) => {
          const em = orm.em.fork({
            useContext: true,
            session: session("hidden"),
          });
          ctx.set(EntityManager, em);
          const repo = new TestEntityRepository(orm.em, TestEntity);
          const pending = [
            repo.load(id),
            repo.loadBy("label", "visible"),
            repo.loadLabel(id),
          ];
          if (change === "session") {
            em.setSessionContext(session("visible"));
          } else {
            ctx.set(
              EntityManager,
              em.fork({ useContext: true, session: session("visible") }),
            );
          }
          const current = [
            repo.load(id),
            repo.loadBy("label", "visible"),
            repo.loadLabel(id),
          ] as const;
          await Promise.all(
            pending.map((read) =>
              expect(read).rejects.toThrow(/context changed/i),
            ),
          );
          const [first, second, label] = await Promise.all(current);
          expect(label).toBe("visible");
          expect(first?.id).toBe(id);
          expect(second).toBe(first);
        },
        { type: "test" },
      );
    },
  );

  it("rejects stale batches and batches new reads with the identity map globally disabled", async () => {
    const previous = orm.config.get("disableIdentityMap");
    orm.config.set("disableIdentityMap", true);
    try {
      const em = orm.em.fork({ session: session("hidden") });
      const repo = new TestEntityRepository(em, TestEntity);
      const find = vi.spyOn(em, "find");
      const pending = [
        repo.load(id),
        repo.loadBy("label", "visible"),
        repo.loadLabel(id),
      ];
      em.setSessionContext(session("visible"));
      await Promise.all(
        pending.map((read) => expect(read).rejects.toThrow(/context changed/i)),
      );
      expect(find).not.toHaveBeenCalled();
      const [first, second, label, duplicate] = await Promise.all([
        repo.load(id),
        repo.loadBy("id", id),
        repo.loadLabel(id),
        repo.loadLabel(id),
      ]);
      expect(first?.id).toBe(id);
      expect(second).toBe(first);
      expect([label, duplicate]).toEqual(["visible", "visible"]);
      expect(find).toHaveBeenCalledTimes(2);
      expect(em.getUnitOfWork().getIdentityMap().keys()).toHaveLength(0);
    } finally {
      orm.config.set("disableIdentityMap", previous);
    }
  });

  it("batches inside the active transaction and returns its managed instance", async () => {
    const em = orm.em.fork({ session: session("visible") });
    await em.transactional(async (tx) => {
      const repo = new EntityRepository(tx, TestEntity);
      const find = vi.spyOn(tx, "find");
      const rows = await Promise.all([repo.load(id), repo.load(id)]);
      expect(find).toHaveBeenCalledTimes(1);
      expect(rows[0]?.id).toBe(id);
      expect(rows[0]).toBe(rows[1]);
    });
  });
});
