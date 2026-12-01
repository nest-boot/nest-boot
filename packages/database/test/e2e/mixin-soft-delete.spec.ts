import { t } from "@mikro-orm/core";
import { Entity, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";

import { mixinSoftDelete } from "../../src/utils/mixin-soft-delete.util.js";

describe("mixinSoftDelete database behavior", () => {
  let orm: MikroORM;

  @Entity({ abstract: true })
  abstract class BaseOwnedEntity {
    @PrimaryKey({ type: t.integer })
    id!: number;

    @Property({ type: t.string })
    name!: string;
  }

  @Entity({
    tableName: "mixin_soft_delete_guarded",
    policies: [
      {
        command: "all",
        roles: ["mixin_policy_test"],
        using: () => "true",
        check: () => "true",
      },
    ],
  })
  class GuardedRecord extends mixinSoftDelete(BaseOwnedEntity) {}

  @Entity({
    tableName: "mixin_soft_delete_trash",
    policies: [
      {
        command: "all",
        roles: ["mixin_policy_test"],
        using: () => "true",
        check: () => "true",
      },
    ],
  })
  class TrashRecord extends mixinSoftDelete({ policies: false }) {
    @PrimaryKey({ type: t.integer })
    id!: number;

    @Property({ type: t.string })
    name!: string;
  }

  const scoped = () => orm.em.fork({ session: { role: "mixin_policy_test" } });

  beforeAll(async () => {
    orm = await MikroORM.init({
      dbName: "memory://",
      entities: [GuardedRecord, TrashRecord],
    });
    await orm.em.execute("create role mixin_policy_test nologin");
    await orm.schema.create();
    await orm.em.execute(
      "grant select, insert, update, delete on mixin_soft_delete_guarded, mixin_soft_delete_trash to mixin_policy_test",
    );
    await orm.em.execute(
      "insert into mixin_soft_delete_guarded (id, name, deleted_at) values (1, 'Active', null), (2, 'Deleted', now())",
    );
    await orm.em.execute(
      "insert into mixin_soft_delete_trash (id, name, deleted_at) values (1, 'Active', null), (2, 'Deleted', now())",
    );
  }, 15000);

  afterAll(async () => {
    await orm?.close();
  });

  it("enforces inherited restrictive soft-delete policies by default", async () => {
    const em = scoped();

    const rows = await em.find(GuardedRecord, {});
    expect(rows.map((row) => row.id)).toEqual([1]);

    await expect(
      em.execute(
        "update mixin_soft_delete_guarded set deleted_at = now() where id = 1",
      ),
    ).rejects.toThrow(/row.level security/i);

    expect(
      await em.execute(
        "delete from mixin_soft_delete_guarded where id = 1 returning id",
      ),
    ).toEqual([]);
  });

  it("creates an index on deleted_at for mixed-in entities", async () => {
    const indexes = await orm.em.execute<{ indexname: string }[]>(
      "select indexname from pg_indexes where tablename in ('mixin_soft_delete_guarded', 'mixin_soft_delete_trash') and indexname like '%deleted_at%' order by indexname",
    );

    expect(indexes.map((row) => row.indexname)).toEqual([
      "mixin_soft_delete_guarded_deleted_at_index",
      "mixin_soft_delete_trash_deleted_at_index",
    ]);
  });

  it("allows reading and updating deleted rows when policies are disabled", async () => {
    const em = scoped();

    const rows = await em.find(TrashRecord, {}, { orderBy: { id: "asc" } });
    expect(rows.map((row) => row.id)).toEqual([1, 2]);

    await em.execute(
      "update mixin_soft_delete_trash set deleted_at = now() where id = 1",
    );
    const updated = await em.findOneOrFail(
      TrashRecord,
      { id: 1 },
      { refresh: true },
    );
    expect(updated.deletedAt).toBeInstanceOf(Date);
  });
});
