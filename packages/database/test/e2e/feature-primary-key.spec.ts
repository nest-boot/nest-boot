import { MikroORM, type Opt, t } from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";
import { type MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import { Test } from "@nestjs/testing";

import { DatabaseModule } from "../../src/database.module.js";
import { BaseEntity } from "../../src/entities/base.entity.js";
import { EntityRepository } from "../../src/repositories/entity.repository.js";
import { mixinSoftDelete } from "../../src/utils/mixin-soft-delete.util.js";
import { mixinTenant } from "../../src/utils/mixin-tenant.util.js";

it("keeps generated bigint IDs as strings across construction, persistence and loading", async () => {
  let next = 9007199254740992n;
  @Entity()
  class Sale extends mixinSoftDelete(BaseEntity) {}
  @Entity()
  class Item extends BaseEntity {}
  @Entity()
  class Other extends BaseEntity {}
  expect(new Sale().id).toBeUndefined();
  const generate = vi.fn(() => String(++next));
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [Other],
      }),
      DatabaseModule.forFeature({
        entities: [Sale],
        primaryKey: { type: "bigint", generate },
      }),
      DatabaseModule.forFeatureAsync({
        useFactory: async () => ({
          entities: [Item],
          primaryKey: { type: "text", generate: () => "AbC" },
        }),
      }),
    ],
  }).compile();
  const orm = app.get<PgliteORM>(MikroORM);
  try {
    await orm.schema.create();
    const em = orm.em.fork();
    const repo = new EntityRepository(em, Sale);
    const sale = repo.create({}, { persist: false });
    const item = new Item();
    const other = new Other();
    expect(other.id).toBeUndefined();
    expect(item.id).toBeUndefined();
    expect(sale.id).toBe("9007199254740993");
    expect(generate).toHaveBeenCalledTimes(1);
    await em.persist([sale, item, other]).flush();
    expect(item.id).toBe("AbC");
    expect(other.id).toMatch(/^[a-f\d-]{36}$/);
    expect(generate).toHaveBeenCalledTimes(1);
    em.clear();
    expect((await repo.loadOrFail(sale.id)).id).toBe(sale.id);
    expect((await em.findOneOrFail(Item, "AbC")).id).toBe("AbC");
    for (const [entity, id] of [
      [Sale, sale.id],
      [Other, other.id],
    ] as const) {
      const lookup = new EntityRepository<BaseEntity>(em, entity);
      const results = await Promise.allSettled([
        lookup.load(id),
        lookup.load("invalid"),
      ]);
      expect(results.map((result) => result.status)).toEqual([
        "rejected",
        "rejected",
      ]);
      await expect(lookup.load(id)).resolves.toMatchObject({ id });
    }
    const items = new EntityRepository(em, Item);
    await expect(
      Promise.all([items.load(item.id), items.load("invalid")]),
    ).resolves.toEqual([expect.objectContaining({ id: item.id }), null]);
    expect(sale.createdAt).toBeInstanceOf(Date);
    expect(sale.updatedAt).toBeInstanceOf(Date);
    expect(orm.getMetadata(Sale).properties.id.columnTypes).toEqual(["bigint"]);
  } finally {
    await app.close();
  }
});

it("uses the tenant key type for defaults and policies independently of the row key", async () => {
  @Entity()
  class Tenant extends BaseEntity {}
  @Entity()
  class Note extends mixinTenant(BaseEntity, {
    property: { entity: () => Tenant },
  }) {}
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({ driver: PgliteDriver, dbName: "memory://" }),
      DatabaseModule.forFeature({ entities: [Note] }),
      DatabaseModule.forFeature({
        entities: [Tenant],
        primaryKey: { type: "bigint", generate: () => "9007199254740993" },
      }),
    ],
  }).compile();
  const orm = app.get<PgliteORM>(MikroORM);
  try {
    await orm.em.execute("create role authenticated nologin");
    await orm.schema.create();
    const tenant = new Tenant();
    await orm.em.fork().persist(tenant).flush();
    await orm.em.execute("grant select, insert on note to authenticated");
    const em = orm.em.fork({
      session: {
        role: "authenticated",
        variables: { "app.tenant.id": tenant.id },
      },
    });
    const note = em.create(Note, {});
    await em.flush();
    expect(note.tenant.id).toBe(tenant.id);
    expect(await em.count(Note)).toBe(1);
  } finally {
    await app.close();
  }
});

it("uses the creating manager's generator when applications share an entity class", async () => {
  @Entity()
  class Shared extends BaseEntity {
    @PrimaryKey({
      type: t.uuid,
      fieldName: "legacy_id",
      columnType: "uuid",
      defaultRaw: "gen_random_uuid()",
      hidden: true,
      comment: "Existing key",
    })
    declare id: Opt<string>;
  }
  const start = (type: "bigint" | "text", generate: () => string) =>
    Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({ driver: PgliteDriver, dbName: "memory://" }),
        DatabaseModule.forFeature({
          entities: [Shared],
          primaryKey: { type, generate },
        }),
      ],
    }).compile();
  let next = 9007199254740992n;
  const first = vi.fn(() => String(++next));
  const second = vi.fn(() => "Group_A");
  const app = await start("bigint", first);
  try {
    const other = await start("text", second);
    try {
      const a = app.get<PgliteORM>(MikroORM);
      const b = other.get<PgliteORM>(MikroORM);
      for (const [orm, type] of [
        [a, "bigint"],
        [b, "text"],
      ] as const) {
        const id = orm.getMetadata(Shared).properties.id;
        expect(id).toMatchObject({
          fieldNames: ["legacy_id"],
          columnTypes: [type],
          hidden: true,
          comment: "Existing key",
        });
        expect(id.defaultRaw).toBeUndefined();
      }
      await a.schema.create();
      await b.schema.create();
      const em = a.em.fork();
      const em2 = b.em.fork();
      expect(em.create(Shared, {}).id).toBe("9007199254740993");
      expect(second).not.toHaveBeenCalled();
      expect(em2.create(Shared, {}).id).toBe("Group_A");
      expect(em.create(Shared, { id: "22" }).id).toBe("22");
      const direct = new Shared();
      em.persist(direct);
      expect(direct.id).toBeUndefined();
      await em.flush();
      expect(direct.id).toBe("9007199254740994");
      await em2.flush();
      expect(first).toHaveBeenCalledTimes(2);
      expect(second).toHaveBeenCalledTimes(1);
    } finally {
      await other.close();
    }
  } finally {
    await app.close();
  }
});
