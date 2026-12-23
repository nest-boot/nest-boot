import { MikroORM, type Opt, t } from "@mikro-orm/core";
import { Entity, ManyToOne, PrimaryKey } from "@mikro-orm/decorators/legacy";
import { type MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import { Test } from "@nestjs/testing";

import { DatabaseModule } from "../../src/database.module.js";
import { BaseEntity } from "../../src/entities/base.entity.js";
import { EntityRepository } from "../../src/repositories/entity.repository.js";
import { mixinSoftDelete } from "../../src/utils/mixin-soft-delete.util.js";
import { mixinTenant } from "../../src/utils/mixin-tenant.util.js";

it("keeps generated bigint IDs as strings across construction, persistence and loading", async () => {
  let next = 9007199254740992n;
  const generate = vi.fn(() => String(++next));
  @Entity({ abstract: true })
  abstract class BigIntEntity extends BaseEntity {
    @PrimaryKey({
      type: new t.bigint("string"),
      autoincrement: false,
      onCreate: generate,
    })
    declare id: Opt<string>;
  }
  @Entity()
  class Project extends BigIntEntity {}
  @Entity()
  class Issue extends mixinSoftDelete(BigIntEntity) {
    @ManyToOne(() => Project)
    project!: Project;
  }
  @Entity()
  class Other extends BaseEntity {}
  expect(new Issue().id).toBeUndefined();
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [Other, Project, Issue],
      }),
    ],
  }).compile();
  try {
    const orm = app.get<PgliteORM>(MikroORM);
    await orm.schema.create();
    const em = orm.em.fork();
    const repo = new EntityRepository(em, Issue);
    const project = em.create(Project, {});
    const issue = repo.create({ project }, { persist: false });
    const other = new Other();
    expect(other.id).toBeUndefined();
    expect(project.id).toBe("9007199254740993");
    expect(issue.id).toBe("9007199254740994");
    expect(generate).toHaveBeenCalledTimes(2);
    await em.persist([issue, other]).flush();
    expect(other.id).toMatch(/^[a-f\d-]{36}$/);
    expect(generate).toHaveBeenCalledTimes(2);
    em.clear();
    const loaded = await repo.loadOrFail(issue.id);
    expect(loaded.id).toBe(issue.id);
    expect(loaded.project.id).toBe(project.id);
    const bigint = await Promise.allSettled([
      repo.load(issue.id),
      repo.load("invalid"),
    ]);
    expect(bigint.map((result) => result.status)).toEqual([
      "rejected",
      "rejected",
    ]);
    await expect(repo.load(issue.id)).resolves.toMatchObject({ id: issue.id });

    // Nonstandard UUIDs run separately, so this invalid cast cannot reject the valid lookup.
    const uuids = new EntityRepository(em, Other);
    const [valid, invalid] = await Promise.allSettled([
      uuids.load(other.id),
      uuids.load("invalid"),
    ]);
    expect(valid).toMatchObject({
      status: "fulfilled",
      value: { id: other.id },
    });
    expect(invalid.status).toBe("rejected");
    await expect(uuids.load(other.id)).resolves.toMatchObject({ id: other.id });
    expect(issue.createdAt).toBeInstanceOf(Date);
    expect(issue.updatedAt).toBeInstanceOf(Date);
    expect(orm.getMetadata(Issue).properties.id.columnTypes).toEqual([
      "bigint",
    ]);
    expect(orm.getMetadata(Issue).properties.id.autoincrement).toBe(false);
  } finally {
    await app.close();
  }
});

@Entity()
class SerialTenant extends BaseEntity {
  @PrimaryKey({ type: new t.bigint("string"), autoincrement: true })
  declare id: Opt<string>;
}

@Entity()
class UuidTenant extends BaseEntity {}

it.each([
  { tenant: SerialTenant, type: "bigint" },
  { tenant: UuidTenant, type: "uuid" },
])(
  "casts session defaults and policies to $type for $tenant.name",
  async ({ tenant, type }) => {
    @Entity()
    class Document extends mixinTenant(BaseEntity, {
      property: { entity: () => tenant },
    }) {}
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [Document, tenant],
        }),
      ],
    }).compile();
    try {
      const orm = app.get<PgliteORM>(MikroORM);
      const meta = orm.getMetadata(Document);
      expect(meta.properties.tenant.defaultRaw?.endsWith(`::${type}`)).toBe(
        true,
      );
      expect(meta.policies[0].using).toContain(`::${type}`);
      expect(meta.policies[0].check).toContain(`::${type}`);
      await orm.em.execute("create role authenticated nologin");
      await orm.schema.create();
      expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe("");
      const em = orm.em.fork();
      const owner = em.create(tenant, {});
      await em.flush();
      expect(owner.id).toMatch(
        tenant === SerialTenant ? /^1$/ : /^[a-f\d-]{36}$/,
      );
    } finally {
      await app.close();
    }
  },
);
