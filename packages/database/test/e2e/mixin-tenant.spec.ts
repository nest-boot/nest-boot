import { Collection, type Ref, ref, t } from "@mikro-orm/core";
import { Entity, OneToMany, Property } from "@mikro-orm/decorators/legacy";
import { MikroORM, PgliteSchemaGenerator } from "@mikro-orm/pglite";

import { TenantManyToOne } from "../../src/decorators/tenant-many-to-one.decorator.js";
import { BaseEntity } from "../../src/entities/base.entity.js";
import { mixinSharedColumnSchemaGenerator } from "../../src/index.js";
import { mixinTenant } from "../../src/utils/mixin-tenant.util.js";

describe("mixinTenant database behavior", () => {
  let orm: MikroORM;

  const tenantA = "00000000-0000-4000-8000-000000000001";
  const tenantB = "00000000-0000-4000-8000-000000000002";
  const ephemeralTenant = "00000000-0000-4000-8000-000000000003";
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

    @OneToMany(() => TenantChild, (child) => child.parent)
    children = new Collection<TenantChild>(this);
  }

  @Entity({ tableName: "mixin_tenant_child" })
  class TenantChild extends mixinTenant(BaseEntity, {
    property: { entity: () => TenantOrg },
  }) {
    @TenantManyToOne(() => TenantItem, { deleteRule: "cascade" })
    parent!: Ref<TenantItem>;

    @TenantManyToOne(() => TenantItem, {
      nullable: true,
      fieldName: "alternate_id",
      comment: "Alternative parent",
      foreignKeyName: "child_alternate_fk",
      index: "child_alternate_index",
    })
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

  @Entity({ tableName: "mixin_tenant_nullable" })
  class NullableTenantItem extends mixinTenant(BaseEntity, {
    property: {
      entity: () => TenantOrg,
      nullable: true,
      deleteRule: "set null",
    },
  }) {
    @Property({ type: t.string })
    storageKey!: string;
  }

  @Entity({ tableName: "mixin_tenant_optional_no_policy" })
  class OptionalTenantNoPolicyItem extends mixinTenant(BaseEntity, {
    property: {
      entity: () => TenantOrg,
      nullable: true,
    },
    policy: false,
  }) {
    @Property({ type: t.string })
    label!: string;
  }

  beforeAll(async () => {
    orm = await MikroORM.init({
      dbName: "memory://",
      extensions: [mixinSharedColumnSchemaGenerator(PgliteSchemaGenerator)],
      entities: [
        TenantOrg,
        TenantItem,
        TenantChild,
        ComposedScopedItem,
        NoFkTenantItem,
        NullableTenantItem,
        OptionalTenantNoPolicyItem,
      ],
    });
    await orm.em.execute("create role authenticated nologin");
    await orm.schema.create();
    await orm.em.execute(
      "alter table mixin_tenant_org enable row level security",
    );
    await orm.em.execute(
      "create policy mixin_tenant_org_all on mixin_tenant_org to authenticated using (id = nullif(current_setting('app.tenant.id', true), '')::uuid) with check (id = nullif(current_setting('app.tenant.id', true), '')::uuid)",
    );
    await orm.em.execute(
      "grant select, insert, update, delete on mixin_tenant_org, mixin_tenant_item, mixin_tenant_child, mixin_tenant_composed, mixin_tenant_no_fk, mixin_tenant_nullable to authenticated",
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
  });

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

  it("uses the session default only when the SQL value is omitted or DEFAULT", async () => {
    const em = orm.em.fork({
      session: {
        role: "authenticated",
        variables: { "app.tenant.id": tenantA },
      },
    });
    expect(
      await em.execute(
        "insert into mixin_tenant_item (id, tenant_id, title) values (gen_random_uuid(), default, 'Default') returning tenant_id",
      ),
    ).toEqual([{ tenant_id: tenantA }]);
    await expect(
      em.execute(
        "insert into mixin_tenant_item (id, tenant_id, title) values (gen_random_uuid(), null, 'Explicit null')",
      ),
    ).rejects.toMatchObject({ code: "42501" });

    const admin = orm.em.fork({
      session: { variables: { "app.tenant.id": tenantA } },
    });
    expect(
      await admin.execute(
        "insert into mixin_tenant_nullable (id, tenant_id, storage_key) values (gen_random_uuid(), null, 'Explicit null') returning tenant_id",
      ),
    ).toEqual([{ tenant_id: null }]);
  });

  it.each(["lazy", "select-in", "joined"] as const)(
    "loads inverse collections via %s using the parent ID",
    async (strategy) => {
      const em = orm.em.fork();
      const parent = em.create(TenantItem, {
        tenant: tenantA,
        title: "Parent",
      });
      const other = em.create(TenantItem, { tenant: tenantA, title: "Other" });
      const child = em.create(TenantChild, {
        parent,
        tenant: tenantA,
        body: "Child",
      });
      em.create(TenantChild, {
        parent: other,
        tenant: tenantA,
        body: "Sibling",
      });
      await em.flush();
      em.clear();

      const loaded = await em.findOneOrFail(
        TenantItem,
        parent.id,
        strategy === "lazy" ? {} : { populate: ["children"], strategy },
      );
      const children = await loaded.children.loadItems({ dataloader: false });
      expect(children.map((row) => row.id)).toEqual([child.id]);
      expect(children[0].parent.id).toBe(parent.id);
    },
  );

  it("enforces both composite keys while each Ref writes only its own column", async () => {
    const em = orm.em.fork();
    expect(
      await em.execute(
        `select col_description(attrelid, attnum) as description
         from pg_attribute where attrelid = 'mixin_tenant_child'::regclass
         and attname = 'alternate_id'`,
      ),
    ).toEqual([{ description: "Alternative parent" }]);
    const constraints = await em.execute(
      `select conname, pg_get_constraintdef(oid) as definition from pg_constraint
       where conrelid = 'mixin_tenant_child'::regclass and confrelid = 'mixin_tenant_item'::regclass
       order by conname`,
    );
    expect(constraints).toEqual([
      {
        conname: "child_alternate_fk",
        definition:
          "FOREIGN KEY (alternate_id, tenant_id) REFERENCES mixin_tenant_item(id, tenant_id)",
      },
      {
        conname: expect.any(String),
        definition:
          "FOREIGN KEY (parent_id, tenant_id) REFERENCES mixin_tenant_item(id, tenant_id) ON DELETE CASCADE",
      },
    ]);
    expect(
      await em.execute(
        "select indexdef from pg_indexes where indexname = 'child_alternate_index'",
      ),
    ).toEqual([
      { indexdef: expect.stringContaining("(alternate_id, tenant_id)") },
    ]);

    const parent = em.create(TenantItem, {
      tenant: tenantA,
      title: "Temporary",
    });
    const child = em.create(TenantChild, {
      tenant: tenantA,
      parent,
      optionalParent: itemA,
      body: "Scoped",
    });
    await em.flush();
    em.clear();
    const loaded = await em.findOneOrFail(TenantChild, { parent: parent.id });
    expect(loaded.optionalParent?.id).toBe(itemA);
    expect(loaded.toObject()).not.toHaveProperty("__parentTenantConstraint__");
    loaded.optionalParent = null;
    await em.flush();
    expect(
      await em.execute(
        "select tenant_id, parent_id, alternate_id from mixin_tenant_child where id = ?",
        [child.id],
      ),
    ).toEqual([
      { tenant_id: tenantA, parent_id: parent.id, alternate_id: null },
    ]);
    await expect(
      em.nativeUpdate(TenantChild, child.id, { optionalParent: itemB }),
    ).rejects.toMatchObject({ code: "23503" });
    await expect(
      em.nativeUpdate(TenantChild, child.id, { parent: itemB }),
    ).rejects.toMatchObject({ code: "23503" });
    await em.nativeDelete(TenantItem, parent.id);
    expect(await em.count(TenantChild, child.id)).toBe(0);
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

    // Multi-row bulk inserts preserve explicit tenants regardless of relation property order.
    const firstRowId = "00000000-0000-4000-8000-000000000202";
    const nullRowId = "00000000-0000-4000-8000-000000000203";
    await orm.em.fork().insertMany(TenantChild, [
      {
        id: firstRowId,
        tenant: tenantA,
        optionalParent: itemA,
        parent: itemA,
        body: "FirstWithParent",
      },
      {
        id: nullRowId,
        optionalParent: null,
        parent: itemB,
        tenant: tenantB,
        body: "SecondNullFirstExplicitTenant",
      },
    ]);
    const [firstLoaded, nullLoaded] = await orm.em
      .fork()
      .find(
        TenantChild,
        { id: { $in: [firstRowId, nullRowId] } },
        { orderBy: { id: "asc" } },
      );
    expect(firstLoaded?.tenant.id).toBe(tenantA);
    expect(firstLoaded?.optionalParent?.id).toBe(itemA);
    expect(nullLoaded?.tenant.id).toBe(tenantB);
    expect(nullLoaded?.optionalParent ?? null).toBeNull();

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

  it("sets nullable tenant foreign keys to null on tenant deletion and hides orphaned rows from authenticated sessions", async () => {
    await orm.em.execute(
      `insert into mixin_tenant_org (id, name) values ('${ephemeralTenant}', 'Ephemeral Org')`,
    );

    const emTenant = orm.em.fork({
      session: {
        role: "authenticated",
        variables: { "app.tenant.id": ephemeralTenant },
      },
    });

    const created = emTenant.create(NullableTenantItem, {
      storageKey: "uploads/orphan-candidate.txt",
    });
    await emTenant.flush();
    expect(created.tenant?.id).toBe(ephemeralTenant);

    // Deleting the owning tenant under `authenticated` sets `tenant_id` to NULL via ON DELETE SET NULL.
    const org = await emTenant.findOneOrFail(TenantOrg, ephemeralTenant);
    await emTenant.remove(org).flush();

    expect(await emTenant.find(NullableTenantItem, {})).toEqual([]);
    expect(
      await orm.em
        .fork({
          session: {
            role: "authenticated",
            variables: { "app.tenant.id": "" },
          },
        })
        .find(NullableTenantItem, {}),
    ).toEqual([]);

    const orphaned = await orm.em
      .fork()
      .findOneOrFail(NullableTenantItem, created.id);
    expect(orphaned.tenant).toBeNull();
    expect(orphaned.storageKey).toBe("uploads/orphan-candidate.txt");

    const optionalFork = orm.em.fork();
    const withoutTenant = optionalFork.create(OptionalTenantNoPolicyItem, {
      label: "Unscoped",
    });
    expect(withoutTenant.tenant).toBeNull();
    await optionalFork.flush();
    const reloadedOptional = await orm.em
      .fork()
      .findOneOrFail(OptionalTenantNoPolicyItem, withoutTenant.id);
    expect(reloadedOptional.tenant).toBeNull();
  });
});
