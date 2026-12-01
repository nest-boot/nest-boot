import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";

import { BaseEntity } from "../../src/entities/base.entity.js";
import { mixinTenant } from "../../src/utils/mixin-tenant.util.js";

describe("mixinTenant database behavior", () => {
  let orm: MikroORM;

  const tenantA = "00000000-0000-4000-8000-000000000001";
  const tenantB = "00000000-0000-4000-8000-000000000002";
  const deletedTenant = "00000000-0000-4000-8000-000000000099";
  const itemA = "00000000-0000-4000-8000-000000000101";
  const itemB = "00000000-0000-4000-8000-000000000102";

  @Entity({ tableName: "mixin_tenant_org" })
  class TenantOrg extends BaseEntity {
    @Property({ type: t.string })
    name!: string;
  }

  @Entity({ tableName: "mixin_tenant_item" })
  class TenantItem extends mixinTenant(BaseEntity, {
    property: { entity: () => TenantOrg },
  }) {
    @Property({ type: t.string })
    title!: string;
  }

  @Entity({ tableName: "mixin_tenant_no_fk" })
  class NoFkTenantItem extends mixinTenant(BaseEntity, {
    property: {
      entity: () => TenantOrg,
      name: "org",
      createForeignKeyConstraint: false,
    },
    policy: {
      variable: "app.org.id",
      roles: ["tenant_test_role"],
    },
  }) {
    @Property({ type: t.string })
    title!: string;
  }

  beforeAll(async () => {
    orm = await MikroORM.init({
      dbName: "memory://",
      entities: [TenantOrg, TenantItem, NoFkTenantItem],
    });
    await orm.em.execute("create role authenticated nologin");
    await orm.em.execute("create role tenant_test_role nologin");
    await orm.schema.create();
    await orm.em.execute(
      "grant select, insert, update, delete on mixin_tenant_org, mixin_tenant_item, mixin_tenant_no_fk to authenticated, tenant_test_role",
    );
    await orm.em.execute(
      `insert into mixin_tenant_org (id, name) values ('${tenantA}', 'Org A'), ('${tenantB}', 'Org B')`,
    );
    await orm.em.execute(
      `insert into mixin_tenant_item (id, tenant_id, title) values ('${itemA}', '${tenantA}', 'A1'), ('${itemB}', '${tenantB}', 'B1')`,
    );
    await orm.em.execute(
      `insert into mixin_tenant_no_fk (id, org_id, title) values ('${itemA}', '${tenantA}', 'OrgA1'), ('${itemB}', '${tenantB}', 'OrgB1')`,
    );
  }, 15000);

  afterAll(async () => {
    await orm?.close();
  });

  it("isolates tenant rows and auto-fills tenant_id from app.tenant.id on insert", async () => {
    const emA = orm.em.fork({
      session: {
        role: "authenticated",
        variables: { "app.tenant.id": tenantA },
      },
    });
    const emUnset = orm.em.fork({
      session: {
        role: "authenticated",
        variables: { "app.tenant.id": "" },
      },
    });

    expect((await emA.find(TenantItem, {})).map((r) => r.id)).toEqual([itemA]);
    expect(await emUnset.find(TenantItem, {})).toEqual([]);

    const created = emA.create(TenantItem, { title: "AutoA" });
    await emA.flush();
    expect(created.tenant.id).toBe(tenantA);

    await expect(
      emA.execute(
        `insert into mixin_tenant_item (id, tenant_id, title) values ('00000000-0000-4000-8000-000000000104', '${tenantB}', 'CrossTenant')`,
      ),
    ).rejects.toThrow(/row.level security/i);

    await expect(
      orm.em
        .fork()
        .execute(
          "insert into mixin_tenant_item (id, title) values ('00000000-0000-4000-8000-000000000105', 'MissingTenant')",
        ),
    ).rejects.toThrow(/not-null/i);
  });

  it("supports omitting the foreign key via createForeignKeyConstraint: false while keeping RLS and defaultRaw", async () => {
    const emDeleted = orm.em.fork({
      session: {
        role: "tenant_test_role",
        variables: { "app.org.id": deletedTenant },
      },
    });

    const created = emDeleted.create(NoFkTenantItem, {
      title: "OrphanAudit",
    });
    await emDeleted.flush();
    expect(created.org.id).toBe(deletedTenant);

    await expect(
      emDeleted.execute(
        `insert into mixin_tenant_no_fk (id, org_id, title) values ('00000000-0000-4000-8000-000000000106', '${tenantA}', 'CrossOrg')`,
      ),
    ).rejects.toThrow(/row.level security/i);
  });
});
