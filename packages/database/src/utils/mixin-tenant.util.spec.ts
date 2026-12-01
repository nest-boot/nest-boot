import { EntitySchema, type PolicyCallback, t } from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";

import { BaseEntity } from "../entities/base.entity.js";
import { mixinTenant } from "./mixin-tenant.util.js";

describe("mixinTenant", () => {
  @Entity()
  class Organization extends BaseEntity {}

  it("creates a ManyToOne tenant mixin with composite unique (tenant, id), defaultRaw, and app.tenant.id policy", () => {
    const Mixed = mixinTenant(BaseEntity, {
      property: { entity: () => Organization },
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.abstract).toBe(true);
    expect(Object.getPrototypeOf(Mixed)).toBe(BaseEntity);
    expect(schema?.meta.properties.tenant).toMatchObject({
      kind: "m:1",
      ref: true,
      deleteRule: "cascade",
      defaultRaw:
        "(NULLIF(current_setting('app.tenant.id'::text, true), ''::text))::uuid",
    });
    expect(schema?.meta.properties.tenant.index).toBeUndefined();
    expect(schema?.meta.uniques).toEqual([{ properties: ["tenant", "id"] }]);
    expect(schema?.meta.policies).toHaveLength(1);
    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "permissive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ tenant: "tenant_id" } as never, {} as never)).toBe(
      `"tenant_id" = nullif(current_setting('app.tenant.id', true), '')::uuid`,
    );
  });

  it("forwards ManyToOne options, decorators, and policy variable override with a base class", () => {
    const decorator = vi.fn();
    const Mixed = mixinTenant(BaseEntity, {
      property: {
        entity: () => Organization,
        name: "organization",
        fieldName: "org_id",
        deleteRule: "restrict",
        createForeignKeyConstraint: false,
      },
      decorators: [decorator],
      policy: {
        variable: "app.org.id",
      },
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(Object.getPrototypeOf(Mixed)).toBe(BaseEntity);
    expect(schema?.meta.properties.organization).toMatchObject({
      kind: "m:1",
      ref: true,
      fieldName: "org_id",
      deleteRule: "restrict",
      createForeignKeyConstraint: false,
      defaultRaw:
        "(NULLIF(current_setting('app.org.id'::text, true), ''::text))::uuid",
    });
    expect(schema?.meta.uniques).toEqual([
      { properties: ["organization", "id"] },
    ]);
    expect(decorator).toHaveBeenCalledWith(Mixed.prototype, "organization");

    const [policy] = schema?.meta.policies ?? [];
    expect(policy).toMatchObject({
      type: "permissive",
      command: "all",
      roles: ["authenticated"],
    });
    const using = policy.using as PolicyCallback<Record<string, unknown>>;
    expect(using({ organization: "org_id" } as never, {} as never)).toBe(
      `"org_id" = nullif(current_setting('app.org.id', true), '')::uuid`,
    );
  });

  it("defaults composed tenant mixins to restrictive when base already has a permissive policy", () => {
    const First = mixinTenant(BaseEntity, {
      property: { entity: () => Organization, name: "org" },
      policy: { variable: "app.org.id" },
    });
    const Second = mixinTenant(First, {
      property: { entity: () => Organization, name: "team" },
      policy: { variable: "app.team.id" },
    });

    expect(EntitySchema.REGISTRY.get(First)?.meta.policies?.[0]?.type).toBe(
      "permissive",
    );
    expect(EntitySchema.REGISTRY.get(Second)?.meta.policies?.[0]?.type).toBe(
      "restrictive",
    );

    @Entity({
      abstract: true,
      policies: [
        {
          command: "select",
          roles: ["authenticated"],
          using: () => "true",
        },
      ],
    })
    abstract class PartialPolicyBase extends BaseEntity {}

    expect(() =>
      mixinTenant(PartialPolicyBase, {
        property: { entity: () => Organization, name: "team" },
        policy: { variable: "app.team.id" },
      }),
    ).toThrow(/partial-command/i);

    @Entity({
      abstract: true,
      policies: [
        {
          command: "select",
          roles: ["authenticated"],
          using: () => "true",
        },
        {
          command: "all",
          roles: ["authenticated"],
          using: () => "true",
          check: () => "true",
        },
      ],
    })
    abstract class SelectThenAllPolicyBase extends BaseEntity {}

    const Covered = mixinTenant(SelectThenAllPolicyBase, {
      property: { entity: () => Organization, name: "team" },
      policy: { variable: "app.team.id" },
    });
    expect(EntitySchema.REGISTRY.get(Covered)?.meta.policies?.[0]?.type).toBe(
      "restrictive",
    );
  });

  it("supports self-referencing tenant entities without reentering lazy metadata", () => {
    const holder: { target: typeof BaseEntity } = { target: BaseEntity };
    const SelfBase = mixinTenant(BaseEntity, {
      property: { entity: () => holder.target, name: "parent" },
    });

    @Entity()
    class SelfScopedOrg extends SelfBase {}
    holder.target = SelfScopedOrg;

    const schema = EntitySchema.REGISTRY.get(SelfBase);
    expect(schema?.meta.properties.parent).toMatchObject({
      defaultRaw:
        "(NULLIF(current_setting('app.tenant.id'::text, true), ''::text))::uuid",
    });
  });

  it("generates a session-backed BEFORE INSERT fallback trigger and rejects custom defaults", () => {
    const Mixed = mixinTenant(BaseEntity, {
      property: { entity: () => Organization },
      policy: { variable: "app.org.id" },
    });

    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.triggers).toHaveLength(1);
    const body = schema?.meta.triggers?.[0]?.body;
    expect(typeof body).toBe("function");
    expect(
      (body as (columns: Record<string, string>) => string)({
        tenant: "tenant_id",
      }),
    ).toBe(
      `if new."tenant_id" is null then new."tenant_id" := nullif(current_setting('app.org.id', true), '')::uuid; end if; return new;`,
    );

    expect(() =>
      mixinTenant(BaseEntity, {
        property: {
          entity: () => Organization,
          defaultRaw: "'00000000-0000-4000-8000-000000000001'::uuid",
        } as never,
      }),
    ).toThrow(/defaultRaw/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: {
          entity: () => Organization,
          default: "00000000-0000-4000-8000-000000000001",
        } as never,
      }),
    ).toThrow(/default/i);
  });

  it("prefers explicit SQL columnType over JS type when inferring PK cast", () => {
    @Entity()
    class StringUuidTenant {
      @PrimaryKey({ type: t.string, columnType: "uuid" })
      id!: string;
    }

    const Mixed = mixinTenant(BaseEntity, {
      property: { entity: () => StringUuidTenant },
    });
    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.properties.tenant).toMatchObject({
      defaultRaw:
        "(NULLIF(current_setting('app.tenant.id'::text, true), ''::text))::uuid",
    });
  });

  it("rejects unsupported index and unique property options at runtime", () => {
    expect(() =>
      mixinTenant(BaseEntity, {
        property: { entity: () => Organization, unique: true } as never,
      }),
    ).toThrow(/unique/i);

    expect(() =>
      mixinTenant(BaseEntity, {
        property: { entity: () => Organization, index: false } as never,
      }),
    ).toThrow(/index/i);
  });

  it("rejects base classes that do not extend BaseEntity", () => {
    class PlainClass {}

    expect(() =>
      mixinTenant(PlainClass as never, {
        property: { entity: () => Organization },
      }),
    ).toThrow(/BaseEntity/);
    expect(() =>
      mixinTenant(undefined as never, {
        property: { entity: () => Organization },
      }),
    ).toThrow(/BaseEntity/);
  });

  it("infers integer primary keys from target entities", () => {
    @Entity()
    class NumericTenant {
      @PrimaryKey({ type: t.integer })
      id!: number;
    }

    const Mixed = mixinTenant(BaseEntity, {
      property: { entity: () => NumericTenant },
    });
    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.properties.tenant).toMatchObject({
      defaultRaw:
        "(NULLIF(current_setting('app.tenant.id'::text, true), ''::text))::integer",
    });
  });

  it("allows disabling the RLS policy and omits defaultRaw", () => {
    const Mixed = mixinTenant(BaseEntity, {
      property: { entity: () => Organization },
      policy: false,
    });
    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(schema?.meta.policies).toEqual([]);
    expect(schema?.meta.properties.tenant.defaultRaw).toBeUndefined();
  });

  it("validates session variable and property names", () => {
    expect(() =>
      mixinTenant(BaseEntity, {
        property: { entity: () => Organization, name: " " },
      }),
    ).toThrow(/property/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: { entity: () => Organization },
        policy: { variable: "invalid_without_dot" },
      }),
    ).toThrow(/session variable/i);
  });

  it("rejects composite primary keys even when columnType is explicit", () => {
    @Entity()
    class CompositeTenant {
      @PrimaryKey({ type: t.uuid })
      regionId!: string;

      @PrimaryKey({ type: t.uuid })
      tenantId!: string;
    }

    const Mixed = mixinTenant(BaseEntity, {
      property: { entity: () => CompositeTenant, columnType: "uuid" },
    });
    const schema = EntitySchema.REGISTRY.get(Mixed);
    expect(() => schema?.meta.properties.tenant).toThrow(/composite primary/i);

    const InvalidType = mixinTenant(BaseEntity, {
      property: { entity: () => Organization, columnType: "jsonb" },
    });
    const invalidSchema = EntitySchema.REGISTRY.get(InvalidType);
    expect(() => invalidSchema?.meta.properties.tenant).toThrow(/columnType/i);
  });

  it("rejects unsupported relation mapping options at runtime", () => {
    expect(() =>
      mixinTenant(BaseEntity, {
        property: { entity: () => Organization, nullable: true } as never,
      }),
    ).toThrow(/nullable/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: { entity: () => Organization, mapToPk: true } as never,
      }),
    ).toThrow(/mapToPk/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: { entity: () => Organization, targetKey: "slug" } as never,
      }),
    ).toThrow(/targetKey/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: {
          entity: () => Organization,
          joinColumns: ["a", "b"],
        } as never,
      }),
    ).toThrow(/single-column/i);
    expect(() =>
      mixinTenant(BaseEntity, {
        property: {
          entity: () => Organization,
          columnTypes: ["text"],
        } as never,
      }),
    ).toThrow(/columnTypes/i);
  });
});
