import { type Ref, ref, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";

import { TenantManyToOne } from "../../src/decorators/tenant-many-to-one.decorator.js";
import { BaseEntity } from "../../src/entities/base.entity.js";
import { mixinTenant } from "../../src/utils/mixin-tenant.util.js";

describe("mixinTenant database behavior", () => {
  let orm: MikroORM;

  const tenantA = "00000000-0000-4000-8000-000000000001";
  const tenantB = "00000000-0000-4000-8000-000000000002";
  const memberA = "00000000-0000-4000-8000-000000000011";
  const memberB = "00000000-0000-4000-8000-000000000012";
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

  @Entity({ tableName: "mixin_tenant_child" })
  class TenantChild extends mixinTenant(BaseEntity, {
    property: { entity: () => TenantOrg },
  }) {
    @TenantManyToOne(() => TenantItem, { deleteRule: "cascade" })
    parent!: Ref<TenantItem>;

    @TenantManyToOne(() => TenantItem, { nullable: true })
    optionalParent: Ref<TenantItem> | null = null;

    @Property({ type: t.string })
    body!: string;
  }

  @Entity({ tableName: "mixin_tenant_composed" })
  class ComposedScopedItem extends mixinTenant(
    mixinTenant(BaseEntity, {
      property: { entity: () => TenantOrg, name: "org" },
      policy: { variable: "app.org.id" },
    }),
    {
      property: {
        entity: () => TenantOrg,
        name: "member",
        createForeignKeyConstraint: false,
      },
      policy: { variable: "app.member.id" },
    },
  ) {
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
    },
  }) {
    @Property({ type: t.string })
    title!: string;
  }

  beforeAll(async () => {
    orm = await MikroORM.init({
      dbName: "memory://",
      entities: [
        TenantOrg,
        TenantItem,
        TenantChild,
        ComposedScopedItem,
        NoFkTenantItem,
      ],
    });
    await orm.em.execute("create role authenticated nologin");
    await orm.schema.create();
    await orm.em.execute(
      "grant select, insert, update, delete on mixin_tenant_org, mixin_tenant_item, mixin_tenant_child, mixin_tenant_composed, mixin_tenant_no_fk to authenticated",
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

  it("supports @TenantManyToOne ORM inserts omitting tenant and preserves explicit tenant with null relations", async () => {
    const emA = orm.em.fork({
      session: {
        role: "authenticated",
        variables: { "app.tenant.id": tenantA },
      },
    });

    const parentA = await emA.findOneOrFail(TenantItem, itemA);
    const child = emA.create(TenantChild, {
      parent: ref(parentA),
      body: "AutoTenantChild",
    });
    await emA.flush();
    expect(child.tenant.id).toBe(tenantA);
    expect(child.parent.id).toBe(itemA);

    // Explicit tenant must not be overwritten when a nullable composite relation is null and listed first.
    const bulkId = "00000000-0000-4000-8000-000000000201";
    await emA.insertMany(TenantChild, [
      {
        id: bulkId,
        optionalParent: null,
        parent: itemA,
        tenant: tenantA,
        body: "BulkNullFirst",
      },
    ]);
    const loaded = await emA.findOneOrFail(TenantChild, bulkId);
    expect(loaded.tenant.id).toBe(tenantA);
    expect(loaded.optionalParent ?? null).toBeNull();

    // Mixed bulk inserts combining composite tuples with null nullable relations preserve explicit tenants.
    const tupleRowId = "00000000-0000-4000-8000-000000000202";
    const nullRowId = "00000000-0000-4000-8000-000000000203";
    const physicalColumnRowId = "00000000-0000-4000-8000-000000000204";
    await orm.em.fork().insertMany(TenantChild, [
      {
        id: tupleRowId,
        optionalParent: [itemA, tenantA] as never,
        parent: itemA,
        body: "TupleFirst",
      },
      {
        id: nullRowId,
        tenant: tenantB,
        optionalParent: null,
        parent: itemB,
        body: "NullSecondExplicitTenant",
      },
      {
        id: physicalColumnRowId,
        tenant_id: tenantB,
        optionalParent: null,
        parent: itemB,
        body: "NullThirdPhysicalTenantColumn",
      } as never,
    ]);
    const [tupleLoaded, nullLoaded, physicalLoaded] = await orm.em
      .fork()
      .find(
        TenantChild,
        { id: { $in: [tupleRowId, nullRowId, physicalColumnRowId] } },
        { orderBy: { id: "asc" } },
      );
    expect(tupleLoaded?.tenant.id).toBe(tenantA);
    expect(tupleLoaded?.optionalParent?.id).toBe(itemA);
    expect(nullLoaded?.tenant.id).toBe(tenantB);
    expect(nullLoaded?.optionalParent ?? null).toBeNull();
    expect(physicalLoaded?.tenant.id).toBe(tenantB);
    expect(physicalLoaded?.optionalParent ?? null).toBeNull();

    // Batched updates on two composite-FK rows preserve full UUIDs in MikroORM >= 7.2.13.
    const secondParent = emA.create(TenantItem, { title: "A2" });
    await emA.flush();
    child.optionalParent = ref(secondParent);
    loaded.optionalParent = ref(secondParent);
    await emA.flush();
    const verifyEm = orm.em.fork({
      session: {
        role: "authenticated",
        variables: { "app.tenant.id": tenantA },
      },
    });
    const updatedChildren = await verifyEm.find(
      TenantChild,
      { id: { $in: [child.id, loaded.id] } },
      { orderBy: { body: "asc" } },
    );
    expect(updatedChildren.map((row) => row.optionalParent?.id)).toEqual([
      secondParent.id,
      secondParent.id,
    ]);
  });

  it("requires both scopes when tenant mixins are composed", async () => {
    await orm.em.execute(
      `insert into mixin_tenant_composed (id, org_id, member_id, title) values ('00000000-0000-4000-8000-000000000301', '${tenantA}', '${memberA}', 'MemberA'), ('00000000-0000-4000-8000-000000000302', '${tenantA}', '${memberB}', 'MemberB')`,
    );

    const emMemberA = orm.em.fork({
      session: {
        role: "authenticated",
        variables: { "app.org.id": tenantA, "app.member.id": memberA },
      },
    });
    const rows = await emMemberA.find(ComposedScopedItem, {});
    expect(rows.map((r) => r.title)).toEqual(["MemberA"]);
  });

  it("supports omitting the foreign key via createForeignKeyConstraint: false while keeping RLS and defaultRaw", async () => {
    const emDeleted = orm.em.fork({
      session: {
        role: "authenticated",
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
